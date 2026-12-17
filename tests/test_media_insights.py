from core.meta_instagram import _insight_metric, _parse_insights_payload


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
