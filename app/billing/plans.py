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


PLANS: dict[str, Plan] = {
    "starter": Plan(
        id="starter",
        name="Starter",
        monthly=99.90,
        yearly_monthly=79.92,
        account_limit=3,
        tagline="Para quem está começando",
    ),
    "pro": Plan(
        id="pro",
        name="Pro",
        monthly=169.90,
        yearly_monthly=135.92,
        account_limit=None,
        tagline="Para quem quer escalar",
    ),
    "agency": Plan(
        id="agency",
        name="Agency",
        monthly=349.90,
        yearly_monthly=279.92,
        account_limit=25,
        tagline="Para agências e equipes",
    ),
}


def get_plan(plan_id: str) -> Plan | None:
    return PLANS.get((plan_id or "").strip().lower())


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
