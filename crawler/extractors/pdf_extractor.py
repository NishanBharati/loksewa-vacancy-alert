"""PDF download, SHA-256 deduplication, and hybrid PyMuPDF + Tesseract OCR extraction."""

from __future__ import annotations

import hashlib
import logging
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import requests

BACKEND_ROOT = Path(__file__).resolve().parents[2] / "backend"
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.pdf_engine.extractor import OcrRunner, extract_pdf_document

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class PdfExtractionResult:
    """Result of downloading and extracting text (with OCR quality metadata) from a PDF."""

    pdf_url: str
    downloaded: bool
    skipped_unchanged: bool
    document_hash: str
    extracted_text: str
    page_count: int
    extraction_status: str = "success"
    quality_score: float = 1.0
    ocr_languages_used: str | None = None
    quality_notes: tuple[str, ...] = ()
    etag: str | None = None
    last_modified: str | None = None
    local_path: str | None = None
    error: str | None = None


def compute_sha256(content: bytes) -> str:
    """Compute SHA-256 hex digest for PDF bytes or fallback notice payload."""
    return hashlib.sha256(content).hexdigest()


def extract_text_from_pdf_bytes(
    pdf_bytes: bytes,
    *,
    ocr_runner: OcrRunner | None = None,
) -> tuple[str, int]:
    """Extract embedded text (and OCR fallback when available) across pages."""
    doc_result = extract_pdf_document(pdf_bytes, ocr_runner=ocr_runner)
    if doc_result.extraction_status == "failed":
        raise RuntimeError("; ".join(doc_result.quality_notes) or "PDF extraction failed")
    return doc_result.text, doc_result.page_count


def download_and_extract_pdf(
    *,
    http_client: Any,
    pdf_url: str,
    cache_dir: Path,
    max_pdf_bytes: int,
    known_hash: str | None = None,
    known_etag: str | None = None,
    known_last_modified: str | None = None,
    save_to_cache: bool = True,
    tesseract_cmd: str | None = None,
    preferred_ocr_languages: str = "nep+eng",
    ocr_runner: OcrRunner | None = None,
) -> PdfExtractionResult:
    """Download a publicly accessible PDF if changed, hash it, and run hybrid PyMuPDF+OCR."""
    conditional_headers: dict[str, str] = {}
    if known_etag:
        conditional_headers["If-None-Match"] = known_etag
    if known_last_modified:
        conditional_headers["If-Modified-Since"] = known_last_modified

    try:
        response = http_client.get(
            pdf_url,
            headers=conditional_headers or None,
            stream=True,
        )
    except (requests.RequestException, RuntimeError, OSError) as exc:
        return PdfExtractionResult(
            pdf_url=pdf_url,
            downloaded=False,
            skipped_unchanged=False,
            document_hash=known_hash or "",
            extracted_text="",
            page_count=0,
            extraction_status="failed",
            quality_score=0.0,
            error=f"Download failed: {exc}",
        )

    if response.status_code == 304 and known_hash:
        return PdfExtractionResult(
            pdf_url=pdf_url,
            downloaded=False,
            skipped_unchanged=True,
            document_hash=known_hash,
            extracted_text="",
            page_count=0,
            etag=known_etag,
            last_modified=known_last_modified,
        )

    if response.status_code >= 400:
        return PdfExtractionResult(
            pdf_url=pdf_url,
            downloaded=False,
            skipped_unchanged=False,
            document_hash=known_hash or "",
            extracted_text="",
            page_count=0,
            extraction_status="failed",
            quality_score=0.0,
            error=f"HTTP {response.status_code} while fetching PDF",
        )

    content_length = response.headers.get("Content-Length")
    if content_length and content_length.isdigit() and int(content_length) > max_pdf_bytes:
        return PdfExtractionResult(
            pdf_url=pdf_url,
            downloaded=False,
            skipped_unchanged=False,
            document_hash=known_hash or "",
            extracted_text="",
            page_count=0,
            extraction_status="failed",
            quality_score=0.0,
            error=f"PDF exceeds max size limit ({content_length} bytes)",
        )

    chunks: list[bytes] = []
    total = 0
    for chunk in response.iter_content(chunk_size=65536):
        if not chunk:
            continue
        total += len(chunk)
        if total > max_pdf_bytes:
            return PdfExtractionResult(
                pdf_url=pdf_url,
                downloaded=False,
                skipped_unchanged=False,
                document_hash=known_hash or "",
                extracted_text="",
                page_count=0,
                extraction_status="failed",
                quality_score=0.0,
                error=f"PDF stream exceeded max size limit ({max_pdf_bytes} bytes)",
            )
        chunks.append(chunk)

    pdf_bytes = b"".join(chunks)
    if not pdf_bytes:
        return PdfExtractionResult(
            pdf_url=pdf_url,
            downloaded=False,
            skipped_unchanged=False,
            document_hash=known_hash or "",
            extracted_text="",
            page_count=0,
            extraction_status="failed",
            quality_score=0.0,
            error="Downloaded PDF was empty",
        )

    doc_hash = compute_sha256(pdf_bytes)
    new_etag = response.headers.get("ETag") or known_etag
    new_last_mod = response.headers.get("Last-Modified") or known_last_modified

    if known_hash and doc_hash == known_hash:
        return PdfExtractionResult(
            pdf_url=pdf_url,
            downloaded=True,
            skipped_unchanged=True,
            document_hash=doc_hash,
            extracted_text="",
            page_count=0,
            etag=new_etag,
            last_modified=new_last_mod,
        )

    local_file_path: str | None = None
    if save_to_cache:
        cache_dir.mkdir(parents=True, exist_ok=True)
        target = cache_dir / f"{doc_hash}.pdf"
        if not target.exists():
            target.write_bytes(pdf_bytes)
        local_file_path = str(target)

    doc_extraction = extract_pdf_document(
        pdf_bytes,
        tesseract_cmd=tesseract_cmd,
        preferred_ocr_languages=preferred_ocr_languages,
        ocr_runner=ocr_runner,
    )
    if doc_extraction.extraction_status == "failed":
        logger.warning("PDF extraction failed for %s: %s", pdf_url, doc_extraction.quality_notes)

    return PdfExtractionResult(
        pdf_url=pdf_url,
        downloaded=True,
        skipped_unchanged=False,
        document_hash=doc_hash,
        extracted_text=doc_extraction.text,
        page_count=doc_extraction.page_count,
        extraction_status=doc_extraction.extraction_status,
        quality_score=doc_extraction.quality_score,
        ocr_languages_used=doc_extraction.ocr_languages_used,
        quality_notes=doc_extraction.quality_notes,
        etag=new_etag,
        last_modified=new_last_mod,
        local_path=local_file_path,
        error="; ".join(doc_extraction.quality_notes)
        if doc_extraction.extraction_status == "failed"
        else None,
    )
