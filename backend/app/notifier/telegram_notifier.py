"""Telegram Bot API notification dispatcher and daily deadline reminder engine."""

from __future__ import annotations

import logging
import time
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date
from typing import Any

import requests

from app.models.firestore import NotificationDocument, utc_now_iso

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class TelegramSendResult:
    """Result of dispatching a single Telegram Bot API message."""

    ok: bool
    recipient: str
    status: str  # "delivered" | "dry_run" | "failed"
    error_message: str | None = None


def format_deadline_reminder_message(
    *,
    vacancy: dict[str, Any],
    days_remaining: int,
) -> str:
    """Build a concise bilingual Telegram deadline reminder message."""
    title_en = str(vacancy.get("titleEnglish") or "Vacancy Notice")
    title_np = str(vacancy.get("titleNepali") or "")
    org = str(vacancy.get("organization") or "")
    ad_no = str(vacancy.get("advertisementNumber") or "N/A")
    dl_bs = str(vacancy.get("applicationDeadlineBS") or "N/A")
    dl_ad = str(vacancy.get("applicationDeadlineAD") or "N/A")
    pdf_url = str(vacancy.get("pdfUrl") or "")
    src_url = str(vacancy.get("originalSourceUrl") or "")

    urgency = (
        "TODAY IS THE LAST DAY!"
        if days_remaining <= 0
        else f"{days_remaining} day(s) remaining"
    )
    lines = [
        f"[Loksewa Deadline Reminder] ({urgency})",
        f"Position: {title_en}",
    ]
    if title_np and title_np != title_en:
        lines.append(f"पद: {title_np}")
    lines.extend(
        [
            f"Organization: {org}",
            f"Ad No.: {ad_no}",
            f"Deadline: BS {dl_bs} (AD {dl_ad})",
        ]
    )
    if pdf_url:
        lines.append(f"Official PDF: {pdf_url}")
    if src_url:
        lines.append(f"Source: {src_url}")
    return "\n".join(lines)


class TelegramNotifier:
    """Polite Telegram Bot API client with rate-limit handling (never logs secrets)."""

    def __init__(
        self,
        *,
        bot_token: str | None,
        dry_run: bool = True,
        timeout_seconds: int = 15,
        max_retries: int = 3,
        http_post: Callable[..., requests.Response] = requests.post,
        sleep_fn: Callable[[float], None] = time.sleep,
    ) -> None:
        self._bot_token = (bot_token or "").strip() or None
        self._dry_run = dry_run
        self._timeout = timeout_seconds
        self._max_retries = max_retries
        self._post = http_post
        self._sleep = sleep_fn

    def send_message(self, *, chat_id: str, text: str) -> TelegramSendResult:
        target = chat_id.strip()
        if not target:
            return TelegramSendResult(
                ok=False,
                recipient="",
                status="failed",
                error_message="Empty Telegram chat_id",
            )

        if self._dry_run or not self._bot_token:
            return TelegramSendResult(
                ok=True,
                recipient=target,
                status="dry_run",
            )

        api_url = f"https://api.telegram.org/bot{self._bot_token}/sendMessage"
        payload = {
            "chat_id": target,
            "text": text,
            "disable_web_page_preview": True,
        }

        last_err = ""
        for attempt in range(1, self._max_retries + 1):
            try:
                resp = self._post(api_url, json=payload, timeout=self._timeout)
                if resp.status_code == 200:
                    return TelegramSendResult(
                        ok=True,
                        recipient=target,
                        status="delivered",
                    )
                if resp.status_code == 429:
                    retry_after = 2.0
                    try:
                        retry_after = float(
                            resp.json().get("parameters", {}).get("retry_after", 2)
                        )
                    except (ValueError, TypeError):
                        retry_after = 2.0
                    last_err = f"Telegram rate limit HTTP 429 (retry_after={retry_after}s)"
                    if attempt < self._max_retries:
                        self._sleep(min(retry_after, 10.0))
                        continue
                else:
                    last_err = f"Telegram API HTTP {resp.status_code}"
                    if resp.status_code >= 500 and attempt < self._max_retries:
                        self._sleep(1.5 * attempt)
                        continue
                    break
            except requests.RequestException as exc:
                last_err = f"Network error: {type(exc).__name__}"
                if attempt < self._max_retries:
                    self._sleep(1.5 * attempt)
                    continue

        return TelegramSendResult(
            ok=False,
            recipient=target,
            status="failed",
            error_message=last_err or "Telegram send failed",
        )


