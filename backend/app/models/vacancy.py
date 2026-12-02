"""Typed vacancy data models matching the Firestore schema."""

from __future__ import annotations

from datetime import date
from enum import Enum

from pydantic import BaseModel, Field, HttpUrl


class GovernmentLevel(str, Enum):
    FEDERAL = "federal"
    PROVINCIAL = "provincial"
    LOCAL = "local"


class TargetPosition(str, Enum):
    COMPUTER_OPERATOR = "computer_operator"
    ASSISTANT_COMPUTER_OPERATOR = "assistant_computer_operator"


class VerificationStatus(str, Enum):
    PENDING_REVIEW = "pending_review"
    VERIFIED = "verified"
    REJECTED = "rejected"
    ARCHIVED = "archived"


class DualDate(BaseModel):
    """Represents a date in both Bikram Sambat (BS) and Gregorian (AD) calendars."""

    bs: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$", description="BS date YYYY-MM-DD")
    ad: date = Field(..., description="Gregorian AD date")


class VacancyRecord(BaseModel):
    """Canonical vacancy notice record persisted to Firestore."""

    title_np: str = Field(..., min_length=1)
    title_en: str = Field(..., min_length=1)
    published_date: DualDate
    government_level: GovernmentLevel
    province: str | None = None
    district: str | None = None
    municipality: str | None = None
    organization_np: str = Field(..., min_length=1)
    organization_en: str = Field(..., min_length=1)
    advertisement_number: str = Field(..., min_length=1)
    position: str = Field(..., min_length=1)
    target_position: TargetPosition
    service_group: str = Field(..., min_length=1)
    number_of_positions: int = Field(..., ge=1)
    application_deadline: DualDate
    double_fee_deadline: DualDate | None = None
    original_notice_url: HttpUrl
    original_pdf_url: HttpUrl
    verification_status: VerificationStatus = VerificationStatus.PENDING_REVIEW
    source_id: str = Field(..., min_length=1)
    content_hash: str = Field(..., min_length=16)
