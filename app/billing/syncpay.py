"""Cliente SyncPay — PIX (cash-in), consulta e webhook `transaction` assinado.

Docs: https://docs.syncpayments.com.br/llms.txt
Base: https://api.syncpayments.com.br/api/partner/v1
"""
from __future__ import annotations

import hashlib
import hmac
import json
import logging
import threading
import time
from typing import Any, Optional
from urllib.parse import quote

import httpx

from app.config import settings

log = logging.getLogger(__name__)

BASE_URL = "https://api.syncpayments.com.br"
SIGNATURE_TOLERANCE_SEC = 300
# A SyncPay aceita no máximo 5 consultas de status por transação (V1 + V2).
MAX_CONSULTS_PER_TX = 5

_token_lock = threading.Lock()
_token_cache: dict[str, Any] = {"value": "", "exp": 0.0}


class SyncPayError(Exception):
    def __init__(self, message: str, *, code: str | None = None, status: int | None = None):
        super().__init__(message)
        self.code = code
        self.status = status


def configured() -> bool:
    return bool((settings.syncpay_client_id or "").strip() and (settings.syncpay_client_secret or "").strip())


def _base() -> str:
    return (settings.syncpay_base_url or BASE_URL).rstrip("/") + "/api/partner/v1"


def dumps_safe(obj: Any) -> str:
    try:
        return json.dumps(obj, ensure_ascii=False, default=str)
    except Exception:
        return "{}"


def _redis():
    try:
        from redis import Redis

        return Redis.from_url(settings.redis_url, socket_connect_timeout=2, socket_timeout=2)
    except Exception:
        return None


def _json(resp: httpx.Response) -> dict[str, Any]:
    try:
        data = resp.json()
    except Exception:
        return {}
    return data if isinstance(data, dict) else {}


def _fetch_token() -> tuple[str, int]:
    try:
        with httpx.Client(timeout=20.0) as client:
            resp = client.post(
                f"{_base()}/auth-token",
                headers={"Accept": "application/json", "Content-Type": "application/json"},
                json={
                    "client_id": (settings.syncpay_client_id or "").strip(),
                    "client_secret": (settings.syncpay_client_secret or "").strip(),
                },
            )
    except httpx.HTTPError as exc:
        raise SyncPayError("Falha de rede ao autenticar na SyncPay", code="NETWORK") from exc
    data = _json(resp)
    token = str(data.get("access_token") or "").strip()
    if resp.status_code != 200 or not token:
        log.warning("syncpay auth-token failed status=%s", resp.status_code)
        raise SyncPayError("Credenciais da SyncPay recusadas", code="AUTH_FAILED", status=resp.status_code)
    try:
        ttl = int(data.get("expires_in") or 3600)
    except (TypeError, ValueError):
        ttl = 3600
    return token, ttl


def _access_token(*, force: bool = False) -> str:
    """Token Bearer de 1 h. A SyncPay pede para gerar outro só quando o anterior expirar."""
    if not configured():
        raise SyncPayError("SyncPay não configurada", code="NOT_CONFIGURED")
    now = time.time()
    with _token_lock:
        if not force and _token_cache["value"] and _token_cache["exp"] > now:
            return str(_token_cache["value"])
        client = _redis()
        if client is not None and not force:
            try:
                cached = client.get("syncpay:access_token")
                ttl = client.ttl("syncpay:access_token")
                if cached and ttl and ttl > 0:
                    _token_cache.update(value=cached.decode(), exp=now + ttl)
                    return cached.decode()
            except Exception:
                pass
        token, ttl = _fetch_token()
        keep = max(60, ttl - 120)
        _token_cache.update(value=token, exp=now + keep)
        if client is not None:
            try:
                client.set("syncpay:access_token", token, ex=keep)
            except Exception:
                pass
        return token


def _request(method: str, path: str, *, json_body: dict | None = None) -> httpx.Response:
    for attempt in (1, 2):
        token = _access_token(force=attempt == 2)
        try:
            with httpx.Client(timeout=30.0) as client:
                resp = client.request(
                    method,
                    f"{_base()}{path}",
                    headers={
                        "Accept": "application/json",
                        "Content-Type": "application/json",
                        "Authorization": f"Bearer {token}",
                    },
                    json=json_body,
                )
        except httpx.HTTPError as exc:
            raise SyncPayError("Falha de rede na SyncPay", code="NETWORK") from exc
        if resp.status_code == 401 and attempt == 1:
            continue
        return resp
    return resp


