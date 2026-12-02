"""Server-side CLI to process queued admin source check requests or run an authenticated check."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from dotenv import load_dotenv

REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_ROOT = REPO_ROOT / "backend"
for p in (REPO_ROOT, BACKEND_ROOT):
    if str(p) not in sys.path:
        sys.path.insert(0, str(p))

from crawler.config.settings import CrawlerSettings
from crawler.processors.pipeline import MonitoringPipeline
from crawler.sources.base import PoliteHttpClient
from crawler.sources.registry import build_crawler
from crawler.storage.firestore_store import FirestoreNoticeStore

from app.config import Settings
from app.db.firebase_client import get_firestore_client


def main() -> int:
    parser = argparse.ArgumentParser(description="Execute server-side manual source check.")
    parser.add_argument("--source", required=True, help="Source ID to check (e.g. federal_psc)")
    args = parser.parse_args()

    load_dotenv(BACKEND_ROOT / ".env")
    backend_settings = Settings.from_env()
    db_client = get_firestore_client(backend_settings)
    crawler_settings = CrawlerSettings.from_env()

    store = FirestoreNoticeStore(db_client)
    http_client = PoliteHttpClient(crawler_settings)
    pipeline = MonitoringPipeline(
        settings=crawler_settings,
        http_client=http_client,
        store=store,
    )
    crawler = build_crawler(args.source, http_client)
    report = pipeline.run_source(crawler)
    print(f"Manual check finished: {report}")
    return 0 if report.status != "failed" else 1


if __name__ == "__main__":
    sys.exit(main())
