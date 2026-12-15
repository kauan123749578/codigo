"""Conversão de datas UTC (naive) para horário de Brasília."""
from __future__ import annotations

import datetime as dt
from zoneinfo import ZoneInfo

BRT = ZoneInfo("America/Sao_Paulo")
DEFAULT_FMT = "%d/%m/%Y %H:%M"

MONTHS_PT = [
    "janeiro", "fevereiro", "março", "abril", "maio", "junho",
    "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
]

WEEKDAYS_PT = [
    "segunda-feira",
    "terça-feira",
    "quarta-feira",
    "quinta-feira",
    "sexta-feira",
    "sábado",
    "domingo",
]


def format_date_header() -> str:
    """Ex.: '4 DE JULHO DE 2026' em BRT (uppercase)."""
    now = brt_now()
    month = MONTHS_PT[now.month - 1].upper()
    return f"{now.day} DE {month} DE {now.year}"


def format_overview_stamp() -> str:
    """Ex.: 'Segunda-feira, 14 de dezembro · atualizado às 23:05' (BRT)."""
    now = brt_now()
    weekday = WEEKDAYS_PT[now.weekday()].capitalize()
    month = MONTHS_PT[now.month - 1]
    return f"{weekday}, {now.day} de {month} · atualizado às {now.strftime('%H:%M')}"


def days_until_christmas() -> int:
    """Dias até 25/12 (BRT). Se já passou, conta pro próximo ano."""
    today = brt_now().date()
    target = dt.date(today.year, 12, 25)
    if today > target:
        target = dt.date(today.year + 1, 12, 25)
    return (target - today).days


def relative_time_brt(value: dt.datetime | None) -> str:
    """'agora', 'há 1 min', 'há 2 h' — relativo ao agora BRT."""
    if value is None:
        return ""
    if value.tzinfo is None:
        value = value.replace(tzinfo=dt.timezone.utc)
    now = brt_now()
    local = value.astimezone(BRT)
    sec = int((now - local).total_seconds())
    if sec < 0:
        sec = 0
    if sec < 45:
        return "agora"
    if sec < 3600:
        m = max(1, sec // 60)
        return f"há {m} min"
    if sec < 86400:
        h = max(1, sec // 3600)
        return f"há {h} h"
    d = max(1, sec // 86400)
    return f"há {d} d"


def _greeting_from_hour(hour: int) -> str:
    if hour < 6:
        return "Boa madrugada"
    if hour < 12:
        return "Bom dia"
    if hour < 18:
        return "Boa tarde"
    return "Boa noite"


def to_brt(value: dt.datetime | None, fmt: str = DEFAULT_FMT) -> str:
    """Converte datetime UTC naive (ou aware) para string em BRT."""
    if value is None:
        return "—"
    if value.tzinfo is None:
        value = value.replace(tzinfo=dt.timezone.utc)
    local = value.astimezone(BRT)
    return local.strftime(fmt)


def brt_now() -> dt.datetime:
    """Datetime aware em BRT (útil para saudação)."""
    return dt.datetime.now(BRT)


def greeting_period() -> str:
    """Retorna saudação conforme horário BRT."""
    return _greeting_from_hour(brt_now().hour)


def greeting_for_user(username: str, display_name: str | None = None) -> str:
    """Retorna 'Bom dia/tarde/noite/madrugada, {nome}'."""
    name = (display_name or username).strip()
    return f"{_greeting_from_hour(brt_now().hour)}, {name}"
