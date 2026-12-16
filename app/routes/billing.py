"""Checkout PIX de planos via WiinPay (fallback TichuPay legado)."""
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

from app.billing import tichupay, wiinpay
from app.billing.plans import (
    charge_amount,
    extra_account_unit_price,
    get_plan,
    normalize_cycle,
    paid_days,
)
from app.config import settings
from app.deps import get_auth_user, get_current_user, maybe_auth_user
from app.security_http import ensure_csrf_token
from app.templating import templates
from app.utils.pix_qr import pix_qr_data_uri
from core.database import get_db
from models.models import PlanPayment, User

router = APIRouter(tags=["billing"])
log = logging.getLogger(__name__)

_POST_LOGIN_NEXT = "post_login_next"


def _pix_configured() -> bool:
    return wiinpay.configured() or tichupay.configured()


def _active_gateway() -> str:
    if wiinpay.configured():
        return "wiinpay"
    if tichupay.configured():
        return "tichupay"
    return ""


@dataclass
class _DemoPayment:
    """Pagamento fake só para prévia visual do checkout (sem gateway)."""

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
    base = _public_base(request)
    if _active_gateway() == "wiinpay":
        url = f"{base}/webhooks/wiinpay"
        token = (settings.wiinpay_webhook_token or "").strip()
        if token:
            url = f"{url}?token={quote(token, safe='')}"
        return url
    return f"{base}/webhooks/tichupay"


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


EXTRA_CYCLE = "x"
EXTRA_QTY_MAX = 100


def extra_qty_from_plan_id(plan_id: str | None) -> int | None:
    raw = (plan_id or "").strip().lower()
    if not raw.startswith("extra-"):
        return None
    try:
        qty = int(raw.split("-", 1)[1])
    except (IndexError, ValueError):
        return None
    if 1 <= qty <= EXTRA_QTY_MAX:
        return qty
    return None


def _extra_plan(qty: int):
    label = "conta extra" if qty == 1 else "contas extras"
    return type("ExtraPlan", (), {
        "id": f"extra-{qty}",
        "name": f"{qty} {label}",
        "tagline": "Liberação automática depois do PIX",
    })()


def _activate_payment(db: Session, payment: PlanPayment) -> None:
    if payment.paid:
        return
    payment.paid = True
    payment.status = "paid"
    payment.paid_at = dt.datetime.now(dt.timezone.utc)
    user = db.get(User, payment.user_id)
    if user:
        qty = extra_qty_from_plan_id(payment.plan_id)
        if qty is not None and (payment.cycle or "") == EXTRA_CYCLE:
            user.extra_accounts = int(getattr(user, "extra_accounts", 0) or 0) + qty
        else:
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
    guest_mode: bool = False,
    guest_name: str = "",
    guest_email: str = "",
    await_activation: bool = False,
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
        "guest_mode": guest_mode,
        "guest_name": guest_name,
        "guest_email": guest_email,
        "await_activation": await_activation,
    }


def _remember_guest_payment(request: Request, external_id: str) -> None:
    ids = request.session.get("billing_guest_external_ids")
    if not isinstance(ids, list):
        ids = []
    if external_id not in ids:
        ids = ([external_id] + ids)[:20]
    request.session["billing_guest_external_ids"] = ids