def create_pix(
    *,
    amount: float,
    external_id: str,
    description: str,
    customer_name: str,
    customer_email: str,
) -> dict[str, Any]:
    """POST /cash-in. A rota não é idempotente: cada chamada cria outra cobrança."""
    amt = round(float(amount), 2)
    if amt < 1:
        raise SyncPayError("SyncPay exige valor mínimo de R$ 1,00", code="MIN_AMOUNT")
    payload: dict[str, Any] = {
        "amount": amt,
        "description": (description or "ZayonFlow")[:140],
        "client": {
            "name": ((customer_name or "").strip() or "Cliente ZayonFlow")[:120],
            "email": ((customer_email or "").strip() or "cliente@zayonflow.com")[:180],
        },
    }
    resp = _request("POST", "/cash-in", json_body=payload)
    data = _json(resp)
    if resp.status_code not in (200, 201):
        err = data.get("message") or data.get("error") or resp.text[:300]
        log.warning("syncpay cash-in failed status=%s err=%s", resp.status_code, err)
        raise SyncPayError(str(err), code="CREATE_FAILED", status=resp.status_code)
    pix = str(data.get("pix_code") or "").strip()
    identifier = str(data.get("identifier") or "").strip()
    if not pix or not identifier:
        raise SyncPayError("Resposta da SyncPay sem código PIX", code="BAD_RESPONSE", status=resp.status_code)
    return {
        "id": identifier,
        "external_id": external_id,
        "status": "pending",
        "amount": amt,
        "pix_copia_cola": pix,
        "qr_code_base64": None,
        "raw": data,
    }


EMBED_ORIGIN = "https://app.syncpayments.com.br"


WALLET_PREFIXES = ("apple_pay_token.", "google_pay_token.")


def card_installments(token: str, installments: int) -> int:
    return 1 if token.startswith(WALLET_PREFIXES) else max(1, min(12, int(installments or 1)))


def card_configured() -> bool:
    return configured() and bool((settings.syncpay_public_key or "").strip())


def card_embed_url(amount: float, parent_origin: str) -> str:
    cents = int(round(float(amount) * 100))
    pk = quote((settings.syncpay_public_key or "").strip(), safe="")
    return f"{EMBED_ORIGIN}/embed/{pk}?amount={cents}&parent_origin={quote(parent_origin, safe=':/')}"


def valid_cpf(raw: str) -> str:
    """Só dígitos se o CPF for válido; senão string vazia."""
    digits = "".join(ch for ch in str(raw or "") if ch.isdigit())
    if len(digits) != 11 or digits == digits[0] * 11:
        return ""
    for size in (9, 10):
        total = sum(int(digits[i]) * (size + 1 - i) for i in range(size))
        check = (total * 10) % 11 % 10
        if check != int(digits[size]):
            return ""
    return digits


_CARD_ERRORS = {
    403: "Cartão recusado pela análise antifraude. Tente outro cartão ou pague no PIX.",
    409: "Este cartão já foi usado nesta tentativa. Preencha o cartão de novo.",
    422: "Pagamento recusado. Confira os dados do cartão ou tente outro.",
    429: "Muitas tentativas. Aguarde um minuto e tente de novo.",
}


def charge_card(
    *,
    amount: float,
    installments: int,
    card_token: str,
    customer_name: str,
    customer_email: str,
    cpf: str,
    ip: str,
    user_agent: str,
    page_url: str,
    metadata: dict[str, Any],
) -> Optional[str]:
    """POST /credit-card. Devolve `transaction_id` (pode ser None: aguardar o webhook).

    `200` só quer dizer cobrança submetida. Nunca retentar depois de um `200` ou `500`.
    """
    token = (card_token or "").strip()
    if not token.startswith(("card_token.", *WALLET_PREFIXES)):
        raise SyncPayError("Token de cartão inválido", code="BAD_TOKEN")
    inst = card_installments(token, installments)
    payload: dict[str, Any] = {
        "amount": round(float(amount), 2),
        "installments": inst,
        "description": "ZayonFlow",
        "card": {"token": token},
        "client": {
            "name": ((customer_name or "").strip() or "Cliente ZayonFlow")[:120],
            "email": ((customer_email or "").strip() or "cliente@zayonflow.com")[:180],
            "document": {"type": "cpf", "number": cpf},
        },
        "device": {
            "ip": ip,
            "user_agent": (user_agent or "unknown")[:500],
            "page_url": page_url,
            "metadata": metadata or {"source": "zayonflow"},
        },
    }
    resp = _request("POST", "/credit-card", json_body=payload)
    data = _json(resp)
    if resp.status_code == 200:
        inner = data.get("data") if isinstance(data.get("data"), dict) else data
        tx = str(inner.get("transaction_id") or "").strip()
        return tx or None
    log.warning("syncpay credit-card failed status=%s", resp.status_code)
    if resp.status_code >= 500:
        raise SyncPayError(
            "A SyncPay não respondeu a tempo. Não pague de novo: aguarde alguns minutos.",
            code="CARD_UNKNOWN",
            status=resp.status_code,
        )
    msg = _CARD_ERRORS.get(resp.status_code) or "Não foi possível cobrar no cartão."
    raise SyncPayError(msg, code="CARD_FAILED", status=resp.status_code)