def _matches_subscription(vacancy: dict[str, Any], sub: dict[str, Any]) -> bool:
    positions = sub.get("preferredPositions") or []
    if positions and vacancy.get("positionType") not in positions:
        return False

    levels = sub.get("preferredGovernmentLevels") or []
    if levels and vacancy.get("governmentLevel") not in levels:
        return False

    provinces = sub.get("preferredProvinces") or []
    vac_prov = vacancy.get("province")
    return not (vac_prov and provinces and vac_prov not in provinces)


def run_deadline_reminders(
    *,
    db_client: Any,
    notifier: TelegramNotifier,
    channel_id: str | None = None,
    reference_date: date | None = None,
) -> dict[str, int]:
    """Send daily deadline reminders for approved vacancies and log to `notifications`."""
    today = reference_date or date.today()
    stats = {"vacancies_checked": 0, "reminders_sent": 0, "skipped_duplicate": 0, "failed": 0}

    vacancies_stream = (
        db_client.collection("vacancies")
        .where("verificationStatus", "==", "approved")
        .stream()
    )
    approved_vacancies: list[tuple[str, dict[str, Any]]] = []
    for snap in vacancies_stream:
        data = snap.to_dict() or {}
        if data.get("publishedAt") is not None:
            approved_vacancies.append((snap.id, data))

    stats["vacancies_checked"] = len(approved_vacancies)
    if not approved_vacancies:
        return stats

    subs_stream = (
        db_client.collection("subscriptions")
        .where("isActive", "==", True)
        .stream()
    )
    subscriptions = [(s.id, s.to_dict() or {}) for s in subs_stream]

    for vac_id, vac in approved_vacancies:
        dl_raw = str(vac.get("applicationDeadlineAD") or "").strip()
        try:
            dl_date = date.fromisoformat(dl_raw)
        except ValueError:
            continue

        days_left = (dl_date - today).days
        if days_left < 0 or days_left > 14:
            continue

        msg = format_deadline_reminder_message(vacancy=vac, days_remaining=days_left)

        # 1. Subscriber reminders matching preferences & reminder window
        for sub_id, sub in subscriptions:
            if not sub.get("telegramEnabled"):
                continue
            chat_id = str(sub.get("telegramChatId") or "").strip()
            if not chat_id or not _matches_subscription(vac, sub):
                continue
            window = int(sub.get("deadlineReminderDays") or 7)
            if days_left > window or days_left not in {0, 1, 3, 7, 14}:
                continue

            notif_id = f"reminder_{sub_id}_{vac_id}_{days_left}d"
            if db_client.collection("notifications").document(notif_id).get().exists:
                stats["skipped_duplicate"] += 1
                continue

            res = notifier.send_message(chat_id=chat_id, text=msg)
            doc = NotificationDocument(
                notificationId=notif_id,
                userId=sub.get("userId"),
                subscriberId=sub_id,
                vacancyId=vac_id,
                channel="telegram",
                notificationType="deadline_reminder",
                deliveryStatus=res.status,
                sentAt=utc_now_iso(),
            )
            payload = doc.model_dump()
            payload["vacancyTitle"] = vac.get("titleEnglish") or vac_id
            db_client.collection("notifications").document(notif_id).set(payload)
            if res.ok:
                stats["reminders_sent"] += 1
            else:
                stats["failed"] += 1

        # 2. Optional public channel broadcast at 7d, 3d, 1d, 0d
        if channel_id and days_left in {0, 1, 3, 7}:
            chan_notif_id = f"channel_reminder_{vac_id}_{days_left}d"
            if db_client.collection("notifications").document(chan_notif_id).get().exists:
                stats["skipped_duplicate"] += 1
                continue
            res = notifier.send_message(chat_id=channel_id, text=msg)
            doc = NotificationDocument(
                notificationId=chan_notif_id,
                subscriberId=channel_id,
                vacancyId=vac_id,
                channel="telegram",
                notificationType="deadline_reminder",
                deliveryStatus=res.status,
                sentAt=utc_now_iso(),
            )
            payload = doc.model_dump()
            payload["vacancyTitle"] = vac.get("titleEnglish") or vac_id
            db_client.collection("notifications").document(chan_notif_id).set(payload)
            if res.ok:
                stats["reminders_sent"] += 1
            else:
                stats["failed"] += 1

    return stats


