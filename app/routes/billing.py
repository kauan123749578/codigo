"""Checkout PIX de planos via TichuPay."""
from __future__ import annotations

import base64
import datetime as dt
import logging
import json
import secrets
from dataclasses import dataclass
from typing import Optional
from urllib.parse import quote

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse, RedirectResponse
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.billing import tichupay
from app.billing.plans import charge_amount, get_plan, normalize_cycle, paid_days
from app.config import settings
from app.deps import get_auth_user, maybe_auth_user
from app.security_http import ensure_csrf_token
from app.templating import templates
from core.database import get_db
from models.models import PlanPayment, User

router = APIRouter(tags=["billing"])
log = logging.getLogger(__name__)

_POST_LOGIN_NEXT = "post_login_next"

@dataclass
class _DemoPayment:
    """Pagamento fake só para prévia visual do checkout (sem TichuPay)."""

    external_id: str
    pix_copia_cola: str
    qr_code_base64: str
    paid: bool = False
    status: str = "pending"


def _demo_qr_data_uri(label: str) -> str:
    """SVG estilizado de QR para a prévia — não é um PIX real."""
    cells = [
        "1111111010101111111",
        "1000001011101000001",
        "1011101010101011101",
        "1011101001001011101",
        "1011101010101011101",
        "1000001010001000001",
        "1111111010101111111",
        "0000000101000000000",
        "1101011110111010111",
        "0010100010001010100",
        "1110111101110111011",
        "0001000010101000100",
        "1011111011101111101",
        "0000000110100010000",
        "1111111010101011101",
        "1000001011101001001",
        "1011101010001010101",
        "1011101001110011101",
        "1011101010101110101",
        "1000001010001001001",
        "1111111011101010111",
    ]
    n = len(cells[0])
    scale = 10
    pad = 12
    w = n * scale + pad * 2
    rects = []
    for y, row in enumerate(cells):
        for x, ch in enumerate(row):
            if ch == "1":
                rects.append(
                    f'<rect x="{pad + x * scale}" y="{pad + y * scale}" '
                    f'width="{scale}" height="{scale}" fill="#111"/>'
                )
    cx = pad + (n // 2) * scale
    cy = pad + (len(cells) // 2) * scale
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{w}" viewBox="0 0 {w} {w}">'
        f'<rect width="100%" height="100%" fill="#fff"/>'
        f'{"".join(rects)}'
        f'<rect x="{cx - 38}" y="{cy - 14}" width="76" height="28" rx="4" fill="#fff"/>'
        f'<text x="{cx}" y="{cy + 5}" text-anchor="middle" '
        f'font-family="Arial,sans-serif" font-size="11" font-weight="700" fill="#111">{label}</text>'
        f"</svg>"
    )
    b64 = base64.b64encode(svg.encode("utf-8")).decode("ascii")
    return f"data:image/svg+xml;base64,{b64}"


def _demo_payment(plan_id: str, cycle: str, amount: float) -> _DemoPayment:
    amt = f"{amount:.2f}"
    pix = (
        "00020126580014BR.GOV.BCB.PIX0136zf-demo-nao-pague-preview"
        f"52040000530398654{len(amt):02d}{amt}"
        "5802BR5913ZayonFlow Demo6009SAO PAULO62070503***6304ABCD"
    )
    return _DemoPayment(
        external_id=f"demo-{plan_id}-{cycle}",
        pix_copia_cola=pix,
        qr_code_base64=_demo_qr_data_uri("DEMO"),
    )


def _public_base(request: Request) -> str:
    base = (settings.public_base_url or "").rstrip("/")
    if base:
        return base
    return str(request.base_url).rstrip("/")


def _webhook_url(request: Request) -> str:
    return f"{_public_base(request)}/webhooks/tichupay"


def _parse_expires(raw: object) -> Optional[dt.datetime]:
    if not raw:
        return None
    if isinstance(raw, dt.datetime):
        return raw if raw.tzinfo else raw.replace(tzinfo=dt.timezone.utc)
    s = str(raw).strip()
    if not s:
        return None
    try:
        if s.endswith("Z"):
            s = s[:-1] + "+00:00"
        return dt.datetime.fromisoformat(s)
    except ValueError:
        return None


def _apply_plan(user: User, plan_id: str, cycle: str) -> None:
    plan = get_plan(plan_id)
    if not plan:
        return
    now = dt.datetime.now(dt.timezone.utc)
    until = now + dt.timedelta(days=paid_days(cycle))
    user.plan_id = plan.id
    user.plan_paid_until = until
    user.account_limit = plan.account_limit
    user.billing_blocked = False


def _activate_payment(db: Session, payment: PlanPayment) -> None:
    if payment.paid:
        return
    payment.paid = True
    payment.status = "paid"
    payment.paid_at = dt.datetime.now(dt.timezone.utc)
    user = db.get(User, payment.user_id)
    if user:
        _apply_plan(user, payment.plan_id, payment.cycle)
        db.add(user)
    db.add(payment)


def _checkout_ctx(
    request: Request,
    *,
    plan_obj,
    cycle: str,
    amount: float,
    payment=None,
    error: str | None = None,
    gateway_ok: bool = True,
    demo_mode: bool = False,
    need_login: bool = False,
    login_url: str = "/login",
) -> dict:
    return {
        "request": request,
        "csrf_token": request.session.get("csrf_token", ""),
        "plan": plan_obj,
        "cycle": cycle,
        "amount": amount,
        "payment": payment,
        "error": error,
        "gateway_ok": gateway_ok,
        "demo_mode": demo_mode,
        "need_login": need_login,
        "login_url": login_url,
    }


def _reuse_pending_payment(
    db: Session, user: User, plan_id: str, cycle: str
) -> PlanPayment | None:
    """Reaproveita PIX pendente recente do mesmo plano (evita cobrança a cada refresh)."""
    cutoff = dt.datetime.now(dt.timezone.utc) - dt.timedelta(minutes=40)
    return db.scalar(
        select(PlanPayment)
        .where(
            PlanPayment.user_id == user.id,
            PlanPayment.plan_id == plan_id,
            PlanPayment.cycle == cycle,
            PlanPayment.paid.is_(False),
            PlanPayment.pix_copia_cola.is_not(None),
            PlanPayment.created_at >= cutoff,
        )
        .order_by(desc(PlanPayment.created_at))
        .limit(1)
    )


def _create_plan_pix(
    *,
    request: Request,
    db: Session,
    user: User,
    plan_obj,
    cycle: str,
    amount: float,
) -> PlanPayment:
    external_id = f"zf-{user.id}-{plan_obj.id}-{cycle}-{secrets.token_hex(4)}"
    tx = tichupay.create_pix(
        amount=amount,
        external_id=external_id,
        description=f"ZayonFlow {plan_obj.name} ({'anual' if cycle == 'a' else 'mensal'})",
        webhook_url=_webhook_url(request),
        customer_id=str(user.id),
        customer_name=user.display_name or user.username,
        product_id=f"plan-{plan_obj.id}-{cycle}",
        product_name=f"Plano {plan_obj.name}",
    )
    payment = PlanPayment(
        user_id=user.id,
        external_id=str(tx.get("external_id") or external_id),
        provider_tx_id=str(tx.get("id") or "") or None,
        plan_id=plan_obj.id,
        cycle=cycle,
        amount=f"{amount:.2f}",
        status=str(tx.get("status") or "pending"),
        paid=False,
        pix_copia_cola=tx.get("pix_copia_cola"),
        qr_code_base64=tx.get("qr_code_base64"),
        expires_at=_parse_expires(tx.get("expires_at")),
        response_json=tichupay.dumps_safe(tx),
    )
    db.add(payment)
    db.commit()
    db.refresh(payment)
    return payment


@router.get("/billing/checkout")
def checkout_page(
    request: Request,
    plan: str = "master",
    cycle: str = "m",
    db: Session = Depends(get_db),
    user: Optional[User] = Depends(maybe_auth_user),
):
    ensure_csrf_token(request)
    plan_obj = get_plan(plan) or get_plan("master")
    assert plan_obj is not None
    cycle_n = normalize_cycle(cycle)
    amount = charge_amount(plan_obj, cycle_n)
    next_url = f"/billing/checkout?plan={plan_obj.id}&cycle={cycle_n}"

    # Sem TichuPay: prévia visual com QR + copia e cola fake.
    if not tichupay.configured():
        return templates.TemplateResponse(
            "billing_checkout.html",
            _checkout_ctx(
                request,
                plan_obj=plan_obj,
                cycle=cycle_n,
                amount=amount,
                payment=_demo_payment(plan_obj.id, cycle_n, amount),
                gateway_ok=False,
                demo_mode=True,
            ),
        )

    # Sempre fica no checkout (não manda pra tela de login “seca”).
    if user is None:
        request.session[_POST_LOGIN_NEXT] = next_url
        login_url = f"/login?next={quote(next_url, safe='')}"
        return templates.TemplateResponse(
            "billing_checkout.html",
            _checkout_ctx(
                request,
                plan_obj=plan_obj,
                cycle=cycle_n,
                amount=amount,
                gateway_ok=True,
                need_login=True,
                login_url=login_url,
            ),
        )

    payment = _reuse_pending_payment(db, user, plan_obj.id, cycle_n)
    error = None
    if payment is None:
        try:
            payment = _create_plan_pix(
                request=request,
                db=db,
                user=user,
                plan_obj=plan_obj,
                cycle=cycle_n,
                amount=amount,
            )
        except tichupay.TichuPayError as exc:
            log.warning("checkout GET create failed user=%s: %s", user.id, exc)
            error = f"Não foi possível gerar o PIX: {exc}"

    return templates.TemplateResponse(
        "billing_checkout.html",
        _checkout_ctx(
            request,
            plan_obj=plan_obj,
            cycle=cycle_n,
            amount=amount,
            payment=payment,
            error=error,
            gateway_ok=True,
        ),
        status_code=502 if error else 200,
    )


@router.post("/billing/checkout")
async def checkout_create(
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_auth_user),
):
    ensure_csrf_token(request)
    form = await request.form()
    plan_id = str(form.get("plan") or "pro")
    cycle = normalize_cycle(str(form.get("cycle") or "m"))
    plan_obj = get_plan(plan_id)
    if not plan_obj:
        return RedirectResponse("/billing/checkout?plan=master&cycle=m", status_code=303)

    amount = charge_amount(plan_obj, cycle)
    if not tichupay.configured():
        return templates.TemplateResponse(
            "billing_checkout.html",
            _checkout_ctx(
                request,
                plan_obj=plan_obj,
                cycle=cycle,
                amount=amount,
                payment=_demo_payment(plan_obj.id, cycle, amount),
                gateway_ok=False,
                demo_mode=True,
            ),
        )

    payment = _reuse_pending_payment(db, user, plan_obj.id, cycle)
    error = None
    if payment is None:
        try:
            payment = _create_plan_pix(
                request=request,
                db=db,
                user=user,
                plan_obj=plan_obj,
                cycle=cycle,
                amount=amount,
            )
        except tichupay.TichuPayError as exc:
            log.warning("checkout create failed user=%s: %s", user.id, exc)
            error = f"Não foi possível gerar o PIX: {exc}"

    return templates.TemplateResponse(
        "billing_checkout.html",
        _checkout_ctx(
            request,
            plan_obj=plan_obj,
            cycle=cycle,
            amount=amount,
            payment=payment,
            error=error,
            gateway_ok=True,
        ),
        status_code=502 if error else 200,
    )


