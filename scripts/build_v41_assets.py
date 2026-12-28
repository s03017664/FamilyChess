#!/usr/bin/env python3
"""
親子棋館 v4.1.0 — 5 款全新「單人經典精選」Switch/PS5 遊戲盒封面生成腳本 (384×216 WebP)
"""
from __future__ import annotations

import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
WEB_ASSETS = ROOT / "web" / "assets"
COVER_SIZE = (384, 216)
SS = 2
W, H = COVER_SIZE[0] * SS, COVER_SIZE[1] * SS


def load_font(size: int):
    for p in [
        r"C:\Windows\Fonts\msjhbd.ttc",
        r"C:\Windows\Fonts\msjh.ttc",
        r"C:\Windows\Fonts\arialbd.ttf",
    ]:
        if Path(p).exists():
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()


def crop_16_9(path: Path) -> Image.Image:
    im = Image.open(path).convert("RGBA")
    iw, ih = im.size
    tr = W / H
    if iw / ih > tr:
        nw = int(ih * tr)
        box = ((iw - nw) // 2, 0, (iw - nw) // 2 + nw, ih)
    else:
        nh = int(iw / tr)
        box = (0, (ih - nh) // 2, iw, (ih - nh) // 2 + nh)
    return im.crop(box).resize((W, H), Image.Resampling.LANCZOS)


def add_vignette(im: Image.Image, strength: float = 0.36) -> Image.Image:
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    px = ov.load()
    cx, cy = W * 0.5, H * 0.46
    max_d = math.hypot(W * 0.62, H * 0.62)
    for y in range(H):
        for x in range(W):
            d = math.hypot(x - cx, y - cy) / max_d
            a = int(max(0.0, min(1.0, (d - 0.42) / 0.72)) ** 1.6 * 255 * strength)
            if a > 0:
                px[x, y] = (10, 6, 4, a)
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse((-W * 0.1, -H * 0.3, W * 0.65, H * 0.65), fill=(255, 240, 200, 30))
    glow = glow.filter(ImageFilter.GaussianBlur(40))
    return Image.alpha_composite(Image.alpha_composite(im.convert("RGBA"), ov), glow)


def save_cover(im: Image.Image, name: str):
    out = WEB_ASSETS / f"{name}.webp"
    im.convert("RGB").resize(COVER_SIZE, Image.Resampling.LANCZOS).save(out, "WEBP", quality=80, method=6)
    print(f"  [COVER] {out.name}  ({out.stat().st_size / 1024:.1f} KB)")


def build_solomine():
    im = crop_16_9(WEB_ASSETS / "board_tactical.webp")
    im = Image.alpha_composite(im, Image.new("RGBA", (W, H), (15, 23, 42, 155)))
    d = ImageDraw.Draw(im)
    ts = 74
    ox, oy = 62, 26
    grid = [
        ["H", "1", "0", "0", "1", "F", "H", "H", "H"],
        ["1", "2", "1", "1", "2", "2", "1", "H", "H"],
        ["F", "2", "M", "2", "1", "0", "1", "1", "H"],
        ["1", "2", "2", "2", "1", "1", "2", "F", "H"],
        ["H", "H", "H", "1", "F", "1", "H", "H", "H"],
    ]
    cols = {"1": (56, 189, 248), "2": (74, 222, 128), "3": (248, 113, 113)}
    f = load_font(38)
    for r, row in enumerate(grid):
        for c, cell in enumerate(row):
            x0, y0 = ox + c * ts, oy + r * ts
            if cell in ("H", "F"):
                d.rounded_rectangle((x0 + 3, y0 + 3, x0 + ts - 3, y0 + ts - 3), radius=10, fill=(78, 94, 118, 255), outline=(148, 163, 184, 255), width=3)
                d.line((x0 + 8, y0 + 6, x0 + ts - 8, y0 + 6), fill=(226, 232, 240, 190), width=3)
                if cell == "F":
                    d.polygon([(x0 + 26, y0 + 16), (x0 + 56, y0 + 28), (x0 + 26, y0 + 40)], fill=(239, 68, 68, 255))
                    d.line((x0 + 26, y0 + 16, x0 + 26, y0 + 58), fill=(254, 240, 138, 255), width=4)
            else:
                bgc = (153, 27, 27, 255) if cell == "M" else (24, 34, 52, 235)
                d.rounded_rectangle((x0 + 3, y0 + 3, x0 + ts - 3, y0 + ts - 3), radius=10, fill=bgc, outline=(71, 85, 105, 255), width=2)
                if cell in cols:
                    d.text((x0 + ts // 2, y0 + ts // 2), cell, fill=cols[cell] + (255,), font=f, anchor="mm")
                elif cell == "M":
                    d.ellipse((x0 + 18, y0 + 18, x0 + ts - 18, y0 + ts - 18), fill=(15, 23, 42, 255), outline=(250, 204, 21, 255), width=4)
                    d.ellipse((x0 + 28, y0 + 26, x0 + 38, y0 + 36), fill=(254, 202, 202, 255))
    save_cover(add_vignette(im, 0.34), "cover_solomine")


def build_solitaire():
    im = crop_16_9(WEB_ASSETS / "tex_felt_emerald.webp")
    f_big = load_font(56)
    f_sm = load_font(32)
    cards = [
        ("A", "♠", (15, 23, 42), W * 0.25, H * 0.56, -16),
        ("K", "♥", (220, 38, 38), W * 0.42, H * 0.48, -6),
        ("Q", "♣", (15, 23, 42), W * 0.58, H * 0.48, 6),
        ("J", "♦", (220, 38, 38), W * 0.75, H * 0.56, 16),
    ]
    for rank, suit, col, cx, cy, ang in cards:
        cw, ch = 156, 224
        card = Image.new("RGBA", (cw + 20, ch + 20), (0, 0, 0, 0))
        cd = ImageDraw.Draw(card)
        cd.rounded_rectangle((10, 14, cw + 14, ch + 18), radius=16, fill=(0, 0, 0, 130))
        cd.rounded_rectangle((6, 6, cw + 6, ch + 6), radius=16, fill=(255, 253, 248, 255), outline=(217, 165, 76, 255), width=4)
        cd.text((24, 26), rank, fill=col + (255,), font=f_sm, anchor="lm")
        cd.text((24, 58), suit, fill=col + (255,), font=f_sm, anchor="lm")
        cd.text((cw // 2 + 6, ch // 2 + 12), suit, fill=col + (255,), font=f_big, anchor="mm")
        rot = card.rotate(ang, expand=True, resample=Image.Resampling.BICUBIC)
        im.alpha_composite(rot, (int(cx - rot.width // 2), int(cy - rot.height // 2)))
    save_cover(add_vignette(im, 0.36), "cover_solitaire")


def build_sudoku():
    im = crop_16_9(WEB_ASSETS / "tex_wood_kaya.webp")
    d = ImageDraw.Draw(im)
    # Crisp marble/ivory 3x3 showcase grid in center
    gs = 340
    ox, oy = (W - gs) // 2, (H - gs) // 2
    d.rounded_rectangle((ox - 10, oy - 10, ox + gs + 14, oy + gs + 16), radius=20, fill=(0, 0, 0, 110))
    d.rounded_rectangle((ox - 10, oy - 10, ox + gs + 10, oy + gs + 10), radius=18, fill=(255, 252, 244, 255), outline=(146, 64, 14, 255), width=6)
    cell = gs // 3
    nums = [["5", "3", "4"], ["6", "7", "2"], ["1", "9", "8"]]
    f = load_font(62)
    for r in range(3):
        for c in range(3):
            x0, y0 = ox + c * cell, oy + r * cell
            fill_c = (254, 243, 199, 255) if (r == 1 and c == 1) else (255, 252, 245, 255)
            d.rectangle((x0, y0, x0 + cell, y0 + cell), fill=fill_c, outline=(180, 120, 55, 220), width=3)
            txt_c = (37, 99, 235, 255) if (r + c) % 2 == 1 else (30, 41, 59, 255)
            d.text((x0 + cell // 2, y0 + cell // 2), nums[r][c], fill=txt_c, font=f, anchor="mm")
    save_cover(add_vignette(im, 0.34), "cover_sudoku")


def build_2048():
    im = crop_16_9(WEB_ASSETS / "board_lostcities.webp")
    im = Image.alpha_composite(im, Image.new("RGBA", (W, H), (28, 18, 12, 130)))
    d = ImageDraw.Draw(im)
    tiles = [
        (0, 0, "64", (239, 68, 68), (255, 255, 255)),
        (1, 0, "128", (245, 158, 11), (255, 255, 255)),
        (2, 0, "256", (234, 179, 8), (255, 255, 255)),
        (3, 0, "512", (16, 185, 129), (255, 255, 255)),
        (0, 1, "16", (249, 115, 22), (255, 255, 255)),
        (1, 1, "32", (234, 88, 12), (255, 255, 255)),
        (2, 1, "1024", (59, 130, 246), (255, 255, 255)),
        (3, 1, "2048", (168, 85, 247), (254, 240, 138)),
    ]
    tw, th = 148, 148
    gap = 18
    ox = (W - (4 * tw + 3 * gap)) // 2
    oy = (H - (2 * th + gap)) // 2
    f_lg = load_font(50)
    f_md = load_font(42)
    for c, r, lbl, bg, fg in tiles:
        x0, y0 = ox + c * (tw + gap), oy + r * (th + gap)
        d.rounded_rectangle((x0 + 5, y0 + 8, x0 + tw + 5, y0 + th + 8), radius=20, fill=(0, 0, 0, 140))
        d.rounded_rectangle((x0, y0, x0 + tw, y0 + th), radius=20, fill=bg + (255,), outline=(254, 243, 199, 220), width=4)
        d.rounded_rectangle((x0 + 8, y0 + 8, x0 + tw - 8, y0 + th // 3), radius=12, fill=(255, 255, 255, 48))
        d.text((x0 + tw // 2, y0 + th // 2), lbl, fill=fg + (255,), font=f_md if len(lbl) >= 4 else f_lg, anchor="mm")
    save_cover(add_vignette(im, 0.34), "cover_game2048")


def build_klotski():
    im = crop_16_9(WEB_ASSETS / "tex_wood_kaya.webp")
    d = ImageDraw.Draw(im)
    # Recessed dark walnut Klotski frame in center
    fw, fh = 420, 350
    ox, oy = (W - fw) // 2, (H - fh) // 2
    d.rounded_rectangle((ox - 10, oy - 10, ox + fw + 10, oy + fh + 10), radius=22, fill=(68, 34, 12, 255), outline=(251, 191, 36, 230), width=5)
    f = load_font(48)
    f_sm = load_font(34)
    blocks = [
        (ox + 108, oy + 14, 204, 186, "曹操", (185, 28, 28), (254, 240, 138)),
        (ox + 14, oy + 14, 84, 186, "張\n飛", (29, 78, 216), (255, 255, 255)),
        (ox + 322, oy + 14, 84, 186, "趙\n雲", (29, 78, 216), (255, 255, 255)),
        (ox + 108, oy + 210, 204, 84, "關 羽", (21, 128, 61), (254, 243, 199)),
        (ox + 14, oy + 210, 84, 84, "卒", (180, 83, 9), (255, 251, 235)),
        (ox + 322, oy + 210, 84, 84, "卒", (180, 83, 9), (255, 251, 235)),
    ]
    for bx, by, bw, bh, lbl, bg, fg in blocks:
        d.rounded_rectangle((bx + 4, by + 6, bx + bw + 4, by + bh + 6), radius=14, fill=(0, 0, 0, 135))
        d.rounded_rectangle((bx, by, bx + bw, by + bh), radius=14, fill=bg + (255,), outline=(253, 224, 71, 230), width=4)
        d.text((bx + bw // 2, by + bh // 2), lbl, fill=fg + (255,), font=f if bw > 100 else f_sm, anchor="mm", align="center")
    save_cover(add_vignette(im, 0.36), "cover_klotski")


def main():
    print("=== Building v4.1.0 Solo Classic WebP Covers ===")
    build_solomine()
    build_solitaire()
    build_sudoku()
    build_2048()
    build_klotski()
    print("[DONE]")


if __name__ == "__main__":
    main()
