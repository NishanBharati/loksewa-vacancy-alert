"""Server-side CLI to promote or demote a Firebase user's admin role.

Usage:
    python scripts/set_admin_role.py --uid <FIREBASE_UID> --role admin
    python scripts/set_admin_role.py --uid <FIREBASE_UID> --role user
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from dotenv import load_dotenv

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.config import Settings
from app.db.admin_roles import assign_user_role
from app.db.firebase_client import get_auth_client, get_firestore_client
from app.models.firestore import UserRole


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Assign or revoke admin privileges via Firebase Admin SDK."
    )
    parser.add_argument("--uid", required=True, help="Target Firebase Auth UID")
    parser.add_argument(
        "--role",
        required=True,
        choices=[UserRole.USER.value, UserRole.ADMIN.value],
        help="Target role (user or admin)",
    )
    parser.add_argument(
        "--actor-uid",
        default="server_admin_cli",
        help="Operator UID recorded in admin_reviews",
    )
    return parser.parse_args()


def main() -> int:
    load_dotenv(BACKEND_ROOT / ".env")
    args = parse_args()
    settings = Settings.from_env()
    auth_client = get_auth_client(settings)
    db_client = get_firestore_client(settings)

    result = assign_user_role(
        uid=args.uid,
        role=args.role,
        auth_client=auth_client,
        db_client=db_client,
        actor_uid=args.actor_uid,
    )
    print(f"Updated role successfully: {result}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
