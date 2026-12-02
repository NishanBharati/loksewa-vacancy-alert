"""Tests for all 7 provincial PSC crawlers using saved HTML fixtures."""

from __future__ import annotations

from dataclasses import replace

import pytest

from crawler.config.sources import get_source_config
from crawler.sources.registry import build_crawler
from crawler.tests.conftest import FakeHttpClient, FakeResponse, load_fixture_text


@pytest.mark.parametrize(
    "source_id,expected_province",
    [
        ("koshi_ppsc", "Koshi Province"),
        ("madhesh_ppsc", "Madhesh Province"),
        ("bagmati_ppsc", "Bagmati Province"),
        ("karnali_ppsc", "Karnali Province"),
    ],
)
def test_giwms_provincial_crawlers_parse_category_fixture(
    source_id: str,
    expected_province: str,
) -> None:
    base_cfg = get_source_config(source_id)
    first_url = base_cfg.notice_page_urls[0]
    cfg = replace(base_cfg, notice_page_urls=(first_url,))

    html = load_fixture_text("giwms_category.html").encode("utf-8")
    http = FakeHttpClient(
        routes={
            first_url: FakeResponse(status_code=200, body=html, headers={}, url=first_url)
        }
    )

    crawler = build_crawler(source_id, http, config_override=cfg)  # type: ignore[arg-type]
    entries = crawler.discover_notices()

    assert len(entries) == 2
    assert entries[0].province == expected_province
    assert entries[0].advertisement_number == "7501/082-83"
    assert entries[0].published_date_bs == "2083-06-26"
    assert entries[0].published_date_ad == "2026-10-12"
    assert entries[0].pdf_url == "https://giwmscdnone.gov.np/media/pdf_upload/comp_op_7501.pdf"
    # Second row contains a date (2082/10/12), which must NOT be misparsed as ad number
    assert entries[1].advertisement_number is None


def test_gandaki_crawler_parses_list_and_detail_pdf() -> None:
    base_cfg = get_source_config("gandaki_ppsc")
    list_url = "https://ppsc.gandaki.gov.np/list/advertisment_notive"
    detail_url = "https://ppsc.gandaki.gov.np/list/advertisment_notive/adv2083"
    cfg = replace(base_cfg, notice_page_urls=(list_url,))

    http = FakeHttpClient(
        routes={
            list_url: FakeResponse(
                status_code=200,
                body=load_fixture_text("gandaki_list.html").encode("utf-8"),
                headers={},
                url=list_url,
            ),
            detail_url: FakeResponse(
                status_code=200,
                body=load_fixture_text("gandaki_detail.html").encode("utf-8"),
                headers={},
                url=detail_url,
            ),
        }
    )

    crawler = build_crawler("gandaki_ppsc", http, config_override=cfg)  # type: ignore[arg-type]
    entries = crawler.discover_notices()

    assert len(entries) == 1
    assert entries[0].province == "Gandaki Province"
    assert entries[0].published_date_ad == "2026-10-01"
    assert entries[0].published_date_bs == "2083-06-15"
    assert entries[0].advertisement_number == "412/083-84"
    assert entries[0].pdf_url == "https://ppsc.gandaki.gov.np/images/news/gandaki_comp_op_2083.pdf"


def test_lumbini_crawler_parses_publications_fixture() -> None:
    base_cfg = get_source_config("lumbini_ppsc")
    list_url = base_cfg.notice_page_urls[0]
    cfg = replace(base_cfg, notice_page_urls=(list_url,))

    http = FakeHttpClient(
        routes={
            list_url: FakeResponse(
                status_code=200,
                body=load_fixture_text("lumbini_publications.html").encode("utf-8"),
                headers={},
                url=list_url,
            )
        }
    )

    crawler = build_crawler("lumbini_ppsc", http, config_override=cfg)  # type: ignore[arg-type]
    entries = crawler.discover_notices()

    assert len(entries) == 1
    assert entries[0].province == "Lumbini Province"
    assert entries[0].published_date_bs == "2083-06-29"
    assert entries[0].published_date_ad == "2026-10-15"
    assert entries[0].advertisement_number == "5001/083-84"
    assert entries[0].pdf_url == "https://ppsc.lumbini.gov.np/media/publications/lumbini_5001.pdf"
    assert entries[0].source_url == "https://ppsc.lumbini.gov.np/publications/1312"


def test_sudurpashchim_crawler_parses_advertisements_fixture() -> None:
    base_cfg = get_source_config("sudurpashchim_ppsc")
    list_url = base_cfg.notice_page_urls[0]
    cfg = replace(base_cfg, notice_page_urls=(list_url,))

    http = FakeHttpClient(
        routes={
            list_url: FakeResponse(
                status_code=200,
                body=load_fixture_text("sudurpashchim_advertisements.html").encode("utf-8"),
                headers={},
                url=list_url,
            )
        }
    )

    crawler = build_crawler("sudurpashchim_ppsc", http, config_override=cfg)  # type: ignore[arg-type]
    entries = crawler.discover_notices()

    assert len(entries) == 1
    assert entries[0].province == "Sudurpashchim Province"
    assert entries[0].published_date_bs == "2082-12-27"
    assert entries[0].published_date_ad == "2026-04-10"
    assert entries[0].advertisement_number == "109-117/082-83"
    assert entries[0].pdf_url == "https://psc.sudurpashchim.gov.np/public/uploads/advertisements/sudur_109.pdf"
