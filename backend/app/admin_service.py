"""Server-side Admin verification, moderation workflow, and audit logging service.

Every privileged operation verifies the caller's Firebase ID token server-side
and checks server-managed admin claims or `/admins/{uid}` before mutating Firestore.
"""

from __future__ import annotations

import uuid
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from pydantic import BaseModel, Field

from app.models.firestore import (
    AdminReviewDocument,
    FirestoreVerificationStatus,
    WorkflowStatus,
    utc_now_iso,
)


class AdminAuthorizationError(PermissionError):
    """Raised when a caller fails server-side Firebase admin verification."""


@dataclass(frozen=True)
class VerifiedAdmin:
    uid: str
    email: str


class ManualVacancyInput(BaseModel):
    """Validated payload for creating a vacancy manually."""

    title_nepali: str = Field(..., min_length=1)
    title_english: str = Field(..., min_length=1)
    position_type: str = Field(..., pattern=r"^(computer_operator|assistant_computer_operator)$")
    government_level: str = Field(..., pattern=r"^(federal|provincial|local)$")
    province: str | None = None
    district: str | None = None
    municipality: str | None = None
    organization: str = Field(..., min_length=1)
    advertisement_number: str = Field(..., min_length=1)
    service: str = Field(default="Miscellaneous")
    group: str = Field(default="Computer")
    total_vacancies: int = Field(..., ge=1)
    published_date_bs: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    published_date_ad: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    application_deadline_bs: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    application_deadline_ad: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    double_fee_deadline_bs: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    double_fee_deadline_ad: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    original_source_url: str = Field(..., min_length=8)
    pdf_url: str = Field(..., min_length=8)
    notes: str = ""


class ManualNoticeInput(BaseModel):
    """Validated payload for manually linking/uploading an official notice."""

    title: str = Field(..., min_length=1)
    notice_type: str = Field(default="advertisement")
    government_level: str = Field(..., pattern=r"^(federal|provincial|local)$")
    province: str | None = None
    organization: str = Field(..., min_length=1)
    advertisement_number: str | None = None
    published_date_bs: str | None = None
    published_date_ad: str | None = None
    source_url: str = Field(..., min_length=8)
    pdf_url: str = Field(..., min_length=8)
    extracted_text: str = ""


class SourceUpsertInput(BaseModel):
    """Validated payload for creating or updating an official monitoring source."""

    source_name: str = Field(..., min_length=1)
    source_url: str = Field(..., min_length=8)
    notice_page_url: str = Field(..., min_length=8)
    government_level: str = Field(..., pattern=r"^(federal|provincial|local)$")
    province: str | None = None
    crawler_type: str = Field(default="custom_portal")
    monitoring_interval: int = Field(default=180, ge=15)
    enabled: bool = True


def verify_admin_token(
    id_token: str,
    *,
    auth_client: Any,
    db_client: Any,
) -> VerifiedAdmin:
    """Verify a Firebase ID token and confirm server-issued admin privileges."""
    if not id_token or not id_token.strip():
        raise AdminAuthorizationError("Missing Firebase ID token.")

    try:
        decoded = auth_client.verify_id_token(id_token.strip(), check_revoked=True)
    except Exception as exc:
        raise AdminAuthorizationError(f"Invalid or revoked Firebase ID token: {exc}") from exc

    uid = str(decoded.get("uid") or "").strip()
    if not uid:
        raise AdminAuthorizationError("Decoded token missing UID.")

    is_claim_admin = (
        decoded.get("admin") is True or decoded.get("role") == "admin"
    )
    if not is_claim_admin:
        admin_snap = db_client.collection("admins").document(uid).get()
        if not admin_snap.exists:
            raise AdminAuthorizationError(
                "User lacks server-side administrator privileges."
            )

    return VerifiedAdmin(
        uid=uid,
        email=str(decoded.get("email") or "admin"),
    )


