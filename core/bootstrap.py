"""Bootstrap inicial em produção (owner + admin sócio)."""
from __future__ import annotations

import logging

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.config import settings
from app.security import hash_password
from core.database import session_scope
from models.models import User

log = logging.getLogger(__name__)


def _owner_username() -> str:
    return (settings.owner_username or "").strip().lower()


def sync_owner() -> None:
    """OWNER_USERNAME é o único owner: marca ele e desmarca qualquer outro.

    Se o username configurado não existir no banco, NÃO mexe em is_owner
    (evita demotar o dono real quando OWNER_USERNAME está errado/desatualizado).
    """
    owner = _owner_username()
    if not owner:
        return
    with session_scope() as db:
        user = db.scalar(select(User).where(User.username == owner))
        if not user:
            log.warning(
                "OWNER_USERNAME='%s' não existe no banco — flags is_owner intactas. "
                "Ajuste OWNER_USERNAME no Railway para o seu @ de login.",
                owner,
            )
            return
        others = db.scalars(
            select(User).where(User.is_owner.is_(True), User.username != owner)
        ).all()
        for u in others:
            u.is_owner = False
            log.info("Flag de owner removida de '%s' (owner atual: '%s').", u.username, owner)
        if not getattr(user, "is_owner", False) or not user.is_admin:
            user.is_owner = True
            user.is_admin = True
            log.info("Usuário '%s' marcado como owner da plataforma.", owner)


def _ensure_bootstrap_user(
    *,
    username: str,
    password: str,
    is_admin: bool,
    is_owner: bool,
    reset: bool,
    label: str,
) -> None:
    username = (username or "").strip().lower()
    password = password or ""
    if not username or not password:
        return

    with session_scope() as db:
        existing = db.scalar(select(User).where(User.username == username))
        if existing:
            changed = False
            if is_admin and not existing.is_admin:
                existing.is_admin = True
                changed = True
            if is_owner and not getattr(existing, "is_owner", False):
                existing.is_owner = True
                existing.is_admin = True
                changed = True
            if not is_owner and getattr(existing, "is_owner", False) and username != _owner_username():
                existing.is_owner = False
                changed = True
            if reset:
                existing.password_hash = hash_password(password)
                existing.is_active = True
                changed = True
                log.warning(
                    "Senha do %s '%s' foi RESETADA. Desligue a flag *_RESET após o login.",
                    label,
                    username,
                )
            if changed:
                log.info("%s '%s' atualizado no bootstrap.", label.capitalize(), username)
            return

        db.add(
            User(
                username=username,
                password_hash=hash_password(password),
                display_name=username,
                is_admin=is_admin or is_owner,
                is_owner=is_owner,
                account_limit=None,
            )
        )
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            log.info("%s '%s' já criado por outro worker; seguindo.", label.capitalize(), username)
            return
        log.info("%s bootstrap criado: %s", label.capitalize(), username)


def bootstrap_admin() -> None:
    """Cria/atualiza owner (BOOTSTRAP_ADMIN_*) e admin sócio (BOOTSTRAP_PARTNER_ADMIN_*)."""
    owner = _owner_username()
    username = (settings.bootstrap_admin_username or "").strip().lower()
    password = settings.bootstrap_admin_password or ""

    if username and password:
        _ensure_bootstrap_user(
            username=username,
            password=password,
            is_admin=settings.bootstrap_admin_is_admin or (username == owner),
            is_owner=(username == owner),
            reset=settings.bootstrap_admin_reset,
            label="owner" if username == owner else "admin",
        )

    partner = (settings.bootstrap_partner_admin_username or "").strip().lower()
    partner_password = settings.bootstrap_partner_admin_password or ""
    if partner and partner_password:
        if partner == owner:
            log.warning(
                "BOOTSTRAP_PARTNER_ADMIN_USERNAME='%s' é o mesmo do OWNER — "
                "sócio deve ser outro usuário (ex.: caue).",
                partner,
            )
        else:
            _ensure_bootstrap_user(
                username=partner,
                password=partner_password,
                is_admin=True,
                is_owner=False,
                reset=settings.bootstrap_partner_admin_reset,
                label="sócio admin",
            )

    sync_owner()
