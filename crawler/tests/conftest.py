"""Shared test fixtures and fake HTTP/PDF helpers for Module 4 crawler tests."""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import pymupdf

from crawler.config.settings import CrawlerSettings

FIXTURES_DIR = Path(__file__).resolve().parent / "fixtures"


def load_fixture_text(name: str) -> str:
    return (FIXTURES_DIR / name).read_text(encoding="utf-8")


def make_sample_pdf_bytes(text: str) -> bytes:
    """Create a valid in-memory PDF containing the specified text via PyMuPDF."""
    doc = pymupdf.open()
    page = doc.new_page()
    page.insert_text((72, 72), text, fontsize=11)
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


@dataclass
class FakeResponse:
    status_code: int
    body: bytes
    headers: dict[str, str]
    url: str = ""

    @property
    def text(self) -> str:
        return self.body.decode("utf-8", errors="replace")

    def json(self) -> Any:
        return json.loads(self.text)

    def raise_for_status(self) -> None:
        if self.status_code >= 400:
            raise RuntimeError(f"HTTP {self.status_code} for {self.url}")

    def iter_content(self, chunk_size: int = 65536):
        for i in range(0, len(self.body), chunk_size):
            yield self.body[i : i + chunk_size]


class FakeHttpClient:
    """Deterministic fake HTTP client matching PoliteHttpClient.get signature."""

    def __init__(self, routes: dict[str, FakeResponse | Exception]) -> None:
        self.routes = routes
        self.calls: list[tuple[str, dict[str, str] | None]] = []

    def get(
        self,
        url: str,
        *,
        headers: dict[str, str] | None = None,
        stream: bool = False,
    ) -> FakeResponse:
        self.calls.append((url, headers))
        if url not in self.routes:
            return FakeResponse(status_code=404, body=b"Not Found", headers={}, url=url)
        target = self.routes[url]
        if isinstance(target, Exception):
            raise target
        # Support 304 Not Modified when conditional header matches
        if headers and target.headers.get("ETag") and headers.get("If-None-Match") == target.headers["ETag"]:
            return FakeResponse(status_code=304, body=b"", headers=target.headers, url=url)
        return target


def make_test_settings(tmp_path: Path) -> CrawlerSettings:
    return CrawlerSettings(
        app_env="test",
        log_level="INFO",
        request_timeout_seconds=10,
        request_delay_seconds=0.0,
        max_retries=2,
        retry_backoff_seconds=0.0,
        user_agent="TestBot/0.1",
        respect_robots_txt=True,
        download_pdfs=True,
        pdf_cache_dir=tmp_path / "pdfs",
        max_pdf_bytes=5 * 1024 * 1024,
        dry_run=True,
        firebase_project_id=None,
        firebase_service_account_path=None,
        firebase_service_account_json=None,
    )
