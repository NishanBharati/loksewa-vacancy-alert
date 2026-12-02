"""Secure server-side role provisioning via Firebase Admin SDK.

Normal users cannot assign themselves administrator privileges on the client.
All admin role grants and revocations must run server-side with trusted
service account credentials.
"""

from __future__ import annotations

from typing import Any

from app.models.firestore import AdminReviewDocument, UserRole, utc_now_iso


def assign_user_role(
    *,
    uid: str,
    role: UserRole | str,
    auth_client: Any,
    db_client: Any,
    actor_uid: str = "server_admin_cli",
    actor_email: str = "system@loksewa-vacancy-alert",
) -> dict[str, Any]:
    """Assign `admin` or `user` role using Firebase Auth custom claims and Firestore.

    Args:
        uid: Target Firebase Authentication user UID.
        role: Target role (`"admin"` or `"user"`).
        auth_client: Firebase Admin Auth interface (`firebase_admin.auth`).
        db_client: Firestore Admin client (`google.cloud.firestore.Client`).
        actor_uid: Identifier of the privileged operator performing the change.
        actor_email: Operator email stored in `admin_reviews`.
    """
    normalized_uid = uid.strip()
    if not normalized_uid:
        raise ValueError("User UID cannot be empty.")

    target_role = UserRole(role) if not isinstance(role, UserRole) else role
    user_record = auth_client.get_user(normalized_uid)
    now = utc_now_iso()

    is_admin = target_role == UserRole.ADMIN
    existing_claims = dict(getattr(user_record, "custom_claims", None) or {})
    existing_claims["admin"] = is_admin
    existing_claims["role"] = target_role.value
    auth_client.set_custom_user_claims(normalized_uid, existing_claims)

    user_ref = db_client.collection("users").document(normalized_uid)
    existing_snapshot = user_ref.get()
    previous_role = "user"
    if existing_snapshot.exists:
        previous_role = (existing_snapshot.to_dict() or {}).get("role", "user")

    user_payload: dict[str, Any] = {
        "uid": normalized_uid,
        "role": target_role.value,
        "updatedAt": now,
    }
    if not existing_snapshot.exists:
        user_payload.update(
            {
                "name": getattr(user_record, "display_name", None)
                or (getattr(user_record, "email", None) or "User").split("@")[0],
                "email": getattr(user_record, "email", None) or "",
                "preferredPositions": ["computer_operator", "assistant_computer_operator"],
                "preferredGovernmentLevels": ["federal", "provincial", "local"],
                "preferredProvinces": [],
                "telegramChatId": "",
                "telegramEnabled": False,
                "createdAt": now,
            }
        )
    user_ref.set(user_payload, merge=True)

    admin_ref = db_client.collection("admins").document(normalized_uid)
    if is_admin:
        admin_ref.set(
            {
                "uid": normalized_uid,
                "email": getattr(user_record, "email", None) or "",
                "grantedBy": actor_uid,
                "updatedAt": now,
            }
        )
    else:
        admin_ref.delete()

    review_id = f"role_{normalized_uid}_{now.replace(':', '-')}"
    review = AdminReviewDocument(
        reviewId=review_id,
        targetCollection="users",
        targetId=normalized_uid,
        action="grant_admin" if is_admin else "revoke_admin",
        previousStatus=previous_role,
        newStatus=target_role.value,
        reviewerUid=actor_uid,
        reviewerEmail=actor_email,
        notes=f"Server-side role updated to {target_role.value}",
        reviewedAt=now,
    )
    db_client.collection("admin_reviews").document(review_id).set(review.model_dump())

    return {
        "uid": normalized_uid,
        "email": getattr(user_record, "email", None) or "",
        "role": target_role.value,
        "admin_claim": is_admin,
        "updatedAt": now,
    }
