"""Module 1 foundation tests for configuration and domain schema."""

from datetime import date

import pytest
from pydantic import ValidationError

from app.config import Settings
from app.models import (
    DualDate,
    GovernmentLevel,
    TargetPosition,
    VacancyRecord,
    VerificationStatus,
)


def test_settings_defaults_from_clean_env(monkeypatch: pytest.MonkeyPatch) -> None:
    for key in (
        "APP_ENV",
        "LOG_LEVEL",
        "REQUEST_TIMEOUT_SECONDS",
        "DRY_RUN",
        "FIREBASE_SERVICE_ACCOUNT_PATH",
        "FIREBASE_SERVICE_ACCOUNT_JSON",
        "TELEGRAM_BOT_TOKEN",
        "TELEGRAM_CHANNEL_ID",
    ):
        monkeypatch.delenv(key, raising=False)

    settings = Settings.from_env()
    assert settings.app_env == "development"
    assert settings.dry_run is True
    assert settings.request_timeout_seconds == 30
    assert settings.has_firebase_credentials() is False
    assert settings.has_telegram_credentials() is False


def test_vacancy_record_schema_validation() -> None:
    """Validate schema constraints using synthetic placeholder values (not real notices)."""
    record = VacancyRecord(
        title_np="कम्प्युटर अपरेटर पदपूर्ति सूचना (Schema Test)",
        title_en="Computer Operator Vacancy Notice (Schema Test)",
        published_date=DualDate(bs="2083-08-16", ad=date(2026, 12, 2)),
        government_level=GovernmentLevel.FEDERAL,
        province=None,
        district=None,
        municipality=None,
        organization_np="लोक सेवा आयोग (परीक्षण)",
        organization_en="Public Service Commission (Test Placeholder)",
        advertisement_number="000/083-84",
        position="Computer Operator",
        target_position=TargetPosition.COMPUTER_OPERATOR,
        service_group="Miscellaneous",
        number_of_positions=1,
        application_deadline=DualDate(bs="2083-09-07", ad=date(2026, 12, 23)),
        double_fee_deadline=DualDate(bs="2083-09-14", ad=date(2026, 12, 30)),
        original_notice_url="https://psc.gov.np/example-notice",
        original_pdf_url="https://psc.gov.np/example-notice.pdf",
        verification_status=VerificationStatus.PENDING_REVIEW,
        source_id="federal_psc",
        content_hash="0123456789abcdef",
    )

    assert record.verification_status == VerificationStatus.PENDING_REVIEW
    assert record.government_level == GovernmentLevel.FEDERAL


def test_vacancy_record_rejects_invalid_bs_date() -> None:
    with pytest.raises(ValidationError):
        DualDate(bs="2083/08/16", ad=date(2026, 12, 2))
