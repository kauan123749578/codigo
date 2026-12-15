"""Envio de e-mail transacional — Resend (API) com fallback SMTP."""
from __future__ import annotations

import html as html_lib
import logging
from typing import Any, Optional

import httpx

from app.config import settings

log = logging.getLogger(__name__)

RESEND_API = "https://api.resend.com/emails"


def resend_configured() -> bool:
    return bool((settings.resend_api_key or "").strip() and _from_address())


def smtp_configured() -> bool:
    return bool(
        settings.smtp_host.strip()
        and _from_address()
        and settings.smtp_user.strip()
        and settings.smtp_password.strip()
    )


def email_configured() -> bool:
    return resend_configured() or smtp_configured()


def _from_address() -> str:
    return (
        (settings.email_from or "").strip()
        or (settings.smtp_from or "").strip()
    )


def app_base_url(fallback: str = "") -> str:
    base = (
        (settings.app_base_url or "").strip()
        or (settings.public_base_url or "").strip()
        or (fallback or "").strip()
    )
    return base.rstrip("/")


def _brand_wrap(*, title: str, body_html: str) -> str:
    return f"""<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{html_lib.escape(title)}</title></head>
<body style="margin:0;padding:0;background:#050505;color:#f4f4f5;font-family:Outfit,Segoe UI,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#050505;padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" style="max-width:520px;border:1px solid rgba(255,255,255,0.12);border-radius:16px;background:rgba(255,255,255,0.03);padding:28px 24px;">
        <tr><td style="font-size:13px;letter-spacing:0.14em;text-transform:uppercase;color:#a1a1aa;padding-bottom:12px;">ZayonFlow</td></tr>
        <tr><td style="font-size:22px;font-weight:700;letter-spacing:-0.02em;padding-bottom:16px;">{html_lib.escape(title)}</td></tr>
        <tr><td style="font-size:15px;line-height:1.55;color:#d4d4d8;">{body_html}</td></tr>
        <tr><td style="padding-top:28px;font-size:12px;color:#71717a;">© ZayonFlow</td></tr>
      </table>
    </td></tr>
  </table>
</body></html>"""


def _cta(url: str, label: str) -> str:
    safe = html_lib.escape(url, quote=True)
    return (
        f'<p style="margin:28px 0 12px;"><a href="{safe}" '
        f'style="display:inline-block;background:#fff;color:#000;text-decoration:none;'
        f'font-weight:600;padding:12px 22px;border-radius:12px;">{html_lib.escape(label)}</a></p>'
        f'<p style="font-size:12px;color:#71717a;word-break:break-all;">Se o botão não abrir: '
        f'<a href="{safe}" style="color:#e4e4e7;">{html_lib.escape(url)}</a></p>'
    )


def send_email(
    *,
    to: str,
    subject: str,
    body_text: str,
    body_html: str | None = None,
) -> tuple[bool, str, Optional[str]]:
    """Retorna (ok, provider, provider_id_or_error). Não levanta."""
    to_addr = (to or "").strip()
    if not to_addr:
        return False, "none", "empty_to"
    if resend_configured():
        return _send_resend(to=to_addr, subject=subject, body_text=body_text, body_html=body_html)
    if smtp_configured():
        ok = _send_smtp(to=to_addr, subject=subject, body_text=body_text, body_html=body_html)
        return ok, "smtp", None if ok else "smtp_failed"
    log.warning("E-mail não configurado (Resend/SMTP) — não enviado para %s", to_addr)
    return False, "none", "not_configured"


def _send_resend(
    *, to: str, subject: str, body_text: str, body_html: str | None
) -> tuple[bool, str, Optional[str]]:
    payload: dict[str, Any] = {
        "from": _from_address(),
        "to": [to],
        "subject": subject,
        "text": body_text,
    }
    if body_html:
        payload["html"] = body_html
    try:
        with httpx.Client(timeout=30.0) as client:
            resp = client.post(
                RESEND_API,
                headers={
                    "Authorization": f"Bearer {settings.resend_api_key.strip()}",
                    "Content-Type": "application/json",
                },
                json=payload,
            )
        data = {}
        try:
            data = resp.json()
        except Exception:
            pass
        if resp.status_code in (200, 201):
            return True, "resend", str(data.get("id") or "") or None
        err = str(data.get("message") or data.get("error") or resp.text[:200])
        log.warning("Resend falhou status=%s err=%s", resp.status_code, err)
        return False, "resend", err
    except Exception as exc:
        log.warning("Resend network error: %s", exc)
        return False, "resend", str(exc)[:200]


