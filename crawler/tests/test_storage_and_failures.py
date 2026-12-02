"""Tests for polite HTTP client (robots.txt, retries, CAPTCHA block) and failure handling."""

from __future__ import annotations

from dataclasses import replace
from pathlib import Path
from unittest.mock import MagicMock

import pytest
import requests

from crawler.config.sources import get_source_config
from crawler.processors.pipeline import MonitoringPipeline
from crawler.sources.base import PoliteHttpClient, SourceAccessBlockedError
from crawler.sources.federal_psc import FederalPscCrawler
from crawler.storage.firestore_store import InMemoryNoticeStore
from crawler.tests.conftest import FakeResponse, load_fixture_text, make_test_settings


def test_polite_http_client_respects_robots_disallow_and_captcha(
    tmp_path: Path,
) -> None:
    settings = make_test_settings(tmp_path)
    mock_session = MagicMock()
    mock_session.headers = {}

    robots_resp = FakeResponse(
        status_code=200,
        body=b"User-agent: *\nDisallow: /private/\nCrawl-delay: 2\n",
        headers={},
    )
    mock_session.get.return_value = robots_resp

    slept: list[float] = []
    client = PoliteHttpClient(settings, session=mock_session, sleep_fn=slept.append)

    with pytest.raises(SourceAccessBlockedError):
        client.get("https://example.gov.np/private/secret")

    # Reset for CAPTCHA response test
    mock_session2 = MagicMock()
    mock_session2.headers = {}
    mock_session2.get.side_effect = [
        FakeResponse(status_code=404, body=b"", headers={}),
        FakeResponse(
            status_code=403,
            body=b"<html><body>Please verify you are human <div class='cf-turnstile'></div></body></html>",
            headers={},
        ),
    ]
    client2 = PoliteHttpClient(settings, session=mock_session2, sleep_fn=slept.append)
    with pytest.raises(SourceAccessBlockedError):
        client2.get("https://example.gov.np/notices")


def test_polite_http_client_retries_transient_network_errors(tmp_path: Path) -> None:
    settings = make_test_settings(tmp_path)
    mock_session = MagicMock()
    mock_session.headers = {}
    mock_session.get.side_effect = [
        FakeResponse(status_code=404, body=b"", headers={}),  # robots.txt
        requests.Timeout("timed out"),
        FakeResponse(status_code=200, body=b"ok", headers={}),
    ]
    slept: list[float] = []
    client = PoliteHttpClient(settings, session=mock_session, sleep_fn=slept.append)
    resp = client.get("https://example.gov.np/list")
    assert resp.status_code == 200


def test_inaccessible_website_preserves_last_successful_at_and_logs_error(
    tmp_path: Path,
) -> None:
    cfg = replace(
        get_source_config("federal_psc"),
        notice_page_urls=("https://psc.gov.np/front/notices",),
    )
    settings = make_test_settings(tmp_path)
    store = InMemoryNoticeStore()

    # Step 1: Successful initial crawl establishes lastSuccessfulAt
    ok_session = MagicMock()
    ok_session.headers = {}
    ok_session.get.side_effect = [
        FakeResponse(status_code=200, body=b"User-agent: *\nDisallow:\n", headers={}),
        FakeResponse(
            status_code=200,
            body=load_fixture_text("federal_notices.json").encode("utf-8"),
            headers={},
        ),
    ]
    ok_client = PoliteHttpClient(settings, session=ok_session, sleep_fn=lambda _: None)
    ok_pipeline = MonitoringPipeline(settings=settings, http_client=ok_client, store=store)
    ok_report = ok_pipeline.run_source(FederalPscCrawler(cfg, ok_client), download_pdfs=False)

    assert ok_report.status == "success"
    first_success_ts = store.sources["federal_psc"]["lastSuccessfulAt"]
    assert first_success_ts is not None
    assert store.sources["federal_psc"]["lastError"] is None

    # Step 2: Subsequent failure must preserve lastSuccessfulAt and surface lastError
    fail_session = MagicMock()
    fail_session.headers = {}
    fail_session.get.side_effect = [
        FakeResponse(status_code=200, body=b"User-agent: *\nDisallow:\n", headers={}),
        requests.ConnectionError("Connection refused"),
        requests.ConnectionError("Connection refused"),
    ]
    fail_client = PoliteHttpClient(settings, session=fail_session, sleep_fn=lambda _: None)
    fail_pipeline = MonitoringPipeline(settings=settings, http_client=fail_client, store=store)
    fail_report = fail_pipeline.run_source(FederalPscCrawler(cfg, fail_client), download_pdfs=False)

    assert fail_report.status == "failed"
    assert "ConnectionError" in (fail_report.error_message or "")
    assert store.sources["federal_psc"]["lastSuccessfulAt"] == first_success_ts
    assert store.sources["federal_psc"]["lastError"] is not None
    assert len(store.crawler_logs) == 2
    latest_log = list(store.crawler_logs.values())[-1]
    assert latest_log["status"] == "failed"
    assert latest_log["errorMessage"] is not None
