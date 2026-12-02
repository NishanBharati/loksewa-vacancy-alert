"""Base crawler abstractions, polite HTTP client, robots.txt enforcement, and retries."""

from __future__ import annotations

import logging
import time
from abc import ABC, abstractmethod
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any
from urllib.parse import urljoin, urlparse
from urllib.robotparser import RobotFileParser

import requests

from crawler.config.settings import CrawlerSettings
from crawler.config.sources import SourceConfig

logger = logging.getLogger(__name__)

RETRYABLE_STATUS_CODES = {429, 500, 502, 503, 504}
CAPTCHA_MARKERS = (
    "g-recaptcha",
    "hcaptcha",
    "cf-turnstile",
    "verify you are human",
    "attention required! | cloudflare",
)


class SourceAccessBlockedError(RuntimeError):
    """Raised when a portal blocks access via robots.txt, auth, or anti-bot/CAPTCHA."""


@dataclass(frozen=True)
class RawNoticeEntry:
    """Normalized notice candidate discovered by a source crawler."""

    source_id: str
    title: str
    notice_type: str
    government_level: str
    province: str | None
    organization: str
    source_url: str
    pdf_url: str
    published_date_bs: str | None = None
    published_date_ad: str | None = None
    advertisement_number: str | None = None
    raw_metadata: dict[str, Any] = field(default_factory=dict)


class PoliteHttpClient:
    """HTTP client enforcing User-Agent, timeouts, robots.txt, crawl-delay, and retries."""

    def __init__(
        self,
        settings: CrawlerSettings,
        session: requests.Session | None = None,
        sleep_fn: Callable[[float], None] = time.sleep,
    ) -> None:
        self._settings = settings
        self._session = session or requests.Session()
        self._session.headers.update({"User-Agent": settings.user_agent})
        self._sleep = sleep_fn
        self._robots_cache: dict[str, tuple[RobotFileParser | None, float]] = {}
        self._last_request_by_host: dict[str, float] = {}

    def _get_robots_policy(self, url: str) -> tuple[RobotFileParser | None, float]:
        parsed = urlparse(url)
        host_key = f"{parsed.scheme}://{parsed.netloc}"
        if host_key in self._robots_cache:
            return self._robots_cache[host_key]

        robots_url = urljoin(host_key, "/robots.txt")
        rp = RobotFileParser()
        rp.set_url(robots_url)
        crawl_delay = 0.0
        try:
            resp = self._session.get(
                robots_url,
                timeout=min(10, self._settings.request_timeout_seconds),
            )
            if resp.status_code == 200 and "user-agent" in resp.text.lower():
                rp.parse(resp.text.splitlines())
                delay_val = rp.crawl_delay(self._settings.user_agent) or rp.crawl_delay("*")
                if delay_val is not None:
                    crawl_delay = float(delay_val)
                self._robots_cache[host_key] = (rp, crawl_delay)
                return rp, crawl_delay
        except requests.RequestException as exc:
            logger.debug("Could not fetch robots.txt at %s: %s", robots_url, exc)

        self._robots_cache[host_key] = (None, 0.0)
        return None, 0.0

    def _wait_politely(self, url: str, robots_delay: float) -> None:
        host = urlparse(url).netloc
        required_delay = max(self._settings.request_delay_seconds, robots_delay)
        if required_delay <= 0:
            return
        last_ts = self._last_request_by_host.get(host)
        if last_ts is not None:
            elapsed = time.monotonic() - last_ts
            remaining = required_delay - elapsed
            if remaining > 0:
                self._sleep(remaining)
        self._last_request_by_host[host] = time.monotonic()

    def get(
        self,
        url: str,
        *,
        headers: dict[str, str] | None = None,
        stream: bool = False,
    ) -> requests.Response:
        """Perform a polite GET request with robots.txt check and exponential-backoff retries."""
        robots_delay = 0.0
        if self._settings.respect_robots_txt:
            rp, robots_delay = self._get_robots_policy(url)
            if rp is not None and not rp.can_fetch(self._settings.user_agent, url):
                raise SourceAccessBlockedError(
                    f"Blocked by robots.txt policy for {url}"
                )

        last_exc: Exception | None = None
        for attempt in range(1, self._settings.max_retries + 1):
            self._wait_politely(url, robots_delay)
            try:
                response = self._session.get(
                    url,
                    headers=headers,
                    timeout=self._settings.request_timeout_seconds,
                    stream=stream,
                    allow_redirects=True,
                )
            except requests.RequestException as exc:
                last_exc = exc
                logger.warning(
                    "Network error (%s) on %s [attempt %d/%d]",
                    type(exc).__name__,
                    url,
                    attempt,
                    self._settings.max_retries,
                )
                if attempt < self._settings.max_retries:
                    self._sleep(self._settings.retry_backoff_seconds * attempt)
                    continue
                raise

            if response.status_code in RETRYABLE_STATUS_CODES:
                if not stream:
                    low_body = response.text[:4096].lower()
                    if any(marker in low_body for marker in CAPTCHA_MARKERS):
                        raise SourceAccessBlockedError(
                            f"Anti-bot/CAPTCHA gate encountered at {url} (HTTP {response.status_code})"
                        )
                if attempt < self._settings.max_retries:
                    self._sleep(self._settings.retry_backoff_seconds * attempt)
                    continue

            if not stream and response.status_code in {401, 403}:
                low_body = response.text[:4096].lower()
                if any(marker in low_body for marker in CAPTCHA_MARKERS):
                    raise SourceAccessBlockedError(
                        f"CAPTCHA/anti-bot protection at {url} (HTTP {response.status_code})"
                    )
                raise SourceAccessBlockedError(
                    f"Access restricted at {url} (HTTP {response.status_code})"
                )

            return response

        if last_exc:
            raise last_exc
        raise RuntimeError(f"Request failed unexpectedly for {url}")


def normalize_url(base_url: str, href: str) -> str:
    """Normalize relative or protocol-relative URLs (e.g. //psc.sudurpashchim.gov.np/...)."""
    cleaned = href.strip()
    if cleaned.startswith("//"):
        scheme = urlparse(base_url).scheme or "https"
        return f"{scheme}:{cleaned}"
    return urljoin(base_url, cleaned)


class BaseSourceCrawler(ABC):
    """Abstract base class for official PSC portal crawlers."""

    def __init__(self, config: SourceConfig, http_client: PoliteHttpClient) -> None:
        self.config = config
        self.http = http_client

    @abstractmethod
    def discover_notices(self, max_items: int | None = None) -> list[RawNoticeEntry]:
        """Fetch notice list/API endpoints and return deduplicated RawNoticeEntry records."""
