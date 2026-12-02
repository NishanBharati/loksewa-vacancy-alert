"""8-category notice classifier separating new vacancies from exam/result notices."""

from __future__ import annotations

import re
from dataclasses import dataclass
from enum import Enum

from app.classifier.position_matcher import normalize_unicode_text


class NoticeClassification(str, Enum):
    NEW_VACANCY = "NEW_VACANCY"
    EXAM_SCHEDULE = "EXAM_SCHEDULE"
    EXAM_CENTRE = "EXAM_CENTRE"
    RESULT = "RESULT"
    RECOMMENDATION = "RECOMMENDATION"
    SYLLABUS = "SYLLABUS"
    OTHER_NOTICE = "OTHER_NOTICE"
    UNCERTAIN = "UNCERTAIN"


@dataclass(frozen=True)
class ClassificationDecision:
    """Output of notice classification with confidence and matched signals."""

    classification: NoticeClassification
    confidence: float
    matched_signals: tuple[str, ...]
    reason: str


_RULES: list[tuple[NoticeClassification, tuple[re.Pattern[str], ...], str]] = [
    (
        NoticeClassification.RECOMMENDATION,
        (
            re.compile(
                r"(?:अन्तिम|उम्मेदवार|स्थायी\s+नियुक्तिका\s+लागि|नियुक्तिको?\s+लागि|वैकल्पिक(?:\s+उम्मेदवार)?)\s+सिफारिस|"
                r"सिफारिस\s+(?:नामावली|सम्बन्धी|सूचना)|अन्तिम\s+योग्यताक्रम|वैकल्पिक\s+योग्यताक्रम"
            ),
            re.compile(r"\brecommendation\b|\brecommended\s+candidates?\b", re.IGNORECASE),
        ),
        "Recommendation / merit-order notice signals detected.",
    ),
    (
        NoticeClassification.RESULT,
        (
            re.compile(
                r"लिखित\s+परीक्षाको?\s*नतिजा|नतिजा\s+प्रकाशन|अन्तिम\s+नतिजा|स्वीकृत\s+नामावली|पुनर्योग\s+नतिजा"
            ),
            re.compile(r"\bwritten\s+(?:exam\s+)?result\b|\bfinal\s+result\b|\baccepted\s+name\s*list\b", re.IGNORECASE),
        ),
        "Examination result / shortlisting signals detected.",
    ),
    (
        NoticeClassification.EXAM_CENTRE,
        (
            re.compile(r"परीक्षा\s*(?:केन्द्र|भवन)\s*(?:कायम|तोकिएको|सम्बन्धी)"),
            re.compile(r"\bexam(?:ination)?\s*cent(?:er|re)\b", re.IGNORECASE),
        ),
        "Examination centre assignment signals detected.",
    ),
    (
        NoticeClassification.EXAM_SCHEDULE,
        (
            re.compile(
                r"परीक्षा\s*(?:कार्यक्रम|तालिका)\s*(?:तोकिएको|सम्बन्धी|प्रकाशन)|प्रयोगात्मक\s+परीक्षा\s+(?:कार्यक्रम|सञ्चालन)|अन्तर्वार्ता\s+(?:कार्यक्रम|तालिका)"
            ),
            re.compile(r"\bexam(?:ination)?\s*(?:schedule|routine|program)\b|\bskill\s+test\s+schedule\b", re.IGNORECASE),
        ),
        "Examination schedule / routine signals detected.",
    ),
    (
        NoticeClassification.SYLLABUS,
        (
            re.compile(r"पाठ्यक्रम\s*(?:परिमार्जन|संशोधन|सम्बन्धी|लागू)?"),
            re.compile(r"\bsyllabus\b|\bcurriculum\b", re.IGNORECASE),
        ),
        "Syllabus / curriculum signals detected.",
    ),
    (
        NoticeClassification.OTHER_NOTICE,
        (
            re.compile(
                r"विज्ञापन\s+रद्द|विज्ञापन\s+स्थगन|स्थगित\s+गरिएको|विज्ञापन\s+प्रकाशन\s+नभएको|"
                r"दरभाउपत्र|बोलपत्र|प्रेस\s+विज्ञप्ति|कार्वाही\s+गरिएको|वार्षिक\s+कार्यतालिका"
            ),
            re.compile(r"\bpress\s+release\b|\btender\b|\bprocurement\b|\bcancell?ed\b", re.IGNORECASE),
        ),
        "Non-vacancy administrative / cancellation / procurement notice detected.",
    ),
    (
        NoticeClassification.NEW_VACANCY,
        (
            re.compile(
                r"दरखास्त\s+आह्वान|अनलाइन\s+दरखास्त|दोब्बर\s+दस्तुर|पदपूर्ति\s+(?:गर्नुपर्ने|सम्बन्धी\s+विज्ञापन)|"
                r"खुला\s+तथा\s+समावेशी\s+प्रतियोगितात्मक\s+(?:लिखित\s+)?परीक्षाको\s+विज्ञापन|"
                r"परीक्षा\s+दस्तुर|पद\s+(?:सङ्ख्या|संख्या)|(?:स्वीकृत\s+)?दरखास्त\s+दिने\s+अन्तिम\s+मिति"
            ),
            re.compile(
                r"\bvacancy\s+(?:announcement|notice)\b|\bapplication\s+deadline\b|\bdouble\s+fee\b|\bopen\s+and\s+inclusive\b",
                re.IGNORECASE,
            ),
        ),
        "New recruitment / vacancy advertisement signals detected.",
    ),
]


