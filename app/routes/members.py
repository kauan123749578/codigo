"""Área de membros — vídeos da plataforma para usuários logados."""
from __future__ import annotations

import datetime as dt
from pathlib import Path
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import FileResponse, RedirectResponse
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as postgres_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Session

from app.deps import get_current_user
from app.config import settings
from app.templating import templates
from core.database import get_db
from models.models import MemberLessonProgress, User

router = APIRouter(tags=["membros"])

_MEMBERS_DIR = Path(__file__).resolve().parent.parent / "static" / "members"
_VIDEO_EXTS = {".mp4", ".webm", ".mov", ".m4v"}
_MODULES = {"primeiros-passos": "Primeiros passos"}
_LESSONS = {
    "como-criar-app-e-colocar-insta-na-zayon.mp4": {
        "title": "Como criar app e conectar a conta na Zayon",
        "module": "primeiros-passos",
        "duration": 285.768005,
    },
}


def list_member_videos() -> list[dict]:
    if not _MEMBERS_DIR.is_dir():
        return []
    items: list[dict] = []
    for path in sorted(_MEMBERS_DIR.iterdir(), key=lambda p: p.name.lower()):
        if not path.is_file() or path.resolve().parent != _MEMBERS_DIR.resolve() or path.suffix.lower() not in _VIDEO_EXTS:
            continue
        meta = _LESSONS.get(path.name, {})
        title = meta.get("title") or path.stem.replace("_", " ").replace("-", " ").strip() or path.name
        items.append(
            {
                "title": title,
                "id": path.name,
                "src": f"/membros/video/{quote(path.name)}",
                "module": meta.get("module", "primeiros-passos"),
                "duration": meta.get("duration"),
                "description": meta.get("description", ""),
                "materials": meta.get("materials", []),
            }
        )
    return items


@router.get("/membros/video/{filename}")
def members_video(
    filename: str,
    user: User = Depends(get_current_user),
):
    safe = Path(filename).name
    if safe != filename or Path(safe).suffix.lower() not in _VIDEO_EXTS:
        raise HTTPException(status_code=404, detail="Vídeo não encontrado")
    path = (_MEMBERS_DIR / safe).resolve()
    if path.parent != _MEMBERS_DIR.resolve() or not path.is_file():
        raise HTTPException(status_code=404, detail="Vídeo não encontrado")
    media = {
        ".mp4": "video/mp4",
        ".webm": "video/webm",
        ".mov": "video/quicktime",
        ".m4v": "video/x-m4v",
    }.get(path.suffix.lower(), "application/octet-stream")
    return FileResponse(
        path,
        media_type=media,
        filename=safe,
        content_disposition_type="inline",
        headers={
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
            "Accept-Ranges": "bytes",
        },
    )


@router.get("/membros")
def members_page(
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    videos = list_member_videos()
    lesson_ids = [video["id"] for video in videos]
    progress = {}
    read_only = request.state.view_as_active
    if lesson_ids and not read_only:
        records = db.scalars(
            select(MemberLessonProgress)
            .where(MemberLessonProgress.user_id == user.id, MemberLessonProgress.lesson_id.in_(lesson_ids))
            .order_by(MemberLessonProgress.last_viewed_at.desc().nulls_last())
        )
        progress = {record.lesson_id: record for record in records}

    groups = {}
    for video in videos:
        module = video["module"]
        if module not in groups:
            groups[module] = {"number": len(groups) + 1, "title": _MODULES[module], "lessons": []}
        group = groups[module]
        video.update(module_number=group["number"], module_title=group["title"])
        group["lessons"].append(video)
    videos = [video for group in groups.values() for video in group["lessons"]]
    for number, video in enumerate(videos, 1):
        record = progress.get(video["id"])
        video.update(
            number=number,
            position=record.position_seconds if record else 0,
            completed=bool(record and record.completed_at),
        )
    selected_id = request.query_params.get("aula") or next(iter(progress), None)
    selected = next((video for video in videos if video["id"] == selected_id), videos[0] if videos else None)
    completed = sum(video["completed"] for video in videos)
    phone = "".join(char for char in settings.support_whatsapp if char.isascii() and char.isdigit())
    return templates.TemplateResponse(
        "members.html",
        {
            "request": request,
            "user": user,
            "videos": videos,
            "modules": list(groups.values()),
            "selected": selected,
            "completed": completed,
            "percent": round(completed / len(videos) * 100) if videos else 0,
            "read_only": read_only,
            "support_url": f"https://wa.me/{phone}?text={quote('Preciso de ajuda com a Área de membros do ZayonFlow.')}" if phone else "",
        },
        headers={"Cache-Control": "private, no-store"},
    )


class LessonProgressUpdate(BaseModel):
    position: float | None = Field(default=None, ge=0, le=86400, allow_inf_nan=False)
    complete: bool = False


@router.post("/membros/progresso/{lesson_id}")
def save_lesson_progress(
    lesson_id: str,
    payload: LessonProgressUpdate,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if request.state.view_as_active:
        raise HTTPException(status_code=403, detail="Sessão somente leitura.")
    lesson = next((video for video in list_member_videos() if video["id"] == lesson_id), None)
    if lesson is None:
        raise HTTPException(status_code=404, detail="Aula não encontrada.")
    if payload.position is None and not payload.complete:
        raise HTTPException(status_code=400, detail="Informe a posição ou conclua a aula.")

    now = dt.datetime.now(dt.timezone.utc)
    position = payload.position
    if position is not None and lesson["duration"] is not None:
        position = min(position, lesson["duration"])
    insert = sqlite_insert if db.get_bind().dialect.name == "sqlite" else postgres_insert
    stmt = insert(MemberLessonProgress).values(
        user_id=user.id,
        lesson_id=lesson_id,
        position_seconds=position if position is not None else 0,
        last_viewed_at=now,
        completed_at=now if payload.complete else None,
    )
    updated = {"last_viewed_at": stmt.excluded.last_viewed_at}
    if position is not None:
        updated["position_seconds"] = stmt.excluded.position_seconds
    if payload.complete:
        updated["completed_at"] = func.coalesce(MemberLessonProgress.completed_at, stmt.excluded.completed_at)
    db.execute(stmt.on_conflict_do_update(index_elements=["user_id", "lesson_id"], set_=updated))
    db.commit()
    return {"ok": True}


@router.post("/membros/concluir/{lesson_id}")
def complete_lesson_form(
    lesson_id: str,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    save_lesson_progress(lesson_id, LessonProgressUpdate(complete=True), request, db, user)
    return RedirectResponse(f"/membros?aula={quote(lesson_id)}", status_code=303)
