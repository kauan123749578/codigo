import random
import secrets
import sqlite3
import string
from contextlib import contextmanager
from datetime import datetime, timedelta
from pathlib import Path

DB_PATH = Path(__file__).resolve().parent.parent / "data.db"

DEMO_USER_ID = 1

SERVICES = [
    ("ig", "Instagram", 210),
    ("dc", "Discord", 150),
    ("fb", "Facebook", 210),
    ("tt", "TikTok", 150),
    ("gpt", "ChatGPT", 160),
    ("x", "Twitter / X", 150),
]

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    balance_cents INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS services (
    code TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    price_cents INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    service_code TEXT NOT NULL REFERENCES services(code),
    email TEXT NOT NULL,
    status TEXT NOT NULL,
    price_cents INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    code_ready_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS otp_codes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id TEXT NOT NULL REFERENCES orders(id),
    code TEXT NOT NULL,
    received_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS deposits (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    amount_cents INTEGER NOT NULL,
    pix_code TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL
);
"""


def now() -> datetime:
    return datetime.now().replace(microsecond=0)


@contextmanager
def connect():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db() -> None:
    with connect() as db:
        db.executescript(SCHEMA)
        if db.execute("SELECT 1 FROM users WHERE id = ?", (DEMO_USER_ID,)).fetchone():
            return
        db.execute(
            "INSERT INTO users (id, name, balance_cents) VALUES (?, ?, ?)",
            (DEMO_USER_ID, "Demo", 4844),
        )
        db.executemany("INSERT INTO services (code, name, price_cents) VALUES (?, ?, ?)", SERVICES)
        created = now() - timedelta(minutes=3)
        db.execute(
            "INSERT INTO orders VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (
                "1o31nhe57p",
                DEMO_USER_ID,
                "ig",
                "temp17954453692170@gmail.com",
                "completed",
                210,
                created.isoformat(),
                created.isoformat(),
            ),
        )
        db.execute(
            "INSERT INTO otp_codes (order_id, code, received_at) VALUES (?, ?, ?)",
            ("1o31nhe57p", "860452", (created + timedelta(seconds=10)).isoformat()),
        )


def _order_id() -> str:
    alphabet = string.ascii_lowercase + string.digits
    return "".join(secrets.choice(alphabet) for _ in range(10))


def get_user(db, user_id: int = DEMO_USER_ID):
    return db.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()


def list_services(db):
    return db.execute("SELECT * FROM services ORDER BY price_cents DESC, name").fetchall()


def get_stats(db, user_id: int = DEMO_USER_ID) -> dict:
    user = get_user(db, user_id)
    today = now().date().isoformat()
    orders = db.execute("SELECT COUNT(*) FROM orders WHERE user_id = ?", (user_id,)).fetchone()[0]
    waiting = db.execute(
        "SELECT COUNT(*) FROM orders WHERE user_id = ? AND status = 'waiting_code'", (user_id,)
    ).fetchone()[0]
    codes_today = db.execute(
        """SELECT COUNT(*) FROM otp_codes c JOIN orders o ON o.id = c.order_id
           WHERE o.user_id = ? AND substr(c.received_at, 1, 10) = ?""",
        (user_id, today),
    ).fetchone()[0]
    return {
        "balance_cents": user["balance_cents"],
        "orders": orders,
        "codes_today": codes_today,
        "waiting": waiting,
    }


def serialize_order(db, row) -> dict | None:
    if row is None:
        return None
    service = db.execute("SELECT * FROM services WHERE code = ?", (row["service_code"],)).fetchone()
    codes = db.execute(
        "SELECT code, received_at FROM otp_codes WHERE order_id = ? ORDER BY received_at DESC",
        (row["id"],),
    ).fetchall()
    return {
        "id": row["id"],
        "service_code": row["service_code"],
        "service_name": service["name"],
        "email": row["email"],
        "status": row["status"],
        "price_cents": row["price_cents"],
        "created_at": row["created_at"],
        "codes": [dict(c) for c in codes],
    }


def latest_order(db, user_id: int = DEMO_USER_ID) -> dict | None:
    row = db.execute(
        "SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 1", (user_id,)
    ).fetchone()
    return serialize_order(db, row)


class InsufficientBalance(Exception):
    pass


def create_order(db, service_code: str, user_id: int = DEMO_USER_ID) -> dict:
    service = db.execute("SELECT * FROM services WHERE code = ?", (service_code,)).fetchone()
    if service is None:
        raise KeyError(service_code)
    debited = db.execute(
        "UPDATE users SET balance_cents = balance_cents - ? WHERE id = ? AND balance_cents >= ?",
        (service["price_cents"], user_id, service["price_cents"]),
    ).rowcount
    if not debited:
        raise InsufficientBalance()
    created = now()
    order_id = _order_id()
    email = f"temp{random.randint(10**13, 10**14 - 1)}@gmail.com"
    # Simula o fornecedor: o código chega entre 6 e 14 segundos depois da compra.
    ready = created + timedelta(seconds=random.randint(6, 14))
    db.execute(
        "INSERT INTO orders VALUES (?, ?, ?, ?, 'waiting_code', ?, ?, ?)",
        (
            order_id,
            user_id,
            service_code,
            email,
            service["price_cents"],
            created.isoformat(),
            ready.isoformat(),
        ),
    )
    row = db.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
    return serialize_order(db, row)


def check_otp(db, order_id: str, user_id: int = DEMO_USER_ID) -> dict | None:
    row = db.execute(
        "SELECT * FROM orders WHERE id = ? AND user_id = ?", (order_id, user_id)
    ).fetchone()
    if row is None:
        return None
    if row["status"] == "waiting_code" and now() >= datetime.fromisoformat(row["code_ready_at"]):
        code = f"{random.randint(0, 999999):06d}"
        db.execute(
            "INSERT INTO otp_codes (order_id, code, received_at) VALUES (?, ?, ?)",
            (order_id, code, now().isoformat()),
        )
        db.execute("UPDATE orders SET status = 'completed' WHERE id = ?", (order_id,))
        row = db.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
    return serialize_order(db, row)


def search(db, query: str, user_id: int = DEMO_USER_ID) -> list[dict]:
    like = f"%{query}%"
    rows = db.execute(
        """SELECT DISTINCT o.* FROM orders o LEFT JOIN otp_codes c ON c.order_id = o.id
           WHERE o.user_id = ? AND (o.id LIKE ? OR o.email LIKE ? OR c.code LIKE ?)
           ORDER BY o.created_at DESC LIMIT 8""",
        (user_id, like, like, like),
    ).fetchall()
    return [serialize_order(db, r) for r in rows]


def create_deposit(db, amount_cents: int, user_id: int = DEMO_USER_ID) -> dict:
    deposit_id = secrets.token_hex(6)
    pix_code = (
        "00020126580014br.gov.bcb.pix0136"
        + secrets.token_hex(18)
        + f"5204000053039865406{amount_cents / 100:.2f}5802BR5909OTP GMAIL6009SAO PAULO"
    )
    db.execute(
        "INSERT INTO deposits VALUES (?, ?, ?, ?, 'pending', ?)",
        (deposit_id, user_id, amount_cents, pix_code, now().isoformat()),
    )
    return {"id": deposit_id, "amount_cents": amount_cents, "pix_code": pix_code, "status": "pending"}


def confirm_deposit(db, deposit_id: str, user_id: int = DEMO_USER_ID) -> dict | None:
    row = db.execute(
        "SELECT * FROM deposits WHERE id = ? AND user_id = ?", (deposit_id, user_id)
    ).fetchone()
    if row is None:
        return None
    paid = db.execute(
        "UPDATE deposits SET status = 'paid' WHERE id = ? AND status = 'pending'", (deposit_id,)
    ).rowcount
    if paid:
        db.execute(
            "UPDATE users SET balance_cents = balance_cents + ? WHERE id = ?",
            (row["amount_cents"], user_id),
        )
    return {"id": deposit_id, "status": "paid", "amount_cents": row["amount_cents"]}
