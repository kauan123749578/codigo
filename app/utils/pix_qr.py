"""Gera QR Code PIX (data URI) a partir do copia e cola."""
from __future__ import annotations

import base64
import io
import logging

log = logging.getLogger(__name__)


def pix_qr_data_uri(pix_copia_cola: str, *, box_size: int = 8, border: int = 2) -> str | None:
    """Retorna data:image/png;base64,... ou None se falhar."""
    text = (pix_copia_cola or "").strip()
    if len(text) < 20:
        return None
    try:
        import qrcode
    except ImportError:
        log.warning("pacote qrcode ausente — instale qrcode[pil]")
        return None
    try:
        qr = qrcode.QRCode(
            version=None,
            error_correction=qrcode.constants.ERROR_CORRECT_M,
            box_size=max(4, int(box_size)),
            border=max(1, int(border)),
        )
        qr.add_data(text)
        qr.make(fit=True)
        img = qr.make_image(fill_color="black", back_color="white")
        buf = io.BytesIO()
        img.save(buf, format="PNG")
        b64 = base64.b64encode(buf.getvalue()).decode("ascii")
        return f"data:image/png;base64,{b64}"
    except Exception as exc:
        log.warning("falha ao gerar QR PIX: %s", exc)
        return None
