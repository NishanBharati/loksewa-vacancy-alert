"""Firestore and in-memory persistence for notices, sources, and crawler_logs."""

from __future__ import annotations

import hashlib
import json
import sys
from abc import ABC, abstractmethod
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from crawler.config.settings import CrawlerSettings
from crawler.config.sources import SourceConfig

REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_ROOT = REPO_ROOT / "backend"
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))


def utc_now_iso() -> str:
    return datetime.now(UTC).isoformat()


def build_notice_doc_id(source_id: str, pdf_url: str, source_url: str) -> str:
    """Deterministic Firestore document ID for a source notice entry."""
    key = f"{source_id}|{pdf_url or source_url}"
    digest = hashlib.sha256(key.encode("utf-8")).hexdigest()[:24]
    return f"{source_id}_{digest}"


class NoticeStore(ABC):
    """Persistence contract for crawler notices, source health, and crawl logs."""

    @abstractmethod
    def get_existing_notice(self, notice_id: str) -> dict[str, Any] | None: ...

    @abstractmethod
    def upsert_notice(self, notice_id: str, data: dict[str, Any]) -> None: ...

    @abstractmethod
    def record_source_success(
        self,
        source: SourceConfig,
        *,
        checked_at: str,
    ) -> None: ...

    @abstractmethod
    def record_source_failure(
        self,
        source: SourceConfig,
        *,
        checked_at: str,
        error_message: str,
    ) -> None: ...

    @abstractmethod
    def write_crawler_log(self, log_id: str, data: dict[str, Any]) -> None: ...


class InMemoryNoticeStore(NoticeStore):
    """In-memory store used for dry-runs and automated unit tests."""

    def __init__(self) -> None:
        self.notices: dict[str, dict[str, Any]] = {}
        self.sources: dict[str, dict[str, Any]] = {}
        self.crawler_logs: dict[str, dict[str, Any]] = {}

    def get_existing_notice(self, notice_id: str) -> dict[str, Any] | None:
        doc = self.notices.get(notice_id)
        return dict(doc) if doc is not None else None

    def upsert_notice(self, notice_id: str, data: dict[str, Any]) -> None:
        self.notices[notice_id] = dict(data)

    def record_source_success(self, source: SourceConfig, *, checked_at: str) -> None:
        existing = self.sources.get(source.source_id, {})
        self.sources[source.source_id] = {
            **existing,
            "sourceName": source.source_name,
            "sourceUrl": source.source_url,
            "governmentLevel": source.government_level,
            "province": source.province,
            "enabled": source.enabled,
            "monitoringInterval": source.monitoring_interval,
            "lastCheckedAt": checked_at,
            "lastSuccessfulAt": checked_at,
            "lastError": None,
            "crawlerType": source.crawler_type,
            "noticePageUrl": source.primary_notice_page_url,
        }

    def record_source_failure(
        self,
        source: SourceConfig,
        *,
        checked_at: str,
        error_message: str,
    ) -> None:
        existing = self.sources.get(source.source_id, {})
        # Preserve previous lastSuccessfulAt on failure!
        self.sources[source.source_id] = {
            **existing,
            "sourceName": source.source_name,
            "sourceUrl": source.source_url,
            "governmentLevel": source.government_level,
            "province": source.province,
            "enabled": source.enabled,
            "monitoringInterval": source.monitoring_interval,
            "lastCheckedAt": checked_at,
            "lastSuccessfulAt": existing.get("lastSuccessfulAt"),
            "lastError": error_message,
            "crawlerType": source.crawler_type,
            "noticePageUrl": source.primary_notice_page_url,
        }

    def write_crawler_log(self, log_id: str, data: dict[str, Any]) -> None:
        self.crawler_logs[log_id] = dict(data)


class FirestoreNoticeStore(NoticeStore):
    """Firebase Admin SDK store writing to Cloud Firestore (`notices`, `sources`, `crawler_logs`)."""

    def __init__(self, db_client: Any) -> None:
        self._db = db_client

    @classmethod
    def from_settings(cls, settings: CrawlerSettings) -> FirestoreNoticeStore:
        import firebase_admin
        from firebase_admin import credentials, firestore

        try:
            app = firebase_admin.get_app()
        except ValueError:
            if settings.firebase_service_account_json:
                cred = credentials.Certificate(
                    json.loads(settings.firebase_service_account_json)
                )
            elif settings.firebase_service_account_path:
                cred_path = Path(settings.firebase_service_account_path)
                if not cred_path.is_absolute():
                    # Resolve relative to backend/ or repo root
                    backend_rel = BACKEND_ROOT / cred_path
                    cred_path = backend_rel if backend_rel.exists() else REPO_ROOT / cred_path
                cred = credentials.Certificate(str(cred_path))
            else:
                raise RuntimeError(
                    "Firebase Admin credentials missing. Set FIREBASE_SERVICE_ACCOUNT_PATH "
                    "or FIREBASE_SERVICE_ACCOUNT_JSON."
                )
            options = (
                {"projectId": settings.firebase_project_id}
                if settings.firebase_project_id
                else None
            )
            app = firebase_admin.initialize_app(cred, options)

        return cls(firestore.client(app=app))

    def get_existing_notice(self, notice_id: str) -> dict[str, Any] | None:
        snap = self._db.collection("notices").document(notice_id).get()
        if not snap.exists:
            return None
        return snap.to_dict() or {}

    def upsert_notice(self, notice_id: str, data: dict[str, Any]) -> None:
        self._db.collection("notices").document(notice_id).set(data, merge=True)

    def record_source_success(self, source: SourceConfig, *, checked_at: str) -> None:
        self._db.collection("sources").document(source.source_id).set(
            {
                "sourceName": source.source_name,
                "sourceUrl": source.source_url,
                "governmentLevel": source.government_level,
                "province": source.province,
                "enabled": source.enabled,
                "monitoringInterval": source.monitoring_interval,
                "lastCheckedAt": checked_at,
                "lastSuccessfulAt": checked_at,
                "lastError": None,
                "crawlerType": source.crawler_type,
                "noticePageUrl": source.primary_notice_page_url,
            },
            merge=True,
        )

    def record_source_failure(
        self,
        source: SourceConfig,
        *,
        checked_at: str,
        error_message: str,
    ) -> None:
        doc_ref = self._db.collection("sources").document(source.source_id)
        existing_snap = doc_ref.get()
        existing_data = existing_snap.to_dict() if existing_snap.exists else {}
        doc_ref.set(
            {
                "sourceName": source.source_name,
                "sourceUrl": source.source_url,
                "governmentLevel": source.government_level,
                "province": source.province,
                "enabled": source.enabled,
                "monitoringInterval": source.monitoring_interval,
                "lastCheckedAt": checked_at,
                "lastSuccessfulAt": (existing_data or {}).get("lastSuccessfulAt"),
                "lastError": error_message,
                "crawlerType": source.crawler_type,
                "noticePageUrl": source.primary_notice_page_url,
            },
            merge=True,
        )

    def write_crawler_log(self, log_id: str, data: dict[str, Any]) -> None:
        self._db.collection("crawler_logs").document(log_id).set(data)