def format_new_vacancy_message(*, vacancy: dict[str, Any]) -> str:
    """Build a concise bilingual Telegram alert for a newly approved vacancy."""
    title_en = str(vacancy.get("titleEnglish") or "Vacancy Notice")
    title_np = str(vacancy.get("titleNepali") or "")
    org = str(vacancy.get("organization") or "")
    gov = str(vacancy.get("governmentLevel") or "").capitalize()
    prov = vacancy.get("province")
    level_line = f"{gov} — {prov}" if prov else gov
    ad_no = str(vacancy.get("advertisementNumber") or "N/A")
    seats = vacancy.get("totalVacancies") or "N/A"
    dl_bs = str(vacancy.get("applicationDeadlineBS") or "N/A")
    dl_ad = str(vacancy.get("applicationDeadlineAD") or "N/A")
    pdf_url = str(vacancy.get("pdfUrl") or "")
    src_url = str(vacancy.get("originalSourceUrl") or "")

    lines = [
        "[New Loksewa Vacancy Alert]",
        f"Position: {title_en}",
    ]
    if title_np and title_np != title_en:
        lines.append(f"पद: {title_np}")
    lines.extend(
        [
            f"Organization: {org}",
            f"Level: {level_line}",
            f"Ad No.: {ad_no} | Seats: {seats}",
            f"Deadline: BS {dl_bs} (AD {dl_ad})",
        ]
    )
    if pdf_url:
        lines.append(f"Official PDF: {pdf_url}")
    if src_url:
        lines.append(f"Source: {src_url}")
    return "\n".join(lines)


def send_new_vacancy_notifications(
    *,
    db_client: Any,
    notifier: TelegramNotifier,
    vacancy_id: str,
    vacancy: dict[str, Any],
    channel_id: str | None = None,
) -> dict[str, int]:
    """Send new vacancy notifications to matching active subscribers without duplicates."""
    stats = {"sent": 0, "skipped_duplicate": 0, "failed": 0}
    if vacancy.get("verificationStatus") != "approved" or vacancy.get("publishedAt") is None:
        return stats

    msg = format_new_vacancy_message(vacancy=vacancy)
    subs_stream = (
        db_client.collection("subscriptions")
        .where("isActive", "==", True)
        .stream()
    )
    for sub_snap in subs_stream:
        sub = sub_snap.to_dict() or {}
        if not sub.get("telegramEnabled"):
            continue
        chat_id = str(sub.get("telegramChatId") or "").strip()
        if not chat_id or not _matches_subscription(vacancy, sub):
            continue

        notif_id = f"new_{sub_snap.id}_{vacancy_id}"
        if db_client.collection("notifications").document(notif_id).get().exists:
            stats["skipped_duplicate"] += 1
            continue

        res = notifier.send_message(chat_id=chat_id, text=msg)
        doc = NotificationDocument(
            notificationId=notif_id,
            userId=sub.get("userId"),
            subscriberId=sub_snap.id,
            vacancyId=vacancy_id,
            channel="telegram",
            notificationType="new_vacancy",
            deliveryStatus=res.status,
            sentAt=utc_now_iso(),
        )
        payload = doc.model_dump()
        payload["vacancyTitle"] = vacancy.get("titleEnglish") or vacancy_id
        db_client.collection("notifications").document(notif_id).set(payload)
        if res.ok:
            stats["sent"] += 1
        else:
            stats["failed"] += 1

    if channel_id:
        chan_id = f"channel_new_{vacancy_id}"
        if db_client.collection("notifications").document(chan_id).get().exists:
            stats["skipped_duplicate"] += 1
        else:
            res = notifier.send_message(chat_id=channel_id, text=msg)
            doc = NotificationDocument(
                notificationId=chan_id,
                subscriberId=channel_id,
                vacancyId=vacancy_id,
                channel="telegram",
                notificationType="new_vacancy",
                deliveryStatus=res.status,
                sentAt=utc_now_iso(),
            )
            payload = doc.model_dump()
            payload["vacancyTitle"] = vacancy.get("titleEnglish") or vacancy_id
            db_client.collection("notifications").document(chan_id).set(payload)
            if res.ok:
                stats["sent"] += 1
            else:
                stats["failed"] += 1

    return stats


def unsubscribe_subscriber(*, db_client: Any, user_id: str) -> None:
    """Disable Telegram alerts and deactivate the user's subscription."""
    now = utc_now_iso()
    db_client.collection("subscriptions").document(user_id).set(
        {"isActive": False, "telegramEnabled": False, "updatedAt": now},
        merge=True,
    )
    db_client.collection("users").document(user_id).set(
        {"telegramEnabled": False, "updatedAt": now},
        merge=True,
    )
