"""Hybrid PDF text extractor using PyMuPDF with Tesseract OCR fallback for scanned pages."""

from __future__ import annotations

import logging
import os
import shutil
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Literal

import pymupdf
import pytesseract
from PIL import Image

logger = logging.getLogger(__name__)

MIN_PAGE_TEXT_CHARS = 40
DEFAULT_OCR_DPI = 250


@dataclass(frozen=True)
class PageExtractionResult:
    """Extraction metadata and quality indicators for a single PDF page."""

    page_number: int
    method: Literal["pymupdf", "tesseract_ocr", "none"]
    text: str
    char_count: int
    needs_ocr: bool
    ocr_confidence: float | None = None
    note: str | None = None


@dataclass(frozen=True)
class PdfDocumentExtraction:
    """Document-level extraction result with quality and OCR diagnostics."""

    text: str
    page_count: int
    pages: tuple[PageExtractionResult, ...]
    extraction_status: Literal["success", "partial", "ocr_unavailable", "failed"]
    quality_score: float
    ocr_languages_used: str | None = None
    quality_notes: tuple[str, ...] = field(default_factory=tuple)


OcrRunner = Callable[[Image.Image, str], tuple[str, float | None]]


def resolve_tesseract_binary(explicit_cmd: str | None = None) -> str | None:
    """Locate the Tesseract OCR executable if installed."""
    candidates = [
        explicit_cmd,
        os.getenv("TESSERACT_CMD"),
        shutil.which("tesseract"),
        r"C:\Program Files\Tesseract-OCR\tesseract.exe",
        r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
    ]
    for candidate in candidates:
        if candidate and Path(candidate).is_file():
            return str(candidate)
    return None


def select_ocr_languages(
    available_languages: list[str] | set[str],
    preferred: str = "nep+eng",
) -> str | None:
    """Select the best available Tesseract traineddata languages without crashing."""
    avail = {lang.strip() for lang in available_languages if lang.strip()}
    if not avail:
        return None
    requested = [part.strip() for part in preferred.split("+") if part.strip()]
    matched = [lang for lang in requested if lang in avail]
    if matched:
        return "+".join(matched)
    if "eng" in avail:
        return "eng"
    if "nep" in avail:
        return "nep"
    return min(avail)


def _default_tesseract_runner(image: Image.Image, lang: str) -> tuple[str, float | None]:
    """Run Tesseract OCR on a PIL Image and compute mean word confidence (0.0–1.0)."""
    data = pytesseract.image_to_data(
        image,
        lang=lang,
        output_type=pytesseract.Output.DICT,
    )
    words: list[str] = []
    confidences: list[float] = []
    texts = data.get("text") or []
    confs = data.get("conf") or []

    for word, conf in zip(texts, confs, strict=False):
        cleaned = str(word).strip()
        if cleaned:
            words.append(cleaned)
        try:
            c_val = float(conf)
            if c_val >= 0:
                confidences.append(c_val / 100.0)
        except (TypeError, ValueError):
            continue

    avg_conf = round(sum(confidences) / len(confidences), 3) if confidences else None
    return " ".join(words).strip(), avg_conf


def _meaningful_char_count(text: str) -> int:
    return len("".join(text.split()))


