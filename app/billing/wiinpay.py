"""Cliente WiinPay — PIX + parse de webhook.

Docs internas: pressel/telaprivacy/docs/wiinpay-api.md
Base: https://api-v2.wiinpay.com.br
"""
from __future__ import annotations

import json
import logging
from typing import Any, Optional

import httpx

from app.config import settings

log = logging.getLogger(__name__)

BASE_URL = "https://api-v2.wiinpay.com.br"

_PAID_STATUSES = frozenset({
    "paid",
    "approved",
    "confirmed",
    "completed",
    "complete",
    "success",
    "succeeded",
    "pago",
    "aprovado",
})


class WiinPayError(Exception):
    def __init__(self, message: str, *, code: str | None = None, status: int | None = None):
        super().__init__(message)
        self.code = code
        self.status = status


def configured() -> bool:
    return bool((settings.wiinpay_api_key or "").strip())


def _api_key() -> str:
    key = (settings.wiinpay_api_key or "").strip()
    if not key:
        raise WiinPayError("WIINPAY_API_KEY não configurada", code="NOT_CONFIGURED")
    return key


def _base() -> str:
    return (settings.wiinpay_base_url or BASE_URL).rstrip("/")


def dumps_safe(obj: Any) -> str:
    try:
        return json.dumps(obj, ensure_ascii=False, default=str)
    except Exception:
        return "{}"


def _pick_pix_code(raw: dict[str, Any], root: dict[str, Any] | None = None) -> str:
    root = root or {}
    for src in (raw, root):
        for key in (
            "pix_copia_cola",
            "copy_paste",
            "pix_copy_paste",
            "qr_code",
            "qrcode",
            "emv",
            "brcode",
            "payload",
            "code",
        ):
            val = src.get(key)
            if isinstance(val, str) and len(val) > 20:
                return val
    return ""


def _pick_qr_image(raw: dict[str, Any], root: dict[str, Any] | None = None) -> str:
    root = root or {}
    for src in (raw, root):
        for key in (
            "qr_code_base64",
            "qrcode_base64",
            "qr_code_url",
            "qrcode_url",
        ):
            val = src.get(key)
            if isinstance(val, str) and val.strip():
                return val.strip()
    return ""


def _pick_id(raw: dict[str, Any], root: dict[str, Any] | None = None) -> str:
    root = root or {}
    for src in (raw, root):
        for key in ("id", "payment_id", "paymentId", "transaction_id"):
            val = src.get(key)
            if val is not None and str(val).strip():
                return str(val).strip()
    return ""


def normalize_create_response(data: dict[str, Any], *, external_id: str, amount: float) -> dict[str, Any]:
    raw = data.get("data") if isinstance(data.get("data"), dict) else None
    if raw is None:
        raw = data.get("payment") if isinstance(data.get("payment"), dict) else None
    if raw is None:
        raw = data if isinstance(data, dict) else {}

    pix = _pick_pix_code(raw, data)
    qr = _pick_qr_image(raw, data)
    tx_id = _pick_id(raw, data)
    status = str(raw.get("status") or data.get("status") or "pending")

    if qr and not qr.startswith("data:") and not qr.startswith("http") and len(qr) > 80:
        qr = f"data:image/png;base64,{qr}"

    return {
        "id": tx_id,
        "external_id": external_id,
        "status": status,
        "amount": amount,
        "pix_copia_cola": pix,
        "qr_code_base64": qr or None,
        "raw": data,
    }


def create_pix(
    *,
    amount: float,
    external_id: str,
    description: str,
    webhook_url: str,
    customer_name: str,
    customer_email: str,
) -> dict[str, Any]:
    """POST /payment/create — retorna dict normalizado (id, pix_copia_cola, …)."""
    amt = round(float(amount), 2)
    if amt < 3:
        raise WiinPayError("WiinPay exige valor mínimo de R$ 3,00", code="MIN_AMOUNT")

    name = (customer_name or "").strip() or "Cliente ZayonFlow"
    email = (customer_email or "").strip() or "cliente@zayonflow.com"
    payload: dict[str, Any] = {
        "api_key": _api_key(),
        "value": amt,
        "name": name[:120],
        "email": email[:180],
        "description": (description or "ZayonFlow")[:140],
        "webhook_url": webhook_url,
        "metadata": {
            "external_id": external_id,
            "source": "zayonflow",
        },
    }

    url = f"{_base()}/payment/create"
    try:
        with httpx.Client(timeout=30.0) as client:
            resp = client.post(
                url,
                headers={"Accept": "application/json", "Content-Type": "application/json"},
                json=payload,
            )
    except httpx.HTTPError as exc:
        log.exception("wiinpay create_pix network error")
        raise WiinPayError(f"Falha de rede WiinPay: {exc}", code="NETWORK") from exc

    try:
        data = resp.json()
    except Exception:
        data = {}

    if resp.status_code not in (200, 201):
        err = data.get("message") or data.get("error") or resp.text[:300]
        log.warning("wiinpay create_pix failed status=%s err=%s", resp.status_code, err)
        raise WiinPayError(str(err), code="CREATE_FAILED", status=resp.status_code)

    if not isinstance(data, dict):
        raise WiinPayError("Resposta inválida da WiinPay", code="BAD_RESPONSE", status=resp.status_code)

    tx = normalize_create_response(data, external_id=external_id, amount=amt)
    if not tx.get("pix_copia_cola"):
        log.warning("wiinpay create sem pix_copia_cola keys=%s", list(data.keys())[:20])
        raise WiinPayError("Resposta sem código PIX", code="BAD_RESPONSE", status=resp.status_code)
    return tx


def is_paid_status(status: object) -> bool:
    s = str(status or "").strip().lower()
    return s in _PAID_STATUSES


def parse_payment_event(body: dict[str, Any]) -> tuple[bool, Optional[str], Optional[str]]:
    """Retorna (paid, external_id, provider_tx_id)."""
    if not isinstance(body, dict):
        return False, None, None

    event = str(body.get("event") or body.get("type") or body.get("action") or "").lower()
    raw = body.get("data") if isinstance(body.get("data"), dict) else None
    if raw is None:
        raw = body.get("payment") if isinstance(body.get("payment"), dict) else None
    if raw is None:
        raw = body.get("transaction") if isinstance(body.get("transaction"), dict) else None
    if raw is None:
        raw = body

    status = raw.get("status") or body.get("status") or ""
    paid = is_paid_status(status)
    if not paid and any(x in event for x in ("paid", "approved", "confirmed", "completed", "success")):
        paid = True
    if body.get("paid") is True or raw.get("paid") is True:
        paid = True

    meta = raw.get("metadata") if isinstance(raw.get("metadata"), dict) else {}
    if not meta and isinstance(body.get("metadata"), dict):
        meta = body["metadata"]

    external_id = (
        meta.get("external_id")
        or raw.get("external_id")
        or body.get("external_id")
    )
    tx_id = _pick_id(raw if isinstance(raw, dict) else {}, body)
    return paid, str(external_id) if external_id else None, tx_id or None


def verify_webhook_token(request_token: str | None) -> bool:
    """Token opcional na query (?token=). Se WIINPAY_WEBHOOK_TOKEN vazio, aceita."""
    expected = (settings.wiinpay_webhook_token or "").strip()
    if not expected:
        return True
    got = (request_token or "").strip()
    if not got:
        return False
    try:
        import hmac as _hmac

        return _hmac.compare_digest(got, expected)
    except Exception:
        return got == expected
