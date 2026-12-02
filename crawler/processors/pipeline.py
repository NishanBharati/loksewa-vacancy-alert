"""Notice monitoring & intelligence processing pipeline:

DISCOVERED -> DOWNLOADED -> EXTRACTED -> CLASSIFIED -> PENDING REVIEW.
"""

from __future__ import annotations

import logging
import sys
from dataclasses import dataclass, field
from enum import Enum
from pathlib import Path

import requests

BACKEND_ROOT = Path(__file__).resolve().parents[2] / "backend"
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.classifier.intelligence import analyze_document
from app.dedup.detector import DedupCandidate, DuplicateDetector

from crawler.config.settings import CrawlerSettings
from crawler.config.sources import SourceConfig
from crawler.extractors.pdf_extractor import (
    compute_sha256,
    download_and_extract_pdf,
)
from crawler.notifications.events import (
    LoggingNotificationHook,
    NoticeEvent,
    NotificationHook,
)
from crawler.sources.base import (
    BaseSourceCrawler,
    PoliteHttpClient,
    RawNoticeEntry,
    SourceAccessBlockedError,
)
from crawler.storage.firestore_store import (
    NoticeStore,
    build_notice_doc_id,
    utc_now_iso,
)

logger = logging.getLogger(__name__)


class ProcessingStage(str, Enum):
    DISCOVERED = "DISCOVERED"
    DOWNLOADED = "DOWNLOADED"
    EXTRACTED = "EXTRACTED"
    CLASSIFIED = "CLASSIFIED"
    PENDING_REVIEW = "PENDING_REVIEW"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"
    PUBLISHED = "PUBLISHED"
    FAILED = "FAILED"


@dataclass
class SourceRunReport:
    """Execution summary for monitoring a single official source."""

    source_id: str
    status: str  # "success" | "partial" | "failed"
    notices_found: int = 0
    notices_processed: int = 0
    notices_skipped_unchanged: int = 0
    notices_updated: int = 0
    error_message: str | None = None
    processed_notice_ids: list[str] = field(default_factory=list)


