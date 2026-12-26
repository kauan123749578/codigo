import re
from urllib.parse import quote

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.main import app
from app.routes import members
from app.security import hash_password
from core.database import SessionLocal, init_db
from models.models import MemberLessonProgress, User


def login(client, username):
    page = client.get("/login")
    token = re.search(r'name="csrf_token" value="([^"]+)"', page.text).group(1)
    response = client.post(
        "/login",
        data={"username": username, "password": "pytest-pass", "csrf_token": token},
        follow_redirects=False,
    )
    assert response.status_code == 303
    page = client.get("/membros")
    assert page.status_code == 200
    return re.search(r'<meta name="csrf-token" content="([^"]+)"', page.text).group(1), page


def test_progress_is_persistent_private_and_counts_only_available_lessons(monkeypatch, tmp_path):
    init_db()
    first = next(iter(members._LESSONS))
    second = "Segunda aula.mp4"
    (tmp_path / first).write_bytes(b"0123456789")
    (tmp_path / second).write_bytes(b"0123456789")
    monkeypatch.setattr(members, "_MEMBERS_DIR", tmp_path)
    with SessionLocal() as db:
        for username in ("members_progress_a", "members_progress_b"):
            db.add(User(username=username, password_hash=hash_password("pytest-pass"), plan_id="pro"))
        db.commit()

    endpoint = f"/membros/progresso/{quote(first)}"
    with TestClient(app) as client:
        csrf, page = login(client, "members_progress_a")
        assert page.text.count("<video ") == 1
        assert "autoplay" not in page.text
        assert "ib2-stars" not in page.text and 'class="members-card' not in page.text
        assert 'preload="none"' in page.text
        assert "0 de 2 aulas concluídas" in page.text
        partial = client.get("/membros", headers={"X-Partial": "1"})
        assert partial.headers["cache-control"] == "private, no-store"
        assert "data-member-lessons" in partial.text and "/static/members.css" in partial.text
        assert client.post(endpoint, json={"complete": True}).status_code == 403
        headers = {"X-CSRF-Token": csrf}
        assert client.post(endpoint, json={"position": -1}, headers=headers).status_code == 422
        assert client.post("/membros/progresso/ausente.mp4", json={"complete": True}, headers=headers).status_code == 404
        assert client.post(endpoint, json={"position": 30.5}, headers=headers).status_code == 200
        form = client.post(
            f"/membros/concluir/{quote(first)}",
            data={"csrf_token": csrf},
            follow_redirects=False,
        )
        assert form.status_code == 303
        assert 'data-percent>50%' in client.get(form.headers["location"]).text
        with SessionLocal() as db:
            completed_at = db.scalar(select(MemberLessonProgress.completed_at))
        assert completed_at
        assert client.post(endpoint, json={"complete": True}, headers=headers).status_code == 200
        with SessionLocal() as db:
            records = db.scalars(select(MemberLessonProgress)).all()
            assert len(records) == 1
            assert records[0].completed_at == completed_at
            assert records[0].last_viewed_at is not None
            assert records[0].position_seconds == 30.5

        media = client.get(f"/membros/video/{quote(first)}", headers={"Range": "bytes=0-2"})
        assert media.status_code == 206 and media.content == b"012"

        client.cookies.clear()
        _, page = login(client, "members_progress_b")
        assert "0 de 2 aulas concluídas" in page.text
        assert '"position": 30.5' not in page.text
        client.cookies.clear()
        _, page = login(client, "members_progress_a")
        assert 'data-percent>50%' in page.text
        assert '"position": 30.5' in page.text
        (tmp_path / first).unlink()
        assert "0 de 1 aula concluída" in client.get("/membros").text
        (tmp_path / second).unlink()
        empty = client.get("/membros")
        assert "Nenhuma aula publicada" in empty.text
        assert "<video " not in empty.text
