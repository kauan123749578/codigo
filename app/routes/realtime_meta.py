"""Análise ao vivo — Reels via API oficial Meta."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session

from app.deps import maybe_effective_user
from app.templating import templates
from app.utils.realtime_meta import build_realtime_meta_context
from core.database import get_db, release_db_transaction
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
    ctx = build_realtime_meta_context(db, user)
    release_db_transaction(db)
    return templates.TemplateResponse(
        "realtime_meta.html",
        {"request": request, "user": user, **ctx},
    )

