"""Sudurpashchim Province Public Service Commission (psc.sudurpashchim.gov.np) crawler."""

from __future__ import annotations

from bs4 import BeautifulSoup

from crawler.config.sources import SourceConfig
from crawler.extractors.ad_number_extractor import extract_advertisement_number
from crawler.extractors.date_parser import normalize_dates, to_ascii_digits
from crawler.sources.base import (
    BaseSourceCrawler,
    PoliteHttpClient,
    RawNoticeEntry,
    normalize_url,
)


def _classify_sudur_page(page_url: str, title: str) -> str:
    low = f"{page_url} {title}".lower()
    if "advertisements" in low or "विज्ञापन" in title:
        return "advertisement"
    if "परीक्षा केन्द्र" in title:
        return "exam_notice"
    if "नतिजा" in title:
        return "result"
    if "सिफारिस" in title:
        return "recommendation"
    return "general_notice"


class SudurpashchimPscCrawler(BaseSourceCrawler):
    """Crawler for Sudurpashchim Province PSC (`https://psc.sudurpashchim.gov.np/`)."""

    def __init__(self, config: SourceConfig, http_client: PoliteHttpClient) -> None:
        super().__init__(config, http_client)

    def _resolve_detail_pdf(self, detail_url: str) -> str:
        resp = self.http.get(detail_url)
        if resp.status_code >= 400:
            return ""
        soup = BeautifulSoup(resp.text, "html.parser")
        for a in soup.find_all("a", href=True):
            if ".pdf" in a["href"].lower():
                return normalize_url(detail_url, a["href"])
        for el in soup.find_all(["embed", "iframe", "object"]):
            src = (el.get("src") or el.get("data") or "").strip()
            if ".pdf" in src.lower():
                return normalize_url(detail_url, src.split("#")[0])
        return ""

    def parse_table_html(
        self,
        html: str,
        *,
        page_url: str,
        resolve_missing_pdf: bool = True,
    ) -> list[RawNoticeEntry]:
        soup = BeautifulSoup(html, "html.parser")
        entries: list[RawNoticeEntry] = []

        for tr in soup.select("table tbody tr"):
            title_link = tr.select_one("a.n-tlink") or tr.find("a", href=True)
            if not title_link:
                continue
            title = " ".join(title_link.get_text(" ", strip=True).split())
            if not title:
                continue

            detail_url = normalize_url(page_url, title_link["href"])
            badge = tr.select_one("span.n-tbadge")
            badge_text = " ".join(badge.get_text(" ", strip=True).split()) if badge else ""
            ad_no = (
                to_ascii_digits(badge_text)
                if badge_text
                else extract_advertisement_number(title)
            )

            tds = tr.find_all("td")
            raw_date = ""
            if len(tds) >= 4:
                raw_date = " ".join(tds[-2].get_text(" ", strip=True).split())
            dates = normalize_dates(bs_raw=raw_date)

            pdf_url = ""
            for a in tr.find_all("a", href=True):
                if ".pdf" in a["href"].lower():
                    pdf_url = normalize_url(page_url, a["href"])
                    break

            if not pdf_url and resolve_missing_pdf and detail_url != page_url:
                pdf_url = self._resolve_detail_pdf(detail_url)

            if not pdf_url:
                continue

            entries.append(
                RawNoticeEntry(
                    source_id=self.config.source_id,
                    title=title,
                    notice_type=_classify_sudur_page(page_url, title),
                    government_level=self.config.government_level,
                    province=self.config.province,
                    organization=self.config.source_name,
                    source_url=detail_url,
                    pdf_url=pdf_url,
                    published_date_bs=dates.bs,
                    published_date_ad=dates.ad,
                    advertisement_number=ad_no,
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
            parsed = self.parse_table_html(
                resp.text,
                page_url=page_url,
                resolve_missing_pdf=True,
            )
            for item in parsed:
                dedup_key = (item.source_url, item.pdf_url)
                if dedup_key in seen_keys:
                    continue
                seen_keys.add(dedup_key)
                entries.append(item)
                if max_items is not None and len(entries) >= max_items:
                    return entries

        return entries
