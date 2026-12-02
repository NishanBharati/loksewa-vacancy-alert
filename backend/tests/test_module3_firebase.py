"""Module 3 tests: Firestore schemas, Auth role assignment, Security Rules & Indexes."""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import pytest

from app.db.admin_roles import assign_user_role
from app.db.repositories import FirestoreRepository
from app.models.firestore import (
    AdminReviewDocument,
    CrawlerLogDocument,
    FirestoreVerificationStatus,
    NoticeDocument,
    NotificationDocument,
    SourceDocument,
    SubscriptionDocument,
    UserDocument,
    UserRole,
    VacancyDocument,
)

REPO_ROOT = Path(__file__).resolve().parents[2]


@dataclass
class _FakeAuthUser:
    uid: str
    email: str
    display_name: str
    custom_claims: dict[str, Any] | None = None


class _FakeAuthClient:
    def __init__(self) -> None:
        self.users: dict[str, _FakeAuthUser] = {
            "u-normal": _FakeAuthUser(
                uid="u-normal",
                email="user@example.com",
                display_name="Normal User",
            )
        }

    def get_user(self, uid: str) -> _FakeAuthUser:
        if uid not in self.users:
            raise KeyError(f"User {uid} not found")
        return self.users[uid]

    def set_custom_user_claims(self, uid: str, claims: dict[str, Any]) -> None:
        self.users[uid].custom_claims = dict(claims)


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
            raise KeyError(f"Document {self._id} not found")
        self._store[self._id].update(data)

    def delete(self) -> None:
        self._store.pop(self._id, None)


class _FakeQuery:
    def __init__(
        self,
        store: dict[str, dict[str, Any]],
        filters: list[tuple[str, str, Any]] | None = None,
    ) -> None:
        self._store = store
        self._filters = filters or []

    def where(self, field: str, op: str, value: Any) -> _FakeQuery:
        return _FakeQuery(self._store, [*self._filters, (field, op, value)])

    def stream(self) -> list[_FakeSnapshot]:
        results: list[_FakeSnapshot] = []
        for doc_id, data in self._store.items():
            matched = True
            for field, op, value in self._filters:
                if op == "==" and data.get(field) != value:
                    matched = False
                    break
            if matched:
                results.append(_FakeSnapshot(doc_id, data))
        return results


class _FakeCollectionRef:
    def __init__(self, store: dict[str, dict[str, Any]]) -> None:
        self._store = store

    def document(self, doc_id: str) -> _FakeDocRef:
        return _FakeDocRef(self._store, doc_id)

    def where(self, field: str, op: str, value: Any) -> _FakeQuery:
        return _FakeQuery(self._store, [(field, op, value)])


class _FakeFirestoreClient:
    def __init__(self) -> None:
        self.collections: dict[str, dict[str, dict[str, Any]]] = {}

    def collection(self, name: str) -> _FakeCollectionRef:
        if name not in self.collections:
            self.collections[name] = {}
        return _FakeCollectionRef(self.collections[name])


def test_all_eight_firestore_collection_models() -> None:
    user = UserDocument(
        uid="u-1",
        name="Sita Sharma",
        email="sita@example.com",
        preferredPositions=["computer_operator"],
        preferredGovernmentLevels=["federal", "provincial"],
        preferredProvinces=["Bagmati Province"],
        telegramChatId="@sita",
        telegramEnabled=True,
    )
    assert user.role == UserRole.USER

    vacancy = VacancyDocument(
        titleNepali="कम्प्युटर अपरेटर",
        titleEnglish="Computer Operator",
        positionType="computer_operator",
        governmentLevel="federal",
        organization="Public Service Commission",
        advertisementNumber="101/083-84",
        service="Miscellaneous",
        group="Computer",
        totalVacancies=5,
        publishedDateBS="2083-08-16",
        publishedDateAD="2026-12-02",
        applicationDeadlineBS="2083-09-07",
        applicationDeadlineAD="2026-12-23",
        originalSourceUrl="https://psc.gov.np/notice/101",
        pdfUrl="https://psc.gov.np/notice/101.pdf",
    )
    assert vacancy.verificationStatus == FirestoreVerificationStatus.PENDING

    notice = NoticeDocument(
        title="Exam Routine",
        noticeType="routine",
        governmentLevel="federal",
        organization="PSC",
        sourceUrl="https://psc.gov.np/routine",
        pdfUrl="https://psc.gov.np/routine.pdf",
        documentHash="abcdef0123456789",
        detectedKeywords=["computer operator"],
        extractedText="Written exam schedule",
    )
    assert notice.processingStatus == "discovered"

    source = SourceDocument(
        sourceName="Federal PSC",
        sourceUrl="https://psc.gov.np",
        governmentLevel="federal",
        crawlerType="html_pdf",
        noticePageUrl="https://psc.gov.np/category/notice-all.html",
    )
    assert source.enabled is True

    sub = SubscriptionDocument(
        subscriptionId="u-1",
        userId="u-1",
        email="sita@example.com",
        preferredPositions=["computer_operator"],
    )
    assert sub.isActive is True

    notif = NotificationDocument(
        notificationId="notif-1",
        userId="u-1",
        vacancyId="vac-1",
        channel="telegram",
        notificationType="new_vacancy",
        deliveryStatus="delivered",
    )
    assert notif.channel == "telegram"

    crawl_log = CrawlerLogDocument(
        sourceId="federal_psc",
        status="success",
        noticesFound=10,
        noticesProcessed=2,
    )
    assert crawl_log.noticesProcessed == 2

    review = AdminReviewDocument(
        reviewId="rev-1",
        targetCollection="vacancies",
        targetId="vac-1",
        action="approve",
        previousStatus="pending",
        newStatus="approved",
        reviewerUid="admin-1",
        reviewerEmail="admin@example.com",
    )
    assert review.action == "approve"


