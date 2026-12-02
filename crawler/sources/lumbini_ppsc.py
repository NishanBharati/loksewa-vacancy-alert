"""Lumbini Province Public Service Commission (ppsc.lumbini.gov.np) crawler."""

from __future__ import annotations

from urllib.parse import unquote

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


def _classify_lumbini_category(url: str, title: str) -> str:
    decoded = unquote(url)
    combined = f"{decoded} {title}"
    if "बिज्ञापन" in combined or "विज्ञापन" in combined:
        return "advertisement"
    if "परीक्षा केन्द्र" in combined:
        return "exam_notice"
    if "नतिजा" in combined:
        return "result"
    if "सिफारिस" in combined:
        return "recommendation"
    return "general_notice"


class LumbiniPscCrawler(BaseSourceCrawler):
    """Crawler for Lumbini Province PSC (`https://ppsc.lumbini.gov.np/`)."""

    def __init__(self, config: SourceConfig, http_client: PoliteHttpClient) -> None:
        super().__init__(config, http_client)

    def parse_publications_html(
        self,
        html: str,
        *,
        page_url: str,
    ) -> list[RawNoticeEntry]:
        soup = BeautifulSoup(html, "html.parser")
        entries: list[RawNoticeEntry] = []

        for tr in soup.select("table tbody tr"):
            date_td = tr.find("td")
            title_th = tr.find("th")
            if not title_th:
                continue

            title_link = title_th.find("a", href=True)
            title = " ".join(
                (title_link.get_text(" ", strip=True) if title_link else title_th.get_text(" ", strip=True)).split()
            )
            if not title:
                continue

            detail_url = (
                normalize_url(page_url, title_link["href"])
                if title_link
                else page_url
            )

            pdf_url = ""
            for a in tr.find_all("a", href=True):
                if ".pdf" in a["href"].lower():
                    pdf_url = normalize_url(page_url, a["href"])
                    break
            if not pdf_url:
                continue

            raw_date = " ".join(date_td.get_text(" ", strip=True).split()) if date_td else ""
            dates = normalize_dates(bs_raw=raw_date)

            entries.append(
                RawNoticeEntry(
                    source_id=self.config.source_id,
                    title=title,
                    notice_type=_classify_lumbini_category(page_url, title),
                    government_level=self.config.government_level,
                    province=self.config.province,
                    organization=self.config.source_name,
                    source_url=detail_url,
                    pdf_url=pdf_url,
                    published_date_bs=dates.bs,
                    published_date_ad=dates.ad,
                    advertisement_number=extract_advertisement_number(title),
                    raw_metadata={"page_url": page_url, "raw_date": raw_date},
                )
            )

        return entries

    def discover_notices(self, max_items: int | None = None) -> list[RawNoticeEntry]:
        entries: list[RawNoticeEntry] = []
        seen_keys: set[tuple[str, str]] = set()

        for page_url in self.config.notice_page_urls:
            resp = self.http.get(page_url)
            resp.raise_for_status()
            for item in self.parse_publications_html(resp.text, page_url=page_url):
                dedup_key = (item.source_url, item.pdf_url)
                if dedup_key in seen_keys:
                    continue
                seen_keys.add(dedup_key)
                entries.append(item)
                if max_items is not None and len(entries) >= max_items:
                    return entries

        return entries
