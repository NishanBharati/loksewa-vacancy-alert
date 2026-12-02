"""Canonical Pydantic models for all Module 3 Firestore collections."""

from __future__ import annotations

from datetime import UTC, datetime
from enum import Enum
from typing import Any

from pydantic import BaseModel, Field


def utc_now_iso() -> str:
    """Return an ISO-8601 UTC timestamp string."""
    return datetime.now(UTC).isoformat()


class UserRole(str, Enum):
    USER = "user"
    ADMIN = "admin"


class FirestoreVerificationStatus(str, Enum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"
    ARCHIVED = "archived"


class WorkflowStatus(str, Enum):
    DISCOVERED = "DISCOVERED"
    DOWNLOADED = "DOWNLOADED"
    EXTRACTED = "EXTRACTED"
    CLASSIFIED = "CLASSIFIED"
    PENDING_REVIEW = "PENDING_REVIEW"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"
    PUBLISHED = "PUBLISHED"


class UserDocument(BaseModel):
    """Firestore `users/{uid}` document schema."""

    uid: str = Field(..., min_length=1)
    name: str = Field(..., min_length=1)
    email: str = Field(..., min_length=3)
    role: UserRole = UserRole.USER
    preferredPositions: list[str] = Field(default_factory=list)
    preferredGovernmentLevels: list[str] = Field(default_factory=list)
    preferredProvinces: list[str] = Field(default_factory=list)
    preferredNoticeTypes: list[str] = Field(default_factory=list)
    telegramChatId: str = ""
    telegramEnabled: bool = False
    emailEnabled: bool = False
    emailConsent: bool = False
    emailVerified: bool = False
    createdAt: str = Field(default_factory=utc_now_iso)
    updatedAt: str = Field(default_factory=utc_now_iso)


class VacancyDocument(BaseModel):
    """Firestore `vacancies/{vacancyId}` document schema."""

    titleNepali: str = Field(..., min_length=1)
    titleEnglish: str = Field(..., min_length=1)
    positionType: str = Field(..., min_length=1)
    governmentLevel: str = Field(..., min_length=1)
    province: str | None = None
    district: str | None = None
    municipality: str | None = None
    organization: str = Field(..., min_length=1)
    advertisementNumber: str = Field(..., min_length=1)
    service: str = Field(..., min_length=1)
    group: str = Field(..., min_length=1)
    totalVacancies: int = Field(..., ge=1)
    publishedDateBS: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    publishedDateAD: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    applicationDeadlineBS: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    applicationDeadlineAD: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    doubleFeeDeadlineBS: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    doubleFeeDeadlineAD: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    originalSourceUrl: str = Field(..., min_length=1)
    pdfUrl: str = Field(..., min_length=1)
    extractedDetails: dict[str, Any] = Field(default_factory=dict)
    verificationStatus: FirestoreVerificationStatus = FirestoreVerificationStatus.PENDING
    publishedAt: str | None = None
    createdAt: str = Field(default_factory=utc_now_iso)
    updatedAt: str = Field(default_factory=utc_now_iso)


class NoticeDocument(BaseModel):
    """Firestore `notices/{noticeId}` document schema."""

    title: str = Field(..., min_length=1)
    noticeType: str = Field(..., min_length=1)
    governmentLevel: str = Field(..., min_length=1)
    province: str | None = None
    organization: str = Field(..., min_length=1)
    sourceUrl: str = Field(..., min_length=1)
    pdfUrl: str = Field(..., min_length=1)
    documentHash: str = Field(..., min_length=16)
    detectedKeywords: list[str] = Field(default_factory=list)
    extractedText: str = ""
    processingStatus: str = "discovered"
    verificationStatus: FirestoreVerificationStatus = FirestoreVerificationStatus.PENDING
    createdAt: str = Field(default_factory=utc_now_iso)


class SourceDocument(BaseModel):
    """Firestore `sources/{sourceId}` document schema."""

    sourceName: str = Field(..., min_length=1)
    sourceUrl: str = Field(..., min_length=1)
    governmentLevel: str = Field(..., min_length=1)
    province: str | None = None
    enabled: bool = True
    monitoringInterval: int = Field(default=180, ge=15)
    lastCheckedAt: str | None = None
    lastSuccessfulAt: str | None = None
    lastError: str | None = None
    crawlerType: str = Field(..., min_length=1)
    noticePageUrl: str = Field(..., min_length=1)


class SubscriptionDocument(BaseModel):
    """Firestore `subscriptions/{subscriptionId}` document schema."""

    subscriptionId: str = Field(..., min_length=1)
    userId: str = Field(..., min_length=1)
    email: str = Field(..., min_length=3)
    preferredPositions: list[str] = Field(default_factory=list)
    preferredGovernmentLevels: list[str] = Field(default_factory=list)
    preferredProvinces: list[str] = Field(default_factory=list)
    preferredNoticeTypes: list[str] = Field(default_factory=list)
    telegramChatId: str = ""
    telegramEnabled: bool = False
    emailDigestEnabled: bool = False
    emailEnabled: bool = False
    emailConsent: bool = False
    emailVerified: bool = False
    deadlineReminderDays: int = Field(default=7, ge=1, le=30)
    isActive: bool = True
    createdAt: str = Field(default_factory=utc_now_iso)
    updatedAt: str = Field(default_factory=utc_now_iso)


class NotificationDocument(BaseModel):
    """Firestore `notifications/{notificationId}` document schema."""

    notificationId: str = Field(..., min_length=1)
    userId: str | None = None
    subscriberId: str | None = None
    vacancyId: str = Field(..., min_length=1)
    channel: str = Field(..., min_length=1)
    notificationType: str = Field(..., min_length=1)
    deliveryStatus: str = Field(..., min_length=1)
    sentAt: str = Field(default_factory=utc_now_iso)


class CrawlerLogDocument(BaseModel):
    """Firestore `crawler_logs/{logId}` document schema."""

    sourceId: str = Field(..., min_length=1)
    executionTime: str = Field(default_factory=utc_now_iso)
    status: str = Field(..., min_length=1)
    noticesFound: int = Field(default=0, ge=0)
    noticesProcessed: int = Field(default=0, ge=0)
    errorMessage: str | None = None


class AdminReviewDocument(BaseModel):
    """Firestore `admin_reviews/{reviewId}` document schema."""

    reviewId: str = Field(..., min_length=1)
    targetCollection: str = Field(..., min_length=1)
    targetId: str = Field(..., min_length=1)
    action: str = Field(..., min_length=1)
    previousStatus: str = Field(..., min_length=1)
    newStatus: str = Field(..., min_length=1)
    reviewerUid: str = Field(..., min_length=1)
    reviewerEmail: str = Field(..., min_length=3)
    notes: str = ""
    reviewedAt: str = Field(default_factory=utc_now_iso)
