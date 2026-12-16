"""Área de membros — vídeos da plataforma para usuários logados."""
from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.deps import get_current_user
from app.templating import templates
from core.database import get_db
from models.models import User

router = APIRouter(tags=["membros"])

_MEMBERS_DIR = Path(__file__).resolve().parent.parent / "static" / "members"
_VIDEO_EXTS = {".mp4", ".webm", ".mov", ".m4v"}
_VIDEO_TITLES = {
    "como-criar-app-e-colocar-insta-na-zayon.mp4": "Como criar APP e colocar INSTA na ZAYON",
}


def list_member_videos() -> list[dict[str, str]]:
    if not _MEMBERS_DIR.is_dir():
        return []
    items: list[dict[str, str]] = []
    for path in sorted(_MEMBERS_DIR.iterdir(), key=lambda p: p.name.lower()):
        if not path.is_file() or path.suffix.lower() not in _VIDEO_EXTS:
            continue
        title = _VIDEO_TITLES.get(path.name) or path.stem.replace("_", " ").replace("-", " ").strip() or path.name
        items.append(
            {
                "title": title,
                "filename": path.name,
                "src": f"/static/members/{path.name}",
            }
        )
    return items


@router.get("/membros")
def members_page(
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return templates.TemplateResponse(
        "members.html",
        {
            "request": request,
            "user": user,
            "videos": list_member_videos(),
        },
    )