def _guest_owns_payment(request: Request, external_id: str) -> bool:
    ids = request.session.get("billing_guest_external_ids")
    return isinstance(ids, list) and external_id in ids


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
    guest_email: str | None = None,
    guest_name: str | None = None,
) -> PlanPayment:
    external_id = f"zf-{user.id}-{plan_obj.id}-{cycle}-{secrets.token_hex(4)}"
    if cycle == EXTRA_CYCLE:
        desc = f"ZayonFlow {plan_obj.name}"
    else:
        desc = f"ZayonFlow {plan_obj.name} ({'anual' if cycle == 'a' else 'mensal'})"
    hook = _webhook_url(request)
    cust_name = (guest_name or user.display_name or user.username or "Cliente").strip()
    cust_email = (guest_email or user.email or "").strip() or f"user{user.id}@zayonflow.local"
    gw = _active_gateway()

    if gw == "wiinpay":
        tx = wiinpay.create_pix(
            amount=amount,
            external_id=external_id,
            description=desc,
            webhook_url=hook,
            customer_name=cust_name,
            customer_email=cust_email,
        )
        dump = wiinpay.dumps_safe(tx)
    else:
        tx = tichupay.create_pix(
            amount=amount,
            external_id=external_id,
            description=desc,
            webhook_url=hook,
            customer_id=str(user.id),
            customer_name=cust_name,
            product_id=f"plan-{plan_obj.id}-{cycle}",
            product_name=f"Plano {plan_obj.name}",
        )
        dump = tichupay.dumps_safe(tx)

    pix_code = (tx.get("pix_copia_cola") or "").strip()
    qr_img = (tx.get("qr_code_base64") or "").strip() or None
    if pix_code and (not qr_img or not str(qr_img).startswith(("data:", "http"))):
        qr_img = pix_qr_data_uri(pix_code)

    payment = PlanPayment(
        user_id=user.id,
        external_id=str(tx.get("external_id") or external_id),
        provider_tx_id=str(tx.get("id") or "") or None,
        plan_id=plan_obj.id,
        cycle=cycle,
        amount=f"{amount:.2f}",
        status=str(tx.get("status") or "pending"),
        paid=False,
        pix_copia_cola=pix_code or None,
        qr_code_base64=qr_img,
        expires_at=_parse_expires(tx.get("expires_at")),
        response_json=dump,
        guest_email=(guest_email or user.email or None),
        guest_name=(guest_name or user.display_name or None),
    )
    db.add(payment)
    db.commit()
    db.refresh(payment)
    return payment


def _ensure_payment_qr(db: Session, payment: PlanPayment | None) -> PlanPayment | None:
    """Garante QR no pagamento (PIX antigo sem imagem / WiinPay sem base64)."""
    if payment is None:
        return None
    pix = (payment.pix_copia_cola or "").strip()
    qr = (payment.qr_code_base64 or "").strip()
    if pix and (not qr or not qr.startswith(("data:", "http"))):
        generated = pix_qr_data_uri(pix)
        if generated:
            payment.qr_code_base64 = generated
            db.add(payment)
            try:
                db.commit()
                db.refresh(payment)
            except Exception:
                db.rollback()
    return payment


def _render_extra_checkout(
    request: Request,
    db: Session,
    user: User,
    payment: PlanPayment,
    *,
    demo_mode: bool = False,
):
    qty = extra_qty_from_plan_id(payment.plan_id) or 1
    plan_obj = _extra_plan(qty)
    try:
        amount = float(payment.amount)
    except (TypeError, ValueError):
        unit = extra_account_unit_price(user.plan_id) or 0
        amount = round(unit * qty, 2)
    payment = _ensure_payment_qr(db, payment)
    return templates.TemplateResponse(
        "billing_checkout.html",
        _checkout_ctx(
            request,
            plan_obj=plan_obj,
            cycle=EXTRA_CYCLE,
            amount=amount,
            payment=payment,
            gateway_ok=not demo_mode,
            demo_mode=demo_mode,
        ),
    )


