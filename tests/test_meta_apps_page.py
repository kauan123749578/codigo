import re

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.main import app
from app.security import hash_password
from core.database import SessionLocal, init_db
from core.meta_instagram import meta_app_urls
from models.models import InstagramAccount, User, UserMetaApp


def test_meta_apps_page_preserves_app_management_and_callbacks():
    init_db()
    with SessionLocal() as db:
        db.add(User(username="meta_apps_page_test", password_hash=hash_password("pytest-pass"), plan_id="pro"))
        db.commit()
    url = "/accounts/meta-apps"
    secret = "test-secret-not-for-rendering"
    fields = {"name": "App de teste", "ig_app_id": "123456789", "ig_app_secret": secret, "config_id": "987654321"}

    with TestClient(app) as client:
        login = client.get("/login").text
        csrf = re.search(r'name="csrf_token" value="([^"]+)"', login).group(1)
        response = client.post(
            "/login",
            data={"username": "meta_apps_page_test", "password": "pytest-pass", "csrf_token": csrf},
            follow_redirects=False,
        )
        assert response.status_code == 303
        empty = client.get(url)
        assert "Adicionar primeiro app" in empty.text
        assert "Callback do Login Unificado" in empty.text
        assert "Configure o app no Meta for Developers" in client.get(url, params={"tab": "setup"}).text
        csrf = re.search(r'name="csrf-token" content="([^"]+)"', empty.text).group(1)
        assert client.post(url, data=fields, follow_redirects=False).status_code == 403
        created = client.post(url, data={**fields, "csrf_token": csrf})
        assert "App cadastrado com sucesso!" in created.text
        assert secret not in created.text

        with SessionLocal() as db:
            app_row = db.scalar(select(UserMetaApp).where(UserMetaApp.ig_app_id == fields["ig_app_id"]))
            app_id, user_id = app_row.id, app_row.user_id
        for endpoint in meta_app_urls(app_id).values():
            assert endpoint in created.text

        duplicate = client.post(url, data={**fields, "csrf_token": csrf})
        assert "Você já cadastrou este App ID." in duplicate.text
        assert "data-auto-open" in duplicate.text

        edit_page = client.get(url, params={"edit": app_id})
        assert "Editar app Meta" in edit_page.text and "data-auto-open" in edit_page.text
        assert secret not in edit_page.text
        updated = client.post(
            f"{url}/{app_id}/update",
            data={**fields, "name": "App atualizado", "ig_app_secret": "", "csrf_token": csrf},
        )
        assert "App atualizado." in updated.text
        assert secret not in updated.text

        with SessionLocal() as db:
            account = InstagramAccount(user_id=user_id, username="meta_app_linked", user_meta_app_id=app_id, provider="meta")
            db.add(account)
            db.commit()
            account_id = account.id
        blocked = client.post(f"{url}/{app_id}/delete", data={"csrf_token": csrf})
        assert "Remova ou reconecte as contas ligadas" in blocked.text
        with SessionLocal() as db:
            account = db.get(InstagramAccount, account_id)
            account.user_meta_app_id = None
            db.commit()
        deleted = client.post(f"{url}/{app_id}/delete", data={"csrf_token": csrf})
        assert "App removido." in deleted.text
        assert "Adicionar primeiro app" in deleted.text