def test_server_side_admin_role_assignment_and_revocation() -> None:
    auth_client = _FakeAuthClient()
    db_client = _FakeFirestoreClient()

    granted = assign_user_role(
        uid="u-normal",
        role="admin",
        auth_client=auth_client,
        db_client=db_client,
    )
    assert granted["role"] == "admin"
    assert granted["admin_claim"] is True
    assert auth_client.users["u-normal"].custom_claims == {
        "admin": True,
        "role": "admin",
    }
    assert db_client.collections["users"]["u-normal"]["role"] == "admin"
    assert "u-normal" in db_client.collections["admins"]
    assert len(db_client.collections["admin_reviews"]) == 1

    revoked = assign_user_role(
        uid="u-normal",
        role="user",
        auth_client=auth_client,
        db_client=db_client,
    )
    assert revoked["role"] == "user"
    assert revoked["admin_claim"] is False
    assert auth_client.users["u-normal"].custom_claims == {
        "admin": False,
        "role": "user",
    }
    assert db_client.collections["users"]["u-normal"]["role"] == "user"
    assert "u-normal" not in db_client.collections["admins"]
    assert len(db_client.collections["admin_reviews"]) == 2

    with pytest.raises(ValueError):
        assign_user_role(
            uid="u-normal",
            role="superadmin",
            auth_client=auth_client,
            db_client=db_client,
        )


def test_firestore_repository_reads_writes_and_moderation() -> None:
    db_client = _FakeFirestoreClient()
    repo = FirestoreRepository(db_client)

    pending_vac = VacancyDocument(
        titleNepali="सहायक कम्प्युटर अपरेटर",
        titleEnglish="Assistant Computer Operator",
        positionType="assistant_computer_operator",
        governmentLevel="provincial",
        province="Bagmati Province",
        organization="Bagmati PPSC",
        advertisementNumber="22/083-84",
        service="Miscellaneous",
        group="Computer",
        totalVacancies=3,
        publishedDateBS="2083-08-16",
        publishedDateAD="2026-12-02",
        applicationDeadlineBS="2083-09-07",
        applicationDeadlineAD="2026-12-23",
        originalSourceUrl="https://ppsc.bagamati.gov.np/1",
        pdfUrl="https://ppsc.bagamati.gov.np/1.pdf",
    )
    repo.save_vacancy("vac-bagmati-1", pending_vac)

    # Pending vacancies must NOT appear in published list
    assert repo.list_published_vacancies() == []

    # Approve vacancy via repository moderation
    repo.moderate_vacancy(
        vacancy_id="vac-bagmati-1",
        approve=True,
        reviewer_uid="admin-1",
        reviewer_email="admin@example.com",
        notes="Verified PDF",
    )

    published = repo.list_published_vacancies()
    assert len(published) == 1
    assert published[0]["id"] == "vac-bagmati-1"
    assert published[0]["verificationStatus"] == "approved"
    assert published[0]["publishedAt"] is not None
    assert len(db_client.collections["admin_reviews"]) == 1

    # Rejecting clears publishedAt and hides from public list
    repo.moderate_vacancy(
        vacancy_id="vac-bagmati-1",
        approve=False,
        reviewer_uid="admin-1",
        reviewer_email="admin@example.com",
        notes="Superseded notice",
    )
    assert repo.list_published_vacancies() == []
    assert len(db_client.collections["admin_reviews"]) == 2


def test_firestore_security_rules_and_indexes_cover_all_requirements() -> None:
    rules_text = (REPO_ROOT / "firebase" / "firestore.rules").read_text(encoding="utf-8")

    for collection_match in (
        "match /users/{uid}",
        "match /vacancies/{vacancyId}",
        "match /notices/{noticeId}",
        "match /sources/{sourceId}",
        "match /subscriptions/{subscriptionId}",
        "match /notifications/{notificationId}",
        "match /crawler_logs/{logId}",
        "match /admin_reviews/{reviewId}",
        "match /admins/{uid}",
    ):
        assert collection_match in rules_text

    # Role escalation prevention & public vacancy constraint
    assert "request.resource.data.role == 'user'" in rules_text
    assert "request.resource.data.role == resource.data.role" in rules_text
    assert "resource.data.verificationStatus == 'approved'" in rules_text
    assert "resource.data.publishedAt != null" in rules_text
    assert "allow read: if isOwner(uid) || isAdmin();" in rules_text

    indexes = json.loads(
        (REPO_ROOT / "firebase" / "firestore.indexes.json").read_text(encoding="utf-8")
    )
    vacancy_fields = {
        field["fieldPath"]
        for idx in indexes["indexes"]
        if idx["collectionGroup"] == "vacancies"
        for field in idx["fields"]
    }
    assert {
        "verificationStatus",
        "governmentLevel",
        "positionType",
        "province",
        "publishedDateAD",
        "publishedAt",
        "applicationDeadlineAD",
    }.issubset(vacancy_fields)
