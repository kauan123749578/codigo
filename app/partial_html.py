"""Recorta o HTML do painel para a navegação SPA."""
from __future__ import annotations

from html import escape
from html.parser import HTMLParser

_VOID = {
    "area",
    "base",
    "br",
    "col",
    "embed",
    "hr",
    "img",
    "input",
    "link",
    "meta",
    "param",
    "source",
    "track",
    "wbr",
}


class _PartialExtractor(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=False)
        self.app_v = ""
        self.title_parts: list[str] = []
        self.styles: list[str] = []
        self.parts: dict[str, str] = {}
        self._in_title = False
        self._capture: str | None = None
        self._depth = 0
        self._buf: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        ad = {k: (v or "") for k, v in attrs}
        if tag == "meta" and ad.get("name") == "ib-app-v":
            self.app_v = ad.get("content", "")
        self._remember_stylesheet(tag, ad)
        if tag == "title":
            self._in_title = True

        raw = self.get_starttag_text() or ""
        if self._capture:
            self._buf.append(raw)
            if tag not in _VOID:
                self._depth += 1
            return

        classes = ad.get("class", "").split()
        key = None
        if ad.get("id") == "app-content":
            key = "content"
        elif "topbar-left" in classes:
            key = "left"
        elif "topbar-center" in classes:
            key = "center"
        if key and key not in self.parts:
            self._capture = key
            self._depth = 1
            self._buf = [raw]

    def _remember_stylesheet(self, tag: str, ad: dict[str, str]) -> None:
        # Templates usam <link ... />. O HTMLParser entrega isso em handle_startendtag,
        # não em handle_starttag. Sem este caminho o parcial da SPA sai sem o CSS da página.
        if tag != "link" or not ad.get("href"):
            return
        rel = {part for part in ad.get("rel", "").lower().split() if part}
        if "stylesheet" in rel:
            self.styles.append(ad["href"])

    def handle_startendtag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        ad = {k: (v or "") for k, v in attrs}
        self._remember_stylesheet(tag, ad)
        raw = self.get_starttag_text() or ""
        if self._capture:
            self._buf.append(raw)

    def handle_endtag(self, tag: str) -> None:
        if tag == "title":
            self._in_title = False
        if not self._capture:
            return
        self._buf.append(f"</{tag}>")
        if tag not in _VOID:
            self._depth -= 1
        if self._depth <= 0:
            self.parts[self._capture] = "".join(self._buf)
            self._capture = None
            self._buf = []
            self._depth = 0

    def handle_data(self, data: str) -> None:
        if self._in_title:
            self.title_parts.append(data)
        if self._capture:
            self._buf.append(data)

    def handle_entityref(self, name: str) -> None:
        if self._capture:
            self._buf.append(f"&{name};")

    def handle_charref(self, name: str) -> None:
        if self._capture:
            self._buf.append(f"&#{name};")

    def handle_comment(self, data: str) -> None:
        if self._capture:
            self._buf.append(f"<!--{data}-->")


def build_spa_partial(html: str) -> str | None:
    """Devolve um documento curto com versão, CSS, topbar e #app-content."""
    if not html or 'id="app-content"' not in html:
        return None
    parser = _PartialExtractor()
    try:
        parser.feed(html)
        parser.close()
    except Exception:
        return None
    content = parser.parts.get("content")
    if not content:
        return None
    title = escape("".join(parser.title_parts).strip() or "zayonflow")
    app_v = escape(parser.app_v)
    links = []
    seen: set[str] = set()
    for href in parser.styles:
        if href in seen:
            continue
        seen.add(href)
        links.append(f'<link rel="stylesheet" href="{escape(href, quote=True)}">')
    left = parser.parts.get("left") or '<div class="topbar-slot topbar-left"></div>'
    center = parser.parts.get("center") or '<div class="topbar-slot topbar-center"></div>'
    return (
        "<!doctype html><html lang=\"pt-br\"><head>"
        f'<meta charset="utf-8"><meta name="ib-app-v" content="{app_v}">'
        f"<title>{title}</title>"
        + "".join(links)
        + "</head><body>"
        + left
        + center
        + content
        + "</body></html>"
    )
