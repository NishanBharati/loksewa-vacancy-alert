"""Module 9 QA Suite: end-to-end classification, dates, notifications, security, quota & failure recovery."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Any

import pymupdf
import requests

from app.classifier.date_processor import extract_vacancy_dates, parse_single_date
from app.classifier.intelligence import analyze_document
from app.classifier.notice_classifier import NoticeClassification
from app.db.quota_monitor import assess_free_tier_usage
from app.dedup.detector import DedupCandidate, DuplicateDetector
from app.notifier import (
    TelegramNotifier,
    format_new_vacancy_message,
    run_deadline_reminders,
    send_new_vacancy_notifications,
    unsubscribe_subscriber,
)

REPO_ROOT = Path(__file__).resolve().parents[2]


@dataclass
class _HttpResp:
    status_code: int
    payload: dict[str, Any]

    def json(self) -> dict[str, Any]:
        return self.payload


class _FakeSnap:
    def __init__(self, doc_id: str, data: dict[str, Any] | None) -> None:
        self.id = doc_id
        self._data = data

    @property
    def exists(self) -> bool:
        return self._data is not None

    def to_dict(self) -> dict[str, Any] | None:
        return dict(self._data) if self._data is not None else None


class _FakeDoc:
    def __init__(self, store: dict[str, dict[str, Any]], doc_id: str) -> None:
        self._store = store
        self._id = doc_id

    def get(self) -> _FakeSnap:
        return _FakeSnap(self._id, self._store.get(self._id))

    def set(self, data: dict[str, Any], merge: bool = False) -> None:
        if merge and self._id in self._store:
            self._store[self._id].update(data)
        else:
            self._store[self._id] = dict(data)


class _FakeQuery:
    def __init__(self, store: dict[str, dict[str, Any]], filters: list[tuple[str, Any]]) -> None:
        self._store = store
        self._filters = filters

    def stream(self) -> list[_FakeSnap]:
        return [
            _FakeSnap(doc_id, data)
            for doc_id, data in self._store.items()
            if all(data.get(k) == v for k, v in self._filters)
        ]


class _FakeCol:
    def __init__(self, store: dict[str, dict[str, Any]]) -> None:
        self._store = store

    def document(self, doc_id: str) -> _FakeDoc:
        return _FakeDoc(self._store, doc_id)

    def where(self, field: str, op: str, value: Any) -> _FakeQuery:
        assert op == "=="
        return _FakeQuery(self._store, [(field, value)])


class _FakeDb:
    def __init__(self) -> None:
        self.collections: dict[str, dict[str, dict[str, Any]]] = {
            "vacancies": {
                "vac-active": {
                    "titleEnglish": "Computer Operator",
                    "titleNepali": "कम्प्युटर अपरेटर",
                    "positionType": "computer_operator",
                    "governmentLevel": "federal",
                    "province": None,
                    "organization": "Public Service Commission",
                    "advertisementNumber": "12051/082-83",
                    "applicationDeadlineBS": "2083-06-20",
                    "applicationDeadlineAD": "2026-10-06",
                    "verificationStatus": "approved",
                    "publishedAt": "2026-09-15T10:00:00+00:00",
                    "pdfUrl": "https://psc.gov.np/uploads/co.pdf",
                    "originalSourceUrl": "https://psc.gov.np/category/notice-advertisement/",
                },
                "vac-expired": {
                    "titleEnglish": "Assistant Computer Operator",
                    "titleNepali": "सहायक कम्प्युटर अपरेटर",
                    "positionType": "assistant_computer_operator",
                    "governmentLevel": "provincial",
                    "province": "Koshi",
                    "organization": "Province PSC Koshi",
                    "advertisementNumber": "99/082-83",
                    "applicationDeadlineBS": "2083-05-10",
                    "applicationDeadlineAD": "2026-08-26",
                    "verificationStatus": "approved",
                    "publishedAt": "2026-08-01T10:00:00+00:00",
                },
            },
            "subscriptions": {
                "sub-federal": {
                    "userId": "sub-federal",
                    "isActive": True,
                    "telegramEnabled": True,
                    "telegramChatId": "111001",
                    "preferredPositions": ["computer_operator"],
                    "preferredGovernmentLevels": ["federal"],
                    "preferredProvinces": [],
                    "deadlineReminderDays": 7,
                },
                "sub-gandaki": {
                    "userId": "sub-gandaki",
                    "isActive": True,
                    "telegramEnabled": True,
                    "telegramChatId": "222002",
                    "preferredPositions": ["assistant_computer_operator"],
                    "preferredGovernmentLevels": ["provincial"],
                    "preferredProvinces": ["Gandaki"],
                    "deadlineReminderDays": 7,
                },
            },
            "users": {
                "sub-federal": {"uid": "sub-federal", "telegramEnabled": True},
                "sub-gandaki": {"uid": "sub-gandaki", "telegramEnabled": True},
            },
            "notifications": {},
        }

    def collection(self, name: str) -> _FakeCol:
        return _FakeCol(self.collections.setdefault(name, {}))


def _make_blank_pdf_bytes() -> bytes:
    doc = pymupdf.open()
    doc.new_page(width=200, height=200)
    data = doc.tobytes()
    doc.close()
    return data


def test_classification_dataset_matrix() -> None:
    """Verify full classification dataset (new vacancies, exam/result/recommendation, unrelated, scanned PDF)."""
    cases: list[tuple[str, str, NoticeClassification]] = [
        (
            "कम्प्युटर अपरेटर पदको खुला प्रतियोगितात्मक परीक्षाको विज्ञापन",
            "विज्ञापन नं.: १२०५१/०८२-८३, कम्प्युटर अपरेटर पद संख्या: ४५, दरखास्त दिने अन्तिम मिति: २०८३/०२/१५, दोब्बर दस्तुर मिति: २०८३/०२/२२",
            NoticeClassification.NEW_VACANCY,
        ),
        (
            "Assistant Computer Operator Vacancy Advertisement 2082/83",
            "Public Service Commission invites applications for Assistant Computer Operator. Advertisement No: 45/082-83. Total Vacancies: 12. Last Date to Apply: 2026-06-10.",
            NoticeClassification.NEW_VACANCY,
        ),
        (
            "कम्प्युटर अपरेटर पदको लिखित परीक्षा कार्यक्रम प्रकाशन",
            "विज्ञापन नं. १२०५१/०८२-८३ कम्प्युटर अपरेटर पदको लिखित परीक्षा तालिका र परीक्षा समय तोकिएको सूचना।",
            NoticeClassification.EXAM_SCHEDULE,
        ),
        (
            "सहायक कम्प्युटर अपरेटर पदको परीक्षा केन्द्र कायम गरिएको सूचना",
            "लिखित परीक्षाको परीक्षा भवन तथा परीक्षा केन्द्र निर्धारण गरिएको सम्बन्धी सूचना।",
            NoticeClassification.EXAM_CENTRE,
        ),
        (
            "कम्प्युटर अपरेटर पदको लिखित परीक्षाको नतिजा प्रकाशन",
            "लिखित परीक्षामा उत्तीर्ण भई अन्तर्वार्ताका लागि छनौट भएका उम्मेदवारहरूको रोल नम्बर नतिजा।",
            NoticeClassification.RESULT,
        ),
        (
            "कम्प्युटर अपरेटर पदको अन्तिम सिफारिस तथा योग्यताक्रम",
            "स्थायी नियुक्तिका लागि सिफारिस नामावली र वैकल्पिक योग्यताक्रम प्रकाशन गरिएको छ।",
            NoticeClassification.RECOMMENDATION,
        ),
        (
            "सार्वजनिक खरिद तथा बोलपत्र आह्वान सम्बन्धी सूचना",
            "कार्यालयका लागि स्टेशनरी खरिद सिलबन्दी बोलपत्र आव्हान गरिएको छ।",
            NoticeClassification.OTHER_NOTICE,
        ),
    ]

    for title, text, expected in cases:
        report, _ = analyze_document(
            title=title,
            extracted_text_override=text,
            publishing_commission="Public Service Commission",
        )
        assert report.classification == expected, f"Failed for {title}: got {report.classification}"

    # Duplicate advertisement detection (cross-portal mirror + exact duplicate)
    detector = DuplicateDetector()
    c1 = DedupCandidate(
        record_id="vac-1",
        pdf_sha256="abc123",
        source_url="https://psc.gov.np/notice/1",
        pdf_url="https://psc.gov.np/uploads/co.pdf",
        advertisement_number="12051/082-83",
        position_name="computer_operator",
        organization="Public Service Commission",
        publication_date="2083-01-15",
    )
    assert detector.register(c1).record_id == "vac-1"
    dup_same = detector.check(c1)
    assert dup_same.status == "EXACT_DUPLICATE"

    dup_mirror = detector.check(
        DedupCandidate(
            record_id="vac-2",
            pdf_sha256="abc123",
            source_url="https://mirror.example.gov.np/notice/1",
            pdf_url="https://mirror.example.gov.np/co.pdf",
        )
    )
    assert dup_mirror.status == "CROSS_PORTAL_DUPLICATE"
    assert len(dup_mirror.preserved_source_references) == 2

    # Scanned PDF with mocked OCR runner succeeds and extracts target vacancy
    blank_pdf = _make_blank_pdf_bytes()
    scanned_report, scanned_pdf = analyze_document(
        title="Scanned Notice",
        pdf_bytes=blank_pdf,
        ocr_runner=lambda _img, _lang: (
            "विज्ञापन नं. ७७/०८२-८३ सहायक कम्प्युटर अपरेटर पद संख्या: ५, दरखास्त दिने अन्तिम मिति: २०८३-०२-१८",
            0.84,
        ),
    )
    assert scanned_pdf is not None
    assert scanned_pdf.extraction_status == "success"
    assert scanned_report.classification == NoticeClassification.NEW_VACANCY
    assert "assistant_computer_operator" in scanned_report.extracted_fields.target_positions


def test_date_processing_and_expired_reminder_guard() -> None:
    """Verify BS/AD conversions, double-fee deadlines, ambiguity rejection, and expired vacancy guard."""
    bs_valid = parse_single_date("२०८३-०२-१५")
    assert not bs_valid.is_ambiguous
    assert bs_valid.bs == "2083-02-15"
    assert bs_valid.ad is not None

    ad_valid = parse_single_date("2026-10-06")
    assert not ad_valid.is_ambiguous
    assert ad_valid.ad == "2026-10-06"
    assert ad_valid.bs is not None

    # Ambiguous date without year MUST NOT guess current BS year
    ambig = parse_single_date("माघ १५ गते")
    assert ambig.is_ambiguous
    assert ambig.bs is None

    # Invalid BS day
    invalid_bs = parse_single_date("2082-02-35")
    assert invalid_bs.is_ambiguous
    assert invalid_bs.bs is None

    # Double-fee deadline extraction
    pub, deadline, double_fee = extract_vacancy_dates(
        "प्रकाशित मिति: २०८३/०१/१०\nदरखास्त दिने अन्तिम मिति: २०८३/०१/३१\nदोब्बर दस्तुर मिति: २०८३/०२/०७"
    )
    assert pub.bs == "2083-01-10"
    assert deadline.bs == "2083-01-31"
    assert double_fee.bs == "2083-02-07"

    # Expired vacancy (vac-expired has 2026-08-26 < 2026-09-29) must never send reminders
    db = _FakeDb()
    sent_messages: list[dict[str, Any]] = []

    def _ok_post(url: str, json: dict[str, Any], timeout: int) -> _HttpResp:
        sent_messages.append({"url": url, "json": json})
        return _HttpResp(200, {"ok": True})

    notifier = TelegramNotifier(bot_token="FAKE_TOKEN_FOR_TEST", dry_run=False, http_post=_ok_post)
    stats = run_deadline_reminders(
        db_client=db,
        notifier=notifier,
        reference_date=date(2026, 9, 29),  # 7 days before vac-active (2026-10-06); past vac-expired
    )
    assert stats["reminders_sent"] == 1
    assert len(sent_messages) == 1
    assert sent_messages[0]["json"]["chat_id"] == "111001"
    assert not any("vac-expired" in k for k in db.collections["notifications"])


def test_new_vacancy_notifications_and_unsubscribe_flow() -> None:
    """Verify preference matching, duplicate suppression, and unsubscribe deactivation."""
    db = _FakeDb()
    sent_payloads: list[dict[str, Any]] = []

    def _ok_post(_url: str, json: dict[str, Any], timeout: int) -> _HttpResp:
        sent_payloads.append(json)
        return _HttpResp(200, {"ok": True})

    notifier = TelegramNotifier(bot_token="FAKE_TOKEN_FOR_TEST", dry_run=False, http_post=_ok_post)
    vac = db.collections["vacancies"]["vac-active"]

    msg_preview = format_new_vacancy_message(vacancy=vac)
    assert "Computer Operator" in msg_preview
    assert "12051/082-83" in msg_preview

    res1 = send_new_vacancy_notifications(
        db_client=db,
        notifier=notifier,
        vacancy_id="vac-active",
        vacancy=vac,
        channel_id="@loksewa_alerts",
    )
    # Matches sub-federal + channel (@loksewa_alerts), skips sub-gandaki (position/level mismatch)
    assert res1 == {"sent": 2, "skipped_duplicate": 0, "failed": 0}
    assert {p["chat_id"] for p in sent_payloads} == {"111001", "@loksewa_alerts"}

    # Second call for same vacancy -> duplicate prevention
    res2 = send_new_vacancy_notifications(
        db_client=db,
        notifier=notifier,
        vacancy_id="vac-active",
        vacancy=vac,
        channel_id="@loksewa_alerts",
    )
    assert res2 == {"sent": 0, "skipped_duplicate": 2, "failed": 0}

    # Unsubscribe sub-federal and confirm future reminders/alerts skip them
    unsubscribe_subscriber(db_client=db, user_id="sub-federal")
    assert db.collections["subscriptions"]["sub-federal"]["isActive"] is False
    assert db.collections["subscriptions"]["sub-federal"]["telegramEnabled"] is False
    assert db.collections["users"]["sub-federal"]["telegramEnabled"] is False

    sent_payloads.clear()
    res3 = run_deadline_reminders(
        db_client=db,
        notifier=notifier,
        reference_date=date(2026, 9, 29),
    )
    assert res3["reminders_sent"] == 0
    assert sent_payloads == []


def test_security_and_failure_recovery() -> None:
    """Audit secret hygiene, Firestore rule coverage, broken PDF, and Telegram/OCR failure recovery."""
    # 1. Frontend source must never reference backend secrets or private keys
    forbidden = ("FIREBASE_SERVICE_ACCOUNT", "TELEGRAM_BOT_TOKEN", "BEGIN PRIVATE KEY")
    frontend_src = REPO_ROOT / "frontend" / "src"
    for path in frontend_src.rglob("*"):
        if path.is_file() and path.suffix in {".ts", ".tsx", ".js", ".mjs"}:
            text = path.read_text(encoding="utf-8")
            for marker in forbidden:
                assert marker not in text, f"Forbidden secret identifier {marker} found in {path}"

    # 2. Firestore rules cover all 9 required collections
    rules_text = (REPO_ROOT / "firebase" / "firestore.rules").read_text(encoding="utf-8")
    for col in (
        "users",
        "vacancies",
        "notices",
        "sources",
        "subscriptions",
        "notifications",
        "crawler_logs",
        "admin_reviews",
        "source_check_requests",
    ):
        assert f"match /{col}/" in rules_text

    # 3. Corrupted PDF bytes never crash analyze_document; recorded safely as failed/DO_NOT_PUBLISH
    corrupt_report, corrupt_pdf = analyze_document(
        title="Corrupt PDF test",
        pdf_bytes=b"NOT_A_VALID_PDF_STREAM",
    )
    assert corrupt_pdf is not None
    assert corrupt_pdf.extraction_status == "failed"
    assert corrupt_report.review_recommendation == "DO_NOT_PUBLISH"

    # 4. Telegram network failure never leaks bot token in returned error_message
    secret_token = "999999999:SUPER_SECRET_BOT_TOKEN_XYZ"

    def _failing_post(_url: str, json: dict[str, Any], timeout: int) -> _HttpResp:
        raise requests.ConnectionError("Simulated network outage")

    failing_notifier = TelegramNotifier(
        bot_token=secret_token,
        dry_run=False,
        max_retries=2,
        http_post=_failing_post,
        sleep_fn=lambda _s: None,
    )
    res = failing_notifier.send_message(chat_id="123456", text="Test")
    assert not res.ok
    assert res.status == "failed"
    assert secret_token not in (res.error_message or "")


def test_free_tier_quota_warnings() -> None:
    """Verify quota assessment stays safe for low Spark traffic and warns at >=75% limits."""
    safe = assess_free_tier_usage(
        daily_visitors=250,
        reads_per_visitor=2,
        daily_crawler_reads=800,
        daily_crawler_writes=150,
        repo_is_public=True,
    )
    assert safe.projected_daily_reads == 1300
    assert safe.projected_daily_writes == 150
    assert safe.warnings == ()

    private_heavy = assess_free_tier_usage(
        daily_visitors=20000,
        reads_per_visitor=2,
        daily_crawler_reads=1000,
        daily_crawler_writes=16000,
        repo_is_public=False,
    )
    assert len(private_heavy.warnings) == 4


def test_seat_count_rejects_int64_overflow_garbled_digits() -> None:
    """Ensure 20-digit barcode/garbled strings never leak into Firestore integer fields."""
    report, _ = analyze_document(
        title="कम्प्युटर अपरेटर विज्ञापन",
        extracted_text_override=(
            "खुला 11101011101101011010 महिला 99999999999999999999 जम्मा पद 11101011101101011010"
        ),
        publishing_commission="Province Public Service Commission, Gandaki Province",
    )
    assert report.extracted_fields.open_seats is None
    assert report.extracted_fields.total_advertised_seats is None
    assert report.extracted_fields.inclusive_category_seats == {}
