#!/usr/bin/env python3
"""
親子棋館 v5.0.0 — 4 款全新遊戲 Switch/PS5 遊戲盒封面 (384×216 WebP)
＋ 香港地產小富翁 維港繪本風棋盤中心底圖 (640×640 WebP)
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


def add_vignette(im: Image.Image, strength: float = 0.34) -> Image.Image:
    w, h = im.size
    ov = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = ov.load()
    cx, cy = w * 0.5, h * 0.46
    max_d = math.hypot(w * 0.62, h * 0.62)
    for y in range(h):
        for x in range(w):
            d = math.hypot(x - cx, y - cy) / max_d
            a = int(max(0.0, min(1.0, (d - 0.42) / 0.72)) ** 1.6 * 255 * strength)
            if a > 0:
                px[x, y] = (8, 10, 18, a)
    glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse((-w * 0.1, -h * 0.3, w * 0.65, h * 0.65), fill=(255, 240, 200, 26))
    glow = glow.filter(ImageFilter.GaussianBlur(36))
    return Image.alpha_composite(Image.alpha_composite(im.convert("RGBA"), ov), glow)


def save_cover(im: Image.Image, name: str):
    out = WEB_ASSETS / f"{name}.webp"
    im.convert("RGB").resize(COVER_SIZE, Image.Resampling.LANCZOS).save(out, "WEBP", quality=80, method=6)
    print(f"  [COVER] {out.name}  ({out.stat().st_size / 1024:.1f} KB)")


def draw_victoria_harbour(w: int, h: int) -> Image.Image:
    im = Image.new("RGBA", (w, h), (14, 24, 54, 255))
    d = ImageDraw.Draw(im)
    # Night sky gradient
    for y in range(int(h * 0.62)):
        t = y / max(1, h * 0.62)
        r = int(12 + 34 * t)
        g = int(20 + 44 * t)
        b = int(52 + 68 * t)
        d.line((0, y, w, y), fill=(r, g, b, 255))
    # Stars & Moon
    stars = [(0.12, 0.12), (0.24, 0.08), (0.38, 0.16), (0.55, 0.09), (0.72, 0.14), (0.86, 0.11), (0.92, 0.22), (0.18, 0.24), (0.64, 0.22)]
    for sx, sy in stars:
        x, y = int(w * sx), int(h * sy)
        d.ellipse((x - 2, y - 2, x + 2, y + 2), fill=(254, 249, 195, 220))
    # Glowing crescent/full moon
    mx, my = int(w * 0.82), int(h * 0.18)
    d.ellipse((mx - 30, my - 30, mx + 30, my + 30), fill=(254, 240, 138, 60))
    d.ellipse((mx - 18, my - 18, mx + 18, my + 18), fill=(254, 249, 195, 245))

    # Victoria Peak mountain silhouette
    peak_pts = [
        (0, int(h * 0.62)), (0, int(h * 0.45)),
        (int(w * 0.16), int(h * 0.34)), (int(w * 0.34), int(h * 0.26)),
        (int(w * 0.54), int(h * 0.36)), (int(w * 0.74), int(h * 0.31)),
        (int(w * 0.92), int(h * 0.39)), (w, int(h * 0.43)), (w, int(h * 0.62))
    ]
    d.polygon(peak_pts, fill=(18, 32, 64, 255))

    # Iconic HK skyline towers (IFC, BOC, Central Plaza, ICC feel)
    horizon = int(h * 0.62)
    towers = [
        (0.05, 0.07, 0.22, (30, 58, 110)),
        (0.13, 0.06, 0.30, (37, 74, 135)),
        (0.21, 0.08, 0.38, (29, 78, 148)),  # IFC-like
        (0.30, 0.06, 0.25, (42, 68, 120)),
        (0.38, 0.07, 0.36, (30, 64, 130)),  # BOC-like
        (0.47, 0.06, 0.27, (48, 72, 126)),
        (0.55, 0.07, 0.33, (35, 66, 132)),
        (0.64, 0.06, 0.24, (45, 76, 134)),
        (0.72, 0.08, 0.35, (32, 62, 128)),
        (0.82, 0.07, 0.28, (39, 72, 136)),
        (0.90, 0.06, 0.20, (28, 54, 108)),
    ]
    for tx, tw, th, col in towers:
        x0 = int(w * tx)
        x1 = int(w * (tx + tw))
        y0 = horizon - int(h * th)
        d.rectangle((x0, y0, x1, horizon), fill=col + (255,), outline=(96, 165, 250, 120), width=2)
        # Spire on tall ones
        if th > 0.34:
            cx = (x0 + x1) // 2
            d.line((cx, y0 - int(h * 0.06), cx, y0), fill=(253, 224, 71, 220), width=3)
        # Warm lit windows
        wy = y0 + 10
        while wy < horizon - 8:
            wx = x0 + 6
            while wx < x1 - 6:
                if (wx * 7 + wy * 13) % 5 != 0:
                    wc = (253, 224, 71, 210) if (wx + wy) % 3 == 0 else (186, 230, 253, 190)
                    d.rectangle((wx, wy, wx + 4, wy + 5), fill=wc)
                wx += 9
            wy += 11

    # Victoria Harbour water + neon reflections
    for y in range(horizon, h):
        t = (y - horizon) / max(1, h - horizon)
        r = int(12 + 10 * (1 - t))
        g = int(38 + 26 * (1 - t))
        b = int(76 + 38 * (1 - t))
        d.line((0, y, w, y), fill=(r, g, b, 255))

    for i in range(42):
        rx = int(((i * 97) % 100) / 100.0 * w)
        ry = horizon + 8 + int(((i * 43) % 88) / 100.0 * (h - horizon - 14))
        rw = 22 + (i % 5) * 14
        rc = (253, 224, 71, 110) if i % 3 == 0 else ((56, 189, 248, 105) if i % 3 == 1 else (244, 114, 182, 95))
        d.rounded_rectangle((rx, ry, rx + rw, ry + 4), radius=2, fill=rc)

    # Cute Star Ferry silhouette in harbour
    fx, fy = int(w * 0.32), int(h * 0.78)
    d.polygon([(fx - 46, fy), (fx + 46, fy), (fx + 36, fy + 16), (fx - 36, fy + 16)], fill=(248, 250, 252, 235))
    d.rectangle((fx - 30, fy - 14, fx + 30, fy), fill=(22, 163, 74, 240))
    d.rectangle((fx - 22, fy - 10, fx + 22, fy - 3), fill=(254, 240, 138, 235))
    return im


def build_board_hkmonopoly():
    im = draw_victoria_harbour(640, 640)
    im = add_vignette(im, 0.25)
    out = WEB_ASSETS / "board_hkmonopoly.webp"
    im.convert("RGB").save(out, "WEBP", quality=78, method=6)
    print(f"  [BOARD] {out.name}  ({out.stat().st_size / 1024:.1f} KB)")


def build_cover_hkmonopoly():
    im = draw_victoria_harbour(W, H)
    d = ImageDraw.Draw(im)
    f_md = load_font(34)
    f_sm = load_font(24)
    # 3 colorful HK property deed cards fanned
    deeds = [
        ("中環", "$1,600", (220, 38, 38), W * 0.24, H * 0.56, -12),
        ("太平山頂", "$1,800", (217, 119, 6), W * 0.50, H * 0.48, 0),
        ("迪士尼", "$1,400", (37, 99, 235), W * 0.76, H * 0.56, 12),
    ]
    for name, price, col, cx, cy, ang in deeds:
        cw, ch = 176, 210
        card = Image.new("RGBA", (cw + 20, ch + 20), (0, 0, 0, 0))
        cd = ImageDraw.Draw(card)
        cd.rounded_rectangle((10, 14, cw + 14, ch + 18), radius=16, fill=(0, 0, 0, 145))
        cd.rounded_rectangle((6, 6, cw + 6, ch + 6), radius=16, fill=(255, 251, 240, 255), outline=(251, 191, 36, 255), width=4)
        cd.rounded_rectangle((10, 10, cw + 2, 64), radius=12, fill=col + (255,))
        cd.text((cw // 2 + 6, 37), name, fill=(255, 255, 255, 255), font=f_md, anchor="mm")
        # 3 little 3D houses
        for hi in range(3):
            hx = 36 + hi * 46
            hy = 112
            cd.polygon([(hx, hy - 14), (hx + 16, hy - 28), (hx + 32, hy - 14)], fill=(220, 38, 38, 255))
            cd.rectangle((hx + 3, hy - 14, hx + 29, hy + 8), fill=(254, 240, 138, 255), outline=(180, 83, 9, 255), width=2)
        cd.text((cw // 2 + 6, 164), f"HK{price}", fill=(120, 53, 15, 255), font=f_sm, anchor="mm")
        rot = card.rotate(ang, expand=True, resample=Image.Resampling.BICUBIC)
        im.alpha_composite(rot, (int(cx - rot.width // 2), int(cy - rot.height // 2)))
    save_cover(add_vignette(im, 0.34), "cover_hkmonopoly")


def build_cover_nonogram():
    im = Image.new("RGBA", (W, H), (245, 236, 218, 255))
    d = ImageDraw.Draw(im)
    # Warm studio desk gradient
    for y in range(H):
        t = y / H
        d.line((0, y, W, y), fill=(int(248 - 28 * t), int(238 - 32 * t), int(214 - 36 * t), 255))
    # 5x5 Nonogram cute heart + pixel dino card
    gs = 280
    ox, oy = (W - gs) // 2 + 40, (H - gs) // 2 + 28
    d.rounded_rectangle((ox - 76, oy - 62, ox + gs + 18, oy + gs + 18), radius=20, fill=(30, 41, 59, 240), outline=(251, 191, 36, 255), width=5)
    cell = gs // 5
    pat = [
        [0, 1, 0, 1, 0],
        [1, 1, 1, 1, 1],
        [1, 1, 1, 1, 1],
        [0, 1, 1, 1, 0],
        [0, 0, 1, 0, 0],
    ]
    col_clues = ["2", "4", "4", "4", "2"]
    row_clues = ["1 1", "5", "5", "3", "1"]
    f_c = load_font(26)
    for c in range(5):
        d.text((ox + c * cell + cell // 2, oy - 28), col_clues[c], fill=(253, 224, 71, 255), font=f_c, anchor="mm")
    for r in range(5):
        d.text((ox - 36, oy + r * cell + cell // 2), row_clues[r], fill=(147, 197, 253, 255), font=f_c, anchor="mm")
    for r in range(5):
        for c in range(5):
            x0, y0 = ox + c * cell, oy + r * cell
            d.rectangle((x0 + 2, y0 + 2, x0 + cell - 2, y0 + cell - 2), fill=(255, 251, 240, 255), outline=(148, 163, 184, 220), width=2)
            if pat[r][c]:
                d.rounded_rectangle((x0 + 6, y0 + 6, x0 + cell - 6, y0 + cell - 6), radius=8, fill=(239, 68, 68, 255), outline=(185, 28, 28, 255), width=2)
                d.rounded_rectangle((x0 + 10, y0 + 10, x0 + cell - 14, y0 + 18), radius=4, fill=(255, 255, 255, 110))
            else:
                d.line((x0 + 14, y0 + 14, x0 + cell - 14, y0 + cell - 14), fill=(148, 163, 184, 180), width=4)
                d.line((x0 + cell - 14, y0 + 14, x0 + 14, y0 + cell - 14), fill=(148, 163, 184, 180), width=4)
    save_cover(add_vignette(im, 0.30), "cover_nonogram")


def build_cover_pegsolitaire():
    im = Image.new("RGBA", (W, H), (58, 32, 16, 255))
    d = ImageDraw.Draw(im)
    for y in range(H):
        t = y / H
        d.line((0, y, W, y), fill=(int(96 - 38 * t), int(54 - 24 * t), int(26 - 12 * t), 255))
    # Wooden round tray + English cross sockets
    cx, cy = W // 2, H // 2
    rad = 196
    d.ellipse((cx - rad - 10, cy - rad - 6, cx + rad + 10, cy + rad + 14), fill=(0, 0, 0, 120))
    d.ellipse((cx - rad, cy - rad, cx + rad, cy + rad), fill=(138, 84, 38, 255), outline=(251, 191, 36, 230), width=6)
    d.ellipse((cx - rad + 16, cy - rad + 16, cx + rad - 16, cy + rad - 16), fill=(112, 64, 28, 255), outline=(78, 42, 16, 200), width=3)

    step = 48
    for r in range(-3, 4):
        for c in range(-3, 4):
            if abs(r) >= 2 and abs(c) >= 2:
                continue
            px, py = cx + c * step, cy + r * step
            d.ellipse((px - 17, py - 17, px + 17, py + 17), fill=(62, 34, 14, 255), outline=(168, 112, 58, 160), width=2)
            if not (r == 0 and c == 0):
                # 3D Jade / Emerald gem marble
                is_ruby = (r == 0 and c == -1) or (r == -1 and c == 0)
                base = (220, 38, 38) if is_ruby else (16, 185, 129)
                hi = (254, 202, 202) if is_ruby else (167, 243, 208)
                d.ellipse((px - 14, py - 14, px + 14, py + 14), fill=base + (255,), outline=(255, 255, 255, 160), width=2)
                d.ellipse((px - 8, py - 9, px - 1, py - 2), fill=hi + (235,))
    save_cover(add_vignette(im, 0.34), "cover_pegsolitaire")


def build_cover_memorymatch():
    im = Image.new("RGBA", (W, H), (22, 34, 62, 255))
    d = ImageDraw.Draw(im)
    for y in range(H):
        t = y / H
        d.line((0, y, W, y), fill=(int(24 + 22 * t), int(48 + 38 * t), int(92 + 34 * t), 255))
    f_big = load_font(56)
    f_sm = load_font(26)
    cards = [
        (0, 0, "熊貓", (236, 72, 153), True),
        (1, 0, "點心", (245, 158, 11), True),
        (2, 0, "?", (59, 130, 246), False),
        (3, 0, "熊貓", (236, 72, 153), True),
        (0, 1, "?", (59, 130, 246), False),
        (1, 1, "火箭", (16, 185, 129), True),
        (2, 1, "點心", (245, 158, 11), True),
        (3, 1, "?", (59, 130, 246), False),
    ]
    cw, ch = 148, 164
    gap = 18
    ox = (W - (4 * cw + 3 * gap)) // 2
    oy = (H - (2 * ch + gap)) // 2
    for c, r, lbl, col, face_up in cards:
        x0, y0 = ox + c * (cw + gap), oy + r * (ch + gap)
        d.rounded_rectangle((x0 + 5, y0 + 7, x0 + cw + 5, y0 + ch + 7), radius=18, fill=(0, 0, 0, 135))
        if face_up:
            d.rounded_rectangle((x0, y0, x0 + cw, y0 + ch), radius=18, fill=(255, 252, 244, 255), outline=col + (255,), width=5)
            d.ellipse((x0 + 34, y0 + 22, x0 + cw - 34, y0 + 102), fill=col + (42,))
            d.text((x0 + cw // 2, y0 + 76), lbl, fill=col + (255,), font=load_font(40), anchor="mm")
            d.text((x0 + cw // 2, y0 + 132), "MATCH!", fill=(100, 116, 139, 220), font=f_sm, anchor="mm")
        else:
            d.rounded_rectangle((x0, y0, x0 + cw, y0 + ch), radius=18, fill=(37, 99, 235, 255), outline=(253, 224, 71, 230), width=4)
            d.rounded_rectangle((x0 + 12, y0 + 12, x0 + cw - 12, y0 + ch - 12), radius=12, fill=(29, 78, 216, 255), outline=(147, 197, 253, 160), width=2)
            d.text((x0 + cw // 2, y0 + ch // 2), "★", fill=(253, 224, 71, 245), font=f_big, anchor="mm")
    save_cover(add_vignette(im, 0.30), "cover_memorymatch")


def main():
    print("=== Building v5.0.0 WebP Covers & HK Monopoly Board Art ===")
    build_board_hkmonopoly()
    build_cover_hkmonopoly()
    build_cover_nonogram()
    build_cover_pegsolitaire()
    build_cover_memorymatch()
    print("[DONE]")


if __name__ == "__main__":
    main()
