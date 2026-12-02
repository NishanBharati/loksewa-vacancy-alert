"""Verified initial registry of Nepal's 8 official Public Service Commission portals."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class SourceConfig:
    """Configuration for a monitored government PSC portal."""

    source_id: str
    source_name: str
    organization_np: str
    source_url: str
    government_level: str
    province: str | None
    crawler_type: str
    notice_page_urls: tuple[str, ...]
    monitoring_interval: int = 180
    enabled: bool = True

    @property
    def primary_notice_page_url(self) -> str:
        return self.notice_page_urls[0]


OFFICIAL_SOURCES: tuple[SourceConfig, ...] = (
    SourceConfig(
        source_id="federal_psc",
        source_name="Public Service Commission (Federal)",
        organization_np="लोक सेवा आयोग (संघीय)",
        source_url="https://psc.gov.np/",
        government_level="federal",
        province=None,
        crawler_type="federal_psc_api",
        notice_page_urls=(
            "https://psc.gov.np/front/notices",
            "https://psc.gov.np/front/category/notice-advertisement?page=1",
            "https://psc.gov.np/front/category/local-level-advertisement?page=1",
            "https://psc.gov.np/front/category/notice?page=1",
        ),
    ),
    SourceConfig(
        source_id="koshi_ppsc",
        source_name="Province Public Service Commission, Koshi Province",
        organization_np="प्रदेश लोक सेवा आयोग, कोशी प्रदेश",
        source_url="https://psc.koshi.gov.np/",
        government_level="provincial",
        province="Koshi Province",
        crawler_type="koshi_giwms",
        notice_page_urls=(
            "https://psc.koshi.gov.np/category/advertisement/",
            "https://psc.koshi.gov.np/category/simple-information/",
            "https://psc.koshi.gov.np/category/examination-center/",
            "https://psc.koshi.gov.np/category/written-results/",
            "https://psc.koshi.gov.np/category/recommendation/",
        ),
    ),
    SourceConfig(
        source_id="madhesh_ppsc",
        source_name="Province Public Service Commission, Madhesh Province",
        organization_np="प्रदेश लोक सेवा आयोग, मधेश प्रदेश",
        source_url="https://ppsc.madhesh.gov.np/",
        government_level="provincial",
        province="Madhesh Province",
        crawler_type="madhesh_giwms",
        notice_page_urls=(
            "https://ppsc.madhesh.gov.np/category/advertisement/",
            "https://ppsc.madhesh.gov.np/category/notices/",
            "https://ppsc.madhesh.gov.np/category/examination-center/",
            "https://ppsc.madhesh.gov.np/category/written-results/",
            "https://ppsc.madhesh.gov.np/category/recommendation/",
        ),
    ),
    SourceConfig(
        source_id="bagmati_ppsc",
        source_name="Province Public Service Commission, Bagmati Province",
        organization_np="प्रदेश लोक सेवा आयोग, बागमती प्रदेश",
        source_url="https://ppsc.bagamati.gov.np/",
        government_level="provincial",
        province="Bagmati Province",
        crawler_type="bagmati_giwms",
        notice_page_urls=(
            "https://ppsc.bagamati.gov.np/category/advertisement--a-s--a--khulla--and-inclusive",
            "https://ppsc.bagamati.gov.np/category/notices",
            "https://ppsc.bagamati.gov.np/category/information-news",
            "https://ppsc.bagamati.gov.np/category/exam-center",
            "https://ppsc.bagamati.gov.np/category/written-examination-results",
            "https://ppsc.bagamati.gov.np/category/recommendation",
        ),
    ),
    SourceConfig(
        source_id="gandaki_ppsc",
        source_name="Province Public Service Commission, Gandaki Province",
        organization_np="प्रदेश लोक सेवा आयोग, गण्डकी प्रदेश",
        source_url="https://ppsc.gandaki.gov.np/",
        government_level="provincial",
        province="Gandaki Province",
        crawler_type="gandaki_list",
        notice_page_urls=(
            "https://ppsc.gandaki.gov.np/list/advertisment_notive",
            "https://ppsc.gandaki.gov.np/list/local_level_advertisment",
            "https://ppsc.gandaki.gov.np/list/notice_bord",
            "https://ppsc.gandaki.gov.np/list/recommendation",
        ),
    ),
    SourceConfig(
        source_id="lumbini_ppsc",
        source_name="Province Public Service Commission, Lumbini Province",
        organization_np="प्रदेश लोक सेवा आयोग, लुम्बिनी प्रदेश",
        source_url="https://ppsc.lumbini.gov.np/",
        government_level="provincial",
        province="Lumbini Province",
        crawler_type="lumbini_publications",
        notice_page_urls=(
            "https://ppsc.lumbini.gov.np/publications?category=%E0%A4%AC%E0%A4%BF%E0%A4%9C%E0%A5%8D%E0%A4%9E%E0%A4%BE%E0%A4%AA%E0%A4%A8",
            "https://ppsc.lumbini.gov.np/publications?category=%E0%A4%AA%E0%A4%B0%E0%A5%80%E0%A4%95%E0%A5%8D%E0%A4%B7%E0%A4%BE%20%E0%A4%95%E0%A5%87%E0%A4%A8%E0%A5%8D%E0%A4%A6%E0%A5%8D%E0%A4%B0",
            "https://ppsc.lumbini.gov.np/publications?category=%E0%A4%B2%E0%A4%BF%E0%A4%96%E0%A4%BF%E0%A4%A4%20%E0%A4%A8%E0%A4%A4%E0%A4%BF%E0%A4%9C%E0%A4%BE",
            "https://ppsc.lumbini.gov.np/publications?category=%E0%A4%B8%E0%A4%BF%E0%A4%AB%E0%A4%BE%E0%A4%B0%E0%A4%BF%E0%A4%B8",
        ),
    ),
    SourceConfig(
        source_id="karnali_ppsc",
        source_name="Province Public Service Commission, Karnali Province",
        organization_np="प्रदेश लोक सेवा आयोग, कर्णाली प्रदेश",
        source_url="https://ppsc.karnali.gov.np/",
        government_level="provincial",
        province="Karnali Province",
        crawler_type="karnali_giwms",
        notice_page_urls=(
            "https://ppsc.karnali.gov.np/category/information-of-advertising/",
            "https://ppsc.karnali.gov.np/category/information-party/",
            "https://ppsc.karnali.gov.np/category/the-test-center/",
            "https://ppsc.karnali.gov.np/category/written-examination-results/",
            "https://ppsc.karnali.gov.np/category/recommendation/",
        ),
    ),
    SourceConfig(
        source_id="sudurpashchim_ppsc",
        source_name="Province Public Service Commission, Sudurpashchim Province",
        organization_np="प्रदेश लोक सेवा आयोग, सुदूरपश्चिम प्रदेश",
        source_url="https://psc.sudurpashchim.gov.np/",
        government_level="provincial",
        province="Sudurpashchim Province",
        crawler_type="sudurpashchim_portal",
        notice_page_urls=(
            "https://psc.sudurpashchim.gov.np/advertisements",
            "https://psc.sudurpashchim.gov.np/notice_list",
        ),
    ),
)

SOURCE_BY_ID: dict[str, SourceConfig] = {s.source_id: s for s in OFFICIAL_SOURCES}


def get_source_config(source_id: str) -> SourceConfig:
    """Look up a configured source by ID."""
    if source_id not in SOURCE_BY_ID:
        available = ", ".join(sorted(SOURCE_BY_ID))
        raise KeyError(f"Unknown source_id '{source_id}'. Available: {available}")
    return SOURCE_BY_ID[source_id]
