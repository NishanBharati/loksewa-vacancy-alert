"""Tests for Federal PSC crawler using saved JSON notice-page fixtures."""

from __future__ import annotations

from dataclasses import replace

from crawler.config.sources import get_source_config
from crawler.sources.federal_psc import FederalPscCrawler
from crawler.tests.conftest import FakeHttpClient, FakeResponse, load_fixture_text


def test_federal_psc_parses_advertisements_and_notices_from_fixture() -> None:
    cfg = replace(
        get_source_config("federal_psc"),
        notice_page_urls=("https://psc.gov.np/front/notices",),
    )
    payload = load_fixture_text("federal_notices.json").encode("utf-8")
    http = FakeHttpClient(
        routes={
            "https://psc.gov.np/front/notices": FakeResponse(
                status_code=200,
                body=payload,
                headers={"Content-Type": "application/json"},
                url="https://psc.gov.np/front/notices",
            )
        }
    )

    crawler = FederalPscCrawler(cfg, http)  # type: ignore[arg-type]
    entries = crawler.discover_notices()

    assert len(entries) == 2

    adv = entries[0]
    assert adv.source_id == "federal_psc"
    assert adv.government_level == "federal"
    assert adv.notice_type == "advertisement"
    assert adv.published_date_bs == "2083-07-25"
    assert adv.published_date_ad == "2026-11-11"
    assert adv.advertisement_number == "16701/083-84"
    assert adv.pdf_url == "https://psc.gov.np/site_uploads/files/comp-op-2083.pdf"
    assert adv.source_url == "https://psc.gov.np/file/bigyapan-computer-operator-2083"

    notice = entries[1]
    assert notice.notice_type == "exam_notice"
    assert notice.advertisement_number == "37/083-084"
    assert notice.published_date_bs == "2083-07-27"
    assert notice.published_date_ad == "2026-11-13"
