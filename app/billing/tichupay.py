"""Cliente TichuPay — PIX + validação de webhook HMAC.

Docs: https://tichupay.com/docs
"""
from __future__ import annotations

import hashlib
import hmac
import json
import logging
import time
from typing import Any, Optional

import httpx

from app.config import settings

log = logging.getLogger(__name__)

BASE_URL = "https://tichupay.com"


class TichuPayError(Exception):
    def __init__(self, message: str, *, code: str | None = None, status: int | None = None):
        super().__init__(message)
        self.code = code
        self.status = status


def configured() -> bool:
    return bool((settings.tichupay_api_key or "").strip())


def _headers() -> dict[str, str]:
    key = (settings.tichupay_api_key or "").strip()
    if not key:
        raise TichuPayError("TICHUPAY_API_KEY não configurada", code="NOT_CONFIGURED")
    return {
        "x-api-key": key,
        "Content-Type": "application/json",
        "Accept": "application/json",
    }


def create_pix(
    *,
    amount: float,
    external_id: str,
    description: str,
    webhook_url: str,
    customer_id: str | None = None,
    customer_name: str | None = None,
    product_id: str | None = None,
    product_name: str | None = None,
    expiration: int = 1800,
) -> dict[str, Any]:
    """POST /api/pix/create — retorna o objeto transaction."""
    payload: dict[str, Any] = {
        "amount": round(float(amount), 2),
        "description": (description or "")[:120],
        "external_id": external_id,
        "webhook_url": webhook_url,
        "expiration": int(expiration),
    }
    if customer_id:
        cust: dict[str, Any] = {"id": str(customer_id)[:128]}
        if customer_name:
            cust["name"] = str(customer_name)[:120]
        payload["customer"] = cust
    if product_id or product_name:
        prod: dict[str, Any] = {}
        if product_id:
            prod["id"] = str(product_id)[:64]
        if product_name:
            prod["name"] = str(product_name)[:120]
        payload["product"] = prod

    base = (settings.tichupay_base_url or BASE_URL).rstrip("/")
    url = f"{base}/api/pix/create"
    try:
        with httpx.Client(timeout=30.0) as client:
            resp = client.post(url, headers=_headers(), json=payload)
    except httpx.HTTPError as exc:
        log.exception("tichupay create_pix network error")
        raise TichuPayError(f"Falha de rede TichuPay: {exc}", code="NETWORK") from exc

    try:
        data = resp.json()
    except Exception:
        data = {}

    if resp.status_code not in (200, 201) or not data.get("success"):
        err = data.get("error") or data.get("message") or resp.text[:300]
        code = data.get("code")
        log.warning("tichupay create_pix failed status=%s code=%s err=%s", resp.status_code, code, err)
        raise TichuPayError(str(err), code=str(code) if code else None, status=resp.status_code)

    tx = data.get("transaction") or {}
    if not tx.get("pix_copia_cola"):
        raise TichuPayError("Resposta sem pix_copia_cola", code="BAD_RESPONSE", status=resp.status_code)
    return tx


def verify_webhook_signature(raw_body: bytes, signature_header: str | None) -> bool:
    """Valida x-webhook-signature: t=<unix>,v1=<hmac_hex> sobre `{t}.{raw_body}`."""
    secret = (settings.tichupay_webhook_secret or "").strip()
    if not secret:
        # Sem secret: aceita em dev; em prod loga e rejeita.
        if settings.is_production:
            log.error("TICHUPAY_WEBHOOK_SECRET vazio em produção — rejeitando webhook")
            return False
        log.warning("TICHUPAY_WEBHOOK_SECRET vazio — webhook aceito (dev)")
        return True
    if not signature_header:
        return False

    fields: dict[str, str] = {}
    for part in signature_header.split(","):
        part = part.strip()
        if "=" not in part:
            continue
        k, v = part.split("=", 1)
        fields[k.strip()] = v.strip()

    try:
        t = int(fields.get("t") or "0")
    except ValueError:
        return False
    v1 = fields.get("v1") or ""
    if not t or not v1:
        return False
    if abs(time.time() - t) > 300:
        return False

    payload = f"{t}.".encode("utf-8") + raw_body
    expected = hmac.new(secret.encode("utf-8"), payload, hashlib.sha256).hexdigest()
    try:
        return hmac.compare_digest(expected, v1)
    except Exception:
        return False


def parse_payment_event(body: dict[str, Any]) -> tuple[str, Optional[str], Optional[str]]:
    """Retorna (event, external_id, transaction_id)."""
    event = str(body.get("event") or body.get("type") or "").strip()
    external_id = body.get("external_id")
    tx_id = body.get("transaction_id") or body.get("id")
    tx = body.get("transaction")
    if isinstance(tx, dict):
        external_id = external_id or tx.get("external_id")
        tx_id = tx_id or tx.get("id")
        if not event and str(tx.get("status") or "").lower() in ("paid", "confirmed"):
            event = "payment.confirmed"
    return event, str(external_id) if external_id else None, str(tx_id) if tx_id else None


def dumps_safe(obj: Any) -> str:
    try:
        return json.dumps(obj, ensure_ascii=False, default=str)
    except Exception:
        return "{}"
