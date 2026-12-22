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


def test_verify_signature_rejects_missing_parts():
    assert not syncpay.verify_signature(b"{}", None, FAKE_SECRET)
    assert not syncpay.verify_signature(b"{}", "t=abc,v1=00", FAKE_SECRET)
    assert not syncpay.verify_signature(b"{}", f"t={int(time.time())},v1=00", "")
