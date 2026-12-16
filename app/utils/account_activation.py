"""Ativação de conta pós-pagamento: tokens + e-mails (idempotente)."""
from __future__ import annotations

import datetime as dt
import hashlib
import logging
import re
import secrets
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.billing.plans import get_plan
from app.security import hash_password
from app.utils.mail import (
    app_base_url,
    email_configured,
    send_account_ready_email,
    send_welcome_activation_email,
)
from app.utils.signup_requests import normalize_email
from models.models import EmailDeliveryLog, PasswordResetToken, PlanPayment, User

log = logging.getLogger(__name__)

ACTIVATION_TTL_MINUTES = 30
PURPOSE_ACTIVATION = "activation"
PURPOSE_RESET = "reset"

_USER_RE = re.compile(r"^[a-z0-9_]{3,30}$")


def hash_token(raw: str) -> str:
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def reserved_usernames() -> set[str]:
    from app.config import settings

    names = {"admin", "owner", "root", "administrator"}
    for raw in (
        settings.owner_username,
        settings.bootstrap_admin_username,
        settings.bootstrap_partner_admin_username,
    ):
        value = (raw or "").strip().lower()
        if value:
            names.add(value)
    return names


def is_reserved_username(username: str) -> bool:
    return (username or "").strip().lower() in reserved_usernames()


def derive_username_from_email(db: Session, email: str) -> str:
    local = normalize_email(email).split("@", 1)[0]
    base = re.sub(r"[^a-z0-9_]", "", local.lower())[:24] or "cliente"
    if len(base) < 3:
        base = (base + "usr")[:3]
    candidate = base
    n = 0
    while (
        is_reserved_username(candidate)
        or db.scalar(select(User.id).where(User.username == candidate))
    ):
        n += 1
        suffix = f"_{n}" if n < 100 else f"_{secrets.token_hex(2)}"
        candidate = (base[: 30 - len(suffix)] + suffix)[:30]
    return candidate


def invalidate_unused_tokens(
    db: Session,
    user_id: int,
    purpose: str,
    *,
    except_id: int | None = None,
) -> None:
    now = dt.datetime.now(dt.timezone.utc)
    rows = db.scalars(
        select(PasswordResetToken).where(
            PasswordResetToken.user_id == user_id,
            PasswordResetToken.purpose == purpose,
            PasswordResetToken.used_at.is_(None),
        )
    ).all()
    for row in rows:
        if except_id is not None and row.id == except_id:
            continue
        row.used_at = now
        db.add(row)


def find_user_by_email(db: Session, email: str) -> Optional[User]:
    em = normalize_email(email)
    if not em:
        return None
    return db.scalar(select(User).where(User.email == em))


def resolve_checkout_user(
    db: Session,
    *,
    email: str,
    name: str,
) -> tuple[User, bool]:
    """Retorna (user, created). Não duplica e-mail; existentes preservam senha."""
    from app.utils.signup_requests import is_gmail_address

    em = normalize_email(email)
    if not is_gmail_address(em):
        raise ValueError("Use um Gmail válido (@gmail.com). Outros e-mails não são aceitos.")
    existing = find_user_by_email(db, em)
    display = (name or "").strip()[:255] or None
    if existing:
        if display and not (existing.display_name or "").strip():
            existing.display_name = display
            db.add(existing)
            db.flush()
        return existing, False

    user = User(
        username=derive_username_from_email(db, em),
        email=em,
        display_name=display,
        password_hash=hash_password(secrets.token_urlsafe(48)),
        must_set_password=True,
        is_active=True,
        billing_blocked=True,
        account_limit=0,
    )
    db.add(user)
    db.flush()
    return user, True


def issue_activation_token(db: Session, user: User) -> str:
    """Invalida tokens de ativação anteriores e cria um novo. Retorna raw token."""
    now = dt.datetime.now(dt.timezone.utc)
    pending = db.scalars(
        select(PasswordResetToken).where(
            PasswordResetToken.user_id == user.id,
            PasswordResetToken.purpose == PURPOSE_ACTIVATION,
            PasswordResetToken.used_at.is_(None),
        )
    ).all()
    for row in pending:
        row.used_at = now
        db.add(row)

    raw = secrets.token_urlsafe(32)
    row = PasswordResetToken(
        user_id=user.id,
        token_hash=hash_token(raw),
        purpose=PURPOSE_ACTIVATION,
        expires_at=now + dt.timedelta(minutes=ACTIVATION_TTL_MINUTES),
    )
    db.add(row)
    db.flush()
    return raw


def get_valid_token(
    db: Session, raw: str, *, purpose: str
) -> Optional[PasswordResetToken]:
    raw = (raw or "").strip()
    if not raw:
        return None
    row = db.scalar(
        select(PasswordResetToken).where(
            PasswordResetToken.token_hash == hash_token(raw),
            PasswordResetToken.purpose == purpose,
            PasswordResetToken.used_at.is_(None),
        )
    )
    if not row:
        return None
    exp = row.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=dt.timezone.utc)
    if exp <= dt.datetime.now(dt.timezone.utc):
        return None
    return row


