"""Limites de contas Instagram por plano (Free 3 / Pro 20 / Master 50 / Creator 150). Dono e admin: ilimitado."""
from __future__ import annotations

from app.billing.plans import get_plan
from app.utils.trial import TRIAL_ACCOUNT_LIMIT
from models.models import User


def account_limit_label(limit: int | None) -> str:
    if limit is None:
        return "Ilimitado"
    return str(limit)


def resolve_account_limit(user: User) -> int | None:
    """Limite efetivo: coluna do user, senão catálogo do plano. None = ilimitado (dono e admin)."""
    if bool(getattr(user, "is_owner", False)) or bool(getattr(user, "is_admin", False)):
        return None
    extras = int(getattr(user, "extra_accounts", 0) or 0)
    lim = getattr(user, "account_limit", None)
    if lim is not None:
        return int(lim) + max(0, extras)
    plan_id = (getattr(user, "plan_id", None) or "").strip().lower()
    if plan_id in ("", "free"):
        return TRIAL_ACCOUNT_LIMIT + max(0, extras)
    plan = get_plan(plan_id)
    if plan is not None and plan.account_limit is not None:
        base = int(plan.account_limit)
    else:
        base = 0
    extras = int(getattr(user, "extra_accounts", 0) or 0)
    return base + max(0, extras)


def accounts_remaining(user: User, current_count: int) -> int | None:
    """Retorna quantas contas ainda pode adicionar. None = ilimitado."""
    lim = resolve_account_limit(user)
    if lim is None:
        return None
    return max(0, lim - current_count)


def can_add_instagram_account(user: User, current_count: int) -> tuple[bool, str | None]:
    """Verifica se o usuário pode adicionar mais uma conta (nova)."""
    lim = resolve_account_limit(user)
    if lim is None:
        return True, None
    if current_count >= lim:
        return False, (
            f"Limite de {lim} conta(s) Instagram do seu plano atingido. "
            "Compre contas extras em Contas extras ou faça upgrade do plano."
        )
    return True, None
