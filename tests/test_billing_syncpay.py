"""Webhook SyncPay: assinatura HMAC, status completed e valor."""
from __future__ import annotations

import hashlib
import hmac
import json
import secrets
import time

import pytest
from fastapi.testclient import TestClient

from app.billing import syncpay
from app.config import settings
from app.main import app
from app.security import hash_password
from core.database import SessionLocal, init_db
from models.models import PlanPayment, User

FAKE_SECRET = "syncpay_pytest_not_a_real_secret"


@pytest.fixture(scope="module")
def client():
    init_db()
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(autouse=True)
def _syncpay_on(monkeypatch):
    monkeypatch.setattr(settings, "syncpay_client_id", "pytest-id")
    monkeypatch.setattr(settings, "syncpay_client_secret", "pytest-secret")
    monkeypatch.setattr(settings, "syncpay_webhook_secret", FAKE_SECRET)
    monkeypatch.setattr(settings, "checkout_via_whatsapp", True)


def _payment(amount: str = "10.00") -> tuple[int, str]:
    db = SessionLocal()
    try:
        user = User(
            username=f"sp_{secrets.token_hex(4)}",
            password_hash=hash_password("pytest-pass"),
            plan_id="pro",
            extra_accounts=0,
            is_active=True,
        )
        db.add(user)
        db.commit()
        ident = f"sp-{secrets.token_hex(6)}"
        payment = PlanPayment(
            user_id=user.id,
            external_id=f"zf-{user.id}-extra-2-x-{secrets.token_hex(3)}",
            provider_tx_id=ident,
            plan_id="extra-2",
            cycle="x",
            amount=amount,
            status="pending",
            paid=False,
        )
        db.add(payment)
        db.commit()
        return payment.id, ident
    finally:
        db.close()


def _state(payment_id: int) -> tuple[bool, str, int]:
    db = SessionLocal()
    try:
        p = db.get(PlanPayment, payment_id)
        u = db.get(User, p.user_id)
        return bool(p.paid), p.status, int(u.extra_accounts or 0)
    finally:
        db.close()


def _post(client, body: dict, *, secret: str = FAKE_SECRET, ts: int | None = None):
    raw = json.dumps(body).encode()
    t = str(ts if ts is not None else int(time.time()))
    sig = hmac.new(secret.encode(), f"{t}.".encode() + raw, hashlib.sha256).hexdigest()
    return client.post(
        "/webhooks/syncpay",
        content=raw,
        headers={
            "Content-Type": "application/json",
            "X-SyncPay-Signature": f"t={t},v1={sig}",
            "X-SyncPay-Event": "transaction.updated",
        },
    )


def _event(ident: str, status: str = "completed", amount: float = 10.0) -> dict:
    return {
        "event": "transaction.updated",
        "event_id": f"evt-{secrets.token_hex(6)}",
        "transaction": {
            "reference_id": ident,
            "status": status,
            "previous_status": "pending",
            "amount": amount,
            "currency": "BRL",
        },
    }


def test_completed_signed_webhook_activates_once(client):
    pid, ident = _payment()
    assert _post(client, _event(ident)).status_code == 200
    assert _post(client, _event(ident)).status_code == 200
    paid, status, extras = _state(pid)
    assert paid and status == "paid" and extras == 2


def test_bad_or_old_signature_is_rejected(client):
    pid, ident = _payment()
    assert _post(client, _event(ident), secret="wrong").status_code == 401
    assert _post(client, _event(ident), ts=int(time.time()) - 600).status_code == 401
    assert _state(pid)[0] is False


def test_pending_and_low_amount_do_not_activate(client):
    pid, ident = _payment()
    assert _post(client, _event(ident, status="pending")).status_code == 200
    assert _state(pid)[0] is False
    assert _post(client, _event(ident, amount=1.0)).status_code == 200
    paid, status, _ = _state(pid)
    assert not paid and status == "amount_mismatch"


def test_refused_marks_status(client):
    pid, ident = _payment()
    assert _post(client, _event(ident, status="refused")).status_code == 200
    paid, status, _ = _state(pid)
    assert not paid and status == "refused"


def test_syncpay_skips_whatsapp_checkout(client):
    client.cookies.clear()
    r = client.get("/billing/checkout?plan=pro&cycle=m", follow_redirects=False)
    assert not r.headers.get("location", "").startswith("https://wa.me/")


def test_valid_cpf():
    assert syncpay.valid_cpf("529.982.247-25") == "52998224725"
    assert syncpay.valid_cpf("111.111.111-11") == ""
    assert syncpay.valid_cpf("52998224724") == ""