class AdminVerificationService:
    """Authoritative server-side workflow for notice review, vacancies, and sources."""

    def __init__(self, *, auth_client: Any, db_client: Any) -> None:
        self._auth = auth_client
        self._db = db_client

    def _require_admin(self, id_token: str) -> VerifiedAdmin:
        return verify_admin_token(
            id_token,
            auth_client=self._auth,
            db_client=self._db,
        )

    def _log_review(
        self,
        *,
        admin: VerifiedAdmin,
        target_collection: str,
        target_id: str,
        action: str,
        previous_status: str,
        new_status: str,
        notes: str = "",
        changes: dict[str, Any] | None = None,
    ) -> str:
        now = utc_now_iso()
        review_id = f"{target_id}_{action}_{uuid.uuid4().hex[:8]}"
        review = AdminReviewDocument(
            reviewId=review_id,
            targetCollection=target_collection,
            targetId=target_id,
            action=action,
            previousStatus=previous_status,
            newStatus=new_status,
            reviewerUid=admin.uid,
            reviewerEmail=admin.email,
            notes=notes,
            reviewedAt=now,
        )
        payload = review.model_dump()
        if changes:
            payload["changes"] = changes
        self._db.collection("admin_reviews").document(review_id).set(payload)
        return review_id

    def approve_notice(
        self,
        *,
        id_token: str,
        notice_id: str,
        notes: str = "",
    ) -> str:
        """Approve a reviewed notice and publish it to the public `vacancies` collection."""
        admin = self._require_admin(id_token)
        notice_ref = self._db.collection("notices").document(notice_id)
        snap = notice_ref.get()
        if not snap.exists:
            raise ValueError(f"Notice '{notice_id}' not found.")

        data = snap.to_dict() or {}
        prev_status = str(data.get("processingStatus") or WorkflowStatus.PENDING_REVIEW.value)
        fields = data.get("extractedFields") or {}
        now = utc_now_iso()

        target_positions = fields.get("target_positions") or []
        pos_type = (
            target_positions[0]
            if target_positions
            else "computer_operator"
        )
        pub_date = fields.get("publication_date") or {}
        deadline = fields.get("application_deadline") or {}
        double_fee = fields.get("double_fee_deadline") or {}

        vacancy_id = str(data.get("publishedVacancyId") or f"vac_{notice_id}")
        vacancy_doc = {
            "titleNepali": data.get("titleNepali") or data.get("title") or "Vacancy Notice",
            "titleEnglish": fields.get("position_name_en") or data.get("title") or "Vacancy Notice",
            "positionType": pos_type,
            "governmentLevel": fields.get("employing_government_level") or data.get("governmentLevel") or "federal",
            "province": fields.get("province") or data.get("province"),
            "district": fields.get("district"),
            "municipality": fields.get("municipality"),
            "organization": fields.get("recruiting_organization") or data.get("organization") or "Public Service Commission",
            "advertisementNumber": fields.get("advertisement_number") or data.get("advertisementNumber") or "N/A",
            "service": fields.get("service") or "Miscellaneous",
            "group": fields.get("group") or "Computer",
            "classOrLevel": fields.get("class_or_level"),
            "totalVacancies": fields.get("total_advertised_seats") or 1,
            "openSeats": fields.get("open_seats"),
            "inclusiveCategorySeats": fields.get("inclusive_category_seats") or {},
            "publishedDateBS": pub_date.get("bs") or data.get("publishedDateBS") or "2083-01-01",
            "publishedDateAD": pub_date.get("ad") or data.get("publishedDateAD") or now[:10],
            "applicationDeadlineBS": deadline.get("bs") or "2083-01-21",
            "applicationDeadlineAD": deadline.get("ad") or now[:10],
            "doubleFeeDeadlineBS": double_fee.get("bs"),
            "doubleFeeDeadlineAD": double_fee.get("ad"),
            "originalSourceUrl": data.get("sourceUrl") or "",
            "pdfUrl": data.get("pdfUrl") or "",
            "extractedDetails": {
                "qualificationsEnglish": fields.get("qualification_details") or [],
                "rawTextExcerpt": str(data.get("extractedText") or "")[:1000],
            },
            "verificationStatus": FirestoreVerificationStatus.APPROVED.value,
            "workflowStatus": WorkflowStatus.PUBLISHED.value,
            "publishedAt": now,
            "noticeId": notice_id,
            "sourceId": data.get("sourceId"),
            "contentHash": data.get("documentHash"),
            "createdAt": now,
            "updatedAt": now,
        }

        self._db.collection("vacancies").document(vacancy_id).set(vacancy_doc)
        notice_ref.update(
            {
                "processingStatus": WorkflowStatus.PUBLISHED.value,
                "verificationStatus": FirestoreVerificationStatus.APPROVED.value,
                "publishedVacancyId": vacancy_id,
                "updatedAt": now,
            }
        )
        self._log_review(
            admin=admin,
            target_collection="notices",
            target_id=notice_id,
            action="approve",
            previous_status=prev_status,
            new_status=WorkflowStatus.PUBLISHED.value,
            notes=notes or f"Published vacancy {vacancy_id}",
            changes={"publishedVacancyId": vacancy_id},
        )
        return vacancy_id

    def reject_notice(self, *, id_token: str, notice_id: str, notes: str = "") -> None:
        admin = self._require_admin(id_token)
        notice_ref = self._db.collection("notices").document(notice_id)
        snap = notice_ref.get()
        if not snap.exists:
            raise ValueError(f"Notice '{notice_id}' not found.")

        data = snap.to_dict() or {}
        prev_status = str(data.get("processingStatus") or WorkflowStatus.PENDING_REVIEW.value)
        now = utc_now_iso()

        notice_ref.update(
            {
                "processingStatus": WorkflowStatus.REJECTED.value,
                "verificationStatus": FirestoreVerificationStatus.REJECTED.value,
                "updatedAt": now,
            }
        )
        if data.get("publishedVacancyId"):
            self._db.collection("vacancies").document(
                str(data["publishedVacancyId"])
            ).update(
                {
                    "verificationStatus": FirestoreVerificationStatus.REJECTED.value,
                    "workflowStatus": WorkflowStatus.REJECTED.value,
                    "publishedAt": None,
                    "updatedAt": now,
                }
            )
        self._log_review(
            admin=admin,
            target_collection="notices",
            target_id=notice_id,
            action="reject",
            previous_status=prev_status,
            new_status=WorkflowStatus.REJECTED.value,
            notes=notes,
        )

    def edit_notice_fields(
        self,
        *,
        id_token: str,
        notice_id: str,
        updates: dict[str, Any],
        notes: str = "",
    ) -> None:
        admin = self._require_admin(id_token)
        notice_ref = self._db.collection("notices").document(notice_id)
        snap = notice_ref.get()
        if not snap.exists:
            raise ValueError(f"Notice '{notice_id}' not found.")

        data = snap.to_dict() or {}
        prev_status = str(data.get("processingStatus") or WorkflowStatus.PENDING_REVIEW.value)
        now = utc_now_iso()

        allowed_top = {
            "title",
            "organization",
            "governmentLevel",
            "employingGovernmentLevel",
            "province",
            "advertisementNumber",
            "publishedDateBS",
            "publishedDateAD",
            "extractedFields",
            "missingFields",
        }
        sanitized = {k: v for k, v in updates.items() if k in allowed_top}
        sanitized["updatedAt"] = now
        notice_ref.update(sanitized)

        self._log_review(
            admin=admin,
            target_collection="notices",
            target_id=notice_id,
            action="edit",
            previous_status=prev_status,
            new_status=prev_status,
            notes=notes or "Updated extracted notice fields",
            changes=sanitized,
        )

    def reclassify_notice(
        self,
        *,
        id_token: str,
        notice_id: str,
        classification: str,
        notes: str = "",
    ) -> None:
        admin = self._require_admin(id_token)
        notice_ref = self._db.collection("notices").document(notice_id)
        snap = notice_ref.get()
        if not snap.exists:
            raise ValueError(f"Notice '{notice_id}' not found.")

        data = snap.to_dict() or {}
        prev_cls = str(data.get("classification") or "UNCERTAIN")
        notice_ref.update(
            {
                "classification": classification,
                "processingStatus": WorkflowStatus.CLASSIFIED.value,
                "updatedAt": utc_now_iso(),
            }
        )
        self._log_review(
            admin=admin,
            target_collection="notices",
            target_id=notice_id,
            action="reclassify",
            previous_status=prev_cls,
            new_status=classification,
            notes=notes,
        )

    def mark_notice_duplicate(
        self,
        *,
        id_token: str,
        notice_id: str,
        duplicate_of: str,
        notes: str = "",
    ) -> None:
        admin = self._require_admin(id_token)
        notice_ref = self._db.collection("notices").document(notice_id)
        snap = notice_ref.get()
        if not snap.exists:
            raise ValueError(f"Notice '{notice_id}' not found.")

        data = snap.to_dict() or {}
        prev_status = str(data.get("processingStatus") or WorkflowStatus.PENDING_REVIEW.value)
        notice_ref.update(
            {
                "duplicateStatus": "EXACT_DUPLICATE",
                "duplicateOf": duplicate_of.strip(),
                "processingStatus": WorkflowStatus.REJECTED.value,
                "verificationStatus": FirestoreVerificationStatus.REJECTED.value,
                "updatedAt": utc_now_iso(),
            }
        )
        self._log_review(
            admin=admin,
            target_collection="notices",
            target_id=notice_id,
            action="mark_duplicate",
            previous_status=prev_status,
            new_status=WorkflowStatus.REJECTED.value,
            notes=notes or f"Marked duplicate of {duplicate_of}",
            changes={"duplicateOf": duplicate_of},
        )

    def request_reprocessing(
        self,
        *,
        id_token: str,
        notice_id: str,
        notes: str = "",
    ) -> None:
        admin = self._require_admin(id_token)
        notice_ref = self._db.collection("notices").document(notice_id)
        snap = notice_ref.get()
        if not snap.exists:
            raise ValueError(f"Notice '{notice_id}' not found.")

        data = snap.to_dict() or {}
        prev_status = str(data.get("processingStatus") or WorkflowStatus.PENDING_REVIEW.value)
        notice_ref.update(
            {
                "processingStatus": WorkflowStatus.DISCOVERED.value,
                "reprocessRequested": True,
                "updatedAt": utc_now_iso(),
            }
        )
        self._log_review(
            admin=admin,
            target_collection="notices",
            target_id=notice_id,
            action="request_reprocess",
            previous_status=prev_status,
            new_status=WorkflowStatus.DISCOVERED.value,
            notes=notes or "Reprocessing requested by administrator",
        )

    def create_manual_vacancy(
        self,
        *,
        id_token: str,
        payload: ManualVacancyInput,
        publish_immediately: bool = True,
    ) -> str:
        admin = self._require_admin(id_token)
        now = utc_now_iso()
        vacancy_id = f"manual_{uuid.uuid4().hex[:12]}"
        workflow = (
            WorkflowStatus.PUBLISHED.value
            if publish_immediately
            else WorkflowStatus.PENDING_REVIEW.value
        )
        verification = (
            FirestoreVerificationStatus.APPROVED.value
            if publish_immediately
            else FirestoreVerificationStatus.PENDING.value
        )

        doc = {
            "titleNepali": payload.title_nepali,
            "titleEnglish": payload.title_english,
            "positionType": payload.position_type,
            "governmentLevel": payload.government_level,
            "province": payload.province,
            "district": payload.district,
            "municipality": payload.municipality,
            "organization": payload.organization,
            "advertisementNumber": payload.advertisement_number,
            "service": payload.service,
            "group": payload.group,
            "totalVacancies": payload.total_vacancies,
            "publishedDateBS": payload.published_date_bs,
            "publishedDateAD": payload.published_date_ad,
            "applicationDeadlineBS": payload.application_deadline_bs,
            "applicationDeadlineAD": payload.application_deadline_ad,
            "doubleFeeDeadlineBS": payload.double_fee_deadline_bs,
            "doubleFeeDeadlineAD": payload.double_fee_deadline_ad,
            "originalSourceUrl": payload.original_source_url,
            "pdfUrl": payload.pdf_url,
            "extractedDetails": {"notes": payload.notes},
            "verificationStatus": verification,
            "workflowStatus": workflow,
            "publishedAt": now if publish_immediately else None,
            "sourceId": "manual_admin_entry",
            "createdAt": now,
            "updatedAt": now,
        }
        self._db.collection("vacancies").document(vacancy_id).set(doc)
        self._log_review(
            admin=admin,
            target_collection="vacancies",
            target_id=vacancy_id,
            action="manual_create",
            previous_status="NONE",
            new_status=workflow,
            notes=payload.notes or "Manual vacancy entry",
        )
        return vacancy_id

    def create_manual_notice(
        self,
        *,
        id_token: str,
        payload: ManualNoticeInput,
    ) -> str:
        admin = self._require_admin(id_token)
        now = utc_now_iso()
        notice_id = f"manual_notice_{uuid.uuid4().hex[:12]}"
        doc = {
            "noticeId": notice_id,
            "sourceId": "manual_admin_upload",
            "title": payload.title,
            "noticeType": payload.notice_type,
            "classification": "NEW_VACANCY"
            if payload.notice_type == "advertisement"
            else "OTHER_NOTICE",
            "governmentLevel": payload.government_level,
            "employingGovernmentLevel": payload.government_level,
            "province": payload.province,
            "organization": payload.organization,
            "advertisementNumber": payload.advertisement_number,
            "publishedDateBS": payload.published_date_bs,
            "publishedDateAD": payload.published_date_ad,
            "sourceUrl": payload.source_url,
            "pdfUrl": payload.pdf_url,
            "documentHash": f"manual_{uuid.uuid4().hex}",
            "detectedKeywords": [],
            "extractedText": payload.extracted_text,
            "processingStatus": WorkflowStatus.PENDING_REVIEW.value,
            "verificationStatus": FirestoreVerificationStatus.PENDING.value,
            "createdAt": now,
            "updatedAt": now,
        }
        self._db.collection("notices").document(notice_id).set(doc)
        self._log_review(
            admin=admin,
            target_collection="notices",
            target_id=notice_id,
            action="manual_create",
            previous_status="NONE",
            new_status=WorkflowStatus.PENDING_REVIEW.value,
            notes="Manual official notice link/upload",
        )
        return notice_id

    def upsert_source(
        self,
        *,
        id_token: str,
        source_id: str,
        payload: SourceUpsertInput,
    ) -> None:
        admin = self._require_admin(id_token)
        self._db.collection("sources").document(source_id).set(
            {
                "sourceName": payload.source_name,
                "sourceUrl": payload.source_url,
                "noticePageUrl": payload.notice_page_url,
                "governmentLevel": payload.government_level,
                "province": payload.province,
                "crawlerType": payload.crawler_type,
                "monitoringInterval": payload.monitoring_interval,
                "enabled": payload.enabled,
            },
            merge=True,
        )
        self._log_review(
            admin=admin,
            target_collection="sources",
            target_id=source_id,
            action="source_update",
            previous_status="CONFIGURED",
            new_status="ENABLED" if payload.enabled else "DISABLED",
            notes=f"Updated source {payload.source_name}",
        )

    def trigger_manual_source_check(
        self,
        *,
        id_token: str,
        source_id: str,
        runner: Callable[[str], Any] | None = None,
    ) -> str:
        """Securely trigger a manual source check after verifying admin token."""
        admin = self._require_admin(id_token)
        now = utc_now_iso()
        req_id = f"chk_{source_id}_{uuid.uuid4().hex[:8]}"

        self._db.collection("source_check_requests").document(req_id).set(
            {
                "requestId": req_id,
                "sourceId": source_id,
                "requestedByUid": admin.uid,
                "requestedByEmail": admin.email,
                "status": "completed" if runner else "queued",
                "requestedAt": now,
            }
        )
        self._db.collection("sources").document(source_id).set(
            {
                "checkRequestedAt": now,
                "checkRequestedBy": admin.email,
            },
            merge=True,
        )
        if runner is not None:
            runner(source_id)

        self._log_review(
            admin=admin,
            target_collection="sources",
            target_id=source_id,
            action="trigger_check",
            previous_status="IDLE",
            new_status="CHECK_TRIGGERED",
            notes=f"Manual source check triggered ({req_id})",
        )
        return req_id
