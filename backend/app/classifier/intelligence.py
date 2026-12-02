"""Unified Vacancy Intelligence Engine combining OCR, classification, extraction, and confidence."""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from typing import Any, Literal

from app.classifier.notice_classifier import (
    NoticeClassification,
    classify_notice,
)
from app.classifier.position_matcher import match_target_positions
from app.classifier.vacancy_extractor import (
    ExtractedVacancyFields,
    extract_vacancy_fields,
)
from app.pdf_engine.extractor import OcrRunner, PdfDocumentExtraction, extract_pdf_document


@dataclass(frozen=True)
class VacancyIntelligenceReport:
    """Reviewable extraction, classification, and verification payload for a document."""

    classification: NoticeClassification
    extraction_status: str
    extraction_quality_score: float
    confidence_score: float
    confidence_level: Literal["high", "medium", "low"]
    matched_keywords: tuple[str, ...]
    extracted_fields: ExtractedVacancyFields
    missing_fields: tuple[str, ...]
    review_recommendation: Literal[
        "REVIEW_READY",
        "NEEDS_ADMIN_VERIFICATION",
        "DO_NOT_PUBLISH",
    ]
    auto_publish_allowed: bool
    review_reasons: tuple[str, ...] = field(default_factory=tuple)
    ocr_languages_used: str | None = None
    page_count: int = 0

    def to_review_dict(self) -> dict[str, Any]:
        """Serialize into a JSON-friendly dictionary for review reports and Firestore."""
        data = asdict(self)
        data["classification"] = self.classification.value
        return data


def _collect_missing_fields(
    classification: NoticeClassification,
    fields: ExtractedVacancyFields,
) -> tuple[list[str], list[str]]:
    missing: list[str] = []
    reasons: list[str] = []

    if fields.publication_date.is_ambiguous:
        missing.append("publication_date")
        reasons.append(
            fields.publication_date.ambiguity_reason or "Ambiguous publication date."
        )
    elif not fields.publication_date.bs and not fields.publication_date.ad:
        missing.append("publication_date")

    if classification != NoticeClassification.NEW_VACANCY:
        return missing, reasons

    checks = (
        ("position_name", bool(fields.target_positions)),
        ("advertisement_number", bool(fields.advertisement_number)),
        ("employing_government_level", bool(fields.employing_government_level)),
        (
            "application_deadline",
            bool(fields.application_deadline.bs or fields.application_deadline.ad),
        ),
        ("total_advertised_seats", fields.total_advertised_seats is not None),
        ("service", bool(fields.service)),
    )
    for field_name, present in checks:
        if not present:
            missing.append(field_name)

    if fields.application_deadline.is_ambiguous:
        reasons.append(
            fields.application_deadline.ambiguity_reason
            or "Ambiguous application deadline date."
        )
    if fields.double_fee_deadline.is_ambiguous:
        missing.append("double_fee_deadline")
        reasons.append(
            fields.double_fee_deadline.ambiguity_reason
            or "Ambiguous double-fee deadline date."
        )

    return missing, reasons


