"""Strict Bikram Sambat (BS) and Gregorian (AD) date processing without guessing."""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import date

import nepali_datetime

from app.classifier.position_matcher import DEVANAGARI_DIGITS, normalize_unicode_text

NEPALI_MONTHS: dict[str, int] = {
    "बैशाख": 1,
    "वैशाख": 1,
    "baisakh": 1,
    "baishakh": 1,
    "जेठ": 2,
    "जेष्ठ": 2,
    "jeth": 2,
    "jestha": 2,
    "असार": 3,
    "आषाढ": 3,
    "asar": 3,
    "ashadh": 3,
    "साउन": 4,
    "श्रावण": 4,
    "saun": 4,
    "shrawan": 4,
    "भदौ": 5,
    "भाद्र": 5,
    "bhadau": 5,
    "bhadra": 5,
    "असोज": 6,
    "आश्विन": 6,
    "asoj": 6,
    "ashwin": 6,
    "कात्तिक": 7,
    "कार्तिक": 7,
    "kartik": 7,
    "मंसिर": 8,
    "मङ्सिर": 8,
    "मार्ग": 8,
    "mangsir": 8,
    "पुस": 9,
    "पुष": 9,
    "पौष": 9,
    "poush": 9,
    "pus": 9,
    "माघ": 10,
    "magh": 10,
    "फागुन": 11,
    "फाल्गुन": 11,
    "फाल्गुण": 11,
    "falgun": 11,
    "phagun": 11,
    "चैत": 12,
    "चैत्र": 12,
    "chaitra": 12,
    "chait": 12,
}

_MONTH_NAMES_PATTERN = "|".join(
    sorted(NEPALI_MONTHS.keys(), key=len, reverse=True)
)


@dataclass(frozen=True)
class ExtractedDateField:
    """Stores original raw text separately from normalized BS/AD dates and ambiguity."""

    raw_text: str | None = None
    bs: str | None = None
    ad: str | None = None
    is_ambiguous: bool = False
    ambiguity_reason: str | None = None


def to_ascii_digits(text: str) -> str:
    return text.translate(DEVANAGARI_DIGITS)


def _convert_bs_to_ad(year: int, month: int, day: int) -> tuple[str | None, str | None]:
    try:
        bs_obj = nepali_datetime.date(year, month, day)
        ad_obj = bs_obj.to_datetime_date()
        return f"{bs_obj.year:04d}-{bs_obj.month:02d}-{bs_obj.day:02d}", ad_obj.isoformat()
    except (ValueError, OverflowError) as exc:
        return None, f"Invalid BS calendar date ({year}-{month:02d}-{day:02d}): {exc}"


def _convert_ad_to_bs(year: int, month: int, day: int) -> tuple[str | None, str | None]:
    try:
        ad_obj = date(year, month, day)
        bs_obj = nepali_datetime.date.from_datetime_date(ad_obj)
        return f"{bs_obj.year:04d}-{bs_obj.month:02d}-{bs_obj.day:02d}", ad_obj.isoformat()
    except (ValueError, OverflowError) as exc:
        return None, f"Invalid AD calendar date ({year}-{month:02d}-{day:02d}): {exc}"


def parse_single_date(raw_text: str | None) -> ExtractedDateField:
    """Parse a date string strictly; never guesses missing years or invalid dates."""
    if not raw_text or not raw_text.strip():
        return ExtractedDateField()

    raw_clean = normalize_unicode_text(raw_text)
    ascii_text = to_ascii_digits(raw_clean)

    # 1. Numeric YYYY-MM-DD / YYYY/MM/DD / YYYY.MM.DD / YYYY।MM।DD
    num_match = re.search(r"(\d{4})[-/.\u0964](\d{1,2})[-/.\u0964](\d{1,2})", ascii_text)
    if num_match:
        y, m, d = int(num_match.group(1)), int(num_match.group(2)), int(num_match.group(3))
        if y >= 2070:
            bs_val, second = _convert_bs_to_ad(y, m, d)
            if bs_val is None:
                return ExtractedDateField(
                    raw_text=raw_clean,
                    is_ambiguous=True,
                    ambiguity_reason=second,
                )
            return ExtractedDateField(raw_text=raw_clean, bs=bs_val, ad=second)
        if 2000 <= y <= 2060:
            bs_val, ad_or_err = _convert_ad_to_bs(y, m, d)
            if bs_val is None:
                return ExtractedDateField(
                    raw_text=raw_clean,
                    is_ambiguous=True,
                    ambiguity_reason=ad_or_err,
                )
            return ExtractedDateField(raw_text=raw_clean, bs=bs_val, ad=ad_or_err)
        return ExtractedDateField(
            raw_text=raw_clean,
            is_ambiguous=True,
            ambiguity_reason=f"Ambiguous calendar year '{y}' in date '{raw_clean}'.",
        )

    # 2. Month-name with explicit 4-digit year ("असोज 26, 2083" or "2082 चैत 27")
    m_first = re.search(
        rf"({_MONTH_NAMES_PATTERN})\s+(\d{{1,2}})\s*,?\s*(\d{{4}})",
        ascii_text,
        re.IGNORECASE,
    )
    if m_first:
        m = NEPALI_MONTHS.get(m_first.group(1).lower()) or NEPALI_MONTHS.get(m_first.group(1))
        d = int(m_first.group(2))
        y = int(m_first.group(3))
        if m:
            bs_val, ad_or_err = _convert_bs_to_ad(y, m, d)
            if bs_val is None:
                return ExtractedDateField(
                    raw_text=raw_clean,
                    is_ambiguous=True,
                    ambiguity_reason=ad_or_err,
                )
            return ExtractedDateField(raw_text=raw_clean, bs=bs_val, ad=ad_or_err)

    y_first = re.search(
        rf"(\d{{4}})\s+({_MONTH_NAMES_PATTERN})\s+(\d{{1,2}})",
        ascii_text,
        re.IGNORECASE,
    )
    if y_first:
        y = int(y_first.group(1))
        m = NEPALI_MONTHS.get(y_first.group(2).lower()) or NEPALI_MONTHS.get(y_first.group(2))
        d = int(y_first.group(3))
        if m:
            bs_val, ad_or_err = _convert_bs_to_ad(y, m, d)
            if bs_val is None:
                return ExtractedDateField(
                    raw_text=raw_clean,
                    is_ambiguous=True,
                    ambiguity_reason=ad_or_err,
                )
            return ExtractedDateField(raw_text=raw_clean, bs=bs_val, ad=ad_or_err)

    # 3. Month + day WITHOUT year (e.g., "माघ 15 गते") -> NEVER guess year!
    if re.search(rf"({_MONTH_NAMES_PATTERN})\s+\d{{1,2}}", ascii_text, re.IGNORECASE):
        return ExtractedDateField(
            raw_text=raw_clean,
            is_ambiguous=True,
            ambiguity_reason="Missing calendar year; refusing to guess current BS year.",
        )

    return ExtractedDateField(
        raw_text=raw_clean,
        is_ambiguous=True,
        ambiguity_reason=f"Unrecognized date format: '{raw_clean}'.",
    )


