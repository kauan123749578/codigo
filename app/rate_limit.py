"""Rate limit de autenticação (login/register) via Redis."""
from __future__ import annotations

import logging
from typing import Any

log = logging.getLogger(__name__)

_LOGIN_MAX = 10
_LOGIN_WINDOW_SEC = 600  # 10 minutos
_REGISTER_MAX = 100
_REGISTER_WINDOW_SEC = 3600
_FORGOT_MAX = 5
_FORGOT_WINDOW_SEC = 3600
_TWOFA_MAX = 5
_TWOFA_WINDOW_SEC = 600
_CHECKOUT_MAX = 8
_CHECKOUT_WINDOW_SEC = 3600
_CARD_MAX = 6
_CARD_WINDOW_SEC = 3600


def _redis() -> Any | None:
    try:
        from redis import Redis

        from app.config import settings

        return Redis.from_url(
            settings.redis_url,
            socket_connect_timeout=2,
            socket_timeout=2,
            decode_responses=True,
        )
    except Exception as exc:
        log.warning("rate_limit: Redis indisponível — %s", exc)
        return None


def _client_ip(request) -> str:
    from app.utils.login_sessions import client_ip

    return client_ip(request) or "unknown"


def check_auth_rate_limit(
    request,
    *,
    action: str,
    username: str = "",
) -> tuple[bool, int]:
    """Retorna (allowed, retry_after_seconds).

    Em produção, Redis fora do ar recusa a tentativa. Em desenvolvimento, libera.
    """
    from app.config import settings

    client = _redis()
    if client is None:
        if settings.is_production:
            log.warning("rate_limit: Redis indisponível em produção — recusando %s", action)
            return False, 30
        return True, 0

    ip = _client_ip(request)
    user_part = (username or "").strip().lower()[:64] or "-"
    if action == "login":
        key = f"auth:rl:login:{ip}:{user_part}"
        limit, window = _LOGIN_MAX, _LOGIN_WINDOW_SEC
    elif action == "forgot":
        key = f"auth:rl:forgot:{ip}"
        limit, window = _FORGOT_MAX, _FORGOT_WINDOW_SEC
    elif action == "2fa":
        key = f"auth:rl:2fa:{ip}:{user_part}"
        limit, window = _TWOFA_MAX, _TWOFA_WINDOW_SEC
    elif action == "checkout":
        key = f"auth:rl:checkout:{ip}"
        limit, window = _CHECKOUT_MAX, _CHECKOUT_WINDOW_SEC
    elif action == "card":
        key = f"auth:rl:card:{ip}"
        limit, window = _CARD_MAX, _CARD_WINDOW_SEC
    else:
        key = f"auth:rl:register:{ip}"
        limit, window = _REGISTER_MAX, _REGISTER_WINDOW_SEC

    try:
        count = int(client.incr(key))
        if count == 1:
            client.expire(key, window)
        ttl = int(client.ttl(key) or window)
        if count > limit:
            return False, max(1, ttl)
        return True, 0
    except Exception as exc:
        log.warning("rate_limit check falhou: %s", exc)
        if settings.is_production:
            return False, 30
        return True, 0


def clear_login_rate_limit(request, username: str) -> None:
    """Limpa contador após login bem-sucedido."""
    client = _redis()
    if client is None:
        return
    ip = _client_ip(request)
    user_part = (username or "").strip().lower()[:64] or "-"
    try:
        client.delete(f"auth:rl:login:{ip}:{user_part}")
        client.delete(f"auth:rl:2fa:{ip}:{user_part}")
    except Exception:
        pass
