"""Isola o pytest do banco e das chaves locais."""
from __future__ import annotations

import os
import tempfile
from pathlib import Path

_TEST_DB = Path(tempfile.gettempdir()) / "zayonflow-pytest-billing.db"
if _TEST_DB.exists():
    _TEST_DB.unlink()

os.environ["APP_ENV"] = "development"
os.environ["DATABASE_URL"] = "sqlite:///" + _TEST_DB.as_posix()
os.environ["SECRET_KEY"] = "pytest-secret-key-not-for-production-use"
os.environ["WIINPAY_API_KEY"] = "pytest-wiinpay-key"
os.environ["WIINPAY_WEBHOOK_TOKEN"] = ""
os.environ["WIINPAY_LEGACY_WEBHOOK_HOURS"] = "48"
os.environ["TICHUPAY_API_KEY"] = ""
os.environ["TICHUPAY_WEBHOOK_SECRET"] = ""
os.environ["TICHUPAY_WEBHOOK_ENABLED"] = "false"
os.environ["PUBLIC_BASE_URL"] = "https://example.test"
os.environ["BOOTSTRAP_ADMIN_USERNAME"] = ""
os.environ["BOOTSTRAP_ADMIN_PASSWORD"] = ""
