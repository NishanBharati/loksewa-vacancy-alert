"""Unicode-normalized matching for Computer Operator & Assistant Computer Operator."""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass

DEVANAGARI_DIGITS = str.maketrans("०१२३४५६७८९", "0123456789")
ZERO_WIDTH_RE = re.compile(r"[\u200b\u200c\u200d\ufeff]")
WHITESPACE_RE = re.compile(r"\s+")

# Normalize Devanagari spelling variants (anusvara vs half-ma, ya vs y, o vs au, etc.)
_COMP_NP = r"क[\u0902\u092e\u094d]+प[\u094d\u092f\u0942\u0941]+ट[\u0930]+"
_OP_NP = r"(?:अपरेटर|अप्रेटर|ऑपरेटर|अपेरेटर)"
_ASST_NP = r"सहायक"

ASSISTANT_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(rf"{_ASST_NP}\s+{_COMP_NP}\s+{_OP_NP}(?:\s+पद)?"),
    re.compile(r"\bassistant\s+computer\s+operator(?:\s+post)?\b", re.IGNORECASE),
    re.compile(r"\basst\.?\s+computer\s+operator(?:\s+post)?\b", re.IGNORECASE),
)

SENIOR_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(rf"(?<!{_ASST_NP}\s){_COMP_NP}\s+{_OP_NP}(?:\s+पद)?"),
    re.compile(r"(?<!assistant\s)(?<!asst\.\s)(?<!asst\s)\bcomputer[\s\-]+operator(?:\s+post)?\b", re.IGNORECASE),
)


@dataclass(frozen=True)
class PositionMatchResult:
    """Matched target roles and normalized surface phrases."""

    matched_positions: tuple[str, ...]
    matched_phrases: tuple[str, ...]
    position_name_np: str | None
    position_name_en: str | None


def normalize_unicode_text(text: str) -> str:
    """Apply NFC Unicode normalization, strip zero-width joiners, and collapse spaces."""
    if not text:
        return ""
    nfc = unicodedata.normalize("NFC", text)
    cleaned = ZERO_WIDTH_RE.sub("", nfc)
    # Normalize Nepali danda and half-spaces gently while preserving line breaks when needed
    return WHITESPACE_RE.sub(" ", cleaned).strip()


def match_target_positions(text: str) -> PositionMatchResult:
    """Detect Computer Operator and Assistant Computer Operator with spelling tolerance."""
    normalized = normalize_unicode_text(text)
    if not normalized:
        return PositionMatchResult((), (), None, None)

    matched_phrases: list[str] = []
    has_assistant = False
    has_senior = False

    # Mask assistant occurrences first so "सहायक कम्प्युटर अपरेटर" doesn't also trigger senior
    masked = normalized
    for pat in ASSISTANT_PATTERNS:
        for match in pat.finditer(normalized):
            has_assistant = True
            phrase = match.group(0).strip()
            if phrase not in matched_phrases:
                matched_phrases.append(phrase)
        masked = pat.sub(" __ASSISTANT_MATCHED__ ", masked)

    for pat in SENIOR_PATTERNS:
        for match in pat.finditer(masked):
            has_senior = True
            phrase = match.group(0).strip()
            if phrase not in matched_phrases:
                matched_phrases.append(phrase)

    positions: list[str] = []
    if has_senior:
        positions.append("computer_operator")
    if has_assistant:
        positions.append("assistant_computer_operator")

    pos_np: str | None = None
    pos_en: str | None = None
    if has_senior and not has_assistant:
        pos_np = "कम्प्युटर अपरेटर"
        pos_en = "Computer Operator"
    elif has_assistant and not has_senior:
        pos_np = "सहायक कम्प्युटर अपरेटर"
        pos_en = "Assistant Computer Operator"
    elif has_senior and has_assistant:
        pos_np = "कम्प्युटर अपरेटर / सहायक कम्प्युटर अपरेटर"
        pos_en = "Computer Operator / Assistant Computer Operator"

    return PositionMatchResult(
        matched_positions=tuple(positions),
        matched_phrases=tuple(matched_phrases),
        position_name_np=pos_np,
        position_name_en=pos_en,
    )
