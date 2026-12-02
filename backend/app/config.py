"""Environment-driven settings for the Python monitoring engine."""

from __future__ import annotations

import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    """Runtime settings loaded from environment variables (never hardcoded secrets)."""

    app_env: str
    log_level: str
    request_timeout_seconds: int
    user_agent: str
    ocr_languages: str
    tesseract_cmd: str | None
    dry_run: bool
    firebase_project_id: str | None
    firebase_service_account_path: str | None
    firebase_service_account_json: str | None
    telegram_bot_token: str | None
    telegram_channel_id: str | None

    @classmethod
    def from_env(cls) -> Settings:
        """Construct Settings from os.environ with safe defaults."""
        dry_run_raw = os.getenv("DRY_RUN", "true").strip().lower()
        timeout_raw = os.getenv("REQUEST_TIMEOUT_SECONDS", "30").strip()

        return cls(
            app_env=os.getenv("APP_ENV", "development").strip(),
            log_level=os.getenv("LOG_LEVEL", "INFO").strip().upper(),
            request_timeout_seconds=int(timeout_raw) if timeout_raw.isdigit() else 30,
            user_agent=os.getenv(
                "USER_AGENT",
                "NepalLoksewaVacancyAlertBot/0.1 (+https://github.com)",
            ).strip(),
            ocr_languages=os.getenv("OCR_LANGUAGES", "nep+eng").strip(),
            tesseract_cmd=os.getenv("TESSERACT_CMD") or None,
            dry_run=dry_run_raw in {"1", "true", "yes", "on"},
            firebase_project_id=os.getenv("FIREBASE_PROJECT_ID") or None,
            firebase_service_account_path=os.getenv("FIREBASE_SERVICE_ACCOUNT_PATH") or None,
            firebase_service_account_json=os.getenv("FIREBASE_SERVICE_ACCOUNT_JSON") or None,
            telegram_bot_token=os.getenv("TELEGRAM_BOT_TOKEN") or None,
            telegram_channel_id=os.getenv("TELEGRAM_CHANNEL_ID") or None,
        )

    def has_firebase_credentials(self) -> bool:
        """Return True if either a service account path or JSON payload is configured."""
        return bool(self.firebase_service_account_path or self.firebase_service_account_json)

    def has_telegram_credentials(self) -> bool:
        """Return True if both Telegram bot token and target channel/chat ID are set."""
        return bool(self.telegram_bot_token and self.telegram_channel_id)
