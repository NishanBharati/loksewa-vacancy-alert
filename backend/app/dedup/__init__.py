"""Component H: Deterministic & cross-portal duplicate detection engine."""

from app.dedup.detector import (
    DedupCandidate,
    DuplicateCheckResult,
    DuplicateDetector,
    IndexedNotice,
)

__all__ = [
    "DedupCandidate",
    "DuplicateCheckResult",
    "DuplicateDetector",
    "IndexedNotice",
]
