import datetime as dt
import re

from fastapi.testclient import TestClient

from app.main import app
from app.routes.dashboard import _top_platform_players, _viewer_rank_entry
from app.security import hash_password
from core.database import SessionLocal, init_db
from models.models import InstagramAccount, PlanPayment, PublishLog, SignupRequest, User


def test_admin_filters_and_demo_isolation():
    init_db()
    with SessionLocal() as db:
        owner = User(username="test_admin_panel", password_hash=hash_password("pytest-pass"), is_owner=True)
        paid = User(username="dashboard_paid", password_hash="unused", plan_id="pro", email="dash-admin@example.test")
        free = User(username="dashboard_free", password_hash="unused", plan_id="free")
        demo = User(username="dashboard_demo_profile", password_hash="unused", is_demo=True)
        db.add_all([owner, paid, free, demo])
        db.flush()
        db.add(PlanPayment(
            user_id=paid.id, external_id="admin-dashboard-paid", plan_id="pro", cycle="m",
            amount="99.90", status="paid", paid=True,
        ))
        db.add(SignupRequest(username="dashboard_pending", email="pending@gmail.com", password_hash="unused"))
        demo_account = InstagramAccount(user_id=demo.id, username="dashboard_demo_ig")
        real_account = InstagramAccount(user_id=paid.id, username="dashboard_real_ig")
        db.add_all([demo_account, real_account])
        db.flush()
        db.add_all([
            PublishLog(account_id=demo_account.id, status="success"),
            PublishLog(account_id=demo_account.id, status="success"),
            PublishLog(account_id=real_account.id, status="success"),
        ])
        owner_id, paid_id, demo_id = owner.id, paid.id, demo.id
        db.commit()
        now = dt.datetime.now(dt.timezone.utc)
        start, end = now - dt.timedelta(days=1), now + dt.timedelta(days=1)
        rank = _top_platform_players(db, start, end, db.get(User, owner_id))
        assert paid_id in {row["user_id"] for row in rank}
        demo_entry = next(row for row in rank if row["user_id"] == demo_id)
        assert demo_entry["is_demo"] is True
        assert demo_entry["tier"] == next(row for row in rank if row["user_id"] == paid_id)["tier"]
        assert _viewer_rank_entry(db, start, end, db.get(User, paid_id))["rank"] == 1

    with TestClient(app) as client:
        assert client.get("/admin", follow_redirects=False).status_code != 200
        login = client.get("/login").text
        token = re.search(r'name="csrf_token" value="([^"]+)"', login).group(1)
        response = client.post(
            "/login",
            data={"username": "test_admin_panel", "password": "pytest-pass", "csrf_token": token},
            follow_redirects=False,
        )
        assert response.status_code == 303
        dashboard = client.get("/admin")
        assert dashboard.status_code == 200
        assert "Configurar demos" in dashboard.text and "Ver solicitações" in dashboard.text
        assert "dashboard_demo_profile" not in dashboard.text
        assert "dashboard_pending" not in dashboard.text

        filtered = client.get("/admin", params={
            "q": "@dashboard", "tab": "pagantes", "plan": "pro", "payment": "paid", "per_page": 25,
        })
        assert "@dashboard_paid" in filtered.text
        assert "@dashboard_free" not in filtered.text
        assert "Mostrando 1–1 de 1 usuários" in filtered.text
        assert "per_page=25&amp;page=1&amp;plan=pro&amp;payment=paid" in filtered.text

        sections = client.get("/admin", params={"pedidos": 1, "demos": 1, "demo_edit": demo_id})
        assert "@dashboard_pending" in sections.text
        assert "Gerenciar @dashboard_demo_profile" in sections.text
        assert f"/admin/demo/{demo_id}/set-posts" in sections.text
        assert f"/admin/users/{demo_id}/toggle-ban" not in sections.text
