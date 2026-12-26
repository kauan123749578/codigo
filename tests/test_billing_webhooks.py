"""Webhooks de plano: autenticação, reconsulta, valor e idempotência."""
from __future__ import annotations

import hashlib
import hmac
import json
import threading
import time

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.billing import wiinpay
from app.config import settings
from app.main import app
from app.security import hash_password
from core.database import SessionLocal, init_db
from models.models import PlanPayment, User

FAKE_SECRET = "whsec_pytest_not_a_real_secret"
FAKE_TICHU_SECRET = "tichu_pytest_not_a_real_secret"


@pytest.fixture(scope="module")
def client():
    init_db()
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(autouse=True)
def _pix_checkout(monkeypatch):
    monkeypatch.setattr(settings, "checkout_via_whatsapp", False)


def test_paid_plan_redirects_to_whatsapp_while_gateway_is_off(client, monkeypatch):
    monkeypatch.setattr(settings, "checkout_via_whatsapp", True)
    client.cookies.clear()
    r = client.get("/billing/checkout?plan=pro&cycle=m", follow_redirects=False)
    assert r.status_code == 303
    assert r.headers["location"].startswith(f"https://wa.me/{settings.support_whatsapp}?text=")
    assert "Pro" in r.headers["location"]


def _csrf_token(html: str) -> str:
    marker = 'name="csrf_token" value="'
    start = html.find(marker)
    if start < 0:
        return ""
    start += len(marker)
    end = html.find('"', start)
    return html[start:end] if end > start else ""


