"""Gandaki Province Public Service Commission (ppsc.gandaki.gov.np) crawler."""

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


def _classify_gandaki_list(list_url: str, title: str) -> str:
    low = f"{list_url} {title}".lower()
    if "advertisment" in low or "advertisement" in low or "विज्ञापन" in title or "बिज्ञापन" in title:
        return "advertisement"
    if "recommendation" in low or "सिफारिस" in title:
        return "recommendation"
    if "exam" in low or "परीक्षा" in title:
        return "exam_notice"
    if "result" in low or "नतिजा" in title:
        return "result"
    return "general_notice"


class GandakiPscCrawler(BaseSourceCrawler):
    """Crawler for Gandaki Province PSC (`https://ppsc.gandaki.gov.np/`)."""

    def __init__(self, config: SourceConfig, http_client: PoliteHttpClient) -> None:
        super().__init__(config, http_client)

    def _extract_pdf_from_detail(self, detail_url: str) -> str:
        resp = self.http.get(detail_url)
        resp.raise_for_status()
        return self.parse_detail_for_pdf(resp.text, base_url=detail_url)

    @staticmethod
    def parse_detail_for_pdf(html: str, *, base_url: str) -> str:
        soup = BeautifulSoup(html, "html.parser")
        for a in soup.find_all("a", href=True):
            href = a["href"].strip()
            if ".pdf" in href.lower():
                return normalize_url(base_url, href)
        for el in soup.find_all(["embed", "iframe", "object"]):
            src = (el.get("src") or el.get("data") or "").strip()
            if ".pdf" in src.lower() and "docs.google.com/viewer" not in src.lower():
                return normalize_url(base_url, src.split("#")[0])
        return ""

    def parse_list_html(self, html: str, *, list_url: str) -> list[dict[str, str | None]]:
        soup = BeautifulSoup(html, "html.parser")
        items: list[dict[str, str | None]] = []
        for li in soup.select("li.tap-box-list"):
            links = li.find_all("a", href=True)
            if not links:
                continue
            main_link = links[-1]
            detail_url = normalize_url(list_url, main_link["href"])
            paragraphs = main_link.find_all("p")
            title = (
                " ".join(paragraphs[0].get_text(" ", strip=True).split())
                if paragraphs
                else " ".join(main_link.get_text(" ", strip=True).split())
            )
            if not title:
                continue

            date_span = li.select_one("span.nepaliDate")
            english_date = date_span.get("englishdate") if date_span else None
            bs_text = date_span.get_text(" ", strip=True) if date_span else None
            items.append(
                {
                    "title": title,
                    "detail_url": detail_url,
                    "english_date": english_date,
                    "bs_text": bs_text,
                }
            )
        return items

    def discover_notices(self, max_items: int | None = None) -> list[RawNoticeEntry]:
        entries: list[RawNoticeEntry] = []
        seen_keys: set[tuple[str, str]] = set()

        for list_url in self.config.notice_page_urls:
            resp = self.http.get(list_url)
            resp.raise_for_status()
            list_items = self.parse_list_html(resp.text, list_url=list_url)

            for raw in list_items:
                detail_url = raw["detail_url"] or list_url
                title = raw["title"] or ""
                try:
                    pdf_url = self._extract_pdf_from_detail(detail_url)
                except (requests.RequestException, ValueError, RuntimeError) as exc:
                    logger.warning("Gandaki detail lookup failed for %s: %s", detail_url, exc)
                    continue
                if not pdf_url:
                    continue

                dates = normalize_dates(
                    bs_raw=raw.get("bs_text"),
                    ad_raw=raw.get("english_date"),
                )
                dedup_key = (detail_url, pdf_url)
                if dedup_key in seen_keys:
                    continue
                seen_keys.add(dedup_key)

                entries.append(
                    RawNoticeEntry(
                        source_id=self.config.source_id,
                        title=title,
                        notice_type=_classify_gandaki_list(list_url, title),
                        government_level=self.config.government_level,
                        province=self.config.province,
                        organization=self.config.source_name,
                        source_url=detail_url,
                        pdf_url=pdf_url,
                        published_date_bs=dates.bs,
                        published_date_ad=dates.ad,
                        advertisement_number=extract_advertisement_number(title),
                        raw_metadata={"list_url": list_url},
                    )
                )
                if max_items is not None and len(entries) >= max_items:
                    return entries

        return entries