def _extract_labeled_date(text: str, patterns: tuple[re.Pattern[str], ...]) -> ExtractedDateField | None:
    ascii_text = to_ascii_digits(normalize_unicode_text(text))
    for pat in patterns:
        m = pat.search(ascii_text)
        if m:
            snippet = m.group(1).strip()
            return parse_single_date(snippet)
    return None


_PUB_DATE_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(
        rf"(?:प्रकाशित\s*मिति|प्रकाशन\s*मिति|सूचना\s*प्रकाशन\s*मिति|Published\s*(?:Date|On)?)"
        rf"\s*[:.\-]?\s*([^\n,;]+?\d{{4}}[^\n,;]*|\d{{4}}[-/.\u0964]\d{{1,2}}[-/.\u0964]\d{{1,2}}|({_MONTH_NAMES_PATTERN})\s+\d{{1,2}}(?:\s*,?\s*\d{{4}})?)",
        re.IGNORECASE,
    ),
)

_DEADLINE_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(
        rf"(?:दरखास्त\s*दिने\s*अन्तिम\s*मिति|अन्तिम\s*मिति|सिंगल\s*दस्तुर\s*मिति|Application\s*Deadline|Last\s*Date\s*(?:to\s*Apply)?)"
        rf"\s*[:.\-]?\s*([^\n,;]+?\d{{4}}[^\n,;]*|\d{{4}}[-/.\u0964]\d{{1,2}}[-/.\u0964]\d{{1,2}}|({_MONTH_NAMES_PATTERN})\s+\d{{1,2}}(?:\s*,?\s*\d{{4}})?)",
        re.IGNORECASE,
    ),
)

_DOUBLE_FEE_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(
        rf"(?:दोब्बर\s*दस्तुर\s*(?:तिरी\s*)?(?:दरखास्त\s*दिने\s*)?(?:अन्तिम\s*)?मिति|Double\s*Fee\s*Deadline)"
        rf"\s*[:.\-]?\s*([^\n,;]+?\d{{4}}[^\n,;]*|\d{{4}}[-/.\u0964]\d{{1,2}}[-/.\u0964]\d{{1,2}}|({_MONTH_NAMES_PATTERN})\s+\d{{1,2}}(?:\s*,?\s*\d{{4}})?)",
        re.IGNORECASE,
    ),
)


def extract_vacancy_dates(
    text: str,
    *,
    fallback_pub_bs: str | None = None,
    fallback_pub_ad: str | None = None,
) -> tuple[ExtractedDateField, ExtractedDateField, ExtractedDateField]:
    """Extract publication, application deadline, and double-fee deadline dates."""
    pub = _extract_labeled_date(text, _PUB_DATE_PATTERNS)
    if pub is None:
        if fallback_pub_bs:
            pub = parse_single_date(fallback_pub_bs)
        elif fallback_pub_ad:
            pub = parse_single_date(fallback_pub_ad)
        else:
            pub = ExtractedDateField()

    deadline = _extract_labeled_date(text, _DEADLINE_PATTERNS) or ExtractedDateField()
    double_fee = _extract_labeled_date(text, _DOUBLE_FEE_PATTERNS) or ExtractedDateField()
    return pub, deadline, double_fee
