"""Convites curtos p/ conectar Instagram (Multilogin / outro navegador)."""
from __future__ import annotations

import json
import logging
import secrets
import uuid
from typing import Any

from app.config import settings

log = logging.getLogger(__name__)

_INVITE_TTL_SEC = 60 * 60 * 2  # 2h
_KEY_PREFIX = "meta_connect_invite:"


def _redis():
    try:
        from redis import Redis

        return Redis.from_url(
            settings.redis_url,
            socket_connect_timeout=2,
            socket_timeout=2,
            decode_responses=True,
        )
    except Exception as exc:
        log.warning("meta_connect_invite: Redis indisponível — %s", exc)
        return None


def new_invite_token() -> str:
    """Dois UUIDs concatenados (estilo concorrente #invite=...)."""
    return f"{uuid.uuid4()}{uuid.uuid4()}"


def create_meta_connect_invite(
    *,
    user_id: int,
    meta_app_id: int,
    owner_label: str,
    proxy: str | None = None,
    proxy_meta: dict | None = None,
) -> str | None:
    client = _redis()
    if client is None:
        return None
    token = new_invite_token()
    payload = {
        "user_id": int(user_id),
        "meta_app_id": int(meta_app_id),
        "owner_label": (owner_label or "").strip()[:120],
        "proxy": (proxy or "").strip() or None,
        "proxy_meta": proxy_meta if isinstance(proxy_meta, dict) else None,
        "nonce": secrets.token_urlsafe(16),
    }
    try:
        client.setex(_KEY_PREFIX + token, _INVITE_TTL_SEC, json.dumps(payload, ensure_ascii=False))
    except Exception as exc:
        log.warning("meta_connect_invite set failed: %s", exc)
        return None
    return token


def get_meta_connect_invite(token: str) -> dict[str, Any] | None:
    raw = (token or "").strip()
    if len(raw) < 32 or len(raw) > 100:
        return None
    client = _redis()
    if client is None:
        return None
    try:
        data = client.get(_KEY_PREFIX + raw)
    except Exception as exc:
        log.warning("meta_connect_invite get failed: %s", exc)
        return None
    if not data:
        return None
    try:
        parsed = json.loads(data)
    except (TypeError, ValueError):
        return None
    if not isinstance(parsed, dict):
        return None
    if not parsed.get("user_id") or not parsed.get("meta_app_id"):
        return None
    return parsed


def consume_meta_connect_invite(token: str) -> dict[str, Any] | None:
    """Lê e apaga o convite (one-shot após OAuth ok)."""
    invite = get_meta_connect_invite(token)
    if not invite:
        return None
    client = _redis()
    if client is not None:
        try:
            client.delete(_KEY_PREFIX + token.strip())
        except Exception:
            pass
    return invite


def invite_public_url(origin: str, token: str) -> str:
    base = (origin or "").rstrip("/")
    return f"{base}/instagram/conectar#invite={token}"
