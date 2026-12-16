from app.partial_html import build_spa_partial


def test_spa_partial_keeps_self_closing_page_stylesheets():
    html = """<!doctype html><html><head>
<meta name="ib-app-v" content="176">
<title>Dashboard</title>
<link href="https://fonts.googleapis.com/css2?family=Outfit" rel="stylesheet">
<link rel="stylesheet" href="/static/style.css?v=106" />
<link rel="stylesheet" href="/static/dashboard.css?v=73" />
<link rel="stylesheet" href="/static/dash-v2.css?v=75" />
</head><body>
<div class="topbar-slot topbar-left">L</div>
<div class="topbar-slot topbar-center">C</div>
<div id="app-content"><div class="ib2"></div></div>
</body></html>"""
    partial = build_spa_partial(html)
    assert partial is not None
    assert 'href="/static/style.css?v=106"' in partial
    assert 'href="/static/dashboard.css?v=73"' in partial
    assert 'href="/static/dash-v2.css?v=75"' in partial
    assert partial.count("dash-v2.css") == 1
