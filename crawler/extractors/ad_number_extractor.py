"""Advertisement number extraction from notice titles, badges, and PDF text."""

from __future__ import annotations

import re

from crawler.extractors.date_parser import to_ascii_digits

_AD_PATTERNS: tuple[re.Pattern[str], ...] = (
    # Explicit prefix + ad number: वि.नं. 7501/082-83, विज्ञापन नं. ६८५-६९०/२०८२-८३, सूचना नं. 37/083-084
    re.compile(
        r"(?:वि\.?\s*नं\.?|विज्ञापन\s*(?:नं\.?|नम्बर)|सूचना\s*नं\.?|Ad(?:vertisement)?\.?\s*No\.?)"
        r"\s*[:.\-]?\s*"
        r"(\d+(?:[-,]\d+)*[/\u0964]\d{2,4}[-]\d{2,4})",
        re.IGNORECASE,
    ),
    # Standalone ad number format like 109-117/082-83 or 16701/083-84 (must not match YYYY/MM/DD dates)
    re.compile(r"(?<![/\d])(\d{2,6}(?:[-,]\d{1,6})*[/\u0964]\d{2,4}[-]\d{2,4})(?![/\d])"),
)


def extract_advertisement_number(text: str | None) -> str | None:
    """Return a normalized ASCII advertisement number if present in text."""
    if not text:
        return None
    normalized = to_ascii_digits(text).replace("\u0964", "/")
    for pattern in _AD_PATTERNS:
        match = pattern.search(normalized)
        if match:
            return match.group(1).strip()
    return None