def classify_notice(
    *,
    title: str,
    extracted_text: str = "",
    extraction_status: str = "success",
    source_notice_type_hint: str | None = None,
) -> ClassificationDecision:
    """Classify a document into one of the 8 canonical notice categories."""
    norm_title = normalize_unicode_text(title)
    norm_body = normalize_unicode_text(extracted_text)
    combined = f"{norm_title}\n{norm_body}".strip()

    if not combined or (
        extraction_status in {"ocr_unavailable", "failed"} and len(norm_title) < 12
    ):
        return ClassificationDecision(
            classification=NoticeClassification.UNCERTAIN,
            confidence=0.15,
            matched_signals=(),
            reason="Insufficient extracted text or OCR unavailable; manual review required.",
        )

    # 1. Check explicit non-vacancy categories BEFORE NEW_VACANCY so mentions of
    #    target positions inside exam/result notices never misclassify as NEW_VACANCY.
    matched_by_cat: dict[NoticeClassification, list[str]] = {}
    for category, patterns, _ in _RULES:
        hits: list[str] = []
        for pat in patterns:
            for m in pat.finditer(combined):
                val = m.group(0).strip()
                if val not in hits:
                    hits.append(val)
        if hits:
            matched_by_cat[category] = hits

    non_vacancy_priority = (
        NoticeClassification.RECOMMENDATION,
        NoticeClassification.RESULT,
        NoticeClassification.EXAM_CENTRE,
        NoticeClassification.EXAM_SCHEDULE,
        NoticeClassification.SYLLABUS,
        NoticeClassification.OTHER_NOTICE,
    )

    for cat in non_vacancy_priority:
        if cat in matched_by_cat:
            hits = matched_by_cat[cat]
            # Higher confidence if signal also appears in the title
            in_title = any(
                any(pat.search(norm_title) for pat in patterns)
                for rule_cat, patterns, _ in _RULES
                if rule_cat == cat
            )
            conf = 0.92 if in_title or len(hits) >= 2 else 0.80
            reason = next(r for c, _, r in _RULES if c == cat)
            return ClassificationDecision(
                classification=cat,
                confidence=conf,
                matched_signals=tuple(hits[:8]),
                reason=reason,
            )

    # 2. Check NEW_VACANCY signals
    if NoticeClassification.NEW_VACANCY in matched_by_cat:
        hits = matched_by_cat[NoticeClassification.NEW_VACANCY]
        conf = 0.90 if len(hits) >= 2 else 0.78
        if extraction_status in {"partial", "ocr_unavailable"}:
            conf = min(conf, 0.72)
        return ClassificationDecision(
            classification=NoticeClassification.NEW_VACANCY,
            confidence=conf,
            matched_signals=tuple(hits[:8]),
            reason="New vacancy advertisement signals detected.",
        )

    # 3. Title/crawler hint fallback when body text is sparse (e.g. scanned PDF awaiting OCR)
    if extraction_status in {"ocr_unavailable", "partial", "failed"}:
        if source_notice_type_hint == "exam_notice":
            return ClassificationDecision(
                classification=NoticeClassification.EXAM_SCHEDULE,
                confidence=0.55,
                matched_signals=(source_notice_type_hint,),
                reason="Classified conservatively from portal section while scanned PDF awaits OCR.",
            )
        return ClassificationDecision(
            classification=NoticeClassification.UNCERTAIN,
            confidence=0.35,
            matched_signals=(),
            reason=f"Extraction status '{extraction_status}' prevented confident classification.",
        )

    # Generic fallback check for short advertisement titles containing "विज्ञापन"
    if "विज्ञापन" in norm_title or "advertisement" in norm_title.lower():
        return ClassificationDecision(
            classification=NoticeClassification.NEW_VACANCY,
            confidence=0.65,
            matched_signals=("विज्ञापन",),
            reason="Advertisement keyword in title without conflicting exam/result signals.",
        )

    return ClassificationDecision(
        classification=NoticeClassification.OTHER_NOTICE,
        confidence=0.60,
        matched_signals=(),
        reason="No vacancy, exam, result, recommendation, or syllabus indicators matched.",
    )
