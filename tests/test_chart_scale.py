from app.routes.dashboard import _nice_chart_max
from app.utils.charts import attach_chart_paths


def test_nice_chart_max_uses_four_bands():
    assert _nice_chart_max(0) == 4
    assert _nice_chart_max(18) == 20
    assert _nice_chart_max(56) == 56
    assert _nice_chart_max(57) == 60
    assert _nice_chart_max(18) % 4 == 0


def test_attach_chart_paths_honors_shared_scale():
    chart = [{"reels": 10}, {"reels": 20}]
    _, _, _, max_val = attach_chart_paths(chart, value_key="reels", scale_max=40)
    assert max_val == 40
    assert chart[0]["y"] > chart[1]["y"]
    assert chart[1]["y"] == 195 - (20 / 40 * 150)
