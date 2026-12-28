#!/usr/bin/env python3
"""
親子棋館 v3.2.0 — 單檔免安裝版 HTML 打包腳本
將 web/ 目錄內所有 CSS、JS（含本地 PeerJS 與 QRCode 庫）及實景美術圖片內聯成單一
dist/FamilyChess-Portable-v3.2.0.html，方便直接透過 WhatsApp／AirDrop／電郵分享，
或於 GitHub Release 一鍵下載離線開啟！
"""
from __future__ import annotations

import base64
import json
import mimetypes
import re
from pathlib import Path

VERSION = "3.3.0"
ROOT = Path(__file__).resolve().parent.parent
WEB_DIR = ROOT / "web"
DIST_DIR = ROOT / "dist"
OUT_FILE = DIST_DIR / f"FamilyChess-Portable-v{VERSION}.html"

ASSET_MAP = {
    "lc_yellow": "assets/lc_yellow.jpg",
    "lc_blue": "assets/lc_blue.jpg",
    "lc_white": "assets/lc_white.jpg",
    "lc_green": "assets/lc_green.jpg",
    "lc_red": "assets/lc_red.jpg",
    "j_1": "assets/j_1.jpg",
    "j_2": "assets/j_2.jpg",
    "j_3": "assets/j_3.jpg",
    "j_4": "assets/j_4.jpg",
    "j_5": "assets/j_5.jpg",
    "j_6": "assets/j_6.jpg",
    "j_7": "assets/j_7.jpg",
    "j_8": "assets/j_8.jpg",
}


def to_data_uri(path: Path) -> str:
    mime, _ = mimetypes.guess_type(str(path))
    if not mime:
        mime = "application/octet-stream"
    b64 = base64.b64encode(path.read_bytes()).decode("ascii")
    return f"data:{mime};base64,{b64}"


def safe_inline_script(js_text: str) -> str:
    # Prevent accidental </script> termination inside bundled JS strings
    return js_text.replace("</script>", "<\\/script>").replace("</SCRIPT>", "<\\/SCRIPT>")


def build() -> None:
    html = (WEB_DIR / "index.html").read_text(encoding="utf-8")

    # 1. Strip manifest link (single-file portable mode doesn't need external manifest)
    html = re.sub(r'\s*<link\s+rel="manifest"[^>]*>\s*', "\n", html)

    # 2. Inline SVG favicon if present
    svg_path = WEB_DIR / "icons" / "icon.svg"
    if svg_path.exists():
        svg_uri = to_data_uri(svg_path)
        html = html.replace('href="icons/icon.svg"', f'href="{svg_uri}"')

    png_path = WEB_DIR / "icons" / "icon-192.png"
    if png_path.exists():
        png_uri = to_data_uri(png_path)
        html = html.replace('href="icons/icon-192.png"', f'href="{png_uri}"')

    # 3. Inline CSS
    css_text = (WEB_DIR / "css" / "theme.css").read_text(encoding="utf-8")
    html = html.replace(
        '<link rel="stylesheet" href="css/theme.css" />',
        f"<style>\n{css_text}\n</style>",
    )

    # 4. Build inline base64 asset dictionary for core.js (window.__FCS_INLINE_ASSETS__)
    inline_assets = {}
    for key, rel in ASSET_MAP.items():
        p = WEB_DIR / rel
        if p.exists():
            inline_assets[key] = to_data_uri(p)
    assets_script = (
        "<script>\nwindow.__FCS_INLINE_ASSETS__ = "
        + json.dumps(inline_assets, ensure_ascii=True)
        + ";\n</script>"
    )

    # 5. Inline all ordered <script defer src="js/..."></script> tags
    script_pattern = re.compile(r'<script\s+defer\s+src="([^"]+)"></script>')
    inlined_first = False

    def replace_script(match: re.Match[str]) -> str:
        nonlocal inlined_first
        rel_src = match.group(1)
        js_path = WEB_DIR / rel_src
        if not js_path.exists():
            raise FileNotFoundError(f"Missing JS file: {js_path}")
        js_body = safe_inline_script(js_path.read_text(encoding="utf-8"))
        prefix = (assets_script + "\n") if not inlined_first else ""
        inlined_first = True
        return f"{prefix}<script>/* === {rel_src} === */\n{js_body}\n</script>"

    html = script_pattern.sub(replace_script, html)

    DIST_DIR.mkdir(parents=True, exist_ok=True)
    OUT_FILE.write_text(html, encoding="utf-8")
    size_kb = OUT_FILE.stat().st_size / 1024.0
    print(f"[OK] Built portable single-file HTML: {OUT_FILE} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    build()
