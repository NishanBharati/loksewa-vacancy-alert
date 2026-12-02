"""Module 6 tests: Server-side Admin verification, moderation workflow, manual entry & security."""

from __future__ import annotations

from typing import Any

import pytest

from app.admin_service import (
    AdminAuthorizationError,
    AdminVerificationService,
    ManualNoticeInput,
    ManualVacancyInput,
    SourceUpsertInput,
)
from app.models.firestore import WorkflowStatus


class _FakeAuthVerifier:
    def __init__(self) -> None:
        self.tokens: dict[str, dict[str, Any]] = {
            "admin-token": {"uid": "admin-1", "email": "admin@psc.test", "admin": True, "role": "admin"},
            "user-token": {"uid": "user-1", "email": "user@psc.test", "admin": False, "role": "user"},
            "spoofed-token": {"uid": "user-2", "email": "hacker@psc.test"},
        }

    def verify_id_token(self, token: str, check_revoked: bool = True) -> dict[str, Any]:
        if token not in self.tokens:
            raise ValueError("Invalid token")
        return self.tokens[token]


class _FakeSnapshot:
    def __init__(self, doc_id: str, data: dict[str, Any] | None) -> None:
        self.id = doc_id
        self._data = data

    @property
    def exists(self) -> bool:
        return self._data is not None

    def to_dict(self) -> dict[str, Any] | None:
        return dict(self._data) if self._data is not None else None


class _FakeDocRef:
    def __init__(self, store: dict[str, dict[str, Any]], doc_id: str) -> None:
        self._store = store
        self._id = doc_id

    def get(self) -> _FakeSnapshot:
        return _FakeSnapshot(self._id, self._store.get(self._id))

    def set(self, data: dict[str, Any], merge: bool = False) -> None:
        if merge and self._id in self._store:
            merged = dict(self._store[self._id])
            merged.update(data)
            self._store[self._id] = merged
        else:
            self._store[self._id] = dict(data)

    def update(self, data: dict[str, Any]) -> None:
        if self._id not in self._store:
            raise KeyError(self._id)
        self._store[self._id].update(data)


class _FakeCollection:
    def __init__(self, store: dict[str, dict[str, Any]]) -> None:
        self._store = store

    def document(self, doc_id: str) -> _FakeDocRef:
        return _FakeDocRef(self._store, doc_id)


class _FakeDb:
    def __init__(self) -> None:
        self.collections: dict[str, dict[str, dict[str, Any]]] = {
            "notices": {
                "notice-1": {
                    "noticeId": "notice-1",
                    "sourceId": "federal_psc",
                    "title": "Computer Operator Vacancy",
                    "organization": "Public Service Commission",
                    "governmentLevel": "federal",
                    "sourceUrl": "https://psc.gov.np/file/1",
                    "pdfUrl": "https://psc.gov.np/site_uploads/files/1.pdf",
                    "documentHash": "abc123",
                    "extractedText": "Computer Operator Level 5",
                    "extractedFields": {
                        "position_name_en": "Computer Operator",
                        "target_positions": ["computer_operator"],
                        "advertisement_number": "16701/083-84",
                        "employing_government_level": "federal",
                        "recruiting_organization": "Public Service Commission",
                        "total_advertised_seats": 10,
                        "publication_date": {"bs": "2083-07-25", "ad": "2026-11-11"},
                        "application_deadline": {"bs": "2083-08-16", "ad": "2026-12-02"},
                    },
                    "processingStatus": WorkflowStatus.PENDING_REVIEW.value,
                    "verificationStatus": "pending",
                }
            },
            "vacancies": {},
            "sources": {},
            "admins": {},
            "admin_reviews": {},
            "source_check_requests": {},
        }

    def collection(self, name: str) -> _FakeCollection:
        if name not in self.collections:
            self.collections[name] = {}
        return _FakeCollection(self.collections[name])


def test_unauthorized_admin_access_is_blocked_server_side() -> None:
    db = _FakeDb()
    # Even if a normal user tampered with their own users doc, server token verification rejects them
    db.collections["users"] = {"user-1": {"uid": "user-1", "role": "admin"}}
    service = AdminVerificationService(auth_client=_FakeAuthVerifier(), db_client=db)

    with pytest.raises(AdminAuthorizationError):
        service.approve_notice(id_token="user-token", notice_id="notice-1")

    with pytest.raises(AdminAuthorizationError):
        service.reject_notice(id_token="spoofed-token", notice_id="notice-1")

    with pytest.raises(AdminAuthorizationError):
        service.trigger_manual_source_check(id_token="user-token", source_id="federal_psc")

    assert db.collections["vacancies"] == {}
    assert db.collections["admin_reviews"] == {}


