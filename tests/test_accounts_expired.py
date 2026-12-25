import json

import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session

from app.routes.accounts import (
    MoveFoldersBody,
    _revoke_meta_account,
    connected_accounts_state,
    delete_account_folder,
    move_accounts_folder,
)
from core.database import Base, _sqlite_migrate
from models.models import AccountFolder, Automation, InstagramAccount, User


@pytest.fixture
def account_setup():
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        user = User(username="dono", password_hash="test")
        other = User(username="outro", password_hash="test")
        db.add_all([user, other])
        db.flush()
        folder = AccountFolder(user_id=user.id, name="Cliente")
        db.add(folder)
        db.flush()
        account = InstagramAccount(
            user_id=user.id, username="perfil", folder_id=folder.id, provider="meta",
            meta_ig_user_id="ig-test", encrypted_meta_access_token="fake-token",
        )
        db.add_all([account, InstagramAccount(user_id=other.id, username="privado")])
        db.commit()
        yield db, user, folder, account


def test_expiry_moves_once_and_reconnect_restores_folder(account_setup):
    db, user, folder, account = account_setup
    for _ in range(2):
        account.status = "needs_login"
        db.commit()
        assert account.status == "expired"
        assert account.auto_moved_to_expired_folder is True
        assert account.folder_id is None
        assert account.previous_folder_id == folder.id

    state = json.loads(connected_accounts_state(db, user).body)
    assert state == {"accounts": [[account.id, "expired", None]]}
    with pytest.raises(HTTPException) as failure:
        move_accounts_folder(MoveFoldersBody(account_ids=[account.id], folder_id=folder.id), db, user)
    assert failure.value.status_code == 409

    account.status = "active"
    db.commit()
    assert account.folder_id == folder.id
    assert account.previous_folder_id is None
    assert account.auto_moved_to_expired_folder is False


def test_reconnect_with_deleted_previous_folder(account_setup):
    db, user, folder, account = account_setup
    account.status = "expired"
    db.commit()
    delete_account_folder(folder.id, db, user)
    account.status = "active"
    db.commit()
    assert account.folder_id is None
    assert account.previous_folder_id is None


def test_deauthorization_keeps_automation_links_and_deletion_removes_them(account_setup):
    db, user, folder, account = account_setup
    auto = Automation(user_id=user.id, name="Reels", video_key="test.mp4", accounts=[account])
    db.add(auto)
    db.commit()
    _revoke_meta_account(db, ig_user_id="ig-test", confirmation_code="deauth-test", retain_for_reconnect=True)
    assert account.status == "expired"
    assert account.encrypted_meta_access_token is None
    assert account.previous_folder_id == folder.id
    assert auto.accounts == [account]

    _revoke_meta_account(db, ig_user_id="ig-test", confirmation_code="delete-test")
    assert account.status == "deleted"
    assert auto.accounts == []


def test_legacy_expiry_is_migrated_without_overwriting_previous_folder(account_setup):
    db, _, folder, account = account_setup
    for _ in range(2):
        db.execute(
            text("UPDATE instagram_accounts SET status = 'needs_login' WHERE id = :id"),
            {"id": account.id},
        )
        db.commit()
        _sqlite_migrate(db.get_bind())
        db.refresh(account)
        assert account.status == "expired"
        assert account.folder_id is None
        assert account.previous_folder_id == folder.id