@router.get("/billing/checkout")
def checkout_page(
    request: Request,
    plan: str = "master",
    cycle: str = "m",
    ext: str = "",
    db: Session = Depends(get_db),
    user: Optional[User] = Depends(maybe_auth_user),
):
    ensure_csrf_token(request)
    external_id = (ext or "").strip()
    if external_id:
        if user is None:
            next_url = f"/billing/checkout?ext={quote(external_id, safe='')}"
            request.session[_POST_LOGIN_NEXT] = next_url
            return RedirectResponse(f"/login?next={quote(next_url, safe='')}", status_code=303)
        if external_id.startswith("demo-extra-"):
            qty = extra_qty_from_plan_id(external_id.replace("demo-", "", 1)) or 1
            unit = extra_account_unit_price(user.plan_id) or 0
            demo = _demo_payment(f"extra-{qty}", EXTRA_CYCLE, round(unit * qty, 2))
            demo.external_id = external_id
            return _render_extra_checkout(request, db, user, demo, demo_mode=True)
        payment = db.scalar(select(PlanPayment).where(PlanPayment.external_id == external_id))
        if (
            payment is None
            or payment.user_id != user.id
            or extra_qty_from_plan_id(payment.plan_id) is None
            or (payment.cycle or "") != EXTRA_CYCLE
        ):
            return RedirectResponse("/billing/contas-extras", status_code=303)
        if payment.paid:
            return RedirectResponse(
                f"/billing/paid?ext={quote(payment.external_id, safe='')}",
                status_code=303,
            )
        return _render_extra_checkout(request, db, user, payment)

    plan_obj = get_plan(plan) or get_plan("master")
    assert plan_obj is not None
    cycle_n = normalize_cycle(cycle)
    amount = charge_amount(plan_obj, cycle_n)
    next_url = f"/billing/checkout?plan={plan_obj.id}&cycle={cycle_n}"

    # Sem gateway: prévia visual com QR + copia e cola fake.
    if not _pix_configured():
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

    # Logado: gera/reusa PIX automaticamente.
    if user is not None:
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
            except (wiinpay.WiinPayError, tichupay.TichuPayError) as exc:
                log.warning("checkout GET create failed user=%s: %s", user.id, exc)
                error = f"Não foi possível gerar o PIX: {exc}"
        payment = _ensure_payment_qr(db, payment)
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
                await_activation=bool(getattr(user, "must_set_password", False)),
            ),
            status_code=502 if error else 200,
        )

    # Guest: formulário nome + e-mail → PIX (sem login prévio).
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
            guest_mode=True,
            login_url=login_url,
        ),
    )


@router.post("/billing/checkout")
async def checkout_create(
    request: Request,
    db: Session = Depends(get_db),
    user: Optional[User] = Depends(maybe_auth_user),
):
    ensure_csrf_token(request)
    form = await request.form()
    plan_id = str(form.get("plan") or "pro")
    cycle = normalize_cycle(str(form.get("cycle") or "m"))
    plan_obj = get_plan(plan_id)
    if not plan_obj:
        return RedirectResponse("/billing/checkout?plan=master&cycle=m", status_code=303)

    amount = charge_amount(plan_obj, cycle)
    guest_name = str(form.get("guest_name") or "").strip()[:120]
    guest_email = str(form.get("guest_email") or "").strip()

    if not _pix_configured():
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

    # Guest checkout (nome + e-mail) quando anônimo.
    if user is None:
        from app.utils.account_activation import resolve_checkout_user
        from app.utils.signup_requests import is_gmail_address, normalize_email

        email_norm = normalize_email(guest_email)
        if len(guest_name) < 2:
            return templates.TemplateResponse(
                "billing_checkout.html",
                _checkout_ctx(
                    request,
                    plan_obj=plan_obj,
                    cycle=cycle,
                    amount=amount,
                    gateway_ok=True,
                    guest_mode=True,
                    guest_name=guest_name,
                    guest_email=guest_email,
                    error="Informe seu nome completo.",
                ),
                status_code=400,
            )
        if not is_gmail_address(email_norm):
            return templates.TemplateResponse(
                "billing_checkout.html",
                _checkout_ctx(
                    request,
                    plan_obj=plan_obj,
                    cycle=cycle,
                    amount=amount,
                    gateway_ok=True,
                    guest_mode=True,
                    guest_name=guest_name,
                    guest_email=guest_email,
                    error="Use um Gmail válido (@gmail.com). Outros e-mails não são aceitos.",
                ),
                status_code=400,
            )
        try:
            user, _created = resolve_checkout_user(
                db, email=email_norm, name=guest_name
            )
            db.commit()
        except ValueError as exc:
            return templates.TemplateResponse(
                "billing_checkout.html",
                _checkout_ctx(
                    request,
                    plan_obj=plan_obj,
                    cycle=cycle,
                    amount=amount,
                    gateway_ok=True,
                    guest_mode=True,
                    guest_name=guest_name,
                    guest_email=guest_email,
                    error=str(exc),
                ),
                status_code=400,
            )
        except Exception as exc:
            log.exception("checkout guest user resolve failed: %s", exc)
            try:
                db.rollback()
            except Exception:
                pass
            # Schema novo (must_set_password etc.) pode ter falhado no boot — migra 1x.
            try:
                from core.database import init_db

                init_db()
                user, _created = resolve_checkout_user(
                    db, email=email_norm, name=guest_name
                )
                db.commit()
            except Exception as exc2:
                log.exception("checkout guest retry after migrate failed: %s", exc2)
                try:
                    db.rollback()
                except Exception:
                    pass
                return templates.TemplateResponse(
                    "billing_checkout.html",
                    _checkout_ctx(
                        request,
                        plan_obj=plan_obj,
                        cycle=cycle,
                        amount=amount,
                        gateway_ok=True,
                        guest_mode=True,
                        guest_name=guest_name,
                        guest_email=guest_email,
                        error="Atualizando banco… espere 15s, recarregue e tente de novo.",
                    ),
                    status_code=503,
                )

    assert user is not None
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
                guest_email=guest_email or user.email,
                guest_name=guest_name or user.display_name,
            )
        except (wiinpay.WiinPayError, tichupay.TichuPayError) as exc:
            log.warning("checkout create failed user=%s: %s", user.id, exc)
            error = f"Não foi possível gerar o PIX: {exc}"

    if payment and payment.external_id:
        _remember_guest_payment(request, payment.external_id)
    payment = _ensure_payment_qr(db, payment)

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
            await_activation=bool(getattr(user, "must_set_password", False)),
            guest_name=guest_name or (user.display_name or ""),
            guest_email=guest_email or (user.email or ""),
        ),
        status_code=502 if error else 200,
    )


