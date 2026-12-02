"""Notice processing & queued manual source check runner (Module 8 workflow)."""

from __future__ import annotations

import argparse
import logging
import sys
from pathlib import Path
from typing import Any

from dotenv import load_dotenv

REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_ROOT = REPO_ROOT / "backend"
for p in (REPO_ROOT, BACKEND_ROOT):
    if str(p) not in sys.path:
        sys.path.insert(0, str(p))

from crawler.config.settings import CrawlerSettings
from crawler.extractors.pdf_extractor import download_and_extract_pdf
from crawler.processors.pipeline import MonitoringPipeline
from crawler.sources.base import PoliteHttpClient
from crawler.sources.registry import build_crawler
from crawler.storage.firestore_store import FirestoreNoticeStore

from app.classifier.intelligence import analyze_document
from app.config import Settings
from app.db.firebase_client import get_firestore_client
from app.models.firestore import WorkflowStatus, utc_now_iso

logger = logging.getLogger("backend.scripts.process_notices")


def process_pending_notices_and_requests(
    *,
    db_client: Any,
    crawler_settings: CrawlerSettings,
    http_client: PoliteHttpClient,
    target_notice_id: str | None = None,
) -> dict[str, int]:
    """Process queued admin source check requests and DISCOVERED/reprocess notices."""
    stats = {"checks_executed": 0, "checks_failed": 0, "notices_reprocessed": 0, "notices_failed": 0}

    # 1. Execute any queued manual source check requests from Admin Dashboard
    store = FirestoreNoticeStore(db_client)
    pipeline = MonitoringPipeline(
        settings=crawler_settings,
        http_client=http_client,
        store=store,
    )
    queued_checks = (
        db_client.collection("source_check_requests")
        .where("status", "==", "queued")
        .stream()
    )
    for req_snap in queued_checks:
        req = req_snap.to_dict() or {}
        src_id = str(req.get("sourceId") or "").strip()
        if not src_id:
            continue
        try:
            crawler = build_crawler(src_id, http_client)
            report = pipeline.run_source(crawler)
            req_snap.reference.update(
                {
                    "status": "completed" if report.status != "failed" else "failed",
                    "completedAt": utc_now_iso(),
                    "errorMessage": report.error_message,
                }
            )
            if report.status == "failed":
                stats["checks_failed"] += 1
            else:
                stats["checks_executed"] += 1
        except (KeyError, ValueError, RuntimeError) as exc:
            stats["checks_failed"] += 1
            req_snap.reference.update(
                {
                    "status": "failed",
                    "completedAt": utc_now_iso(),
                    "errorMessage": str(exc),
                }
            )

    # 2. Reprocess notices marked DISCOVERED or reprocessRequested=True
    notices_to_process: list[tuple[Any, dict[str, Any]]] = []
    if target_notice_id:
        snap = db_client.collection("notices").document(target_notice_id).get()
        if snap.exists:
            notices_to_process.append((snap.reference, snap.to_dict() or {}))
    else:
        for snap in (
            db_client.collection("notices")
            .where("reprocessRequested", "==", True)
            .stream()
        ):
            notices_to_process.append((snap.reference, snap.to_dict() or {}))

    for doc_ref, data in notices_to_process:
        pdf_url = str(data.get("pdfUrl") or "").strip()
        source_id = str(data.get("sourceId") or "manual")
        title = str(data.get("title") or "")
        if not pdf_url:
            continue
        try:
            pdf_res = download_and_extract_pdf(
                http_client=http_client,
                pdf_url=pdf_url,
                cache_dir=crawler_settings.pdf_cache_dir / source_id,
                max_pdf_bytes=crawler_settings.max_pdf_bytes,
                save_to_cache=False,
                tesseract_cmd=crawler_settings.tesseract_cmd
                if hasattr(crawler_settings, "tesseract_cmd")
                else None,
            )
            intel, _ = analyze_document(
                title=title,
                extracted_text_override=pdf_res.extracted_text,
                publishing_commission=data.get("publishingCommission") or data.get("organization"),
                official_source_url=str(data.get("sourceUrl") or ""),
                original_pdf_url=pdf_url,
                fallback_province=data.get("province"),
                fallback_ad_number=data.get("advertisementNumber"),
                fallback_pub_bs=data.get("publishedDateBS"),
                fallback_pub_ad=data.get("publishedDateAD"),
            )
            intel_dict = intel.to_review_dict()
            doc_ref.update(
                {
                    "classification": intel.classification.value,
                    "extractedText": pdf_res.extracted_text[:20000],
                    "extractionStatus": pdf_res.extraction_status,
                    "extractionQualityScore": pdf_res.quality_score,
                    "confidenceScore": intel.confidence_score,
                    "confidenceLevel": intel.confidence_level,
                    "detectedKeywords": list(intel.matched_keywords),
                    "extractedFields": intel_dict["extracted_fields"],
                    "missingFields": list(intel.missing_fields),
                    "reviewRecommendation": intel.review_recommendation,
                    "reviewReasons": list(intel.review_reasons),
                    "processingStatus": WorkflowStatus.PENDING_REVIEW.value,
                    "reprocessRequested": False,
                    "updatedAt": utc_now_iso(),
                }
            )
            stats["notices_reprocessed"] += 1
        except (ValueError, RuntimeError, OSError) as exc:
            logger.error("Failed reprocessing notice %s: %s", doc_ref.id, exc)
            stats["notices_failed"] += 1

    return stats


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Process queued notices & manual source checks.")
    parser.add_argument("--notice-id", default=None, help="Specific notice ID to reprocess.")
    args = parser.parse_args(argv)

    load_dotenv(BACKEND_ROOT / ".env")
    backend_settings = Settings.from_env()
    logging.basicConfig(
        level=getattr(logging, backend_settings.log_level, logging.INFO),
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )

    db_client = get_firestore_client(backend_settings)
    crawler_settings = CrawlerSettings.from_env()
    http_client = PoliteHttpClient(crawler_settings)

    stats = process_pending_notices_and_requests(
        db_client=db_client,
        crawler_settings=crawler_settings,
        http_client=http_client,
        target_notice_id=args.notice_id,
    )
    print(f"Notice processing summary: {stats}")
    return 1 if (stats["checks_failed"] > 0 or stats["notices_failed"] > 0) else 0


if __name__ == "__main__":
    sys.exit(main())
