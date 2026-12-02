"""Component C: Firebase Admin SDK -> Firestore persistence & role management."""

from app.db.admin_roles import assign_user_role
from app.db.firebase_client import (
    FirebaseCredentialsError,
    get_auth_client,
    get_firestore_client,
    initialize_firebase_app,
)
from app.db.repositories import FirestoreRepository

__all__ = [
    "FirebaseCredentialsError",
    "FirestoreRepository",
    "assign_user_role",
    "get_auth_client",
    "get_firestore_client",
    "initialize_firebase_app",
]
