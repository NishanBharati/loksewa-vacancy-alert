"""Typed Firestore repository covering all 8 Module 3 collections."""

from __future__ import annotations

from typing import Any

from app.models.firestore import (
    AdminReviewDocument,
    CrawlerLogDocument,
    FirestoreVerificationStatus,
    NoticeDocument,
    NotificationDocument,
    SourceDocument,
    SubscriptionDocument,
    UserDocument,
    VacancyDocument,
    utc_now_iso,
)


class FirestoreRepository:
    """Server-side Firestore persistence wrapper using Firebase Admin SDK."""

    def __init__(self, db_client: Any) -> None:
        self._db = db_client

    # ---- users ----
    def create_or_update_user(self, user: UserDocument) -> None:
        self._db.collection("users").document(user.uid).set(
            user.model_dump(), merge=True
        )

    def get_user(self, uid: str) -> UserDocument | None:
        snap = self._db.collection("users").document(uid).get()
        if not snap.exists:
            return None
        return UserDocument(**(snap.to_dict() or {}))

    # ---- vacancies ----
    def save_vacancy(self, vacancy_id: str, vacancy: VacancyDocument) -> None:
        self._db.collection("vacancies").document(vacancy_id).set(vacancy.model_dump())

    def moderate_vacancy(
        self,
        *,
        vacancy_id: str,
        approve: bool,
        reviewer_uid: str,
        reviewer_email: str,
        notes: str = "",
    ) -> None:
        now = utc_now_iso()
        doc_ref = self._db.collection("vacancies").document(vacancy_id)
        snap = doc_ref.get()
        if not snap.exists:
            raise ValueError(f"Vacancy {vacancy_id} does not exist.")

        previous_status = (snap.to_dict() or {}).get("verificationStatus", "pending")
        new_status = (
            FirestoreVerificationStatus.APPROVED.value
            if approve
            else FirestoreVerificationStatus.REJECTED.value
        )

        doc_ref.update(
            {
                "verificationStatus": new_status,
                "publishedAt": now if approve else None,
                "updatedAt": now,
            }
        )

        review_id = f"{vacancy_id}_{now.replace(':', '-')}"
        review = AdminReviewDocument(
            reviewId=review_id,
            targetCollection="vacancies",
            targetId=vacancy_id,
            action="approve" if approve else "reject",
            previousStatus=previous_status,
            newStatus=new_status,
            reviewerUid=reviewer_uid,
            reviewerEmail=reviewer_email,
            notes=notes,
            reviewedAt=now,
        )
        self._db.collection("admin_reviews").document(review_id).set(
            review.model_dump()
        )

    def list_published_vacancies(self) -> list[dict[str, Any]]:
        query_ref = (
            self._db.collection("vacancies")
            .where("verificationStatus", "==", FirestoreVerificationStatus.APPROVED.value)
        )
        results: list[dict[str, Any]] = []
        for snap in query_ref.stream():
            data = snap.to_dict() or {}
            if data.get("publishedAt") is not None:
                results.append({"id": snap.id, **data})
        return results

    # ---- notices ----
    def save_notice(self, notice_id: str, notice: NoticeDocument) -> None:
        self._db.collection("notices").document(notice_id).set(notice.model_dump())

    # ---- sources ----
    def upsert_source(self, source_id: str, source: SourceDocument) -> None:
        self._db.collection("sources").document(source_id).set(
            source.model_dump(), merge=True
        )

    # ---- subscriptions ----
    def save_subscription(self, sub: SubscriptionDocument) -> None:
        self._db.collection("subscriptions").document(sub.subscriptionId).set(
            sub.model_dump(), merge=True
        )

    # ---- notifications ----
    def record_notification(self, notification: NotificationDocument) -> None:
        self._db.collection("notifications").document(
            notification.notificationId
        ).set(notification.model_dump())

    # ---- crawler_logs ----
    def add_crawler_log(self, log_id: str, log_entry: CrawlerLogDocument) -> None:
        self._db.collection("crawler_logs").document(log_id).set(
            log_entry.model_dump()
        )

    # ---- admin_reviews ----
    def add_admin_review(self, review: AdminReviewDocument) -> None:
        self._db.collection("admin_reviews").document(review.reviewId).set(
            review.model_dump()
        )
