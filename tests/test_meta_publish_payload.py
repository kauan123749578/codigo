"""Payloads de publicação alinhados à documentação atual da Meta."""
from core.meta_instagram import (
    _build_media_payload,
    carousel_child_payload,
    carousel_parent_payload,
)


def test_reel_payload_uses_documented_fields(monkeypatch):
    monkeypatch.setattr(
        "core.meta_instagram.public_media_url",
        lambda key: f"https://cdn.example/{key}",
    )
    body = _build_media_payload(
        access_token="token",
        ig_user_id="123",
        media_key="reel.mp4",
        content_type="reel",
        caption_text="oi",
        cover_url="https://cdn.example/capa.jpg",
        use_cover=True,
    )
    assert body["media_type"] == "REELS"
    assert body["video_url"] == "https://cdn.example/reel.mp4"
    assert body["share_to_feed"] == "true"
    assert body["caption"] == "oi"
    assert body["cover_url"] == "https://cdn.example/capa.jpg"
    assert "image_url" not in body


def test_story_and_photo_payloads(monkeypatch):
    monkeypatch.setattr(
        "core.meta_instagram.public_media_url",
        lambda key: f"https://cdn.example/{key}",
    )
    story = _build_media_payload(
        access_token="token",
        ig_user_id="123",
        media_key="story.jpg",
        content_type="story",
        caption_text="nao vai",
        cover_url=None,
        use_cover=False,
    )
    assert story["media_type"] == "STORIES"
    assert story["image_url"] == "https://cdn.example/story.jpg"
    assert "caption" not in story

    photo = _build_media_payload(
        access_token="token",
        ig_user_id="123",
        media_key="foto.jpg",
        content_type="photo",
        caption_text="feed",
        cover_url=None,
        use_cover=False,
    )
    assert photo["image_url"] == "https://cdn.example/foto.jpg"
    assert photo["caption"] == "feed"
    assert "media_type" not in photo


def test_carousel_payloads(monkeypatch):
    monkeypatch.setattr(
        "core.meta_instagram.public_media_url",
        lambda key: f"https://cdn.example/{key}",
    )
    image = carousel_child_payload(access_token="token", media_key="a.jpg")
    video = carousel_child_payload(access_token="token", media_key="b.mp4")
    parent = carousel_parent_payload(
        access_token="token",
        children=["11", "22"],
        caption_text="album",
    )
    assert image["is_carousel_item"] == "true"
    assert image["image_url"] == "https://cdn.example/a.jpg"
    assert "caption" not in image
    assert video["media_type"] == "VIDEO"
    assert video["video_url"] == "https://cdn.example/b.mp4"
    assert video["is_carousel_item"] == "true"
    assert parent["media_type"] == "CAROUSEL"
    assert parent["children"] == "11,22"
    assert parent["caption"] == "album"


def test_panel_username_rule():
    from app.routes.profile import normalize_panel_username
    from app.utils.account_activation import _USER_RE

    assert normalize_panel_username(" @WQPrime ") == "wqprime"
    assert _USER_RE.fullmatch("wqprime")
    assert _USER_RE.fullmatch("ab") is None