class MonitoringPipeline:
    """Coordinates discovery, PDF/OCR extraction, intelligence, dedup, and persistence."""

    def __init__(
        self,
        *,
        settings: CrawlerSettings,
        http_client: PoliteHttpClient,
        store: NoticeStore,
        notification_hook: NotificationHook | None = None,
        dedup_detector: DuplicateDetector | None = None,
    ) -> None:
        self._settings = settings
        self._http = http_client
        self._store = store
        self._notify = notification_hook or LoggingNotificationHook()
        self._dedup = dedup_detector or DuplicateDetector()

    def _process_entry(
        self,
        entry: RawNoticeEntry,
        *,
        source: SourceConfig,
        download_pdfs: bool,
    ) -> tuple[str, bool, bool]:
        """Process a single notice through the 5-stage pipeline."""
        stage = ProcessingStage.DISCOVERED
        notice_id = build_notice_doc_id(
            source.source_id, entry.pdf_url, entry.source_url
        )
        existing = self._store.get_existing_notice(notice_id)
        existing_hash = existing.get("documentHash") if existing else None
        existing_etag = existing.get("etag") if existing else None
        existing_last_mod = existing.get("lastModified") if existing else None
        existing_title = existing.get("title") if existing else None

        extracted_text = ""
        doc_hash = ""
        etag = existing_etag
        last_modified = existing_last_mod
        local_pdf_path: str | None = None
        extraction_status = "partial"
        quality_score = 0.0
        ocr_langs_used: str | None = None

        if download_pdfs:
            pdf_res = download_and_extract_pdf(
                http_client=self._http,
                pdf_url=entry.pdf_url,
                cache_dir=self._settings.pdf_cache_dir / source.source_id,
                max_pdf_bytes=self._settings.max_pdf_bytes,
                known_hash=existing_hash,
                known_etag=existing_etag,
                known_last_modified=existing_last_mod,
                save_to_cache=not self._settings.dry_run,
            )
            if pdf_res.skipped_unchanged and existing_title == entry.title:
                return notice_id, False, True

            if pdf_res.error and not pdf_res.document_hash:
                logger.warning(
                    "PDF download/extract fallback for %s (%s): %s",
                    notice_id,
                    entry.pdf_url,
                    pdf_res.error,
                )
                doc_hash = compute_sha256(
                    f"{entry.source_url}|{entry.pdf_url}|{entry.title}|{entry.published_date_bs}".encode()
                )
                extraction_status = "failed"
            else:
                stage = ProcessingStage.DOWNLOADED
                doc_hash = pdf_res.document_hash
                extracted_text = pdf_res.extracted_text
                etag = pdf_res.etag
                last_modified = pdf_res.last_modified
                local_pdf_path = pdf_res.local_path
                extraction_status = pdf_res.extraction_status
                quality_score = pdf_res.quality_score
                ocr_langs_used = pdf_res.ocr_languages_used
                if extracted_text:
                    stage = ProcessingStage.EXTRACTED
        else:
            doc_hash = compute_sha256(
                f"{entry.source_url}|{entry.pdf_url}|{entry.title}|{entry.published_date_bs}".encode()
            )
            if existing_hash == doc_hash and existing_title == entry.title:
                return notice_id, False, True
            extraction_status = "success"
            quality_score = 0.7

        intel, _ = analyze_document(
            title=entry.title,
            extracted_text_override=extracted_text,
            publishing_commission=source.source_name,
            official_source_url=entry.source_url,
            original_pdf_url=entry.pdf_url,
            fallback_province=source.province,
            fallback_ad_number=entry.advertisement_number,
            fallback_pub_bs=entry.published_date_bs,
            fallback_pub_ad=entry.published_date_ad,
            source_notice_type_hint=entry.notice_type,
        )
        # Preserve PDF extraction status/quality when PDF was downloaded
        effective_ext_status = extraction_status if download_pdfs else intel.extraction_status
        effective_quality = quality_score if download_pdfs else intel.extraction_quality_score
        stage = ProcessingStage.CLASSIFIED

        dedup_res = self._dedup.check(
            DedupCandidate(
                record_id=notice_id,
                pdf_sha256=doc_hash,
                source_url=entry.source_url,
                pdf_url=entry.pdf_url,
                advertisement_number=intel.extracted_fields.advertisement_number,
                position_name=intel.extracted_fields.position_name_en,
                organization=intel.extracted_fields.recruiting_organization,
                publication_date=(
                    intel.extracted_fields.publication_date.bs
                    or intel.extracted_fields.publication_date.ad
                ),
            )
        )
        if dedup_res.status == "NEW" or dedup_res.status == "MODIFIED":
            self._dedup.register(
                DedupCandidate(
                    record_id=notice_id,
                    pdf_sha256=doc_hash,
                    source_url=entry.source_url,
                    pdf_url=entry.pdf_url,
                    advertisement_number=intel.extracted_fields.advertisement_number,
                    position_name=intel.extracted_fields.position_name_en,
                    organization=intel.extracted_fields.recruiting_organization,
                    publication_date=(
                        intel.extracted_fields.publication_date.bs
                        or intel.extracted_fields.publication_date.ad
                    ),
                )
            )

        is_updated = (
            existing is not None
            and (
                existing.get("documentHash") != doc_hash
                or existing.get("title") != entry.title
            )
        ) or dedup_res.status == "MODIFIED"
        now = utc_now_iso()

        # Never directly publish as an approved vacancy; always queue as PENDING REVIEW
        stage = ProcessingStage.PENDING_REVIEW
        intel_dict = intel.to_review_dict()
        intel_dict["extraction_status"] = effective_ext_status
        intel_dict["extraction_quality_score"] = effective_quality
        intel_dict["ocr_languages_used"] = ocr_langs_used

        notice_doc = {
            "noticeId": notice_id,
            "sourceId": source.source_id,
            "title": entry.title,
            "noticeType": entry.notice_type,
            "classification": intel.classification.value,
            "publishingCommission": source.source_name,
            "governmentLevel": intel.extracted_fields.employing_government_level or source.government_level,
            "employingGovernmentLevel": intel.extracted_fields.employing_government_level,
            "province": intel.extracted_fields.province or source.province,
            "organization": intel.extracted_fields.recruiting_organization or entry.organization,
            "sourceUrl": entry.source_url,
            "pdfUrl": entry.pdf_url,
            "sourceReferences": list(dedup_res.preserved_source_references),
            "duplicateStatus": dedup_res.status,
            "duplicateOf": dedup_res.matched_record_id,
            "advertisementNumber": intel.extracted_fields.advertisement_number,
            "publishedDateBS": intel.extracted_fields.publication_date.bs,
            "publishedDateAD": intel.extracted_fields.publication_date.ad,
            "documentHash": doc_hash,
            "etag": etag,
            "lastModified": last_modified,
            "localPdfPath": local_pdf_path,
            "detectedKeywords": list(intel.matched_keywords),
            "extractedText": extracted_text[:20000],
            "extractionStatus": effective_ext_status,
            "extractionQualityScore": effective_quality,
            "confidenceScore": intel.confidence_score,
            "confidenceLevel": intel.confidence_level,
            "extractedFields": intel_dict["extracted_fields"],
            "missingFields": list(intel.missing_fields),
            "reviewRecommendation": intel.review_recommendation,
            "reviewReasons": list(intel.review_reasons),
            "processingStatus": stage.value,
            "verificationStatus": "pending",
            "isUpdated": is_updated,
            "createdAt": existing.get("createdAt", now) if existing else now,
            "updatedAt": now,
        }
        self._store.upsert_notice(notice_id, notice_doc)
        self._notify.emit(
            NoticeEvent(
                notice_id=notice_id,
                source_id=source.source_id,
                title=entry.title,
                is_updated=is_updated,
                detected_keywords=intel.matched_keywords,
            )
        )
        return notice_id, True, False

    def run_source(
        self,
        crawler: BaseSourceCrawler,
        *,
        max_items: int | None = None,
        download_pdfs: bool | None = None,
    ) -> SourceRunReport:
        """Monitor one official source, persist notices, update source health, and write crawler_logs."""
        source = crawler.config
        checked_at = utc_now_iso()
        should_download = (
            self._settings.download_pdfs if download_pdfs is None else download_pdfs
        )
        report = SourceRunReport(source_id=source.source_id, status="success")

        try:
            discovered = crawler.discover_notices(max_items=max_items)
            report.notices_found = len(discovered)

            for entry in discovered:
                notice_id, written, skipped = self._process_entry(
                    entry,
                    source=source,
                    download_pdfs=should_download,
                )
                if skipped:
                    report.notices_skipped_unchanged += 1
                elif written:
                    report.notices_processed += 1
                    report.processed_notice_ids.append(notice_id)

            self._store.record_source_success(source, checked_at=checked_at)
        except (
            requests.RequestException,
            SourceAccessBlockedError,
            ValueError,
            KeyError,
            AttributeError,
            RuntimeError,
            OSError,
        ) as exc:
            report.status = "failed"
            report.error_message = f"{type(exc).__name__}: {exc}"
            logger.error("Monitoring failed for %s: %s", source.source_id, report.error_message)
            self._store.record_source_failure(
                source,
                checked_at=checked_at,
                error_message=report.error_message,
            )

        log_id = f"{source.source_id}_{checked_at.replace(':', '-')}"
        self._store.write_crawler_log(
            log_id,
            {
                "sourceId": source.source_id,
                "sourceName": source.source_name,
                "executionTime": checked_at,
                "status": report.status,
                "noticesFound": report.notices_found,
                "noticesProcessed": report.notices_processed,
                "noticesSkippedUnchanged": report.notices_skipped_unchanged,
                "errorMessage": report.error_message,
            },
        )
        return report
