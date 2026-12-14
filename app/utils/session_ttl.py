"""TTL da sessão de login: 7 dias (lembrar) ou 12h (padrão)."""
from __future__ import annotations

import time

from starlette.requests import Request

SESSION_REMEMBER_SEC = 60 * 60 * 24 * 7  # 7 dias
SESSION_SHORT_SEC = 60 * 60 * 12  # 12 horas sem "manter conectado"
_PENDING_REMEMBER_KEY = "pending_remember"


def set_pending_remember(request: Request, remember: bool) -> None:
    request.session[_PENDING_REMEMBER_KEY] = bool(remember)


def pop_pending_remember(request: Request) -> bool:
    return bool(request.session.pop(_PENDING_REMEMBER_KEY, False))


def apply_session_ttl(request: Request, *, remember: bool) -> None:
    ttl = SESSION_REMEMBER_SEC if remember else SESSION_SHORT_SEC
    request.session["auth_expires_at"] = time.time() + ttl
    request.session["remember_me"] = bool(remember)


def session_ttl_ok(request: Request) -> bool:
    """False se o prazo da sessão acabou (limpa e pede login de novo)."""
    raw = request.session.get("auth_expires_at")
    if raw is None:
        # Sessões antigas sem TTL: ainda válidas até o cookie do middleware.
        return True
    try:
        return float(raw) > time.time()
    except (TypeError, ValueError):
        return False
