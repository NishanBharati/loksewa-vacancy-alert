"""Module 8 tests: Telegram reminders, notice processor, workflows & deployment security."""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Any

from app.notifier import TelegramNotifier, run_deadline_reminders

REPO_ROOT = Path(__file__).resolve().parents[2]


@dataclass
class _FakeHttpResp:
    status_code: int
    payload: dict[str, Any]

    def json(self) -> dict[str, Any]:
        return self.payload


class _FakeSnap:
    def __init__(self, doc_id: str, data: dict[str, Any] | None, ref: Any = None) -> None:
        self.id = doc_id
        self._data = data
        self.reference = ref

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
        return _FakeSnap(self._id, self._store.get(self._id), ref=self)

    def set(self, data: dict[str, Any], merge: bool = False) -> None:
        if merge and self._id in self._store:
            self._store[self._id].update(data)
        else:
            self._store[self._id] = dict(data)

    def update(self, data: dict[str, Any]) -> None:
        self._store[self._id].update(data)


class _FakeQuery:
    def __init__(self, store: dict[str, dict[str, Any]], filters: list[tuple[str, Any]]) -> None:
        self._store = store
        self._filters = filters

    def stream(self) -> list[_FakeSnap]:
        out: list[_FakeSnap] = []
        for doc_id, data in self._store.items():
            if all(data.get(k) == v for k, v in self._filters):
                out.append(_FakeSnap(doc_id, data, ref=_FakeDoc(self._store, doc_id)))
        return out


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
                "vac-1": {
                    "titleEnglish": "Computer Operator",
                    "titleNepali": "कम्प्युटर अपरेटर",
                    "positionType": "computer_operator",
                    "governmentLevel": "federal",
                    "province": None,
                    "organization": "Public Service Commission",
                    "advertisementNumber": "16701/083-84",
                    "applicationDeadlineBS": "2083-08-19",
                    "applicationDeadlineAD": "2026-12-05",
                    "originalSourceUrl": "https://psc.gov.np/file/1",
                    "pdfUrl": "https://psc.gov.np/site_uploads/files/1.pdf",
                    "verificationStatus": "approved",
                    "publishedAt": "2026-12-01T00:00:00Z",
                }
            },
            "subscriptions": {
                "sub-1": {
                    "userId": "sub-1",
                    "isActive": True,
                    "telegramEnabled": True,
                    "telegramChatId": "99887766",
                    "preferredPositions": ["computer_operator"],
                    "preferredGovernmentLevels": ["federal"],
                    "preferredProvinces": [],
                    "deadlineReminderDays": 7,
                }
            },
            "notifications": {},
        }

    def collection(self, name: str) -> _FakeCol:
        if name not in self.collections:
            self.collections[name] = {}
        return _FakeCol(self.collections[name])


def test_telegram_notifier_handles_429_rate_limit_and_sends_reminder() -> None:
    calls: list[dict[str, Any]] = []
    responses = [
        _FakeHttpResp(429, {"parameters": {"retry_after": 1}}),
        _FakeHttpResp(200, {"ok": True}),
        _FakeHttpResp(200, {"ok": True}),
    ]

    def fake_post(url: str, json: dict[str, Any], timeout: int) -> _FakeHttpResp:
        calls.append({"url": url, "json": json, "timeout": timeout})
        return responses.pop(0)

    notifier = TelegramNotifier(
        bot_token="123:test-token",
        dry_run=False,
        http_post=fake_post,
        sleep_fn=lambda _: None,
    )
    db = _FakeDb()

    stats1 = run_deadline_reminders(
        db_client=db,
        notifier=notifier,
        channel_id="@loksewa_channel",
        reference_date=date(2026, 12, 2),  # 3 days before 2026-12-05
    )
    assert stats1["vacancies_checked"] == 1
    assert stats1["reminders_sent"] == 2  # 1 subscriber + 1 channel
    assert stats1["failed"] == 0
    assert len(db.collections["notifications"]) == 2

    # Second run on same day must skip duplicates
    stats2 = run_deadline_reminders(
        db_client=db,
        notifier=notifier,
        channel_id="@loksewa_channel",
        reference_date=date(2026, 12, 2),
    )
    assert stats2["reminders_sent"] == 0
    assert stats2["skipped_duplicate"] == 2


def test_github_workflows_and_firebase_spark_compatibility() -> None:
    workflows_dir = REPO_ROOT / ".github" / "workflows"
    expected_files = {
        "monitor-federal.yml",
        "monitor-provincial.yml",
        "process-notices.yml",
        "deadline-reminders.yml",
        "ci.yml",
        "deploy-firebase.yml",
    }
    assert expected_files.issubset({p.name for p in workflows_dir.glob("*.yml")})

    for fname in expected_files:
        text = (workflows_dir / fname).read_text(encoding="utf-8")
        assert "concurrency:" in text, f"Missing concurrency in {fname}"
        assert "permissions:" in text, f"Missing permissions in {fname}"
        assert "workflow_dispatch:" in text, f"Missing workflow_dispatch in {fname}"
        assert "echo ${{ secrets." not in text

    # Check static export & Firebase Hosting Spark setup
    next_cfg = (REPO_ROOT / "frontend" / "next.config.ts").read_text(encoding="utf-8")
    assert 'output: "export"' in next_cfg

    firebase_cfg = json.loads(
        (REPO_ROOT / "firebase.json").read_text(encoding="utf-8")
    )
    assert firebase_cfg["hosting"]["public"] == "frontend/out"
    assert firebase_cfg["firestore"]["rules"] == "firebase/firestore.rules"
    assert firebase_cfg["firestore"]["indexes"] == "firebase/firestore.indexes.json"

    gitignore = (REPO_ROOT / ".gitignore").read_text(encoding="utf-8")
    for pattern in (".env", ".env.local", "*firebase-adminsdk*.json", ".firebaserc"):
        assert pattern in gitignore