@router.get("/billing/test-pix")
def billing_test_pix(
    request: Request,
    amount: float = 200.0,
    db: Session = Depends(get_db),
    user: User = Depends(get_auth_user),
):
    """Owner-only: gera PIX avulso via TichuPay (teste de API, não libera plano)."""
    if not bool(getattr(user, "is_owner", False)):
        return JSONResponse({"ok": False, "error": "forbidden"}, status_code=403)
    if not tichupay.configured():
        return JSONResponse({"ok": False, "error": "tichupay_not_configured"}, status_code=503)
    amt = round(float(amount), 2)
    if amt < 1 or amt > 5000:
        return JSONResponse({"ok": False, "error": "amount_out_of_range"}, status_code=400)
    external_id = f"zf-test-{user.id}-{secrets.token_hex(4)}"
    try:
        tx = tichupay.create_pix(
            amount=amt,
            external_id=external_id,
            description=f"ZayonFlow teste PIX R${amt:.2f}",
            webhook_url=_webhook_url(request),
            customer_id=str(user.id),
            customer_name=user.display_name or user.username,
            product_id="test-pix",
            product_name="Teste API",
        )
    except tichupay.TichuPayError as exc:
        return JSONResponse(
            {"ok": False, "error": str(exc), "code": getattr(exc, "code", None)},
            status_code=502,
        )
    return JSONResponse(
        {
            "ok": True,
            "external_id": tx.get("external_id") or external_id,
            "amount": amt,
            "status": tx.get("status"),
            "pix_copia_cola": tx.get("pix_copia_cola"),
            "qr_code_base64": tx.get("qr_code_base64"),
            "expires_at": tx.get("expires_at"),
            "note": "PIX de teste — pagamento NÃO libera plano automaticamente",
        }
    )


