"""Component G: Vacancy classification, position matching, and metadata extraction engine."""

from app.classifier.date_processor import (
    ExtractedDateField,
    extract_vacancy_dates,
    parse_single_date,
)
from app.classifier.intelligence import VacancyIntelligenceReport, analyze_document
from app.classifier.notice_classifier import (
    ClassificationDecision,
    NoticeClassification,
    classify_notice,
)
from app.classifier.position_matcher import (
    PositionMatchResult,
    match_target_positions,
    normalize_unicode_text,
)
from app.classifier.vacancy_extractor import (
    ExtractedVacancyFields,
    extract_vacancy_fields,
    identify_government_level,
)

__all__ = [
    "ClassificationDecision",
    "ExtractedDateField",
    "ExtractedVacancyFields",
    "NoticeClassification",
    "PositionMatchResult",
    "VacancyIntelligenceReport",
    "analyze_document",
    "classify_notice",
    "extract_vacancy_dates",
    "extract_vacancy_fields",
    "identify_government_level",
    "match_target_positions",
    "normalize_unicode_text",
    "parse_single_date",
]
