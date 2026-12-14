"""State OAuth Meta assinado — callback resolve dono mesmo sem cookie/Redis."""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import time
from typing import Any

from app.config import settings

# Prefixo para distinguir de token de convite (UUIDs).
_PREFIX = "zf1."
_TTL_SEC = 60 * 60 * 2  # 2h — alinhado ao convite Redis


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")


def _b64url_decode(text: str) -> bytes:
    pad = "=" * (-len(text) % 4)
    return base64.urlsafe_b64decode(text + pad)


def _sign(payload_b64: str) -> str:
    key = (settings.secret_key or "").encode("utf-8")
    dig = hmac.new(key, payload_b64.encode("ascii"), hashlib.sha256).digest()
    return _b64url_encode(dig)


def make_meta_oauth_state(
    *,
    user_id: int,
    meta_app_id: int,
    invite_token: str | None = None,
) -> str:
    """Gera state opaco com user/app (e invite opcional) + HMAC."""
    body = {
        "u": int(user_id),
        "a": int(meta_app_id),
        "i": (invite_token or "").strip() or None,
        "e": int(time.time()) + _TTL_SEC,
        "n": _b64url_encode(hashlib.sha256(f"{user_id}:{meta_app_id}:{time.time()}".encode()).digest()[:8]),
    }
    payload_b64 = _b64url_encode(
        json.dumps(body, separators=(",", ":"), ensure_ascii=True).encode("utf-8")
    )
    return f"{_PREFIX}{payload_b64}.{_sign(payload_b64)}"


def parse_meta_oauth_state(state: str) -> dict[str, Any] | None:
    """Valida state assinado. Retorna {user_id, meta_app_id, invite_token} ou None."""
    raw = (state or "").strip()
    if not raw.startswith(_PREFIX):
        return None
    rest = raw[len(_PREFIX) :]
    if "." not in rest:
        return None
    payload_b64, sig = rest.rsplit(".", 1)
    if not payload_b64 or not sig:
        return None
    if not hmac.compare_digest(_sign(payload_b64), sig):
        return None
    try:
        data = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
    except (ValueError, json.JSONDecodeError, UnicodeDecodeError):
        return None
    if not isinstance(data, dict):
        return None
    try:
        user_id = int(data["u"])
        app_id = int(data["a"])
        exp = int(data.get("e") or 0)
    except (KeyError, TypeError, ValueError):
        return None
    if user_id <= 0 or app_id <= 0:
        return None
    if exp and exp < int(time.time()):
        return None
    invite = data.get("i")
    return {
        "user_id": user_id,
        "meta_app_id": app_id,
        "invite_token": str(invite).strip() if invite else None,
    }


def looks_like_signed_oauth_state(state: str) -> bool:
    return (state or "").strip().startswith(_PREFIX)