def extract_pdf_document(
    pdf_bytes: bytes,
    *,
    tesseract_cmd: str | None = None,
    preferred_ocr_languages: str = "nep+eng",
    ocr_dpi: int = DEFAULT_OCR_DPI,
    min_page_chars: int = MIN_PAGE_TEXT_CHARS,
    ocr_runner: OcrRunner | None = None,
) -> PdfDocumentExtraction:
    """Extract text from normal or scanned PDFs with quality indicators."""
    if not pdf_bytes:
        return PdfDocumentExtraction(
            text="",
            page_count=0,
            pages=(),
            extraction_status="failed",
            quality_score=0.0,
            quality_notes=("Empty PDF byte stream.",),
        )

    try:
        doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
    except (pymupdf.FileDataError, RuntimeError, ValueError, OSError) as exc:
        return PdfDocumentExtraction(
            text="",
            page_count=0,
            pages=(),
            extraction_status="failed",
            quality_score=0.0,
            quality_notes=(f"Failed to open PDF via PyMuPDF: {exc}",),
        )

    notes: list[str] = []
    active_runner: OcrRunner | None = ocr_runner
    ocr_langs_used: str | None = None
    ocr_checked = False

    def _ensure_ocr_ready() -> tuple[OcrRunner | None, str | None]:
        nonlocal active_runner, ocr_langs_used, ocr_checked
        if ocr_checked:
            return active_runner, ocr_langs_used
        ocr_checked = True

        if active_runner is not None:
            ocr_langs_used = preferred_ocr_languages
            return active_runner, ocr_langs_used

        binary = resolve_tesseract_binary(tesseract_cmd)
        if not binary:
            notes.append(
                "Tesseract OCR binary not installed; scanned pages require manual review or CI OCR."
            )
            return None, None

        pytesseract.pytesseract.tesseract_cmd = binary
        try:
            langs = pytesseract.get_languages(config="")
        except (pytesseract.TesseractError, OSError) as exc:
            notes.append(f"Tesseract language discovery failed: {exc}")
            return None, None

        selected = select_ocr_languages(langs, preferred_ocr_languages)
        if not selected:
            notes.append("No Tesseract traineddata language packs found.")
            return None, None

        if "nep" not in selected.split("+"):
            notes.append(
                f"Nepali OCR traineddata ('nep') unavailable; fell back to '{selected}'."
            )

        ocr_langs_used = selected
        active_runner = _default_tesseract_runner
        return active_runner, ocr_langs_used

    page_results: list[PageExtractionResult] = []
    try:
        for idx, page in enumerate(doc, start=1):
            raw_text = page.get_text("text").strip()
            char_count = _meaningful_char_count(raw_text)
            if char_count >= min_page_chars:
                page_results.append(
                    PageExtractionResult(
                        page_number=idx,
                        method="pymupdf",
                        text=raw_text,
                        char_count=char_count,
                        needs_ocr=False,
                    )
                )
                continue

            # Insufficient embedded text -> scanned/image page -> attempt OCR
            runner, lang_code = _ensure_ocr_ready()
            if runner is None or not lang_code:
                page_results.append(
                    PageExtractionResult(
                        page_number=idx,
                        method="pymupdf" if char_count > 0 else "none",
                        text=raw_text,
                        char_count=char_count,
                        needs_ocr=True,
                        note="Insufficient embedded text and Tesseract OCR unavailable.",
                    )
                )
                continue

            try:
                pix = page.get_pixmap(dpi=ocr_dpi)
                mode = "RGBA" if pix.alpha else "RGB"
                img = Image.frombytes(mode, (pix.width, pix.height), pix.samples)
                if mode == "RGBA":
                    img = img.convert("RGB")
                ocr_text, ocr_conf = runner(img, lang_code)
                ocr_chars = _meaningful_char_count(ocr_text)
                chosen_text = ocr_text if ocr_chars >= char_count else raw_text
                chosen_chars = max(ocr_chars, char_count)
                page_results.append(
                    PageExtractionResult(
                        page_number=idx,
                        method="tesseract_ocr",
                        text=chosen_text,
                        char_count=chosen_chars,
                        needs_ocr=True,
                        ocr_confidence=ocr_conf,
                        note=None if ocr_chars >= min_page_chars else "Low OCR text yield.",
                    )
                )
            except (pytesseract.TesseractError, RuntimeError, ValueError, OSError) as exc:
                notes.append(f"OCR failed on page {idx}: {exc}")
                page_results.append(
                    PageExtractionResult(
                        page_number=idx,
                        method="pymupdf" if char_count > 0 else "none",
                        text=raw_text,
                        char_count=char_count,
                        needs_ocr=True,
                        note=f"OCR error: {exc}",
                    )
                )
    finally:
        page_count = len(doc)
        doc.close()

    combined_text = "\n\n".join(p.text for p in page_results if p.text).strip()
    total_chars = _meaningful_char_count(combined_text)
    ocr_unavailable_pages = sum(
        1 for p in page_results if p.needs_ocr and p.method != "tesseract_ocr"
    )
    low_yield_pages = sum(1 for p in page_results if p.char_count < min_page_chars)

    if page_count == 0:
        status: Literal["success", "partial", "ocr_unavailable", "failed"] = "failed"
    elif total_chars == 0 and ocr_unavailable_pages > 0:
        status = "ocr_unavailable"
    elif total_chars == 0:
        status = "failed"
    elif low_yield_pages > 0 or ocr_unavailable_pages > 0:
        status = "partial"
    else:
        status = "success"

    # Quality score (0.0 - 1.0)
    if page_count == 0 or total_chars == 0:
        quality_score = 0.0
    else:
        readable_ratio = (page_count - low_yield_pages) / page_count
        ocr_confs = [p.ocr_confidence for p in page_results if p.ocr_confidence is not None]
        if ocr_confs:
            avg_ocr_conf = sum(ocr_confs) / len(ocr_confs)
            quality_score = round(min(1.0, (0.5 * readable_ratio) + (0.5 * avg_ocr_conf)), 3)
        else:
            quality_score = round(min(1.0, 0.25 + 0.75 * readable_ratio), 3)

    return PdfDocumentExtraction(
        text=combined_text,
        page_count=page_count,
        pages=tuple(page_results),
        extraction_status=status,
        quality_score=quality_score,
        ocr_languages_used=ocr_langs_used,
        quality_notes=tuple(dict.fromkeys(notes)),
    )
