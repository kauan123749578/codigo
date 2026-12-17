import json

from core.meta_instagram import (
    MetaInstagramError,
    _insight_metric,
    _json_or_error,
    _parse_insights_payload,
    fetch_ig_user_views,
    fetch_media_insights,
)


class _Resp:
    def __init__(self, status: int, payload: dict):
        self.status_code = status
        self.ok = status < 400
        self._payload = payload
        self.text = json.dumps(payload)

    def json(self):
        return self._payload


def test_parse_insights_keeps_zero_views():
    parsed = _parse_insights_payload(
        {
            "data": [
                {"name": "views", "values": [{"value": 0}]},
                {"name": "likes", "total_value": {"value": 4}},
            ]
        }
    )
    assert parsed["views"] == 0
    assert parsed["likes"] == 4
    assert _insight_metric(parsed, "views", "plays") == 0
    assert _insight_metric(parsed, "likes") == 4


def test_parse_insights_empty_dataset_has_no_views():
    parsed = _parse_insights_payload({"data": []})
    assert parsed == {}
    assert _insight_metric(parsed, "views") is None


def test_insights_permission_error_keeps_meta_message():
    response = _Resp(
        400,
        {
            "error": {
                "message": "(#10) Application does not have permission for this action",
                "type": "OAuthException",
                "code": 10,
            }
        },
    )
    try:
        _json_or_error(response, "Falha ao consultar insights")
    except MetaInstagramError as exc:
        assert exc.code == 10
        assert "instagram_content_publish" not in str(exc)
        assert "does not have permission" in str(exc)
    else:
        raise AssertionError("erro de insights deveria subir")


def test_publish_permission_error_still_explains_publish():
    response = _Resp(
        400,
        {
            "error": {
                "message": "(#10) Application does not have permission for this action",
                "type": "OAuthException",
                "code": 10,
            }
        },
    )
    try:
        _json_or_error(response, "Falha ao publicar container da Meta")
    except MetaInstagramError as exc:
        assert "instagram_content_publish" in str(exc)
        assert "does not have permission" in str(exc)
    else:
        raise AssertionError("erro de publicação deveria subir")


def test_fetch_media_insights_uses_views_and_not_deprecated_metrics(monkeypatch):
    calls = []

    def fake_http(method, url, **kwargs):
        params = kwargs.get("params") or {}
        calls.append(params.get("metric"))
        metric = str(params.get("metric") or "")
        if "plays" in metric or "impressions" in metric or "video_views" in metric:
            return _Resp(400, {"error": {"message": "deprecated", "code": 100}})
        data = []
        if "views" in metric.split(","):
            data.append({"name": "views", "values": [{"value": 17}]})
        if "reach" in metric.split(","):
            data.append({"name": "reach", "values": [{"value": 9}]})
        if "likes" in metric.split(","):
            data.append({"name": "likes", "values": [{"value": 3}]})
        return _Resp(200, {"data": data})

    monkeypatch.setattr("core.meta_instagram._http", fake_http)
    result = fetch_media_insights("token", "1790001", unified=False)
    assert result["play_count"] == 17
    assert result["reach"] == 9
    assert result["like_count"] == 3
    assert all(
        metric is None
        or ("plays" not in metric and "impressions" not in metric and "video_views" not in metric)
        for metric in calls
    )


def test_fetch_media_insights_empty_dataset_does_not_invent_views(monkeypatch):
    def fake_http(method, url, **kwargs):
        if str(url).endswith("/insights") or "/insights" in str(url):
            return _Resp(200, {"data": []})
        return _Resp(200, {"id": "1790001"})

    monkeypatch.setattr("core.meta_instagram._http", fake_http)
    result = fetch_media_insights("token", "1790001", unified=False)
    assert result["play_count"] is None
    assert result["reach"] is None


def test_account_views_require_day_total_value(monkeypatch):
    seen = {}

    def fake_http(method, url, **kwargs):
        seen["url"] = url
        seen["params"] = dict(kwargs.get("params") or {})
        return _Resp(
            200,
            {
                "data": [
                    {
                        "name": "views",
                        "period": "day",
                        "total_value": {"value": 42},
                    }
                ]
            },
        )

    monkeypatch.setattr("core.meta_instagram._http", fake_http)
    views = fetch_ig_user_views("token", "178414000", since=1, until=2, unified=True)
    assert views == 42
    assert seen["params"]["metric"] == "views"
    assert seen["params"]["period"] == "day"
    assert seen["params"]["metric_type"] == "total_value"
    assert seen["params"]["since"] == 1
    assert seen["params"]["until"] == 2
    assert "graph.facebook.com" in seen["url"]
    assert "total_views" not in seen["params"]["metric"]
