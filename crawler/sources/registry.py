"""Factory mapping source configurations to dedicated portal crawler classes."""

from __future__ import annotations

from crawler.config.sources import SourceConfig, get_source_config
from crawler.sources.bagmati_ppsc import BagmatiPscCrawler
from crawler.sources.base import BaseSourceCrawler, PoliteHttpClient
from crawler.sources.federal_psc import FederalPscCrawler
from crawler.sources.gandaki_ppsc import GandakiPscCrawler
from crawler.sources.karnali_ppsc import KarnaliPscCrawler
from crawler.sources.koshi_ppsc import KoshiPscCrawler
from crawler.sources.lumbini_ppsc import LumbiniPscCrawler
from crawler.sources.madhesh_ppsc import MadheshPscCrawler
from crawler.sources.sudurpashchim_ppsc import SudurpashchimPscCrawler

CRAWLER_CLASSES: dict[str, type[BaseSourceCrawler]] = {
    "federal_psc": FederalPscCrawler,
    "koshi_ppsc": KoshiPscCrawler,
    "madhesh_ppsc": MadheshPscCrawler,
    "bagmati_ppsc": BagmatiPscCrawler,
    "gandaki_ppsc": GandakiPscCrawler,
    "lumbini_ppsc": LumbiniPscCrawler,
    "karnali_ppsc": KarnaliPscCrawler,
    "sudurpashchim_ppsc": SudurpashchimPscCrawler,
}


def build_crawler(
    source_id: str,
    http_client: PoliteHttpClient,
    config_override: SourceConfig | None = None,
) -> BaseSourceCrawler:
    """Instantiate the crawler module for a given official source_id."""
    config = config_override or get_source_config(source_id)
    crawler_cls = CRAWLER_CLASSES.get(config.source_id)
    if crawler_cls is None:
        raise KeyError(f"No crawler implementation registered for '{config.source_id}'")
    return crawler_cls(config=config, http_client=http_client)
