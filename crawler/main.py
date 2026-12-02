"""CLI entrypoint for Nepal Loksewa Vacancy Alert website monitoring engine."""

from __future__ import annotations

import argparse
import logging
import sys
from pathlib import Path

from dotenv import load_dotenv

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from crawler.config.settings import CrawlerSettings
from crawler.config.sources import OFFICIAL_SOURCES, get_source_config
from crawler.processors.pipeline import MonitoringPipeline, SourceRunReport
from crawler.sources.base import PoliteHttpClient
from crawler.sources.registry import build_crawler
from crawler.storage.firestore_store import (
    FirestoreNoticeStore,
    InMemoryNoticeStore,
    NoticeStore,
)


def configure_logging(level: str) -> None:
    logging.basicConfig(
        level=getattr(logging, level, logging.INFO),
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Official Nepal PSC Website Monitoring Engine (Module 4)."
    )
    parser.add_argument(
        "--source",
        default="all",
        help="Source ID to monitor (e.g., federal_psc, koshi_ppsc) or 'all'.",
    )
    parser.add_argument(
        "--level",
        default="all",
        choices=["all", "federal", "provincial"],
        help="Filter sources by government level when --source=all.",
    )
    parser.add_argument(
        "--max-items",
        type=int,
        default=None,
        help="Maximum notices to process per source (useful for manual spot checks).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        default=None,
        help="Use in-memory store instead of writing to Firestore.",
    )
    parser.add_argument(
        "--live",
        action="store_true",
        help="Write discovered notices, source status, and crawler_logs to Firestore.",
    )
    parser.add_argument(
        "--no-download-pdfs",
        action="store_true",
        help="Discover notices without downloading/extracting PDF files.",
    )
    parser.add_argument(
        "--list-sources",
        action="store_true",
        help="Print configured official sources and exit.",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    load_dotenv(REPO_ROOT / "backend" / ".env")
    args = parse_args(argv)

    if args.list_sources:
        for src in OFFICIAL_SOURCES:
            print(f"{src.source_id:20s} | {src.government_level:10s} | {src.primary_notice_page_url}")
        return 0

    settings = CrawlerSettings.from_env()
    if args.live:
        is_dry_run = False
    elif args.dry_run:
        is_dry_run = True
    else:
        is_dry_run = settings.dry_run

    configure_logging(settings.log_level)
    logger = logging.getLogger("crawler.main")

    if is_dry_run:
        store: NoticeStore = InMemoryNoticeStore()
        logger.info("Running crawler in DRY-RUN mode (in-memory store).")
    else:
        store = FirestoreNoticeStore.from_settings(settings)
        logger.info("Running crawler in LIVE Firestore mode.")

    # Respect effective dry_run flag inside settings
    effective_settings = CrawlerSettings(
        **{**settings.__dict__, "dry_run": is_dry_run}
    )
    http_client = PoliteHttpClient(effective_settings)
    pipeline = MonitoringPipeline(
        settings=effective_settings,
        http_client=http_client,
        store=store,
    )

    if args.source == "all":
        target_sources = [
            s
            for s in OFFICIAL_SOURCES
            if args.level == "all" or s.government_level == args.level
        ]
    else:
        target_sources = [get_source_config(args.source)]

    reports: list[SourceRunReport] = []
    for src in target_sources:
        if not src.enabled:
            logger.info("Skipping disabled source %s", src.source_id)
            continue
        crawler = build_crawler(src.source_id, http_client)
        report = pipeline.run_source(
            crawler,
            max_items=args.max_items,
            download_pdfs=not args.no_download_pdfs,
        )
        reports.append(report)
        print(
            f"[{report.status.upper()}] {report.source_id}: "
            f"found={report.notices_found}, processed={report.notices_processed}, "
            f"unchanged={report.notices_skipped_unchanged}"
            + (f", error={report.error_message}" if report.error_message else "")
        )

    return 1 if any(r.status == "failed" for r in reports) else 0


if __name__ == "__main__":
    sys.exit(main())
