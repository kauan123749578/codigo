"""Trial free 7 dias / 3 contas + anti-abuso IP/fingerprint."""
from __future__ import annotations

import datetime as dt
import hashlib
import logging
from typing import Any

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.config import settings
from models.models import TrialClaim, User

log = logging.getLogger(__name__)

TRIAL_DAYS = 7
TRIAL_ACCOUNT_LIMIT = 3
TRIAL_PLAN_ID = "free"


def _hash_claim(value: str) -> str:
    raw = f"{settings.secret_key}|{(value or '').strip().lower()}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def client_ip(request: Any) -> str:
    forwarded = (request.headers.get("x-forwarded-for") or "").split(",")[0].strip()
    if forwarded:
        return forwarded[:64]
    if getattr(request, "client", None) and request.client.host:
        return str(request.client.host)[:64]
    return ""


def start_free_trial(user: User) -> None:
    now = dt.datetime.now(dt.timezone.utc)
    user.plan_id = TRIAL_PLAN_ID
    user.plan_paid_until = now + dt.timedelta(days=TRIAL_DAYS)
    user.account_limit = TRIAL_ACCOUNT_LIMIT
    user.billing_blocked = False


def trial_or_plan_expired(user: Any) -> bool:
    until = getattr(user, "plan_paid_until", None)
    if until is None:
        return False
    if until.tzinfo is None:
        until = until.replace(tzinfo=dt.timezone.utc)
    return until < dt.datetime.now(dt.timezone.utc)


def claim_trial_allowed(
    db: Session,
    *,
    ip: str,
    fingerprint: str,
) -> tuple[bool, str | None]:
    """False se IP ou fingerprint já usou trial."""
    ip_h = _hash_claim(ip) if ip else ""
    fp_h = _hash_claim(fingerprint) if fingerprint and len(fingerprint) >= 16 else ""

    clauses = []
    if ip_h:
        clauses.append(TrialClaim.ip_hash == ip_h)
    if fp_h:
        clauses.append(TrialClaim.fp_hash == fp_h)
    if not clauses:
        # Sem IP/fp não dá pra proteger — ainda permite, mas loga.
        log.warning("trial claim sem ip/fp — permitindo")
        return True, None

    existing = db.scalar(select(TrialClaim).where(or_(*clauses)).limit(1))
    if existing:
        return False, (
            "Já existe um período gratuito neste dispositivo ou rede. "
            "Escolha um plano para continuar."
        )
    return True, None


def record_trial_claim(
    db: Session,
    *,
    user_id: int,
    ip: str,
    fingerprint: str,
) -> None:
    ip_h = _hash_claim(ip) if ip else None
    fp_h = _hash_claim(fingerprint) if fingerprint and len(fingerprint) >= 16 else None
    if not ip_h and not fp_h:
        return
    db.add(
        TrialClaim(
            user_id=user_id,
            ip_hash=ip_h or f"none-{user_id}",
            fp_hash=fp_h or f"none-{user_id}",
        )
    )