def test_admin_approval_edit_reclassify_duplicate_reprocess_and_rejection() -> None:
    db = _FakeDb()
    service = AdminVerificationService(auth_client=_FakeAuthVerifier(), db_client=db)

    # 1. Edit extracted fields
    service.edit_notice_fields(
        id_token="admin-token",
        notice_id="notice-1",
        updates={"advertisementNumber": "16702/083-84"},
        notes="Corrected ad number",
    )
    assert db.collections["notices"]["notice-1"]["advertisementNumber"] == "16702/083-84"

    # 2. Reclassify notice
    service.reclassify_notice(
        id_token="admin-token",
        notice_id="notice-1",
        classification="NEW_VACANCY",
    )
    assert db.collections["notices"]["notice-1"]["classification"] == "NEW_VACANCY"

    # 3. Approve -> creates published vacancy + logs audit
    vac_id = service.approve_notice(
        id_token="admin-token",
        notice_id="notice-1",
        notes="Verified PDF",
    )
    assert vac_id in db.collections["vacancies"]
    vac = db.collections["vacancies"][vac_id]
    assert vac["verificationStatus"] == "approved"
    assert vac["workflowStatus"] == WorkflowStatus.PUBLISHED.value
    assert vac["publishedAt"] is not None
    assert db.collections["notices"]["notice-1"]["processingStatus"] == "PUBLISHED"

    # 4. Reject -> unpublishes linked vacancy
    service.reject_notice(
        id_token="admin-token",
        notice_id="notice-1",
        notes="Superseded",
    )
    assert db.collections["notices"]["notice-1"]["processingStatus"] == "REJECTED"
    assert db.collections["vacancies"][vac_id]["publishedAt"] is None
    assert db.collections["vacancies"][vac_id]["verificationStatus"] == "rejected"

    # 5. Request reprocessing
    service.request_reprocessing(id_token="admin-token", notice_id="notice-1")
    assert db.collections["notices"]["notice-1"]["processingStatus"] == "DISCOVERED"
    assert db.collections["notices"]["notice-1"]["reprocessRequested"] is True

    # 6. Mark duplicate
    service.mark_notice_duplicate(
        id_token="admin-token",
        notice_id="notice-1",
        duplicate_of="notice-0",
    )
    assert db.collections["notices"]["notice-1"]["duplicateOf"] == "notice-0"
    assert db.collections["notices"]["notice-1"]["verificationStatus"] == "rejected"
    assert len(db.collections["admin_reviews"]) == 6


def test_manual_vacancy_notice_and_source_management_workflow() -> None:
    db = _FakeDb()
    service = AdminVerificationService(auth_client=_FakeAuthVerifier(), db_client=db)

    vac_id = service.create_manual_vacancy(
        id_token="admin-token",
        payload=ManualVacancyInput(
            title_nepali="कम्प्युटर अपरेटर",
            title_english="Computer Operator",
            position_type="computer_operator",
            government_level="local",
            province="Bagmati Province",
            organization="Lalitpur Metropolitan City",
            advertisement_number="05/083-84",
            total_vacancies=3,
            published_date_bs="2083-08-16",
            published_date_ad="2026-12-02",
            application_deadline_bs="2083-09-07",
            application_deadline_ad="2026-12-23",
            original_source_url="https://lalitpurmun.gov.np/notice/1",
            pdf_url="https://lalitpurmun.gov.np/notice/1.pdf",
        ),
        publish_immediately=True,
    )
    assert db.collections["vacancies"][vac_id]["governmentLevel"] == "local"
    assert db.collections["vacancies"][vac_id]["workflowStatus"] == "PUBLISHED"

    notice_id = service.create_manual_notice(
        id_token="admin-token",
        payload=ManualNoticeInput(
            title="Manual Official Notice",
            government_level="provincial",
            province="Gandaki Province",
            organization="Gandaki PPSC",
            source_url="https://ppsc.gandaki.gov.np/list/1",
            pdf_url="https://ppsc.gandaki.gov.np/images/1.pdf",
        ),
    )
    assert db.collections["notices"][notice_id]["processingStatus"] == "PENDING_REVIEW"

    service.upsert_source(
        id_token="admin-token",
        source_id="federal_psc",
        payload=SourceUpsertInput(
            source_name="Federal PSC",
            source_url="https://psc.gov.np/",
            notice_page_url="https://psc.gov.np/front/notices",
            government_level="federal",
            enabled=True,
        ),
    )
    assert db.collections["sources"]["federal_psc"]["enabled"] is True

    ran_sources: list[str] = []
    req_id = service.trigger_manual_source_check(
        id_token="admin-token",
        source_id="federal_psc",
        runner=ran_sources.append,
    )
    assert ran_sources == ["federal_psc"]
    assert db.collections["source_check_requests"][req_id]["status"] == "completed"
