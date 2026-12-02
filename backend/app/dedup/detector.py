"""Multi-signal duplicate and modified advertisement detection engine."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal

from app.classifier.position_matcher import normalize_unicode_text


@dataclass(frozen=True)
class DedupCandidate:
    """Normalized signals used to compare an incoming notice/vacancy against existing records."""

    record_id: str
    pdf_sha256: str
    source_url: str
    pdf_url: str
    advertisement_number: str | None = None
    position_name: str | None = None
    organization: str | None = None
    publication_date: str | None = None  # Prefer BS or AD YYYY-MM-DD


@dataclass
class IndexedNotice:
    """Stored notice fingerprint and preserved official source references."""

    record_id: str
    pdf_sha256: str
    advertisement_number: str | None
    position_name: str | None
    organization: str | None
    publication_date: str | None
    source_references: list[dict[str, str]] = field(default_factory=list)


@dataclass(frozen=True)
class DuplicateCheckResult:
    """Outcome of checking a candidate against known advertisements."""

    status: Literal["NEW", "EXACT_DUPLICATE", "CROSS_PORTAL_DUPLICATE", "MODIFIED"]
    matched_record_id: str | None
    match_reasons: tuple[str, ...]
    preserved_source_references: tuple[dict[str, str], ...]


def _norm(val: str | None) -> str:
    return normalize_unicode_text(val or "").lower()


class DuplicateDetector:
    """Detects exact duplicates, cross-portal mirrors, and modified notices."""

    def __init__(self) -> None:
        self._by_id: dict[str, IndexedNotice] = {}
        self._by_sha256: dict[str, str] = {}
        self._by_source_url: dict[str, str] = {}
        self._by_composite_key: dict[tuple[str, str, str], str] = {}

    def register(self, candidate: DedupCandidate) -> IndexedNotice:
        """Index a newly accepted notice or update an existing record's source references."""
        ref = {"source_url": candidate.source_url, "pdf_url": candidate.pdf_url}
        existing = self._by_id.get(candidate.record_id)
        if existing:
            if ref not in existing.source_references:
                existing.source_references.append(ref)
            existing.pdf_sha256 = candidate.pdf_sha256
            if candidate.pdf_sha256:
                self._by_sha256[candidate.pdf_sha256] = existing.record_id
            return existing

        entry = IndexedNotice(
            record_id=candidate.record_id,
            pdf_sha256=candidate.pdf_sha256,
            advertisement_number=_norm(candidate.advertisement_number) or None,
            position_name=_norm(candidate.position_name) or None,
            organization=_norm(candidate.organization) or None,
            publication_date=_norm(candidate.publication_date) or None,
            source_references=[ref],
        )
        self._by_id[candidate.record_id] = entry
        if candidate.pdf_sha256:
            self._by_sha256[candidate.pdf_sha256] = candidate.record_id
        if candidate.source_url:
            self._by_source_url[_norm(candidate.source_url)] = candidate.record_id
        comp = self._composite_key(candidate)
        if comp is not None:
            self._by_composite_key[comp] = candidate.record_id
        return entry

    @staticmethod
    def _composite_key(candidate: DedupCandidate) -> tuple[str, str, str] | None:
        ad = _norm(candidate.advertisement_number)
        pos = _norm(candidate.position_name)
        pub = _norm(candidate.publication_date)
        org = _norm(candidate.organization)
        if ad and pos and (pub or org):
            return (ad, pos, pub or org)
        return None

    def check(self, candidate: DedupCandidate) -> DuplicateCheckResult:
        """Evaluate duplicate / cross-portal / modified status and preserve source refs."""
        new_ref = {"source_url": candidate.source_url, "pdf_url": candidate.pdf_url}

        # 1. Exact PDF SHA-256 match (same portal or cross-portal mirror)
        if candidate.pdf_sha256 and candidate.pdf_sha256 in self._by_sha256:
            matched_id = self._by_sha256[candidate.pdf_sha256]
            existing = self._by_id[matched_id]
            refs = list(existing.source_references)
            is_new_url = new_ref not in refs
            if is_new_url:
                refs.append(new_ref)
                existing.source_references = refs
            status: Literal["EXACT_DUPLICATE", "CROSS_PORTAL_DUPLICATE"] = (
                "CROSS_PORTAL_DUPLICATE" if is_new_url else "EXACT_DUPLICATE"
            )
            return DuplicateCheckResult(
                status=status,
                matched_record_id=matched_id,
                match_reasons=("pdf_sha256",),
                preserved_source_references=tuple(refs),
            )

        # 2. Same source URL with different PDF hash -> MODIFIED notice
        norm_url = _norm(candidate.source_url)
        if norm_url and norm_url in self._by_source_url:
            matched_id = self._by_source_url[norm_url]
            existing = self._by_id[matched_id]
            refs = list(existing.source_references)
            if new_ref not in refs:
                refs.append(new_ref)
            return DuplicateCheckResult(
                status="MODIFIED",
                matched_record_id=matched_id,
                match_reasons=("source_url_changed_hash",),
                preserved_source_references=tuple(refs),
            )

        # 3. Cross-portal advertisement metadata match (adNo + position + date/org)
        comp = self._composite_key(candidate)
        if comp is not None and comp in self._by_composite_key:
            matched_id = self._by_composite_key[comp]
            existing = self._by_id[matched_id]
            refs = list(existing.source_references)
            if new_ref not in refs:
                refs.append(new_ref)
                existing.source_references = refs
            same_org = _norm(candidate.organization) == (existing.organization or "")
            if same_org:
                return DuplicateCheckResult(
                    status="MODIFIED",
                    matched_record_id=matched_id,
                    match_reasons=("advertisement_number", "position_name", "organization"),
                    preserved_source_references=tuple(refs),
                )
            return DuplicateCheckResult(
                status="CROSS_PORTAL_DUPLICATE",
                matched_record_id=matched_id,
                match_reasons=("advertisement_number", "position_name", "publication_date"),
                preserved_source_references=tuple(refs),
            )

        return DuplicateCheckResult(
            status="NEW",
            matched_record_id=None,
            match_reasons=(),
            preserved_source_references=(new_ref,),
        )
