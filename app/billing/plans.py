"""Catálogo de planos ZayonFlow (valores em BRL)."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Optional


@dataclass(frozen=True)
class Plan:
    id: str
    name: str
    monthly: float
    yearly_monthly: float  # preço/mês no ciclo anual
    account_limit: Optional[int]  # None = ilimitado
    tagline: str
    has_account_creator: bool = False


PLANS: dict[str, Plan] = {
    "pro": Plan(
        id="pro",
        name="Pro",
        monthly=3.00,  # teste temporário; voltar para 99.90 depois do pagamento de prova
        yearly_monthly=79.92,
        account_limit=20,
        tagline="Zayonflow Pro",
        has_account_creator=False,
    ),
    "master": Plan(
        id="master",
        name="Master",
        monthly=169.90,
        yearly_monthly=135.92,
        account_limit=50,
        tagline="Zayonflow Master",
        has_account_creator=False,
    ),
    "creator": Plan(
        id="creator",
        name="Creator",
        monthly=349.90,
        yearly_monthly=279.92,
        account_limit=150,
        tagline="Zayonflow Creator",
        has_account_creator=True,
    ),
}

# Preço por conta extra, conforme o plano atual.
EXTRA_ACCOUNT_PRICE = {
    "pro": 5.00,
    "master": 3.50,
    "creator": 2.65,
}


def extra_account_unit_price(plan_id: str | None) -> float | None:
    plan = get_plan(plan_id or "")
    if plan is None:
        return None
    return EXTRA_ACCOUNT_PRICE.get(plan.id)


# Aliases antigos → plano atual (checkout / pedidos legados)
_ALIASES = {
    "starter": "pro",
    "agency": "creator",
}


def get_plan(plan_id: str) -> Plan | None:
    key = (plan_id or "").strip().lower()
    key = _ALIASES.get(key, key)
    return PLANS.get(key)


def plan_label(plan_id: str | None) -> str:
    """Nome amigável do plano atual (inclui Free)."""
    key = (plan_id or "").strip().lower()
    if key in ("", "free"):
        return "Free (trial)"
    plan = get_plan(key)
    if plan:
        return plan.name
    return key.capitalize() if key else "Sem plano"


def user_plan_label(user) -> str:
    """Dono e admin aparecem como Ilimitado, mesmo com plan_id free."""
    if bool(getattr(user, "is_owner", False)) or bool(getattr(user, "is_admin", False)):
        return "Ilimitado"
    return plan_label(getattr(user, "plan_id", None))


def charge_amount(plan: Plan, cycle: str) -> float:
    """Valor cobrado no PIX: mensal = 1 mês; anual = 12 × preço/mês anual."""
    c = (cycle or "m").strip().lower()
    if c in ("a", "annual", "yearly", "ano"):
        return round(plan.yearly_monthly * 12, 2)
    return round(plan.monthly, 2)


def paid_days(cycle: str) -> int:
    c = (cycle or "m").strip().lower()
    if c in ("a", "annual", "yearly", "ano"):
        return 365
    return 30


def normalize_cycle(cycle: str) -> str:
    c = (cycle or "m").strip().lower()
    if c in ("a", "annual", "yearly", "ano"):
        return "a"
    return "m"