def fetch_transaction(identifier: str) -> dict[str, Any]:
    """GET /transaction/{identifier} → {status, amount, currency, reference_id}.

    Gasta uma das 5 consultas permitidas por transação: chamar só como contingência.
    """
    ident = (identifier or "").strip()
    if not ident:
        raise SyncPayError("identifier ausente", code="NO_ID")
    resp = _request("GET", f"/transaction/{quote(ident, safe='')}")
    data = _json(resp)
    if resp.status_code != 200:
        raise SyncPayError("Consulta SyncPay indisponível", code="LOOKUP_FAILED", status=resp.status_code)
    raw = data.get("data") if isinstance(data.get("data"), dict) else data
    return {
        "status": str(raw.get("status") or "").strip().lower(),
        "amount": raw.get("amount"),
        "currency": str(raw.get("currency") or "").strip(),
        "reference_id": str(raw.get("reference_id") or ident).strip(),
    }


def verify_signature(raw_body: bytes, header: str | None, secret: str | None = None) -> bool:
    """X-SyncPay-Signature `t=<unix>,v1=<hex>` = HMAC-SHA256 de `{t}.{corpo bruto}`."""
    key = (secret if secret is not None else settings.syncpay_webhook_secret or "").strip()
    if not key or not header:
        return False
    parts: dict[str, str] = {}
    for chunk in str(header).split(","):
        k, _, v = chunk.strip().partition("=")
        if k:
            parts[k] = v
    t = parts.get("t", "")
    v1 = parts.get("v1", "")
    try:
        ts = int(t)
    except ValueError:
        return False
    if not v1 or abs(time.time() - ts) > SIGNATURE_TOLERANCE_SEC:
        return False
    expected = hmac.new(key.encode(), f"{t}.".encode() + raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, v1)


def parse_transaction_event(body: dict[str, Any]) -> dict[str, Any]:
    tx = body.get("transaction") if isinstance(body.get("transaction"), dict) else {}
    return {
        "event": str(body.get("event") or "").strip(),
        "event_id": str(body.get("event_id") or "").strip(),
        "reference_id": str(tx.get("reference_id") or "").strip(),
        "status": str(tx.get("status") or "").strip().lower(),
        "amount": tx.get("amount"),
        "currency": str(tx.get("currency") or "").strip(),
    }


def create_webhook(url: str, *, title: str = "ZayonFlow planos") -> dict[str, Any]:
    """Cadastra o webhook `transaction`. O `token` (segredo) só aparece nesta resposta."""
    resp = _request(
        "POST",
        "/webhooks",
        json_body={"title": title, "url": url, "event": "transaction", "trigger_all_products": True},
    )
    data = _json(resp)
    if resp.status_code not in (200, 201):
        err = data.get("message") or data.get("error") or resp.text[:300]
        raise SyncPayError(str(err), code="WEBHOOK_FAILED", status=resp.status_code)
    return data


def consult_allowed(payment_id: int, *, bucket: str, limit: int, gap_sec: int) -> bool:
    """Reparte as 5 consultas da SyncPay entre o poll do checkout e o webhook."""
    client = _redis()
    if client is None:
        return False
    try:
        if not client.set(f"syncpay:gap:{bucket}:{payment_id}", "1", nx=True, ex=gap_sec):
            return False
        n = client.incr(f"syncpay:n:{bucket}:{payment_id}")
        client.expire(f"syncpay:n:{bucket}:{payment_id}", 7 * 86400)
        return int(n) <= limit
    except Exception:
        return False


def is_paid(status: Optional[str]) -> bool:
    return str(status or "").strip().lower() == "completed"