@router.get("/billing/paid")
def billing_paid_page(
    request: Request,
    ext: str = "",
    db: Session = Depends(get_db),
    user: Optional[User] = Depends(maybe_auth_user),
):
    """Pós-pagamento: instruções de e-mail de ativação (guest) ou dashboard."""
    ensure_csrf_token(request)
    external_id = (ext or "").strip()
    payment = None
    if external_id:
        payment = db.scalar(select(PlanPayment).where(PlanPayment.external_id == external_id))
    allowed = False
    if payment and user is not None and payment.user_id == user.id:
        allowed = True
    elif payment and _guest_owns_payment(request, external_id):
        allowed = True
    pay_user = db.get(User, payment.user_id) if payment else None
    await_act = bool(pay_user and getattr(pay_user, "must_set_password", False))
    email_hint = ""
    if pay_user and (pay_user.email or ""):
        em = pay_user.email
        parts = em.split("@", 1)
        email_hint = (parts[0][:2] + "***@" + parts[1]) if len(parts) == 2 else "***"
    return templates.TemplateResponse(
        "billing_paid.html",
        {
            "request": request,
            "csrf_token": request.session.get("csrf_token", ""),
            "allowed": allowed,
            "paid": bool(payment and payment.paid),
            "await_activation": await_act,
            "email_hint": email_hint,
            "plan_id": payment.plan_id if payment else "",
            "extra_purchase": bool(payment and extra_qty_from_plan_id(payment.plan_id)),
            "external_id": external_id,
        },
    )


