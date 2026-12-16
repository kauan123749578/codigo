"""Análise ao vivo — aba removida da navegação."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session

from app.deps import maybe_effective_user
from core.database import get_db
from models.models import User

router = APIRouter(tags=["realtime-meta"])


@router.get("/api-reels/realtime")
def realtime_meta_page(
    request: Request,
    db: Session = Depends(get_db),
    user: User | None = Depends(maybe_effective_user),
):
    if user is None:
        return RedirectResponse("/login", status_code=303)
    return RedirectResponse("/dashboard", status_code=303)
