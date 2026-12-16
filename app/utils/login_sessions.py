"""Sessões de login do painel (lista no /perfil + encerrar individual)."""
from __future__ import annotations

import datetime as dt
import hashlib
import secrets
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session
from starlette.requests import Request

from models.models import User, UserLoginSession

SESSION_COOKIE_KEY = "login_sid"


def _hash_token(raw: str) -> str:
    return hashlib.sha256((raw or "").encode("utf-8")).hexdigest()


def parse_ua_label(user_agent: str) -> str:
    ua = user_agent or ""
    browser = "Navegador"
    if "Edg/" in ua or "Edge/" in ua:
        browser = "Edge"
    elif "OPR/" in ua or "Opera" in ua:
        browser = "Opera"
    elif "Chrome/" in ua and "Chromium" not in ua:
        browser = "Chrome"
    elif "Firefox/" in ua:
        browser = "Firefox"
    elif "Safari/" in ua and "Chrome" not in ua:
        browser = "Safari"

    os_name = "Dispositivo"
    if "Windows" in ua:
        os_name = "Windows"
    elif "Android" in ua:
        os_name = "Android"
    elif "iPhone" in ua or "iPad" in ua:
        os_name = "iOS"
    elif "Mac OS" in ua or "Macintosh" in ua:
        os_name = "macOS"
    elif "Linux" in ua:
        os_name = "Linux"
    return f"{os_name} · {browser}"


def client_ip(request: Request) -> str:
    """IP do cliente. Com proxy confiável, usa o último salto de X-Forwarded-For.

    O primeiro valor pode ser escrito pelo próprio cliente. O proxy acrescenta
    o endereço que ele viu no fim da lista.
    """
    from app.config import settings

    if bool(getattr(settings, "trust_proxy", False)):
        forwarded = (request.headers.get("x-forwarded-for") or "").strip()
        if forwarded:
            hops = [hop.strip() for hop in forwarded.split(",") if hop.strip()]
            if hops:
                return hops[-1][:64]
        real_ip = (request.headers.get("x-real-ip") or "").strip()
        if real_ip:
            return real_ip[:64]
    if getattr(request, "client", None) and request.client.host:
        return str(request.client.host)[:64]
    return ""


def revoke_all_sessions(db: Session, user_id: int, *, except_id: int | None = None) -> None:
    now = dt.datetime.now(dt.timezone.utc)
    rows = db.scalars(
        select(UserLoginSession).where(
            UserLoginSession.user_id == user_id,
            UserLoginSession.revoked_at.is_(None),
        )
    ).all()
    for row in rows:
        if except_id is not None and row.id == except_id:
            continue
        row.revoked_at = now
        db.add(row)


def register_login_session(
    request: Request,
    db: Session,
    user: User,
    *,
    revoke_others: bool = True,
) -> UserLoginSession:
    """Cria sessão rastreável e grava token no cookie de sessão Starlette."""
    if revoke_others:
        revoke_all_sessions(db, user.id)

    raw = secrets.token_urlsafe(32)
    ua = (request.headers.get("user-agent") or "")[:512]
    row = UserLoginSession(
        user_id=user.id,
        token_hash=_hash_token(raw),
        user_agent=ua or None,
        ip_address=client_ip(request) or None,
        label=parse_ua_label(ua),
        last_seen_at=dt.datetime.now(dt.timezone.utc),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    request.session[SESSION_COOKIE_KEY] = raw
    return row


def current_session_row(request: Request, db: Session, user: User) -> UserLoginSession | None:
    raw = request.session.get(SESSION_COOKIE_KEY)
    if not isinstance(raw, str) or not raw:
        return None
    row = db.scalar(
        select(UserLoginSession).where(
            UserLoginSession.user_id == user.id,
            UserLoginSession.token_hash == _hash_token(raw),
        )
    )
    return row


def session_still_valid(request: Request, db: Session, user: User) -> bool:
    """False se o login_sid foi encerrado. Cookies legados (sem sid) seguem válidos."""
    raw = request.session.get(SESSION_COOKIE_KEY)
    if not isinstance(raw, str) or not raw:
        return True
    row = db.scalar(
        select(UserLoginSession).where(
            UserLoginSession.user_id == user.id,
            UserLoginSession.token_hash == _hash_token(raw),
        )
    )
    if row is None:
        return True
    if row.revoked_at is not None:
        return False
    # Atualiza last_seen no máx. a cada ~2 min (evita write em todo request)
    now = dt.datetime.now(dt.timezone.utc)
    last = row.last_seen_at
    if last is None or (now - last).total_seconds() > 120:
        row.last_seen_at = now
        db.add(row)
        try:
            db.commit()
        except Exception:
            db.rollback()
    return True


def list_active_sessions(db: Session, user_id: int) -> list[UserLoginSession]:
    return list(
        db.scalars(
            select(UserLoginSession)
            .where(
                UserLoginSession.user_id == user_id,
                UserLoginSession.revoked_at.is_(None),
            )
            .order_by(UserLoginSession.id.desc())
        ).all()
    )


def revoke_session_by_id(
    db: Session, user: User, session_id: int
) -> tuple[bool, bool]:
    """(ok, was_current). was_current precisa logout do cookie."""
    row = db.get(UserLoginSession, session_id)
    if row is None or row.user_id != user.id:
        return False, False
    if row.revoked_at is None:
        row.revoked_at = dt.datetime.now(dt.timezone.utc)
        db.add(row)
        db.commit()
    return True, False


def session_dicts_for_profile(
    request: Request, db: Session, user: User
) -> list[dict[str, Any]]:
    current = current_session_row(request, db, user)
    current_id = current.id if current else None
    rows = list_active_sessions(db, user.id)
    out: list[dict[str, Any]] = []
    for row in rows:
        out.append(
            {
                "id": row.id,
                "label": row.label or parse_ua_label(row.user_agent or ""),
                "ip": row.ip_address or "—",
                "last_seen": row.last_seen_at or row.created_at,
                "is_current": current_id is not None and row.id == current_id,
            }
        )
    if not out:
        # Cookie legado sem registro — mostra sessão atual sintética
        ua = request.headers.get("user-agent") or ""
        out.append(
            {
                "id": 0,
                "label": parse_ua_label(ua),
                "ip": client_ip(request) or "—",
                "last_seen": dt.datetime.now(dt.timezone.utc),
                "is_current": True,
            }
        )
    else:
        # Se nenhuma marcada atual (sid perdido), marca a mais recente
        if not any(s["is_current"] for s in out):
            out[0]["is_current"] = True
    return out
