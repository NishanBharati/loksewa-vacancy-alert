"""Environment-driven runtime settings for the crawler engine."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class CrawlerSettings:
    """Configuration for polite HTTP crawling, PDF downloads, and Firestore sync."""

    app_env: str
    log_level: str
    request_timeout_seconds: int
    request_delay_seconds: float
    max_retries: int
    retry_backoff_seconds: float
    user_agent: str
    respect_robots_txt: bool
    download_pdfs: bool
    pdf_cache_dir: Path
    max_pdf_bytes: int
    dry_run: bool
    firebase_project_id: str | None
    firebase_service_account_path: str | None
    firebase_service_account_json: str | None

    @classmethod
    def from_env(cls) -> CrawlerSettings:
        """Load crawler settings from environment variables with safe defaults."""
        repo_root = Path(__file__).resolve().parents[2]
        default_cache_dir = repo_root / "crawler" / ".cache" / "pdfs"

        timeout_raw = os.getenv("REQUEST_TIMEOUT_SECONDS", "25").strip()
        delay_raw = os.getenv("CRAWLER_REQUEST_DELAY_SECONDS", "1.5").strip()
        retries_raw = os.getenv("CRAWLER_MAX_RETRIES", "3").strip()
        backoff_raw = os.getenv("CRAWLER_RETRY_BACKOFF_SECONDS", "1.5").strip()
        max_pdf_mb_raw = os.getenv("CRAWLER_MAX_PDF_MB", "15").strip()

        def _bool(name: str, default: bool) -> bool:
            raw = os.getenv(name)
            if raw is None:
                return default
            return raw.strip().lower() in {"1", "true", "yes", "on"}

        return cls(
            app_env=os.getenv("APP_ENV", "development").strip(),
            log_level=os.getenv("LOG_LEVEL", "INFO").strip().upper(),
            request_timeout_seconds=int(timeout_raw) if timeout_raw.isdigit() else 25,
            request_delay_seconds=float(delay_raw),
            max_retries=int(retries_raw) if retries_raw.isdigit() else 3,
            retry_backoff_seconds=float(backoff_raw),
            user_agent=os.getenv(
                "USER_AGENT",
                "NepalLoksewaVacancyAlertBot/0.2 (+https://github.com/loksewa-vacancy-alert)",
            ).strip(),
            respect_robots_txt=_bool("CRAWLER_RESPECT_ROBOTS_TXT", True),
            download_pdfs=_bool("CRAWLER_DOWNLOAD_PDFS", True),
            pdf_cache_dir=Path(
                os.getenv("CRAWLER_PDF_CACHE_DIR", str(default_cache_dir))
            ),
            max_pdf_bytes=(int(max_pdf_mb_raw) if max_pdf_mb_raw.isdigit() else 15)
            * 1024
            * 1024,
            dry_run=_bool("DRY_RUN", True),
            firebase_project_id=os.getenv("FIREBASE_PROJECT_ID") or None,
            firebase_service_account_path=os.getenv("FIREBASE_SERVICE_ACCOUNT_PATH")
            or None,
            firebase_service_account_json=os.getenv("FIREBASE_SERVICE_ACCOUNT_JSON")
            or None,
        )

    def has_firebase_credentials(self) -> bool:
        return bool(
            self.firebase_service_account_path or self.firebase_service_account_json
        )