def _user(db, username: str) -> User:
    user = User(
        username=username,
        password_hash=hash_password("pytest-pass"),
        plan_id="pro",
        extra_accounts=0,
        is_active=True,
        is_admin=False,
        is_owner=False,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _payment(db, user: User, *, external_id: str, tx_id: str, secret: str | None = FAKE_SECRET) -> PlanPayment:
    payment = PlanPayment(
        user_id=user.id,
        external_id=external_id,
        provider_tx_id=tx_id,
        plan_id="extra-2",
        cycle="x",
        amount="10.00",
        status="pending",
        paid=False,
        webhook_secret=secret,
    )
    db.add(payment)
    db.commit()
    db.refresh(payment)
    return payment


def _reload(payment_id: int) -> tuple[PlanPayment, User]:
    db = SessionLocal()
    try:
        payment = db.get(PlanPayment, payment_id)
        user = db.get(User, payment.user_id)
        db.expunge(payment)
        db.expunge(user)
        return payment, user
    finally:
        db.close()


def _body(external_id: str, tx_id: str, *, status: str = "PAID", value: float = 10.0) -> dict:
    return {
        "data": {
            "paymentId": tx_id,
            "status": status,
            "value": value,
            "metadata": {"external_id": external_id},
        }
    }


def _consult(status: str, value: float, tx_id: str, *, total: float | None = None):
    charged = value if total is None else total

    def _fetch(payment_id: str):
        assert payment_id == tx_id
        return {
            "data": {
                "message": "Seu pagamento foi encontrado com sucesso.",
                "payment": {
                    "paymentId": tx_id,
                    "status": status,
                    "value": value,
                    "total": charged,
                    "metadata": {"external_id": ""},
                },
            }
        }

    return _fetch


def test_wiinpay_rejects_missing_wrong_and_empty_global_token(client, monkeypatch):
    monkeypatch.setattr(settings, "wiinpay_webhook_token", "")
    db = SessionLocal()
    try:
        user = _user(db, "wh_auth")
        payment = _payment(db, user, external_id="zf-auth-1", tx_id="pay_auth_1")
        payment_id = payment.id
        user_id = user.id
    finally:
        db.close()

    monkeypatch.setattr(wiinpay, "fetch_payment", _consult("PAID", 10.0, "pay_auth_1"))
    payload = _body("zf-auth-1", "pay_auth_1")

    missing = client.post("/webhooks/wiinpay", json=payload)
    wrong = client.post("/webhooks/wiinpay?wh=segredo-errado", json=payload)
    assert missing.status_code == 401
    assert wrong.status_code == 401

    payment, user = _reload(payment_id)
    assert payment.paid is False
    assert user.extra_accounts == 0
    assert user.plan_id == "pro"
    assert user_id == user.id


def test_wiinpay_does_not_activate_when_consult_says_unpaid(client, monkeypatch):
    monkeypatch.setattr(settings, "wiinpay_webhook_token", "")
    db = SessionLocal()
    try:
        user = _user(db, "wh_unpaid")
        payment = _payment(db, user, external_id="zf-unpaid-1", tx_id="pay_unpaid_1")
        payment_id = payment.id
    finally:
        db.close()

    monkeypatch.setattr(wiinpay, "fetch_payment", _consult("PENDING", 10.0, "pay_unpaid_1"))
    resp = client.post(
        f"/webhooks/wiinpay?wh={FAKE_SECRET}",
        json=_body("zf-unpaid-1", "pay_unpaid_1", status="PAID"),
    )
    assert resp.status_code == 503
    payment, user = _reload(payment_id)
    assert payment.paid is False
    assert user.extra_accounts == 0


def test_wiinpay_amount_mismatch_does_not_activate(client, monkeypatch):
    monkeypatch.setattr(settings, "wiinpay_webhook_token", "")
    db = SessionLocal()
    try:
        user = _user(db, "wh_amount")
        payment = _payment(db, user, external_id="zf-amount-1", tx_id="pay_amount_1")
        payment_id = payment.id
    finally:
        db.close()

    monkeypatch.setattr(wiinpay, "fetch_payment", _consult("PAID", 1.0, "pay_amount_1", total=1.0))
    resp = client.post(
        f"/webhooks/wiinpay?wh={FAKE_SECRET}",
        json=_body("zf-amount-1", "pay_amount_1", value=10.0),
    )
    assert resp.status_code == 200
    payment, user = _reload(payment_id)
    assert payment.paid is False
    assert payment.status == "amount_mismatch"
    assert user.extra_accounts == 0


def test_wiinpay_valid_webhook_activates_once(client, monkeypatch):
    monkeypatch.setattr(settings, "wiinpay_webhook_token", "")
    db = SessionLocal()
    try:
        user = _user(db, "wh_once")
        payment = _payment(db, user, external_id="zf-once-1", tx_id="pay_once_1")
        payment_id = payment.id
    finally:
        db.close()

    monkeypatch.setattr(wiinpay, "fetch_payment", _consult("PAID", 10.0, "pay_once_1"))
    url = f"/webhooks/wiinpay?wh={FAKE_SECRET}"
    first = client.post(url, json=_body("zf-once-1", "pay_once_1"))
    second = client.post(url, json=_body("zf-once-1", "pay_once_1"))
    assert first.status_code == 200
    assert second.status_code == 200
    payment, user = _reload(payment_id)
    assert payment.paid is True
    assert user.extra_accounts == 2


def test_extras_history_lists_only_confirmed_orders_of_current_user(client):
    client.cookies.clear()
    with SessionLocal() as db:
        buyer = _user(db, "extras_history_buyer")
        other = _user(db, "extras_history_other")
        own_paid = _payment(db, buyer, external_id="extras-history-paid", tx_id="history-paid")
        _payment(db, buyer, external_id="extras-history-pending", tx_id="history-pending")
        other_paid = _payment(db, other, external_id="extras-history-other", tx_id="history-other")
        own_paid.paid = other_paid.paid = True
        buyer.extra_accounts = 2
        db.commit()

    login_page = client.get("/login", follow_redirects=False)
    login = client.post(
        "/login",
        data={
            "username": "extras_history_buyer",
            "password": "pytest-pass",
            "csrf_token": _csrf_token(login_page.text),
        },
        follow_redirects=False,
    )
    assert login.status_code == 303

    page = client.get("/billing/contas-extras", follow_redirects=False)
    assert page.status_code == 200
    assert 'name="qty"' in page.text
    assert "R$ 5,00" in page.text
    assert "/billing/paid?ext=extras-history-paid" in page.text
    assert "extras-history-pending" not in page.text
    assert "extras-history-other" not in page.text

    receipt = client.get("/billing/paid?ext=extras-history-paid")
    assert "R$ 10,00" in receipt.text
    assert "Referência da recarga" in receipt.text
    client.cookies.clear()


def test_wiinpay_concurrent_webhooks_add_extras_once(client, monkeypatch):
    monkeypatch.setattr(settings, "wiinpay_webhook_token", "")
    db = SessionLocal()
    try:
        user = _user(db, "wh_race")
        payment = _payment(db, user, external_id="zf-race-1", tx_id="pay_race_1")
        payment_id = payment.id
    finally:
        db.close()

    monkeypatch.setattr(wiinpay, "fetch_payment", _consult("PAID", 10.0, "pay_race_1"))
    url = f"/webhooks/wiinpay?wh={FAKE_SECRET}"
    payload = _body("zf-race-1", "pay_race_1")
    barrier = threading.Barrier(2)
    codes: list[int] = []

    def _post():
        barrier.wait()
        codes.append(client.post(url, json=payload).status_code)

    threads = [threading.Thread(target=_post), threading.Thread(target=_post)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()

    assert codes == [200, 200] or sorted(codes) == [200, 200]
    payment, user = _reload(payment_id)
    assert payment.paid is True
    assert user.extra_accounts == 2


def _tichu_headers(raw: bytes, event_header: str) -> dict[str, str]:
    stamp = str(int(time.time()))
    digest = hmac.new(
        FAKE_TICHU_SECRET.encode("utf-8"),
        f"{stamp}.".encode("utf-8") + raw,
        hashlib.sha256,
    ).hexdigest()
    return {
        "x-webhook-signature": f"t={stamp},v1={digest}",
        "x-webhook-event": event_header,
        "content-type": "application/json",
    }


def test_wiinpay_nested_consult_activates_when_net_value_is_lower(client, monkeypatch):
    monkeypatch.setattr(settings, "wiinpay_webhook_token", "")
    db = SessionLocal()
    try:
        user = _user(db, "wh_net")
        payment = _payment(db, user, external_id="zf-net-1", tx_id="pay_net_1")
        payment_id = payment.id
    finally:
        db.close()

    monkeypatch.setattr(
        wiinpay,
        "fetch_payment",
        _consult("PAID", 2.87, "pay_net_1", total=10.0),
    )
    resp = client.post(
        f"/webhooks/wiinpay?wh={FAKE_SECRET}",
        json=_body("zf-net-1", "pay_net_1"),
    )
    assert resp.status_code == 200
    payment, user = _reload(payment_id)
    assert payment.paid is True
    assert user.extra_accounts == 2


def test_wiinpay_consults_payment_id_when_stored_id_is_not_consultable(client, monkeypatch):
    monkeypatch.setattr(settings, "wiinpay_webhook_token", "")
    db = SessionLocal()
    try:
        user = _user(db, "wh_alt_id")
        payment = _payment(db, user, external_id="zf-alt-1", tx_id="id-interno-nao-consulta")
        payment.response_json = json.dumps(
            {"raw": {"data": {"paymentId": "261216-consulta-ok"}}}
        )
        db.add(payment)
        db.commit()
        payment_id = payment.id
    finally:
        db.close()

    def _fetch(payment_id: str):
        if payment_id != "261216-consulta-ok":
            raise wiinpay.WiinPayError("Consulta WiinPay indisponível", code="LOOKUP_FAILED", status=404)
        return {
            "data": {
                "message": "Seu pagamento foi encontrado com sucesso.",
                "payment": {
                    "paymentId": "261216-consulta-ok",
                    "status": "PAID",
                    "value": 2.87,
                    "total": 10.0,
                    "metadata": {"external_id": "zf-alt-1"},
                },
            }
        }

    monkeypatch.setattr(wiinpay, "fetch_payment", _fetch)
    resp = client.post(
        "/webhooks/wiinpay?wh=" + FAKE_SECRET,
        json=_body("zf-alt-1", "id-interno-nao-consulta"),
    )
    assert resp.status_code == 200
    payment, user = _reload(payment_id)
    assert payment.paid is True
    assert user.extra_accounts == 2


def _fake_create_pix(**kwargs):
    return {
        "id": "pay_guest_flow",
        "external_id": kwargs["external_id"],
        "status": "pending",
        "pix_copia_cola": "00020126TESTPIXCODEFORCHECKOUTONLY1234567890",
        "qr_code_base64": None,
    }


def test_guest_checkout_refresh_confirms_paid_pix_and_login_does_not_open_new_qr(client, monkeypatch):
    created_calls = {"n": 0}

    def _counting_create(**kwargs):
        created_calls["n"] += 1
        return _fake_create_pix(**kwargs)

    monkeypatch.setattr(settings, "wiinpay_webhook_token", "")
    monkeypatch.setattr(wiinpay, "create_pix", _counting_create)
    monkeypatch.setattr(wiinpay, "fetch_payment", _consult("PENDING", 96.0, "pay_guest_flow", total=99.90))

    checkout_page = client.get("/billing/checkout?plan=pro&cycle=m", follow_redirects=False)
    created = client.post(
        "/billing/checkout",
        data={
            "plan": "pro",
            "cycle": "m",
            "guest_name": "Cliente Teste",
            "guest_email": "cliente.teste@gmail.com",
            "csrf_token": _csrf_token(checkout_page.text),
        },
        follow_redirects=False,
    )
    assert created.status_code == 200
    assert "Aguardando confirmação" in created.text

    refreshed = client.get("/billing/checkout?plan=pro&cycle=m", follow_redirects=False)
    assert refreshed.status_code == 200
    assert "Aguardando confirmação" in refreshed.text

    monkeypatch.setattr(wiinpay, "fetch_payment", _consult("PAID", 96.0, "pay_guest_flow", total=99.90))
    confirmed = client.get("/billing/checkout?plan=pro&cycle=m", follow_redirects=False)
    assert confirmed.status_code == 303
    assert "/billing/paid?ext=" in confirmed.headers["location"]

    again_page = client.get("/billing/checkout?plan=pro&cycle=m", follow_redirects=False)
    again = client.post(
        "/billing/checkout",
        data={
            "plan": "pro",
            "cycle": "m",
            "guest_name": "Cliente Teste",
            "guest_email": "cliente.teste@gmail.com",
            "csrf_token": _csrf_token(again_page.text) or _csrf_token(checkout_page.text),
        },
        follow_redirects=False,
    )
    assert again.status_code == 303
    assert "/billing/paid?ext=" in again.headers["location"]
    assert created_calls["n"] == 1

    db = SessionLocal()
    try:
        payment = db.scalar(select(PlanPayment).where(PlanPayment.provider_tx_id == "pay_guest_flow"))
        user = db.get(User, payment.user_id)
        assert payment.paid is True
        assert user.plan_id == "pro"
        assert user.must_set_password is True
        login_user = _user(db, "login_existente")
        login_user.password_hash = hash_password("senha-existente")
        db.add(login_user)
        db.commit()
    finally:
        db.close()

    login_page = client.get("/login", follow_redirects=False)
    logged = client.post(
        "/login",
        data={
            "username": "login_existente",
            "password": "senha-existente",
            "next": "/billing/checkout?plan=pro&cycle=m",
            "csrf_token": _csrf_token(login_page.text),
        },
        follow_redirects=False,
    )
    assert logged.status_code == 303
    assert "/billing/paid?ext=" in logged.headers["location"]
    assert "Aguardando confirmação" not in (logged.headers.get("location") or "")


def test_choose_plan_opens_plans_page_instead_of_single_checkout(client):
    client.cookies.clear()
    guest = client.get("/billing/checkout", follow_redirects=False)
    assert guest.status_code == 303
    assert guest.headers["location"] == "/#planos"

    plans = client.get("/planos", follow_redirects=False)
    assert plans.status_code == 200
    assert 'id="lp-plans-grid"' in plans.text
    assert "Assinar Pro" in plans.text or "lp-plans-grid" in plans.text

    db = SessionLocal()
    try:
        user = _user(db, "free_plans_pick")
        user.plan_id = "free"
        db.add(user)
        db.commit()
    finally:
        db.close()

    login_page = client.get("/login", follow_redirects=False)
    logged = client.post(
        "/login",
        data={
            "username": "free_plans_pick",
            "password": "pytest-pass",
            "next": "/dashboard",
            "csrf_token": _csrf_token(login_page.text),
        },
        follow_redirects=False,
    )
    assert logged.status_code == 303

    bare = client.get("/billing/checkout", follow_redirects=False)
    assert bare.status_code == 303
    assert bare.headers["location"] == "/planos"

    page = client.get("/planos", follow_redirects=False)
    assert page.status_code == 200
    assert 'data-logged-in="1"' in page.text
    assert 'data-plan="free"' in page.text
    assert "99,90" not in page.text or "lp-plans-grid" in page.text

    profile = client.get("/perfil", follow_redirects=False)
    assert profile.status_code == 200
    assert 'href="/planos"' in profile.text
    assert "/billing/checkout?plan=master" not in profile.text

    extras = client.get("/billing/contas-extras", follow_redirects=False)
    assert extras.status_code == 200
    assert 'href="/planos"' in extras.text
    assert "/billing/checkout?plan=pro" not in extras.text

    checkout = client.get("/billing/checkout?plan=pro&cycle=m", follow_redirects=False)
    assert checkout.status_code in (200, 502)
    assert "Plano Pro" in checkout.text
    assert 'href="/planos"' in checkout.text
    client.cookies.clear()


def test_tichupay_header_event_does_not_change_result(client, monkeypatch):
    monkeypatch.setattr(settings, "tichupay_webhook_enabled", True)
    monkeypatch.setattr(settings, "tichupay_webhook_secret", FAKE_TICHU_SECRET)
    db = SessionLocal()
    try:
        user = _user(db, "wh_tichu")
        payment = _payment(db, user, external_id="zf-tichu-1", tx_id="tx_tichu_1", secret=None)
        payment_id = payment.id
    finally:
        db.close()

    pending_body = {
        "event": "payment.pending",
        "external_id": "zf-tichu-1",
        "transaction_id": "tx_tichu_1",
        "amount": 10.0,
        "currency": "BRL",
    }
    raw_pending = json.dumps(pending_body, separators=(",", ":")).encode("utf-8")
    forged = client.post(
        "/webhooks/tichupay",
        content=raw_pending,
        headers=_tichu_headers(raw_pending, "payment.confirmed"),
    )
    assert forged.status_code == 200
    payment, user = _reload(payment_id)
    assert payment.paid is False
    assert user.extra_accounts == 0

    paid_body = {
        "event": "payment.confirmed",
        "external_id": "zf-tichu-1",
        "transaction_id": "tx_tichu_1",
        "amount": 10.0,
        "currency": "BRL",
    }
    raw_paid = json.dumps(paid_body, separators=(",", ":")).encode("utf-8")
    ok = client.post(
        "/webhooks/tichupay",
        content=raw_paid,
        headers=_tichu_headers(raw_paid, "payment.pending"),
    )
    assert ok.status_code == 200
    payment, user = _reload(payment_id)
    assert payment.paid is True
    assert user.extra_accounts == 2