def _log_email(
    db: Session,
    *,
    user_id: int | None,
    to_email: str,
    template: str,
    subject: str,
    status: str,
    provider: str | None,
    provider_id: str | None,
    error: str | None,
    idempotency_key: str | None,
) -> None:
    if idempotency_key:
        exists = db.scalar(
            select(EmailDeliveryLog.id).where(
                EmailDeliveryLog.idempotency_key == idempotency_key,
                EmailDeliveryLog.status == "sent",
            )
        )
        if exists:
            return
    row = EmailDeliveryLog(
        user_id=user_id,
        to_email=to_email,
        template=template,
        subject=subject,
        status=status,
        provider=provider,
        provider_id=(provider_id or "")[:128] or None,
        error=(error or "")[:500] or None,
        idempotency_key=idempotency_key,
    )
    db.add(row)


def send_activation_for_payment(
    db: Session,
    payment: PlanPayment,
    *,
    public_base: str = "",
    force: bool = False,
) -> bool:
    """Após pagamento: e-mail de boas-vindas + token (só se must_set_password).

    Falha de e-mail NÃO reverte o pagamento. Idempotente por payment.id.
    """
    user = db.get(User, payment.user_id)
    if not user:
        return False
    if not bool(getattr(user, "must_set_password", False)):
        return False
    to = (user.email or payment.guest_email or "").strip()
    if not to:
        log.warning("activation email: user=%s sem e-mail", user.id)
        return False

    idem = f"welcome_activation:payment:{payment.id}"
    if not force and payment.activation_email_sent_at is not None:
        return True
    if not force:
        already = db.scalar(
            select(EmailDeliveryLog.id).where(
                EmailDeliveryLog.idempotency_key == idem,
                EmailDeliveryLog.status == "sent",
            )
        )
        if already:
            return True

    if not email_configured():
        _log_email(
            db,
            user_id=user.id,
            to_email=to,
            template="welcome_activation",
            subject="Bem-vindo à ZayonFlow! Ative sua conta.",
            status="skipped",
            provider=None,
            provider_id=None,
            error="email_not_configured",
            idempotency_key=idem if not force else f"{idem}:retry:{secrets.token_hex(3)}",
        )
        return False

    raw = issue_activation_token(db, user)
    base = app_base_url(public_base)
    activate_url = f"{base}/activate-password?token={raw}"
    plan = get_plan(payment.plan_id)
    plan_name = plan.name if plan else payment.plan_id
    customer = (user.display_name or payment.guest_name or user.username or "").strip()

    ok, provider, detail = send_welcome_activation_email(
        to=to,
        customer_name=customer,
        plan_name=plan_name,
        activate_url=activate_url,
        minutes_valid=ACTIVATION_TTL_MINUTES,
    )
    key = idem if not force else f"{idem}:retry:{secrets.token_hex(3)}"
    _log_email(
        db,
        user_id=user.id,
        to_email=to,
        template="welcome_activation",
        subject="Bem-vindo à ZayonFlow! Ative sua conta.",
        status="sent" if ok else "failed",
        provider=provider,
        provider_id=detail if ok else None,
        error=None if ok else detail,
        idempotency_key=key,
    )
    if ok:
        payment.activation_email_sent_at = dt.datetime.now(dt.timezone.utc)
        db.add(payment)
        # Não logar o token raw
        log.info("activation email sent user=%s payment=%s via=%s", user.id, payment.id, provider)
    else:
        log.warning("activation email failed user=%s payment=%s", user.id, payment.id)
    return ok


def send_ready_email(db: Session, user: User, *, public_base: str = "") -> bool:
    to = (user.email or "").strip()
    if not to or not email_configured():
        return False
    base = app_base_url(public_base)
    login_url = f"{base}/login"
    ok, provider, detail = send_account_ready_email(
        to=to,
        customer_name=(user.display_name or user.username or ""),
        login_url=login_url,
    )
    _log_email(
        db,
        user_id=user.id,
        to_email=to,
        template="account_ready",
        subject="Sua conta ZayonFlow está pronta!",
        status="sent" if ok else "failed",
        provider=provider,
        provider_id=detail if ok else None,
        error=None if ok else detail,
        idempotency_key=f"account_ready:user:{user.id}:{secrets.token_hex(4)}",
    )
    return ok


def complete_password_set(
    db: Session,
    row: PasswordResetToken,
    user: User,
    password: str,
) -> None:
    now = dt.datetime.now(dt.timezone.utc)
    user.password_hash = hash_password(password)
    user.must_set_password = False
    user.session_version = int(getattr(user, "session_version", 0) or 0) + 1
    row.used_at = now
    db.add(user)
    db.add(row)
