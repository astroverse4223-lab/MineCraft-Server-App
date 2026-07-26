"""Application security: password protection and role management.

Passwords are hashed with PBKDF2-HMAC-SHA256 (stdlib ``hashlib``) — no plain
text is ever stored. Roles: owner > admin > moderator > viewer.
"""
from __future__ import annotations

import hashlib
import hmac
import os

from ..database import get_conn

ROLES = ["owner", "admin", "moderator", "viewer"]
_ITERATIONS = 200_000


def _get(key: str, default: str = "") -> str:
    with get_conn() as conn:
        row = conn.execute("SELECT value FROM app_settings WHERE key = ?", (key,)).fetchone()
    return row["value"] if row else default


def _set(key: str, value: str) -> None:
    with get_conn() as conn:
        conn.execute(
            "INSERT INTO app_settings(key, value) VALUES(?, ?) "
            "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            (key, value),
        )


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, _ITERATIONS)
    return f"{salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    if not stored or "$" not in stored:
        return False
    salt_hex, digest_hex = stored.split("$", 1)
    salt = bytes.fromhex(salt_hex)
    expected = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, _ITERATIONS)
    return hmac.compare_digest(expected.hex(), digest_hex)


def is_protected() -> bool:
    return bool(_get("password_hash"))


def set_password(password: str) -> None:
    _set("password_hash", hash_password(password) if password else "")


def check(password: str) -> bool:
    stored = _get("password_hash")
    if not stored:
        return True  # not protected
    return verify_password(password, stored)


def get_role() -> str:
    return _get("role", "owner")


def set_role(role: str) -> None:
    if role not in ROLES:
        raise ValueError("Invalid role")
    _set("role", role)
