from contextlib import asynccontextmanager
from datetime import datetime
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from pydantic import BaseModel, Field

from . import database as dbm

BASE_DIR = Path(__file__).resolve().parent.parent

MONTHS = [
    "janeiro", "fevereiro", "março", "abril", "maio", "junho",
    "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
]


@asynccontextmanager
async def lifespan(_: FastAPI):
    dbm.init_db()
    yield


app = FastAPI(title="OTP Gmail", lifespan=lifespan)
app.mount("/static", StaticFiles(directory=BASE_DIR / "static"), name="static")
templates = Jinja2Templates(directory=BASE_DIR / "templates")


def brl(cents: int) -> str:
    value = f"{cents / 100:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return f"R$ {value}"


def fmt_datetime(iso: str) -> str:
    return datetime.fromisoformat(iso).strftime("%d/%m/%Y, %H:%M")


def fmt_time(iso: str) -> str:
    return datetime.fromisoformat(iso).strftime("%H:%M:%S")


templates.env.filters["brl"] = brl
templates.env.filters["datetime"] = fmt_datetime
templates.env.filters["time"] = fmt_time


def greeting(hour: int) -> str:
    if hour < 12:
        return "Bom dia"
    if hour < 18:
        return "Boa tarde"
    return "Boa noite"


@app.get("/", response_class=HTMLResponse)
def index(request: Request):
    today = dbm.now()
    with dbm.connect() as db:
        context = {
            "user": dict(dbm.get_user(db)),
            "stats": dbm.get_stats(db),
            "services": [dict(s) for s in dbm.list_services(db)],
            "order": dbm.latest_order(db),
        }
    context["greeting"] = greeting(today.hour)
    context["date_label"] = f"{today.day} de {MONTHS[today.month - 1]} de {today.year}"
    return templates.TemplateResponse(request, "index.html", context)


@app.get("/api/stats")
def api_stats():
    with dbm.connect() as db:
        return dbm.get_stats(db)


@app.get("/api/services")
def api_services():
    with dbm.connect() as db:
        return [dict(s) for s in dbm.list_services(db)]


@app.get("/api/order")
def api_latest_order():
    with dbm.connect() as db:
        return {"order": dbm.latest_order(db)}


class OrderIn(BaseModel):
    service_code: str = Field(min_length=1, max_length=16)


@app.post("/api/order", status_code=201)
def api_create_order(body: OrderIn):
    with dbm.connect() as db:
        try:
            order = dbm.create_order(db, body.service_code)
        except KeyError:
            raise HTTPException(404, "Serviço não encontrado")
        except dbm.InsufficientBalance:
            raise HTTPException(402, "Saldo insuficiente. Adicione saldo via PIX.")
        return {"order": order, "stats": dbm.get_stats(db)}


@app.get("/api/otp/check")
def api_check_otp(order_id: str):
    with dbm.connect() as db:
        order = dbm.check_otp(db, order_id)
        if order is None:
            raise HTTPException(404, "Pedido não encontrado")
        return {"order": order, "stats": dbm.get_stats(db)}


@app.get("/api/search")
def api_search(q: str = ""):
    q = q.strip()
    if len(q) < 2:
        return {"results": []}
    with dbm.connect() as db:
        return {"results": dbm.search(db, q)}


class DepositIn(BaseModel):
    amount_cents: int = Field(ge=500, le=500_000)


@app.post("/api/deposit", status_code=201)
def api_create_deposit(body: DepositIn):
    with dbm.connect() as db:
        return dbm.create_deposit(db, body.amount_cents)


@app.post("/api/deposit/{deposit_id}/confirm")
def api_confirm_deposit(deposit_id: str):
    with dbm.connect() as db:
        deposit = dbm.confirm_deposit(db, deposit_id)
        if deposit is None:
            raise HTTPException(404, "Depósito não encontrado")
        return {"deposit": deposit, "stats": dbm.get_stats(db)}
