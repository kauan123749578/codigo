"""Bloqueio de mensalidade / trial expirado."""
from __future__ import annotations

from typing import Any

from app.utils.trial import trial_or_plan_expired


def is_panel_blocked(user: Any | None) -> bool:
    """Owner nunca trava. Demais: flag billing_blocked ou plano/trial vencido."""
    if user is None:
        return False
    if bool(getattr(user, "is_owner", False)):
        return False
    if bool(getattr(user, "billing_blocked", False)):
        return True
    if bool(getattr(user, "is_admin", False)):
        return False
    return trial_or_plan_expired(user)