@router.get("/billing/contas-extras")
def extras_page(
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    from sqlalchemy import func

    from app.utils.account_health import VISIBLE_ACCOUNT_STATUSES
    from app.utils.account_limits import account_limit_label, resolve_account_limit
    from models.models import InstagramAccount

    ensure_csrf_token(request)
    ig_count = (
        db.scalar(
            select(func.count(InstagramAccount.id)).where(
                InstagramAccount.user_id == user.id,
                InstagramAccount.status.in_(VISIBLE_ACCOUNT_STATUSES),
            )
        )
        or 0
    )
    limit = resolve_account_limit(user)
    unit = extra_account_unit_price(getattr(user, "plan_id", None))
    unlimited = bool(getattr(user, "is_owner", False) or getattr(user, "is_admin", False))
    return templates.TemplateResponse(
        "billing_extras.html",
        {
            "request": request,
            "user": user,
            "csrf_token": request.session.get("csrf_token", ""),
            "ig_count": int(ig_count),
            "account_limit_label": account_limit_label(limit),
            "extra_accounts": int(getattr(user, "extra_accounts", 0) or 0),
            "unit_price": unit,
            "unlimited": unlimited,
            "can_buy": (not unlimited) and unit is not None,
            "qty_max": EXTRA_QTY_MAX,
            "error": request.query_params.get("error") or "",
            "gateway_ok": _pix_configured(),
        },
    )


@router.post("/billing/contas-extras")
async def extras_create(
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_auth_user),
):
    ensure_csrf_token(request)
    form = await request.form()
    try:
        qty = int(str(form.get("qty") or "0"))
    except ValueError:
        qty = 0
    if qty < 1 or qty > EXTRA_QTY_MAX:
        return RedirectResponse("/billing/contas-extras?error=qty", status_code=303)
    if bool(getattr(user, "is_owner", False) or getattr(user, "is_admin", False)):
        return RedirectResponse("/billing/contas-extras?error=unlimited", status_code=303)
    unit = extra_account_unit_price(getattr(user, "plan_id", None))
    if unit is None:
        return RedirectResponse("/billing/contas-extras?error=plan", status_code=303)
    amount = round(float(unit) * qty, 2)
    plan_id = f"extra-{qty}"
    if not _pix_configured():
        return RedirectResponse(
            f"/billing/checkout?ext=demo-extra-{qty}",
            status_code=303,
        )
    payment = _reuse_pending_payment(db, user, plan_id, EXTRA_CYCLE)
    if payment is None:
        try:
            payment = _create_plan_pix(
                request=request,
                db=db,
                user=user,
                plan_obj=_extra_plan(qty),
                cycle=EXTRA_CYCLE,
                amount=amount,
            )
        except (wiinpay.WiinPayError, tichupay.TichuPayError) as exc:
            log.warning("extras PIX failed user=%s: %s", user.id, exc)
            return RedirectResponse("/billing/contas-extras?error=pix", status_code=303)
    if payment and payment.external_id:
        _remember_guest_payment(request, payment.external_id)
    return RedirectResponse(
        f"/billing/checkout?ext={quote(payment.external_id, safe='')}",
        status_code=303,
    )


