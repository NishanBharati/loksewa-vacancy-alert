"""Server-side Firebase Admin SDK initialization (never exposed to frontend)."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import firebase_admin
from firebase_admin import auth as fb_auth
from firebase_admin import credentials, firestore

from app.config import Settings


class FirebaseCredentialsError(RuntimeError):
    """Raised when server-side Firebase Admin credentials are missing or invalid."""


def initialize_firebase_app(settings: Settings) -> firebase_admin.App:
    """Initialize and return the default Firebase Admin app using server credentials."""
    try:
        return firebase_admin.get_app()
    except ValueError:
        pass

    if settings.firebase_service_account_json:
        try:
            payload = json.loads(settings.firebase_service_account_json)
        except json.JSONDecodeError as exc:
            raise FirebaseCredentialsError(
                "FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON."
            ) from exc
        cred = credentials.Certificate(payload)
    elif settings.firebase_service_account_path:
        key_path = Path(settings.firebase_service_account_path)
        if not key_path.is_file():
            raise FirebaseCredentialsError(
                f"Firebase service account file not found: {key_path}"
            )
        cred = credentials.Certificate(str(key_path))
    else:
        raise FirebaseCredentialsError(
            "Missing Firebase Admin credentials. Set FIREBASE_SERVICE_ACCOUNT_PATH "
            "or FIREBASE_SERVICE_ACCOUNT_JSON in backend/.env."
        )

    options: dict[str, Any] = {}
    if settings.firebase_project_id:
        options["projectId"] = settings.firebase_project_id

    return firebase_admin.initialize_app(cred, options or None)


def get_firestore_client(settings: Settings) -> Any:
    """Return a Firestore Admin client bound to the configured Firebase app."""
    app = initialize_firebase_app(settings)
    return firestore.client(app=app)


def get_auth_client(settings: Settings) -> Any:
    """Return the Firebase Auth Admin module after ensuring app initialization."""
    initialize_firebase_app(settings)
    return fb_auth