@router.get("/billing/status/{external_id}")
def checkout_status(
    external_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_auth_user),
):
    payment = db.scalar(
        select(PlanPayment).where(
            PlanPayment.external_id == external_id,
            PlanPayment.user_id == user.id,
        )
    )
    if not payment:
        return JSONResponse({"ok": False, "error": "not_found"}, status_code=404)
    return JSONResponse(
        {
            "ok": True,
            "paid": bool(payment.paid),
            "status": payment.status,
            "plan_id": payment.plan_id,
        }
    )


@router.post("/webhooks/tichupay")
async def tichupay_webhook(request: Request, db: Session = Depends(get_db)):
    raw = await request.body()
    sig = request.headers.get("x-webhook-signature")
    if not tichupay.verify_webhook_signature(raw, sig):
        return JSONResponse({"ok": False, "error": "invalid_signature"}, status_code=401)

    try:
        body = json.loads(raw.decode("utf-8") or "{}")
    except Exception:
        return JSONResponse({"ok": False, "error": "bad_json"}, status_code=400)

    if not isinstance(body, dict):
        return JSONResponse({"ok": False, "error": "bad_payload"}, status_code=400)

    event, external_id, tx_id = tichupay.parse_payment_event(body)
    header_event = (request.headers.get("x-webhook-event") or "").strip()
    if header_event:
        event = header_event

    if event != "payment.confirmed":
        return JSONResponse({"ok": True, "ignored": event or "unknown"})

    if not external_id:
        log.warning("tichupay webhook sem external_id tx=%s", tx_id)
        return JSONResponse({"ok": True, "ignored": "no_external_id"})

    payment = db.scalar(select(PlanPayment).where(PlanPayment.external_id == external_id))
    if payment is None and tx_id:
        payment = db.scalar(select(PlanPayment).where(PlanPayment.provider_tx_id == tx_id))

    if payment is None:
        log.warning("tichupay webhook payment não encontrado external_id=%s", external_id)
        return JSONResponse({"ok": True, "ignored": "unknown_payment"})

    if tx_id and not payment.provider_tx_id:
        payment.provider_tx_id = tx_id

    _activate_payment(db, payment)
    db.commit()
    log.info(
        "tichupay payment confirmed user=%s plan=%s external_id=%s",
        payment.user_id,
        payment.plan_id,
        payment.external_id,
    )
    return JSONResponse({"ok": True})


def consume_post_login_next(request: Request) -> Optional[str]:
    """Usado pelo login para redirecionar ao checkout."""
    nxt = request.session.pop(_POST_LOGIN_NEXT, None)
    if not nxt or not isinstance(nxt, str):
        return None
    if not nxt.startswith("/billing/"):
        return None
    return nxt
