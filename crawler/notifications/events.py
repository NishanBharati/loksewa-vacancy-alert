"""Notification hook interface for newly discovered/updated notices."""

from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Protocol

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class NoticeEvent:
    """Event emitted after a notice reaches PENDING REVIEW."""

    notice_id: str
    source_id: str
    title: str
    is_updated: bool
    detected_keywords: tuple[str, ...]


class NotificationHook(Protocol):
    """Protocol for downstream notification dispatchers."""

    def emit(self, event: NoticeEvent) -> None: ...


class LoggingNotificationHook:
    """Default non-intrusive hook (does not send alerts before admin review)."""

    def emit(self, event: NoticeEvent) -> None:
        logger.info(
            "Notice queued for review: id=%s source=%s updated=%s keywords=%s",
            event.notice_id,
            event.source_id,
            event.is_updated,
            list(event.detected_keywords),
        )
