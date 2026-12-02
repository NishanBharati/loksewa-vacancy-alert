"""CLI entrypoint for the Nepal Loksewa Vacancy Alert monitoring pipeline."""

from __future__ import annotations

import logging
import sys

from dotenv import load_dotenv

from app.config import Settings


def configure_logging(level: str) -> None:
    logging.basicConfig(
        level=getattr(logging, level, logging.INFO),
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )


def main() -> int:
    load_dotenv()
    settings = Settings.from_env()
    configure_logging(settings.log_level)
    logger = logging.getLogger("vacancy_alert.main")

    logger.info(
        "Nepal Loksewa Vacancy Alert pipeline initialized (env=%s, dry_run=%s).",
        settings.app_env,
        settings.dry_run,
    )
    logger.info(
        "Module 1 foundation ready. Crawler/OCR/Firestore modules begin in Module 2+."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