def _send_smtp(*, to: str, subject: str, body_text: str, body_html: str | None) -> bool:
    import smtplib
    from email.message import EmailMessage

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = _from_address()
    msg["To"] = to
    msg.set_content(body_text)
    if body_html:
        msg.add_alternative(body_html, subtype="html")
    try:
        with smtplib.SMTP(settings.smtp_host.strip(), int(settings.smtp_port or 587), timeout=30) as smtp:
            if settings.smtp_use_tls:
                smtp.starttls()
            if settings.smtp_user.strip():
                smtp.login(settings.smtp_user.strip(), settings.smtp_password)
            smtp.send_message(msg)
        return True
    except Exception as exc:
        log.warning("Falha SMTP para %s: %s", to, exc)
        return False


def send_password_reset_email(*, to: str, username: str, reset_url: str) -> bool:
    subject = "Redefinição de senha — ZayonFlow"
    name = html_lib.escape(username)
    body = (
        f"Olá, {username}!\n\n"
        f"Recebemos um pedido para redefinir a senha da sua conta ZayonFlow.\n\n"
        f"Abra este link (válido por 1 hora):\n{reset_url}\n\n"
        f"Se você não pediu isso, ignore este e-mail.\n"
    )
    inner = (
        f"<p>Olá, <strong>{name}</strong>!</p>"
        f"<p>Recebemos um pedido para redefinir a senha da sua conta.</p>"
        f"{_cta(reset_url, 'Redefinir senha')}"
        f"<p>O link vale por <strong>1 hora</strong>. Se você não pediu isso, ignore este e-mail.</p>"
    )
    ok, _, _ = send_email(
        to=to,
        subject=subject,
        body_text=body,
        body_html=_brand_wrap(title="Redefinição de senha", body_html=inner),
    )
    return ok


def send_signup_approved_email(*, to: str, username: str, login_url: str) -> bool:
    subject = "Sua conta ZayonFlow foi aprovada"
    body = (
        f"Olá!\n\nSeu pedido de acesso ao ZayonFlow foi aprovado.\n"
        f"Usuário: {username}\n\nEntre em: {login_url}\n"
    )
    inner = (
        f"<p>Seu pedido de acesso foi <strong>aprovado</strong>.</p>"
        f"<p>Usuário: <code>{html_lib.escape(username)}</code></p>"
        f"{_cta(login_url, 'Entrar no painel')}"
    )
    ok, _, _ = send_email(
        to=to,
        subject=subject,
        body_text=body,
        body_html=_brand_wrap(title="Conta aprovada", body_html=inner),
    )
    return ok


def send_welcome_activation_email(
    *,
    to: str,
    customer_name: str,
    plan_name: str,
    activate_url: str,
    minutes_valid: int = 30,
) -> tuple[bool, str, Optional[str]]:
    subject = "Bem-vindo à ZayonFlow! Ative sua conta."
    name = customer_name.strip() or "cliente"
    body = (
        f"Olá, {name}!\n\n"
        f"Pagamento confirmado — plano {plan_name}.\n\n"
        f"Crie sua senha neste link (válido por {minutes_valid} minutos):\n"
        f"{activate_url}\n\n"
        f"Se você não fez esta compra, fale com o suporte.\n"
    )
    inner = (
        f"<p>Olá, <strong>{html_lib.escape(name)}</strong>!</p>"
        f"<p>Confirmamos o pagamento do plano <strong>{html_lib.escape(plan_name)}</strong>.</p>"
        f"<p>Para acessar a plataforma, crie sua senha agora:</p>"
        f"{_cta(activate_url, 'Criar minha senha')}"
        f"<p style=\"font-size:13px;color:#a1a1aa;\">Este link expira em "
        f"<strong>{minutes_valid} minutos</strong> e só pode ser usado uma vez.</p>"
    )
    return send_email(
        to=to,
        subject=subject,
        body_text=body,
        body_html=_brand_wrap(title="Bem-vindo à ZayonFlow", body_html=inner),
    )


def send_account_ready_email(*, to: str, customer_name: str, login_url: str) -> tuple[bool, str, Optional[str]]:
    subject = "Sua conta ZayonFlow está pronta!"
    name = customer_name.strip() or "cliente"
    body = (
        f"Olá, {name}!\n\n"
        f"Sua senha foi criada com sucesso. Acesse a plataforma:\n{login_url}\n"
    )
    inner = (
        f"<p>Olá, <strong>{html_lib.escape(name)}</strong>!</p>"
        f"<p>Sua senha foi definida. Sua conta está pronta para uso.</p>"
        f"{_cta(login_url, 'Acessar plataforma')}"
    )
    return send_email(
        to=to,
        subject=subject,
        body_text=body,
        body_html=_brand_wrap(title="Conta pronta", body_html=inner),
    )