def analyze_document(
    *,
    title: str,
    pdf_bytes: bytes | None = None,
    extracted_text_override: str | None = None,
    publishing_commission: str | None = None,
    official_source_url: str = "",
    original_pdf_url: str = "",
    fallback_province: str | None = None,
    fallback_ad_number: str | None = None,
    fallback_pub_bs: str | None = None,
    fallback_pub_ad: str | None = None,
    source_notice_type_hint: str | None = None,
    tesseract_cmd: str | None = None,
    preferred_ocr_languages: str = "nep+eng",
    ocr_runner: OcrRunner | None = None,
) -> tuple[VacancyIntelligenceReport, PdfDocumentExtraction | None]:
    """Run PDF extraction (PyMuPDF + Tesseract OCR), classification, and field extraction."""
    pdf_extraction: PdfDocumentExtraction | None = None
    if extracted_text_override is not None:
        body_text = extracted_text_override
        extraction_status = "success" if body_text.strip() else "partial"
        quality_score = 1.0 if body_text.strip() else 0.0
        ocr_langs = None
        page_count = 1 if body_text.strip() else 0
    elif pdf_bytes is not None:
        pdf_extraction = extract_pdf_document(
            pdf_bytes,
            tesseract_cmd=tesseract_cmd,
            preferred_ocr_languages=preferred_ocr_languages,
            ocr_runner=ocr_runner,
        )
        body_text = pdf_extraction.text
        extraction_status = pdf_extraction.extraction_status
        quality_score = pdf_extraction.quality_score
        ocr_langs = pdf_extraction.ocr_languages_used
        page_count = pdf_extraction.page_count
    else:
        body_text = ""
        extraction_status = "partial"
        quality_score = 0.0
        ocr_langs = None
        page_count = 0

    cls_decision = classify_notice(
        title=title,
        extracted_text=body_text,
        extraction_status=extraction_status,
        source_notice_type_hint=source_notice_type_hint,
    )

    fields = extract_vacancy_fields(
        title=title,
        extracted_text=body_text,
        publishing_commission=publishing_commission,
        official_source_url=official_source_url,
        original_pdf_url=original_pdf_url,
        fallback_province=fallback_province,
        fallback_ad_number=fallback_ad_number,
        fallback_pub_bs=fallback_pub_bs,
        fallback_pub_ad=fallback_pub_ad,
    )

    pos_match = match_target_positions(f"{title}\n{body_text}")
    keywords: list[str] = list(pos_match.matched_positions)
    for phrase in pos_match.matched_phrases:
        if phrase not in keywords:
            keywords.append(phrase)
    for sig in cls_decision.matched_signals:
        if sig not in keywords:
            keywords.append(sig)

    missing, review_reasons = _collect_missing_fields(cls_decision.classification, fields)

    if pdf_extraction and pdf_extraction.quality_notes:
        review_reasons.extend(pdf_extraction.quality_notes)
    if cls_decision.classification == NoticeClassification.UNCERTAIN:
        review_reasons.append(cls_decision.reason)
    if not fields.target_positions and cls_decision.classification == NoticeClassification.NEW_VACANCY:
        review_reasons.append(
            "Target position (Computer Operator / Assistant Computer Operator) not detected in notice."
        )

    # Compute overall confidence score
    if cls_decision.classification == NoticeClassification.NEW_VACANCY:
        completeness = max(0.0, 1.0 - (len(missing) * 0.12))
        confidence_score = round(
            min(1.0, (0.5 * cls_decision.confidence) + (0.25 * quality_score) + (0.25 * completeness)),
            3,
        )
    else:
        confidence_score = round(
            min(1.0, (0.75 * cls_decision.confidence) + (0.25 * quality_score)),
            3,
        )

    if confidence_score >= 0.8 and not review_reasons and not missing:
        conf_level: Literal["high", "medium", "low"] = "high"
    elif confidence_score >= 0.55:
        conf_level = "medium"
    else:
        conf_level = "low"

    # Recommendation & strict guard: never auto-publish uncertain or incomplete records
    if cls_decision.classification == NoticeClassification.UNCERTAIN or extraction_status == "failed":
        recommendation: Literal[
            "REVIEW_READY", "NEEDS_ADMIN_VERIFICATION", "DO_NOT_PUBLISH"
        ] = "DO_NOT_PUBLISH"
    elif (
        cls_decision.classification == NoticeClassification.NEW_VACANCY
        and fields.target_positions
        and not missing
        and not review_reasons
        and confidence_score >= 0.8
    ):
        recommendation = "REVIEW_READY"
    else:
        recommendation = "NEEDS_ADMIN_VERIFICATION"

    report = VacancyIntelligenceReport(
        classification=cls_decision.classification,
        extraction_status=extraction_status,
        extraction_quality_score=quality_score,
        confidence_score=confidence_score,
        confidence_level=conf_level,
        matched_keywords=tuple(keywords),
        extracted_fields=fields,
        missing_fields=tuple(missing),
        review_recommendation=recommendation,
        auto_publish_allowed=False,
        review_reasons=tuple(dict.fromkeys(review_reasons)),
        ocr_languages_used=ocr_langs,
        page_count=page_count,
    )
    return report, pdf_extraction
