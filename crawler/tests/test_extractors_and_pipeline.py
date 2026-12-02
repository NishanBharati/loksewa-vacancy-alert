"""Tests for date/ad extraction, PDF PyMuPDF parsing, deduplication, and modified notices."""

from __future__ import annotations

from dataclasses import replace
from pathlib import Path

from crawler.config.sources import get_source_config
from crawler.extractors.ad_number_extractor import extract_advertisement_number
from crawler.extractors.date_parser import normalize_dates, parse_bs_date_string
from crawler.processors.pipeline import MonitoringPipeline, ProcessingStage
from crawler.sources.federal_psc import FederalPscCrawler
from crawler.storage.firestore_store import InMemoryNoticeStore
from crawler.tests.conftest import (
    FakeHttpClient,
    FakeResponse,
    load_fixture_text,
    make_sample_pdf_bytes,
    make_test_settings,
)


def test_date_parser_and_ad_extractor() -> None:
    d1 = parse_bs_date_string("असोज २६, २०८३, सोमबार ७:२")
    assert d1.bs == "2083-06-26"
    assert d1.ad == "2026-10-12"

    d2 = parse_bs_date_string("२०८२ चैत २७")
    assert d2.bs == "2082-12-27"
    assert d2.ad == "2026-04-10"

    d3 = normalize_dates(ad_raw="2026-10-01")
    assert d3.ad == "2026-10-01"
    assert d3.bs == "2083-06-15"

    assert extract_advertisement_number("वि.नं. ६८५-६९०/२०८२-८३") == "685-690/2082-83"
    assert extract_advertisement_number("सूचना (मिति २०८२/१०/१२)") is None


def test_pipeline_downloads_extracts_skips_unchanged_and_detects_modified(
    tmp_path: Path,
) -> None:
    cfg = replace(
        get_source_config("federal_psc"),
        notice_page_urls=("https://psc.gov.np/front/notices",),
    )
    pdf_v1 = make_sample_pdf_bytes(
        "Public Service Commission\nPost: Computer Operator\nAd No. 16701/083-84\nDeadline: 2083-09-01"
    )
    pdf_v2 = make_sample_pdf_bytes(
        "Public Service Commission\nPost: Computer Operator (Amended)\nAd No. 16701/083-84\nSeats: 18"
    )
    pdf_exam = make_sample_pdf_bytes("Exam Center Notice 37/083-084")

    http = FakeHttpClient(
        routes={
            "https://psc.gov.np/front/notices": FakeResponse(
                status_code=200,
                body=load_fixture_text("federal_notices.json").encode("utf-8"),
                headers={},
            ),
            "https://psc.gov.np/site_uploads/files/comp-op-2083.pdf": FakeResponse(
                status_code=200,
                body=pdf_v1,
                headers={"ETag": '"etag-v1"'},
            ),
            "https://psc.gov.np/site_uploads/files/exam-37.pdf": FakeResponse(
                status_code=200,
                body=pdf_exam,
                headers={"ETag": '"etag-exam"'},
            ),
        }
    )

    settings = make_test_settings(tmp_path)
    store = InMemoryNoticeStore()
    pipeline = MonitoringPipeline(settings=settings, http_client=http, store=store)  # type: ignore[arg-type]
    crawler = FederalPscCrawler(cfg, http)  # type: ignore[arg-type]

    # Run 1: discovers, downloads, extracts PyMuPDF text, queues as PENDING REVIEW
    report1 = pipeline.run_source(crawler, download_pdfs=True)
    assert report1.status == "success"
    assert report1.notices_found == 2
    assert report1.notices_processed == 2
    assert len(store.notices) == 2

    first_doc = next(
        n for n in store.notices.values() if n["pdfUrl"].endswith("comp-op-2083.pdf")
    )
    assert first_doc["processingStatus"] == ProcessingStage.PENDING_REVIEW.value
    assert first_doc["verificationStatus"] == "pending"
    assert "computer_operator" in first_doc["detectedKeywords"]
    assert "Ad No. 16701/083-84" in first_doc["extractedText"]
    assert first_doc["isUpdated"] is False

    # Run 2: ETag matches -> HTTP 304 -> skips unchanged PDFs!
    report2 = pipeline.run_source(crawler, download_pdfs=True)
    assert report2.notices_found == 2
    assert report2.notices_processed == 0
    assert report2.notices_skipped_unchanged == 2

    # Run 3: PDF content changes (new ETag + new SHA-256) -> detects modified notice!
    http.routes["https://psc.gov.np/site_uploads/files/comp-op-2083.pdf"] = FakeResponse(
        status_code=200,
        body=pdf_v2,
        headers={"ETag": '"etag-v2"'},
    )
    report3 = pipeline.run_source(crawler, download_pdfs=True)
    assert report3.notices_processed == 1
    assert report3.notices_skipped_unchanged == 1

    updated_doc = next(
        n for n in store.notices.values() if n["pdfUrl"].endswith("comp-op-2083.pdf")
    )
    assert updated_doc["isUpdated"] is True
    assert updated_doc["documentHash"] != first_doc["documentHash"]
    assert "Amended" in updated_doc["extractedText"]
    assert updated_doc["verificationStatus"] == "pending"
