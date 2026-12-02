"""CLI runner for daily vacancy deadline reminders (Module 8 scheduled workflow)."""

from __future__ import annotations

import argparse
import logging
import sys
from pathlib import Path

from dotenv import load_dotenv

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.config import Settings
from app.db.firebase_client import get_firestore_client
from app.notifier.telegram_notifier import TelegramNotifier, run_deadline_reminders


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Send daily Loksewa deadline reminders.")
    parser.add_argument("--dry-run", action="store_true", help="Do not send live Telegram messages.")
    parser.add_argument("--live", action="store_true", help="Send live Telegram messages.")
    args = parser.parse_args(argv)

    load_dotenv(BACKEND_ROOT / ".env")
    settings = Settings.from_env()
    logging.basicConfig(
        level=getattr(logging, settings.log_level, logging.INFO),
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )

    is_dry_run = False if args.live else (True if args.dry_run else settings.dry_run)
    db_client = get_firestore_client(settings)
    notifier = TelegramNotifier(
        bot_token=settings.telegram_bot_token,
        dry_run=is_dry_run,
    )
    stats = run_deadline_reminders(
        db_client=db_client,
        notifier=notifier,
        channel_id=settings.telegram_channel_id,
    )
    print(f"Deadline reminders summary (dry_run={is_dry_run}): {stats}")
    return 1 if stats["failed"] > 0 and stats["reminders_sent"] == 0 else 0


if __name__ == "__main__":
    sys.exit(main())