@router.get("/billing/test-pix")
def billing_test_pix(
    request: Request,
    amount: float = 200.0,
    db: Session = Depends(get_db),
    user: User = Depends(get_auth_user),
):
    """Owner-only: gera PIX avulso (teste de API, não libera plano)."""
    if not bool(getattr(user, "is_owner", False)):
        return JSONResponse({"ok": False, "error": "forbidden"}, status_code=403)
    if not _pix_configured():
        return JSONResponse({"ok": False, "error": "pix_not_configured"}, status_code=503)
    amt = round(float(amount), 2)
    if amt < 3 or amt > 5000:
        return JSONResponse({"ok": False, "error": "amount_out_of_range"}, status_code=400)
    external_id = f"zf-test-{user.id}-{secrets.token_hex(4)}"
    gw = _active_gateway()
    try:
        if gw == "wiinpay":
            tx = wiinpay.create_pix(
                amount=amt,
                external_id=external_id,
                description=f"ZayonFlow teste PIX R${amt:.2f}",
                webhook_url=_webhook_url(request),
                customer_name=user.display_name or user.username or "Owner",
                customer_email=(user.email or "owner@zayonflow.com"),
            )
        else:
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
    except (wiinpay.WiinPayError, tichupay.TichuPayError) as exc:
        return JSONResponse(
            {"ok": False, "error": str(exc), "code": getattr(exc, "code", None), "gateway": gw},
            status_code=502,
        )
    return JSONResponse(
        {
            "ok": True,
            "gateway": gw,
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
    request: Request,
    external_id: str,
    db: Session = Depends(get_db),
    user: Optional[User] = Depends(maybe_auth_user),
):
    payment = db.scalar(select(PlanPayment).where(PlanPayment.external_id == external_id))
    if not payment:
        return JSONResponse({"ok": False, "error": "not_found"}, status_code=404)
    allowed = False
    if user is not None and payment.user_id == user.id:
        allowed = True
    elif _guest_owns_payment(request, external_id):
        allowed = True
    if not allowed:
        return JSONResponse({"ok": False, "error": "forbidden"}, status_code=403)

    pay_user = db.get(User, payment.user_id)
    await_activation = bool(pay_user and getattr(pay_user, "must_set_password", False))
    return JSONResponse(
        {
            "ok": True,
            "paid": bool(payment.paid),
            "status": payment.status,
            "plan_id": payment.plan_id,
            "await_activation": await_activation,
            "activation_email_sent": bool(payment.activation_email_sent_at),
        }
    )


def _finalize_paid_payment(
    request: Request,
    db: Session,
    payment: PlanPayment,
    *,
    tx_id: str | None,
    source: str,
) -> None:
    if tx_id and not payment.provider_tx_id:
        payment.provider_tx_id = tx_id
    already_paid = bool(payment.paid)
    _activate_payment(db, payment)
    try:
        from app.utils.account_activation import send_activation_for_payment

        if not already_paid or not payment.activation_email_sent_at:
            send_activation_for_payment(
                db,
                payment,
                public_base=_public_base(request),
                force=False,
            )
    except Exception as exc:
        log.warning(
            "activation email after webhook failed payment=%s source=%s: %s",
            payment.id,
            source,
            exc,
        )
    db.commit()
    log.info(
        "%s payment confirmed user=%s plan=%s external_id=%s",
        source,
        payment.user_id,
        payment.plan_id,
        payment.external_id,
    )


@router.post("/webhooks/wiinpay")
async def wiinpay_webhook(request: Request, db: Session = Depends(get_db)):
    token = (request.query_params.get("token") or "").strip()
    if not wiinpay.verify_webhook_token(token or None):
        return JSONResponse({"ok": False, "error": "invalid_token"}, status_code=401)

    raw = await request.body()
    try:
        body = json.loads(raw.decode("utf-8") or "{}")
    except Exception:
        return JSONResponse({"ok": False, "error": "bad_json"}, status_code=400)

    if not isinstance(body, dict):
        return JSONResponse({"ok": False, "error": "bad_payload"}, status_code=400)

    paid, external_id, tx_id = wiinpay.parse_payment_event(body)
    if not paid:
        return JSONResponse({"ok": True, "ignored": "not_paid"})

    payment = None
    if external_id:
        payment = db.scalar(select(PlanPayment).where(PlanPayment.external_id == external_id))
    if payment is None and tx_id:
        payment = db.scalar(select(PlanPayment).where(PlanPayment.provider_tx_id == tx_id))

    if payment is None:
        log.warning(
            "wiinpay webhook payment não encontrado external_id=%s tx=%s",
            external_id,
            tx_id,
        )
        return JSONResponse({"ok": True, "ignored": "unknown_payment"})

    _finalize_paid_payment(request, db, payment, tx_id=tx_id, source="wiinpay")
    return JSONResponse({"ok": True})


@router.post("/webhooks/tichupay")
async def tichupay_webhook(request: Request, db: Session = Depends(get_db)):
    """Legado — mantido se ainda houver cobranças TichuPay pendentes."""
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

    _finalize_paid_payment(request, db, payment, tx_id=tx_id, source="tichupay")
    return JSONResponse({"ok": True})


def consume_post_login_next(request: Request) -> Optional[str]:
    """Usado pelo login para redirecionar ao checkout."""
    nxt = request.session.pop(_POST_LOGIN_NEXT, None)
    if not nxt or not isinstance(nxt, str):
        return None
    if not nxt.startswith("/billing/"):
        return None
    return nxt
