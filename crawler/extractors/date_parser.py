"""Bikram Sambat (BS) and Gregorian (AD) date normalization utilities."""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import date

import nepali_datetime

DEVANAGARI_DIGITS = str.maketrans("०१२३४५६७८९", "0123456789")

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


@dataclass(frozen=True)
class NormalizedDatePair:
    """Normalized Bikram Sambat and Gregorian date strings (YYYY-MM-DD)."""

    bs: str | None
    ad: str | None


def to_ascii_digits(text: str) -> str:
    """Translate Devanagari numerals to ASCII digits."""
    return text.translate(DEVANAGARI_DIGITS)


def _bs_to_ad_str(year: int, month: int, day: int) -> str | None:
    try:
        bs_date = nepali_datetime.date(year, month, day)
        ad_date = bs_date.to_datetime_date()
        return ad_date.isoformat()
    except (ValueError, OverflowError):
        return None


def _ad_to_bs_str(year: int, month: int, day: int) -> str | None:
    try:
        ad_date = date(year, month, day)
        bs_date = nepali_datetime.date.from_datetime_date(ad_date)
        return f"{bs_date.year:04d}-{bs_date.month:02d}-{bs_date.day:02d}"
    except (ValueError, OverflowError):
        return None


def parse_bs_date_string(raw: str | None) -> NormalizedDatePair:
    """Parse Nepali or numeric BS dates (e.g. 'असोज २६, २०८३', '२०८२ चैत २७', '2083-07-25')."""
    if not raw or not raw.strip():
        return NormalizedDatePair(bs=None, ad=None)

    normalized = to_ascii_digits(raw).strip()

    # 1. Numeric YYYY-MM-DD / YYYY/MM/DD / YYYY.MM.DD / YYYY।MM।DD
    numeric_match = re.search(r"(\d{4})[-/.\u0964](\d{1,2})[-/.\u0964](\d{1,2})", normalized)
    if numeric_match:
        y, m, d = (int(numeric_match.group(1)), int(numeric_match.group(2)), int(numeric_match.group(3)))
        if y >= 2070:
            bs_str = f"{y:04d}-{m:02d}-{d:02d}"
            return NormalizedDatePair(bs=bs_str, ad=_bs_to_ad_str(y, m, d))
        if 2010 <= y <= 2050:
            ad_str = f"{y:04d}-{m:02d}-{d:02d}"
            return NormalizedDatePair(bs=_ad_to_bs_str(y, m, d), ad=ad_str)

    # 2. Month-name formats: "असोज 26, 2083" or "2082 चैत 27"
    month_pattern = "|".join(sorted(NEPALI_MONTHS.keys(), key=len, reverse=True))
    m_first = re.search(rf"({month_pattern})\s+(\d{{1,2}})\s*,?\s*(\d{{4}})", normalized, re.IGNORECASE)
    if m_first:
        m = NEPALI_MONTHS.get(m_first.group(1).lower()) or NEPALI_MONTHS.get(m_first.group(1))
        d = int(m_first.group(2))
        y = int(m_first.group(3))
        if m:
            bs_str = f"{y:04d}-{m:02d}-{d:02d}"
            return NormalizedDatePair(bs=bs_str, ad=_bs_to_ad_str(y, m, d))

    y_first = re.search(rf"(\d{{4}})\s+({month_pattern})\s+(\d{{1,2}})", normalized, re.IGNORECASE)
    if y_first:
        y = int(y_first.group(1))
        m = NEPALI_MONTHS.get(y_first.group(2).lower()) or NEPALI_MONTHS.get(y_first.group(2))
        d = int(y_first.group(3))
        if m:
            bs_str = f"{y:04d}-{m:02d}-{d:02d}"
            return NormalizedDatePair(bs=bs_str, ad=_bs_to_ad_str(y, m, d))

    return NormalizedDatePair(bs=None, ad=None)


def normalize_dates(*, bs_raw: str | None = None, ad_raw: str | None = None) -> NormalizedDatePair:
    """Combine explicit BS and AD strings and fill in whichever side is missing."""
    bs_val: str | None = None
    ad_val: str | None = None

    if bs_raw:
        parsed_bs = parse_bs_date_string(bs_raw)
        bs_val = parsed_bs.bs
        ad_val = parsed_bs.ad

    if ad_raw:
        parsed_ad = parse_bs_date_string(ad_raw)
        if parsed_ad.ad:
            ad_val = parsed_ad.ad
        if not bs_val and parsed_ad.bs:
            bs_val = parsed_ad.bs

    return NormalizedDatePair(bs=bs_val, ad=ad_val)
