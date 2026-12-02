"""Federal Public Service Commission (psc.gov.np) crawler.

psc.gov.np is a Vue SPA backed by public Laravel JSON endpoints under `/front/`:
  - https://psc.gov.np/front/notices
  - https://psc.gov.np/front/category/notice-advertisement?page=1
  - https://psc.gov.np/front/category/local-level-advertisement?page=1
  - https://psc.gov.np/front/category/notice?page=1
"""

from __future__ import annotations

import logging
from typing import Any
from urllib.parse import urljoin

from crawler.config.sources import SourceConfig
from crawler.extractors.ad_number_extractor import extract_advertisement_number
from crawler.extractors.date_parser import normalize_dates
from crawler.sources.base import BaseSourceCrawler, PoliteHttpClient, RawNoticeEntry

logger = logging.getLogger(__name__)


def _infer_notice_type(section_or_url: str, title: str) -> str:
    low = f"{section_or_url} {title}".lower()
    if "local-level-advertisement" in low or "advertisement" in low or "विज्ञापन" in title:
        return "advertisement"
    if "exam" in low or "परीक्षा केन्द्र" in title or "तालिका" in title:
        return "exam_notice"
    if "result" in low or "नतिजा" in title:
        return "result"
    if "recommend" in low or "सिफारिस" in title:
        return "recommendation"
    return "general_notice"


class FederalPscCrawler(BaseSourceCrawler):
    """Crawler for Federal Public Service Commission (`https://psc.gov.np/`)."""

    def __init__(self, config: SourceConfig, http_client: PoliteHttpClient) -> None:
        super().__init__(config, http_client)

    def _parse_item(
        self,
        item: dict[str, Any],
        *,
        endpoint_url: str,
        section_hint: str,
    ) -> RawNoticeEntry | None:
        title = str(item.get("title_np") or item.get("title") or "").strip()
        if not title:
            return None

        files = item.get("files") or []
        pdf_url = ""
        if isinstance(files, list):
            for f in files:
                if not isinstance(f, dict):
                    continue
                loc = str(f.get("location") or f.get("file_type") or "").strip()
                if loc and loc != "#":
                    pdf_url = urljoin(self.config.source_url, loc)
                    break

        if not pdf_url:
            raw_file_url = str(item.get("file_url") or "").strip()
            if raw_file_url and raw_file_url != "#":
                pdf_url = urljoin(self.config.source_url, raw_file_url)

        if not pdf_url:
            return None

        slug = str(item.get("slug") or item.get("id") or "").strip()
        source_url = (
            urljoin(self.config.source_url, f"/file/{slug}")
            if slug
            else endpoint_url
        )

        dates = normalize_dates(
            bs_raw=str(item.get("upload_date_bs") or "").strip() or None,
            ad_raw=str(item.get("upload_date") or "").strip() or None,
        )
        ad_no = extract_advertisement_number(title)

        return RawNoticeEntry(
            source_id=self.config.source_id,
            title=title,
            notice_type=_infer_notice_type(section_hint, title),
            government_level=self.config.government_level,
            province=self.config.province,
            organization=self.config.source_name,
            source_url=source_url,
            pdf_url=pdf_url,
            published_date_bs=dates.bs,
            published_date_ad=dates.ad,
            advertisement_number=ad_no,
            raw_metadata={
                "federal_id": item.get("id"),
                "category_id": item.get("category_id"),
                "slug": slug,
                "section": section_hint,
                "title_en": item.get("title"),
                "title_np": item.get("title_np"),
            },
        )

    def discover_notices(self, max_items: int | None = None) -> list[RawNoticeEntry]:
        entries: list[RawNoticeEntry] = []
        seen_keys: set[tuple[str, str]] = set()
        headers = {"Accept": "application/json, text/plain, */*"}

        for endpoint_url in self.config.notice_page_urls:
            resp = self.http.get(endpoint_url, headers=headers)
            resp.raise_for_status()
            payload = resp.json()
            data = payload.get("data") if isinstance(payload, dict) else None
            if not isinstance(data, dict):
                logger.warning("Unexpected Federal PSC JSON structure at %s", endpoint_url)
                continue

            raw_groups: list[tuple[str, list[dict[str, Any]]]] = []
            if "children" in data and isinstance(data["children"], dict):
                rows = data["children"].get("data") or []
                if isinstance(rows, list):
                    raw_groups.append((endpoint_url, rows))
            else:
                for key in ("advertisement", "suchana", "press"):
                    group_rows = data.get(key)
                    if isinstance(group_rows, list):
                        raw_groups.append((key, group_rows))

            for section_hint, rows in raw_groups:
                for item in rows:
                    if not isinstance(item, dict):
                        continue
                    parsed = self._parse_item(
                        item,
                        endpoint_url=endpoint_url,
                        section_hint=section_hint,
                    )
                    if not parsed:
                        continue
                    dedup_key = (parsed.source_url, parsed.pdf_url)
                    if dedup_key in seen_keys:
                        continue
                    seen_keys.add(dedup_key)
                    entries.append(parsed)
                    if max_items is not None and len(entries) >= max_items:
                        return entries

        return entries