def _csrf(client) -> str:
    html = client.get("/login").text
    marker = 'name="csrf_token" value="'
    start = html.find(marker) + len(marker)
    return html[start:html.find('"', start)]


def _as_owner_of(payment_id: int):
    from app.deps import maybe_auth_user

    db = SessionLocal()
    try:
        p = db.get(PlanPayment, payment_id)
        p.pix_copia_cola = "000201pix-pytest"
        db.commit()
        u = db.get(User, p.user_id)
        db.expunge(u)
        ext = p.external_id
    finally:
        db.close()
    app.dependency_overrides[maybe_auth_user] = lambda: u
    return ext


def test_card_charge_uses_saved_amount_and_webhook_activates(client, monkeypatch):
    from app.deps import maybe_auth_user

    monkeypatch.setattr(settings, "syncpay_public_key", "pk_live_pytest")
    seen = {}

    def _charge(**kw):
        seen.update(kw)
        return "card-tx-" + secrets.token_hex(4)

    monkeypatch.setattr(syncpay, "charge_card", _charge)
    pid, _ident = _payment("10.00")
    ext = _as_owner_of(pid)
    try:
        r = client.post(
            "/billing/card",
            json={"ext": ext, "token": "card_token.x", "cpf": "529.982.247-25", "installments": 3, "amount": 0.01},
            headers={"X-CSRF-Token": _csrf(client)},
        )
    finally:
        app.dependency_overrides.pop(maybe_auth_user, None)
    assert r.status_code == 200, r.text
    card_ext = r.json()["ext"]
    assert seen["amount"] == 10.0 and seen["cpf"] == "52998224725" and seen["installments"] == 3

    db = SessionLocal()
    try:
        card = db.scalar(__import__("sqlalchemy").select(PlanPayment).where(PlanPayment.external_id == card_ext))
        card_id, tx = card.id, card.provider_tx_id
    finally:
        db.close()
    assert _post(client, _event(tx, amount=10.9)).status_code == 200
    assert _state(card_id)[0] is True


def test_card_rejects_bad_cpf(client, monkeypatch):
    from app.deps import maybe_auth_user

    monkeypatch.setattr(settings, "syncpay_public_key", "pk_live_pytest")
    monkeypatch.setattr(syncpay, "charge_card", lambda **kw: pytest.fail("não deveria cobrar"))
    pid, _ident = _payment()
    ext = _as_owner_of(pid)
    try:
        page = client.get(f"/billing/checkout?ext={ext}")
        assert page.status_code == 200
        assert "https://app.syncpayments.com.br/embed/pk_live_pytest?amount=1000&amp;parent_origin=" in page.text
        assert f'const externalId = "{ext}";' in page.text
        r = client.post(
            "/billing/card",
            json={"ext": ext, "token": "card_token.x", "cpf": "123"},
            headers={"X-CSRF-Token": _csrf(client)},
        )
    finally:
        app.dependency_overrides.pop(maybe_auth_user, None)
    assert r.status_code == 400


def test_verify_signature_rejects_missing_parts():
    assert not syncpay.verify_signature(b"{}", None, FAKE_SECRET)
    assert not syncpay.verify_signature(b"{}", "t=abc,v1=00", FAKE_SECRET)
    assert not syncpay.verify_signature(b"{}", f"t={int(time.time())},v1=00", "")


def test_apple_domain_public(client):
    r = client.get("/.well-known/apple-developer-merchantid-domain-association", follow_redirects=False)
    assert r.status_code == 200
    assert r.content == r.content.strip()
    assert json.loads(bytes.fromhex(r.text))["version"] == 1


@pytest.mark.parametrize("prefix,count", [("apple_pay", 1), ("google_pay", 1), ("card", 4)])
def test_wallet_payload(monkeypatch, prefix, count):
    import httpx

    def capture(method, path, *, json_body):
        assert (method, path) == ("POST", "/credit-card")
        assert json_body["installments"] == count
        assert json_body["amount"] == 19.9
        assert "webhook_url" not in json_body
        return httpx.Response(200, json={"transaction_id": "test"})

    monkeypatch.setattr(syncpay, "_request", capture)
    assert syncpay.charge_card(
        amount=19.9, installments=4, card_token=f"{prefix}_token.test",
        customer_name="Teste", customer_email="test@example.com", cpf="52998224725",
        ip="127.0.0.1", user_agent="test", page_url="https://zayonflow.com", metadata={},
    ) == "test"


def test_other_event_and_missing_secret(client, monkeypatch):
    pid, ident = _payment()
    assert _post(client, dict(_event(ident), event="other")).status_code == 200
    monkeypatch.setattr(settings, "syncpay_webhook_secret", "")
    assert _post(client, _event(ident)).status_code == 503
    assert not _state(pid)[0]
