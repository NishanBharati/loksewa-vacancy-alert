"""Shared parser for Nepal Government GIWMS provincial PSC portals."""

from __future__ import annotations

import logging

import requests
from bs4 import BeautifulSoup

from crawler.config.sources import SourceConfig
from crawler.extractors.ad_number_extractor import extract_advertisement_number
from crawler.extractors.date_parser import normalize_dates
from crawler.sources.base import (
    BaseSourceCrawler,
    PoliteHttpClient,
    RawNoticeEntry,
    normalize_url,
)

logger = logging.getLogger(__name__)


def classify_giwms_category(category_url: str, title: str) -> str:
    low = f"{category_url} {title}".lower()
    if "advertisement" in low or "information-of-advertising" in low or "विज्ञापन" in title:
        return "advertisement"
    if "exam" in low or "test-center" in low or "परीक्षा" in title:
        return "exam_notice"
    if "result" in low or "नतिजा" in title:
        return "result"
    if "recommendation" in low or "सिफारिस" in title:
        return "recommendation"
    return "general_notice"


class GiwmsCategoryCrawler(BaseSourceCrawler):
    """Base crawler for GIWMS-based provincial PSC sites (Koshi, Madhesh, Bagmati, Karnali)."""

    def __init__(self, config: SourceConfig, http_client: PoliteHttpClient) -> None:
        super().__init__(config, http_client)

    def _extract_pdf_from_detail(self, detail_url: str) -> str:
        try:
            resp = self.http.get(detail_url)
            if resp.status_code >= 400:
                return ""
            soup = BeautifulSoup(resp.text, "html.parser")
            for a in soup.find_all("a", href=True):
                href = a["href"].strip()
                if ".pdf" in href.lower():
                    return normalize_url(detail_url, href)
            for el in soup.find_all(["iframe", "embed", "object"]):
                src = (el.get("src") or el.get("data") or "").strip()
                if ".pdf" in src.lower():
                    return normalize_url(detail_url, src.split("#")[0])
        except (requests.RequestException, ValueError, RuntimeError) as exc:
            logger.debug("Failed detail PDF lookup at %s: %s", detail_url, exc)
        return ""

    def parse_category_html(
        self,
        html: str,
        *,
        category_url: str,
        resolve_missing_pdf: bool = True,
    ) -> list[RawNoticeEntry]:
        soup = BeautifulSoup(html, "html.parser")
        rows = soup.select("table tbody tr")
        entries: list[RawNoticeEntry] = []

        for tr in rows:
            tds = tr.find_all("td")
            if len(tds) < 4:
                continue

            title = " ".join(tds[1].get_text(" ", strip=True).split())
            if not title:
                continue

            raw_date = " ".join(tds[2].get_text(" ", strip=True).split())
            dates = normalize_dates(bs_raw=raw_date)

            pdf_link = tds[3].find("a", href=True)
            pdf_url = normalize_url(category_url, pdf_link["href"]) if pdf_link else ""

            detail_url = category_url
            if len(tds) >= 5:
                detail_link = tds[4].find("a", href=True)
                if detail_link and detail_link["href"].strip():
                    detail_url = normalize_url(category_url, detail_link["href"])

            if not pdf_url and resolve_missing_pdf and detail_url != category_url:
                pdf_url = self._extract_pdf_from_detail(detail_url)

            if not pdf_url:
                continue

            ad_no = extract_advertisement_number(title)
            entries.append(
                RawNoticeEntry(
                    source_id=self.config.source_id,
                    title=title,
                    notice_type=classify_giwms_category(category_url, title),
                    government_level=self.config.government_level,
                    province=self.config.province,
                    organization=self.config.source_name,
                    source_url=detail_url,
                    pdf_url=pdf_url,
                    published_date_bs=dates.bs,
                    published_date_ad=dates.ad,
                    advertisement_number=ad_no,
                    raw_metadata={
                        "category_url": category_url,
                        "raw_date": raw_date,
                    },
                )
            )

        return entries

    def discover_notices(self, max_items: int | None = None) -> list[RawNoticeEntry]:
        entries: list[RawNoticeEntry] = []
        seen_keys: set[tuple[str, str]] = set()
        succeeded_pages = 0
        last_exc: Exception | None = None

        for category_url in self.config.notice_page_urls:
            try:
                resp = self.http.get(category_url)
                resp.raise_for_status()
            except requests.RequestException as exc:
                last_exc = exc
                logger.warning(
                    "Skipping unavailable GIWMS category %s for %s: %s",
                    category_url,
                    self.config.source_id,
                    exc,
                )
                continue
            succeeded_pages += 1
            parsed_rows = self.parse_category_html(
                resp.text,
                category_url=category_url,
                resolve_missing_pdf=True,
            )
            for item in parsed_rows:
                dedup_key = (item.source_url, item.pdf_url)
                if dedup_key in seen_keys:
                    continue
                seen_keys.add(dedup_key)
                entries.append(item)
                if max_items is not None and len(entries) >= max_items:
                    return entries

        if succeeded_pages == 0 and last_exc is not None:
            raise last_exc

        return entries
