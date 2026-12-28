#!/usr/bin/env python3
"""
親子棋館 v4.0.0 — WebP 美術資源壓縮與大廳遊戲盒封面合成腳本
- 將 9 張實景棋盤／材質底圖壓縮為 1024×1024 WebP (quality 78)
- 將 22 張 Switch/PS5 風格遊戲盒封面壓縮為 384×216 WebP (quality 80)
"""
from __future__ import annotations

import glob
import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance, ImageFont

ROOT = Path(__file__).resolve().parent.parent
WEB_ASSETS = ROOT / "web" / "assets"
ARTIFACT_DIR = Path(r"C:\Users\user\.gemini\antigravity\brain\d9c45782-9834-49ab-8e13-dfca32dc2634")

BOARD_SIZE = (1024, 1024)
COVER_SIZE = (384, 216)
SS = 2  # 2x supersampling for crisp anti-aliased procedural overlays


def find_latest(prefix: str) -> Path | None:
    matches = sorted(ARTIFACT_DIR.glob(f"{prefix}*.jpg"))
    return matches[-1] if matches else None


def save_webp(img: Image.Image, out_path: Path, size: tuple[int, int], quality: int = 78) -> int:
    im = img.convert("RGB")
    if im.size != size:
        im = im.resize(size, Image.Resampling.LANCZOS)
    im.save(out_path, "WEBP", quality=quality, method=6)
    return out_path.stat().st_size


def crop_cover_16_9(img: Image.Image, size: tuple[int, int] = (COVER_SIZE[0] * SS, COVER_SIZE[1] * SS)) -> Image.Image:
    w, h = img.size
    target_ratio = size[0] / size[1]
    cur_ratio = w / h
    if cur_ratio > target_ratio:
        new_w = int(h * target_ratio)
        left = (w - new_w) // 2
        box = (left, 0, left + new_w, h)
    else:
        new_h = int(w / target_ratio)
        top = (h - new_h) // 2
        box = (0, top, w, top + new_h)
    return img.crop(box).resize(size, Image.Resampling.LANCZOS).convert("RGBA")


def add_studio_vignette(im: Image.Image, strength: float = 0.45) -> Image.Image:
    w, h = im.size
    overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = overlay.load()
    cx, cy = w * 0.5, h * 0.46
    max_d = math.hypot(w * 0.62, h * 0.62)
    for y in range(h):
        dy = (y - cy) / h
        for x in range(w):
            dx = (x - cx) / w
            d = math.hypot(dx * w, dy * h) / max_d
            a = int(max(0.0, min(1.0, (d - 0.42) / 0.72)) ** 1.6 * 255 * strength)
            if a > 0:
                px[x, y] = (10, 6, 4, a)
    # Warm top-left studio rim glow
    glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse((-w * 0.1, -h * 0.3, w * 0.65, h * 0.65), fill=(255, 240, 200, 28))
    glow = glow.filter(ImageFilter.GaussianBlur(42))
    out = Image.alpha_composite(im.convert("RGBA"), overlay)
    out = Image.alpha_composite(out, glow)
    return out


def draw_sphere(base: Image.Image, cx: float, cy: float, r: float, color_hi, color_mid, color_dark, border=None, shadow_off=(6, 9)):
    w, h = base.size
    # Soft cast shadow
    sh = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    sd.ellipse((cx - r + shadow_off[0], cy - r + shadow_off[1], cx + r + shadow_off[0], cy + r + shadow_off[1]), fill=(0, 0, 0, 125))
    sh = sh.filter(ImageFilter.GaussianBlur(max(3, r * 0.18)))
    base.alpha_composite(sh)

    # Radial-like concentric shading
    d = ImageDraw.Draw(base)
    steps = max(14, int(r * 0.7))
    for i in range(steps, 0, -1):
        t = i / steps
        # Interpolate from hi -> mid -> dark
        if t < 0.45:
            k = t / 0.45
            col = tuple(int(color_hi[j] * (1 - k) + color_mid[j] * k) for j in range(3))
        else:
            k = (t - 0.45) / 0.55
            col = tuple(int(color_mid[j] * (1 - k) + color_dark[j] * k) for j in range(3))
        ox = cx - r * 0.28 * (1 - t)
        oy = cy - r * 0.28 * (1 - t)
        rr = r * t
        d.ellipse((ox - rr, oy - rr, ox + rr, oy + rr), fill=col + (255,))
    # Glossy specular highlight
    hx, hy = cx - r * 0.32, cy - r * 0.34
    d.ellipse((hx - r * 0.22, hy - r * 0.14, hx + r * 0.22, hy + r * 0.14), fill=(255, 255, 255, 165))
    if border:
        d.ellipse((cx - r, cy - r, cx + r, cy + r), outline=border, width=max(2, int(r * 0.08)))


def load_cjk_font(size: int):
    for p in [
        r"C:\Windows\Fonts\msjhbd.ttc",
        r"C:\Windows\Fonts\msjh.ttc",
        r"C:\Windows\Fonts\simhei.ttf",
        r"C:\Windows\Fonts\arialbd.ttf",
    ]:
        if Path(p).exists():
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()


def paste_rotated_card(base: Image.Image, card_img: Image.Image, center: tuple[int, int], angle: float, border_col=(245, 208, 110, 255)):
    cw, ch = card_img.size
    frame = Image.new("RGBA", (cw + 12, ch + 12), (0, 0, 0, 0))
    fd = ImageDraw.Draw(frame)
    fd.rounded_rectangle((0, 0, cw + 11, ch + 11), radius=14, fill=(42, 26, 12, 255), outline=border_col, width=4)
    frame.paste(card_img.convert("RGBA"), (6, 6))
    # Shadow
    sh = Image.new("RGBA", (cw + 36, ch + 36), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    sd.rounded_rectangle((12, 16, cw + 24, ch + 28), radius=14, fill=(0, 0, 0, 145))
    sh = sh.filter(ImageFilter.GaussianBlur(10))
    rot_sh = sh.rotate(angle, expand=True, resample=Image.Resampling.BICUBIC)
    rot_fr = frame.rotate(angle, expand=True, resample=Image.Resampling.BICUBIC)
    base.alpha_composite(rot_sh, (center[0] - rot_sh.width // 2 + 4, center[1] - rot_sh.height // 2 + 8))
    base.alpha_composite(rot_fr, (center[0] - rot_fr.width // 2, center[1] - rot_fr.height // 2))


def build_boards() -> dict[str, Image.Image]:
    board_specs = {
        "board_ludo": ("raw_board_ludo", 80),
        "board_snakes": ("raw_board_snakes", 80),
        "board_lostcities": ("raw_board_lostcities", 80),
        "board_jungle": ("raw_board_jungle", 80),
        "tex_wood_kaya": ("raw_tex_wood_kaya", 78),
        "tex_felt_emerald": ("raw_tex_felt_emerald", 78),
        "tex_marble": ("raw_tex_marble", 78),
        "board_radar": ("raw_board_radar", 78),
        "board_tactical": ("raw_board_tactical", 78),
    }
    loaded = {}
    for out_name, (prefix, q) in board_specs.items():
        src = find_latest(prefix)
        if not src:
            raise FileNotFoundError(f"Missing generated source for {prefix}")
        im = Image.open(src)
        loaded[out_name] = im.copy()
        sz = save_webp(im, WEB_ASSETS / f"{out_name}.webp", BOARD_SIZE, quality=q)
        print(f"  [BOARD] {out_name}.webp  ({sz / 1024:.1f} KB)")
    return loaded


def build_covers(boards: dict[str, Image.Image]):
    W, H = COVER_SIZE[0] * SS, COVER_SIZE[1] * SS

    # 1. Direct AI-generated covers (7 games)
    ai_covers = ["uno", "quickdraw", "battleship", "guesswho", "mastermind", "chinesecheckers", "checkers"]
    for gk in ai_covers:
        src = find_latest(f"cover_{gk}")
        if src:
            im = crop_cover_16_9(Image.open(src))
            sz = save_webp(im, WEB_ASSETS / f"cover_{gk}.webp", COVER_SIZE, quality=80)
            print(f"  [COVER-AI] cover_{gk}.webp  ({sz / 1024:.1f} KB)")

    # 2. Lost Cities: fan the 5 real oil paintings over board_lostcities
    im = crop_cover_16_9(boards["board_lostcities"])
    lc_files = ["lc_yellow.jpg", "lc_blue.jpg", "lc_white.jpg", "lc_green.jpg", "lc_red.jpg"]
    angles = [-22, -11, 0, 11, 22]
    xs = [W * 0.22, W * 0.36, W * 0.50, W * 0.64, W * 0.78]
    ys = [H * 0.56, H * 0.49, H * 0.46, H * 0.49, H * 0.56]
    for fn, ang, cx, cy in zip(lc_files, angles, xs, ys):
        p = WEB_ASSETS / fn
        if p.exists():
            cimg = Image.open(p).resize((126, 178), Image.Resampling.LANCZOS)
            paste_rotated_card(im, cimg, (int(cx), int(cy)), ang)
    im = add_studio_vignette(im, 0.35)
    sz = save_webp(im, WEB_ASSETS / "cover_lostcities.webp", COVER_SIZE, quality=80)
    print(f"  [COVER-COMP] cover_lostcities.webp  ({sz / 1024:.1f} KB)")

    # 3. Jungle: showcase Lion, Elephant, Tiger, Mouse medallions over board_jungle
    im = crop_cover_16_9(boards["board_jungle"])
    j_specs = [
        ("j_8.jpg", W * 0.24, H * 0.54, 78, (220, 38, 38)),
        ("j_7.jpg", W * 0.44, H * 0.45, 86, (220, 38, 38)),
        ("j_6.jpg", W * 0.64, H * 0.53, 82, (37, 99, 235)),
        ("j_1.jpg", W * 0.80, H * 0.62, 64, (37, 99, 235)),
    ]
    for fn, cx, cy, rad, rim in j_specs:
        p = WEB_ASSETS / fn
        if p.exists():
            sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            ImageDraw.Draw(sh).ellipse((cx - rad + 5, cy - rad + 10, cx + rad + 5, cy + rad + 10), fill=(0, 0, 0, 140))
            im.alpha_composite(sh.filter(ImageFilter.GaussianBlur(8)))
            d = ImageDraw.Draw(im)
            d.ellipse((cx - rad, cy - rad, cx + rad, cy + rad), fill=rim + (255,), outline=(254, 240, 138, 255), width=6)
            ir = int(rad * 0.84)
            art = Image.open(p).resize((ir * 2, ir * 2), Image.Resampling.LANCZOS).convert("RGBA")
            mask = Image.new("L", (ir * 2, ir * 2), 0)
            ImageDraw.Draw(mask).ellipse((0, 0, ir * 2 - 1, ir * 2 - 1), fill=255)
            im.paste(art, (int(cx - ir), int(cy - ir)), mask)
    im = add_studio_vignette(im, 0.35)
    sz = save_webp(im, WEB_ASSETS / "cover_jungle.webp", COVER_SIZE, quality=80)
    print(f"  [COVER-COMP] cover_jungle.webp  ({sz / 1024:.1f} KB)")

    # 4. Snakes & Ladders: showcase board_snakes + 3D wooden ladder + whimsical snake + glossy 3D dice + pawns
    im = crop_cover_16_9(boards["board_snakes"])
    d = ImageDraw.Draw(im)
    # 3D Wooden ladder left-center
    lx1, ly1, lx2, ly2 = W * 0.22, H * 0.84, W * 0.37, H * 0.22
    for dx, col, w_l in [(6, (0, 0, 0, 100), 14), (0, (146, 64, 14, 255), 11), (0, (251, 191, 36, 255), 4)]:
        d.line((lx1 - 18 + dx, ly1, lx2 - 18 + dx, ly2), fill=col, width=w_l)
        d.line((lx1 + 18 + dx, ly1, lx2 + 18 + dx, ly2), fill=col, width=w_l)
    for i in range(1, 7):
        t = i / 7
        rx, ry = lx1 + (lx2 - lx1) * t, ly1 + (ly2 - ly1) * t
        d.line((rx - 18, ry, rx + 18, ry), fill=(180, 83, 9, 255), width=9)
        d.line((rx - 16, ry - 2, rx + 16, ry - 2), fill=(253, 224, 71, 255), width=3)
    # Cartoon snake right-center
    pts = []
    for i in range(32):
        t = i / 31
        sx = W * 0.78 - t * W * 0.14 + math.sin(t * math.pi * 2.5) * 44
        sy = H * 0.22 + t * H * 0.64
        pts.append((sx, sy))
    for i in range(len(pts) - 1):
        d.line((pts[i][0] + 5, pts[i][1] + 7, pts[i + 1][0] + 5, pts[i + 1][1] + 7), fill=(0, 0, 0, 110), width=26)
    for i in range(len(pts) - 1):
        col = (22, 163, 74, 255) if i % 2 == 0 else (74, 222, 128, 255)
        d.line((pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]), fill=col, width=22)
    hx, hy = pts[0]
    d.ellipse((hx - 22, hy - 18, hx + 22, hy + 18), fill=(22, 163, 74, 255), outline=(20, 83, 45, 255), width=3)
    d.ellipse((hx - 11, hy - 9, hx - 1, hy + 1), fill=(255, 255, 255, 255))
    d.ellipse((hx + 1, hy - 9, hx + 11, hy + 1), fill=(255, 255, 255, 255))
    d.ellipse((hx - 8, hy - 6, hx - 4, hy - 2), fill=(15, 23, 42, 255))
    d.ellipse((hx + 4, hy - 6, hx + 8, hy - 2), fill=(15, 23, 42, 255))
    # Glossy 3D Die center
    die = Image.new("RGBA", (110, 110), (0, 0, 0, 0))
    dd = ImageDraw.Draw(die)
    dd.rounded_rectangle((6, 6, 104, 104), radius=24, fill=(252, 252, 255, 255), outline=(148, 163, 184, 255), width=4)
    for px, py in [(32, 32), (78, 32), (55, 55), (32, 78), (78, 78)]:
        dd.ellipse((px - 10, py - 10, px + 10, py + 10), fill=(220, 38, 38, 255))
    die_rot = die.rotate(-16, expand=True, resample=Image.Resampling.BICUBIC)
    im.alpha_composite(die_rot, (int(W * 0.43), int(H * 0.34)))
    im = add_studio_vignette(im, 0.32)
    sz = save_webp(im, WEB_ASSETS / "cover_snakesladders.webp", COVER_SIZE, quality=80)
    print(f"  [COVER-COMP] cover_snakesladders.webp  ({sz / 1024:.1f} KB)")

    # 5. Ludo / Aeroplane Chess: board_ludo + 4-color runway cross + 4 sleek vector fighter planes
    im = crop_cover_16_9(boards["board_ludo"])
    d = ImageDraw.Draw(im)
    # Four colorful runway strips converging to golden star center
    cx, cy = W // 2, H // 2
    d.rectangle((cx - 32, 0, cx + 32, cy), fill=(34, 197, 94, 200))
    d.rectangle((cx - 32, cy, cx + 32, H), fill=(239, 68, 68, 200))
    d.rectangle((0, cy - 32, cx, cy + 32), fill=(59, 130, 246, 200))
    d.rectangle((cx, cy - 32, W, cy + 32), fill=(245, 158, 11, 200))
    # White dashed runway centerlines
    for k in range(20, cy - 40, 28):
        d.line((cx, k, cx, k + 14), fill=(255, 255, 255, 210), width=4)
        d.line((cx, H - k, cx, H - k - 14), fill=(255, 255, 255, 210), width=4)
    for k in range(24, cx - 50, 32):
        d.line((k, cy, k + 16, cy), fill=(255, 255, 255, 210), width=4)
        d.line((W - k, cy, W - k - 16, cy), fill=(255, 255, 255, 210), width=4)
    # Center star medallion
    draw_sphere(im, cx, cy, 48, (254, 249, 195), (250, 204, 21), (180, 83, 9), border=(255, 255, 255, 255))
    # 4 colorful 3D plane medallions in corners
    plane_specs = [
        (W * 0.24, H * 0.72, (252, 165, 165), (220, 38, 38), (127, 29, 29), -45),
        (W * 0.24, H * 0.28, (147, 197, 253), (37, 99, 235), (30, 58, 138), 45),
        (W * 0.76, H * 0.28, (134, 239, 172), (22, 163, 74), (20, 83, 45), 135),
        (W * 0.76, H * 0.72, (253, 224, 71), (217, 119, 6), (120, 53, 15), -135),
    ]
    for px, py, hi, mid, dk, ang in plane_specs:
        draw_sphere(im, px, py, 54, hi, mid, dk, border=(255, 255, 255, 240))
        # Draw white crisp plane silhouette rotated
        pl = Image.new("RGBA", (90, 90), (0, 0, 0, 0))
        pd = ImageDraw.Draw(pl)
        pd.polygon([(45, 12), (53, 36), (80, 50), (80, 58), (53, 52), (51, 70), (63, 78), (63, 83), (45, 78), (27, 83), (27, 78), (39, 70), (37, 52), (10, 58), (10, 50), (37, 36)], fill=(255, 255, 255, 245))
        pl_r = pl.rotate(ang, expand=True, resample=Image.Resampling.BICUBIC)
        im.alpha_composite(pl_r, (int(px - pl_r.width // 2), int(py - pl_r.height // 2)))
    im = add_studio_vignette(im, 0.30)
    sz = save_webp(im, WEB_ASSETS / "cover_ludo.webp", COVER_SIZE, quality=80)
    print(f"  [COVER-COMP] cover_ludo.webp  ({sz / 1024:.1f} KB)")

    # 6. Xiangqi: tex_wood_kaya + board lines + carved Red & Black wood discs
    im = crop_cover_16_9(boards["tex_wood_kaya"])
    d = ImageDraw.Draw(im)
    for x in range(60, W, 86):
        d.line((x, 20, x, H - 20), fill=(92, 46, 14, 150), width=3)
    for y in range(44, H, 86):
        d.line((20, y, W - 20, y), fill=(92, 46, 14, 150), width=3)
    f_xq = load_cjk_font(56)
    xq_pieces = [
        (W * 0.30, H * 0.52, "帥", (185, 28, 28), (254, 243, 199), (245, 208, 138), (180, 120, 55)),
        (W * 0.52, H * 0.42, "車", (185, 28, 28), (254, 243, 199), (245, 208, 138), (180, 120, 55)),
        (W * 0.72, H * 0.58, "將", (24, 24, 27), (254, 243, 199), (236, 202, 138), (160, 108, 48)),
    ]
    for px, py, ch, ink, hi, mid, dk in xq_pieces:
        draw_sphere(im, px, py, 68, hi, mid, dk, border=ink + (230,))
        d = ImageDraw.Draw(im)
        d.ellipse((px - 54, py - 54, px + 54, py + 54), outline=ink + (210,), width=3)
        d.text((px, py - 2), ch, fill=ink + (255,), font=f_xq, anchor="mm")
    im = add_studio_vignette(im, 0.38)
    sz = save_webp(im, WEB_ASSETS / "cover_xiangqi.webp", COVER_SIZE, quality=80)
    print(f"  [COVER-COMP] cover_xiangqi.webp  ({sz / 1024:.1f} KB)")

    # 7. Banqi: tex_felt_emerald + face-down mystery wood discs + flipped Red 炮 & Black 車
    im = crop_cover_16_9(boards["tex_felt_emerald"])
    d = ImageDraw.Draw(im)
    for x in range(80, W, 110):
        d.line((x, 24, x, H - 24), fill=(254, 243, 199, 65), width=3)
    for y in range(54, H, 110):
        d.line((24, y, W - 24, y), fill=(254, 243, 199, 65), width=3)
    draw_sphere(im, W * 0.24, H * 0.48, 60, (180, 120, 62), (120, 63, 22), (69, 26, 3), border=(251, 191, 36, 220))
    draw_sphere(im, W * 0.76, H * 0.48, 60, (180, 120, 62), (120, 63, 22), (69, 26, 3), border=(251, 191, 36, 220))
    draw_sphere(im, W * 0.50, H * 0.50, 74, (254, 243, 199), (245, 208, 138), (180, 120, 55), border=(220, 38, 38, 255))
    d = ImageDraw.Draw(im)
    d.text((W * 0.24, H * 0.48), "?", fill=(253, 224, 71, 230), font=f_xq, anchor="mm")
    d.text((W * 0.76, H * 0.48), "?", fill=(253, 224, 71, 230), font=f_xq, anchor="mm")
    d.text((W * 0.50, H * 0.49), "炮", fill=(185, 28, 28, 255), font=load_cjk_font(62), anchor="mm")
    im = add_studio_vignette(im, 0.38)
    sz = save_webp(im, WEB_ASSETS / "cover_banqi.webp", COVER_SIZE, quality=80)
    print(f"  [COVER-COMP] cover_banqi.webp  ({sz / 1024:.1f} KB)")

    # 8. Chess: tex_marble + walnut checkered squares + gleaming 3D King/Queen emblems
    im = crop_cover_16_9(boards["tex_marble"])
    d = ImageDraw.Draw(im)
    sq = 96
    for r in range(6):
        for c in range(9):
            if (r + c) % 2 == 1:
                d.rectangle((c * sq, r * sq, (c + 1) * sq, (r + 1) * sq), fill=(72, 44, 24, 215))
    draw_sphere(im, W * 0.36, H * 0.52, 74, (255, 255, 250), (235, 224, 200), (168, 148, 118), border=(217, 165, 76, 255))
    draw_sphere(im, W * 0.64, H * 0.48, 74, (100, 116, 139), (30, 41, 59), (2, 6, 23), border=(217, 165, 76, 255))
    f_ch = load_cjk_font(72)
    d = ImageDraw.Draw(im)
    d.text((W * 0.36, H * 0.52), "♔", fill=(42, 24, 10, 255), font=f_ch, anchor="mm")
    d.text((W * 0.64, H * 0.48), "♛", fill=(254, 243, 199, 255), font=f_ch, anchor="mm")
    im = add_studio_vignette(im, 0.38)
    sz = save_webp(im, WEB_ASSETS / "cover_chess.webp", COVER_SIZE, quality=80)
    print(f"  [COVER-COMP] cover_chess.webp  ({sz / 1024:.1f} KB)")

    # 9. Go: tex_wood_kaya + crisp goban lines + glossy Yunzi black & clamshell white stones
    im = crop_cover_16_9(boards["tex_wood_kaya"])
    d = ImageDraw.Draw(im)
    step = 68
    for x in range(44, W, step):
        d.line((x, 0, x, H), fill=(48, 26, 8, 200), width=3)
    for y in range(28, H, step):
        d.line((0, y, W, y), fill=(48, 26, 8, 200), width=3)
    stones = [
        (44 + step * 3, 28 + step * 2, True), (44 + step * 4, 28 + step * 3, True),
        (44 + step * 5, 28 + step * 2, False), (44 + step * 4, 28 + step * 2, False),
        (44 + step * 6, 28 + step * 3, True), (44 + step * 5, 28 + step * 4, False),
        (44 + step * 7, 28 + step * 2, False), (44 + step * 3, 28 + step * 4, True),
    ]
    for sx, sy, is_blk in stones:
        if is_blk:
            draw_sphere(im, sx, sy, 32, (100, 116, 139), (30, 41, 59), (2, 6, 23))
        else:
            draw_sphere(im, sx, sy, 32, (255, 255, 255), (241, 245, 249), (186, 196, 210), border=(148, 163, 184, 180))
    im = add_studio_vignette(im, 0.34)
    sz = save_webp(im, WEB_ASSETS / "cover_go.webp", COVER_SIZE, quality=80)
    print(f"  [COVER-COMP] cover_go.webp  ({sz / 1024:.1f} KB)")

    # 10. Othello: tex_felt_emerald + crisp emerald grid + 2x2 iconic center + golden flip disc
    im = crop_cover_16_9(boards["tex_felt_emerald"])
    d = ImageDraw.Draw(im)
    sq = 96
    ox = (W - 8 * sq) // 2
    for r in range(5):
        for c in range(8):
            d.rectangle((ox + c * sq, 20 + r * sq, ox + (c + 1) * sq, 20 + (r + 1) * sq), outline=(254, 243, 199, 90), width=2)
    for (gc, gr, is_blk) in [(3, 1, False), (4, 1, True), (3, 2, True), (4, 2, False), (2, 2, True), (5, 1, False)]:
        sx, sy = ox + gc * sq + sq // 2, 20 + gr * sq + sq // 2
        if is_blk:
            draw_sphere(im, sx, sy, 38, (100, 116, 139), (30, 41, 59), (2, 6, 23), border=(148, 163, 184, 150))
        else:
            draw_sphere(im, sx, sy, 38, (255, 255, 255), (241, 245, 249), (180, 190, 205), border=(255, 255, 255, 220))
    im = add_studio_vignette(im, 0.35)
    sz = save_webp(im, WEB_ASSETS / "cover_othello.webp", COVER_SIZE, quality=80)
    print(f"  [COVER-COMP] cover_othello.webp  ({sz / 1024:.1f} KB)")

    # 11. Gomoku: tex_wood_kaya + glowing golden 5-in-a-row diagonal!
    im = crop_cover_16_9(boards["tex_wood_kaya"])
    d = ImageDraw.Draw(im)
    step = 62
    for x in range(40, W, step):
        d.line((x, 0, x, H), fill=(78, 42, 12, 180), width=2)
    for y in range(28, H, step):
        d.line((0, y, W, y), fill=(78, 42, 12, 180), width=2)
    # Glowing golden win beam
    p0 = (40 + step * 3, 28 + step * 5)
    p4 = (40 + step * 7, 28 + step * 1)
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(glow).line((p0[0], p0[1], p4[0], p4[1]), fill=(250, 204, 21, 220), width=28)
    im.alpha_composite(glow.filter(ImageFilter.GaussianBlur(10)))
    for i in range(5):
        draw_sphere(im, 40 + step * (3 + i), 28 + step * (5 - i), 27, (100, 116, 139), (30, 41, 59), (2, 6, 23), border=(253, 224, 71, 220))
    for cx_i, cy_i in [(4, 5), (5, 5), (6, 4), (3, 3), (4, 2), (7, 3)]:
        draw_sphere(im, 40 + step * cx_i, 28 + step * cy_i, 27, (255, 255, 255), (241, 245, 249), (186, 196, 210))
    im = add_studio_vignette(im, 0.34)
    sz = save_webp(im, WEB_ASSETS / "cover_gomoku.webp", COVER_SIZE, quality=80)
    print(f"  [COVER-COMP] cover_gomoku.webp  ({sz / 1024:.1f} KB)")

    # 12. Connect4: royal sapphire cabinet with glossy red & yellow discs
    im = Image.new("RGBA", (W, H), (15, 23, 42, 255))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((54, 24, W - 54, H - 16), radius=26, fill=(29, 78, 216, 255), outline=(96, 165, 250, 255), width=6)
    cols_n, rows_n = 7, 4
    cw_c = (W - 140) / cols_n
    ch_c = (H - 64) / rows_n
    grid_c4 = [
        [0, 0, 2, 0, 1, 0, 0],
        [0, 1, 1, 2, 2, 0, 0],
        [0, 2, 1, 1, 2, 1, 0],
        [1, 2, 2, 1, 1, 2, 2],
    ]
    for r in range(rows_n):
        for c in range(cols_n):
            cx_c = 70 + cw_c * (c + 0.5)
            cy_c = 36 + ch_c * (r + 0.5)
            v = grid_c4[r][c]
            if v == 1:
                draw_sphere(im, cx_c, cy_c, 34, (254, 202, 202), (239, 68, 68), (153, 27, 27), shadow_off=(2, 3))
            elif v == 2:
                draw_sphere(im, cx_c, cy_c, 34, (254, 249, 195), (250, 204, 21), (180, 83, 9), shadow_off=(2, 3))
            else:
                ImageDraw.Draw(im).ellipse((cx_c - 34, cy_c - 34, cx_c + 34, cy_c + 34), fill=(15, 23, 42, 255), outline=(30, 58, 138, 255), width=4)
    im = add_studio_vignette(im, 0.36)
    sz = save_webp(im, WEB_ASSETS / "cover_connect4.webp", COVER_SIZE, quality=80)
    print(f"  [COVER-COMP] cover_connect4.webp  ({sz / 1024:.1f} KB)")

    # 13. Checkers: already generated via AI cover if present
    if not (WEB_ASSETS / "cover_checkers.webp").exists():
        im = crop_cover_16_9(boards["tex_marble"])
        d = ImageDraw.Draw(im)
        sq = 96
        for r in range(5):
            for c in range(9):
                if (r + c) % 2 == 1:
                    d.rectangle((c * sq, r * sq, (c + 1) * sq, (r + 1) * sq), fill=(92, 42, 24, 225))
        draw_sphere(im, W * 0.32, H * 0.55, 58, (252, 165, 165), (220, 38, 38), (127, 29, 29), border=(254, 202, 202, 230))
        draw_sphere(im, W * 0.52, H * 0.45, 62, (252, 165, 165), (220, 38, 38), (127, 29, 29), border=(253, 224, 71, 255))
        draw_sphere(im, W * 0.72, H * 0.52, 58, (100, 116, 139), (30, 41, 59), (2, 6, 23), border=(148, 163, 184, 220))
        im = add_studio_vignette(im, 0.36)
        sz = save_webp(im, WEB_ASSETS / "cover_checkers.webp", COVER_SIZE, quality=80)
        print(f"  [COVER-COMP] cover_checkers.webp  ({sz / 1024:.1f} KB)")

    # 14. Gobblet: tex_wood_kaya + 3x3 carved grid + colorful big/med/small nesting pawns
    im = crop_cover_16_9(boards["tex_wood_kaya"])
    d = ImageDraw.Draw(im)
    for k in [W * 0.36, W * 0.64]:
        d.line((k, 36, k, H - 36), fill=(92, 46, 14, 190), width=8)
    for k in [H * 0.35, H * 0.65]:
        d.line((110, k, W - 110, k), fill=(92, 46, 14, 190), width=8)
    draw_sphere(im, W * 0.25, H * 0.52, 64, (253, 186, 116), (234, 88, 12), (154, 52, 18), border=(255, 255, 255, 235))
    draw_sphere(im, W * 0.50, H * 0.50, 52, (147, 197, 253), (37, 99, 235), (30, 58, 138), border=(255, 255, 255, 235))
    draw_sphere(im, W * 0.74, H * 0.54, 40, (134, 239, 172), (22, 163, 74), (20, 83, 45), border=(255, 255, 255, 235))
    # Cute eyes on gobblers
    d = ImageDraw.Draw(im)
    for px, py, r in [(W * 0.25, H * 0.52, 64), (W * 0.50, H * 0.50, 52), (W * 0.74, H * 0.54, 40)]:
        d.ellipse((px - r * 0.35, py - r * 0.25, px - r * 0.08, py + r * 0.02), fill=(255, 255, 255, 255))
        d.ellipse((px + r * 0.08, py - r * 0.25, px + r * 0.35, py + r * 0.02), fill=(255, 255, 255, 255))
        d.ellipse((px - r * 0.26, py - r * 0.16, px - r * 0.14, py - r * 0.04), fill=(15, 23, 42, 255))
        d.ellipse((px + r * 0.14, py - r * 0.16, px + r * 0.26, py - r * 0.04), fill=(15, 23, 42, 255))
    im = add_studio_vignette(im, 0.34)
    sz = save_webp(im, WEB_ASSETS / "cover_gobblet.webp", COVER_SIZE, quality=80)
    print(f"  [COVER-COMP] cover_gobblet.webp  ({sz / 1024:.1f} KB)")

    # 15. Dots & Boxes: warm vintage notebook paper + glowing coral/sky/mint filled boxes & crisp nodes
    im = Image.new("RGBA", (W, H), (252, 248, 236, 255))
    d = ImageDraw.Draw(im)
    for y in range(24, H, 28):
        d.line((0, y, W, y), fill=(186, 214, 240, 120), width=2)
    step = 94
    ox, oy = 100, 40
    filled = [(1, 1, (239, 68, 68)), (2, 1, (59, 130, 246)), (3, 1, (16, 185, 129)), (2, 2, (239, 68, 68)), (4, 2, (59, 130, 246))]
    for gc, gr, col in filled:
        x0, y0 = ox + gc * step, oy + gr * step
        d.rounded_rectangle((x0 + 6, y0 + 6, x0 + step - 6, y0 + step - 6), radius=14, fill=col + (115,), outline=col + (255,), width=7)
    for r in range(4):
        for c in range(7):
            nx, ny = ox + c * step, oy + r * step
            d.ellipse((nx - 9, ny - 9, nx + 9, ny + 9), fill=(30, 41, 59, 255), outline=(255, 255, 255, 255), width=3)
    im = add_studio_vignette(im, 0.28)
    sz = save_webp(im, WEB_ASSETS / "cover_dotsboxes.webp", COVER_SIZE, quality=80)
    print(f"  [COVER-COMP] cover_dotsboxes.webp  ({sz / 1024:.1f} KB)")

    # 16. Junqi: board_tactical + embossed crimson & navy military chess tiles
    im = crop_cover_16_9(boards["board_tactical"])
    d = ImageDraw.Draw(im)
    tiles_jq = [
        (W * 0.27, H * 0.42, "司令", (185, 28, 28), (254, 202, 202)),
        (W * 0.52, H * 0.54, "炸彈", (217, 119, 6), (254, 240, 138)),
        (W * 0.74, H * 0.42, "軍旗", (30, 64, 175), (191, 219, 254)),
    ]
    f_jq = load_cjk_font(40)
    for tx, ty, lbl, bgc, bdr in tiles_jq:
        d.rounded_rectangle((tx - 78 + 6, ty - 42 + 8, tx + 78 + 6, ty + 42 + 8), radius=14, fill=(0, 0, 0, 130))
        d.rounded_rectangle((tx - 78, ty - 42, tx + 78, ty + 42), radius=14, fill=bgc + (255,), outline=bdr + (255,), width=5)
        d.text((tx, ty), lbl, fill=(255, 255, 255, 255), font=f_jq, anchor="mm")
    im = add_studio_vignette(im, 0.36)
    sz = save_webp(im, WEB_ASSETS / "cover_junqi.webp", COVER_SIZE, quality=80)
    print(f"  [COVER-COMP] cover_junqi.webp  ({sz / 1024:.1f} KB)")

    # 17. Minesweeper: metallic beveled 3D tiles, vibrant numbers, crisp red flags & glowing mine
    im = crop_cover_16_9(boards["board_tactical"])
    # Tint slate metallic
    tint = Image.new("RGBA", (W, H), (15, 23, 42, 165))
    im = Image.alpha_composite(im, tint)
    d = ImageDraw.Draw(im)
    ts = 76
    ox, oy = 56, 24
    layout = [
        ["H", "H", "1", "0", "0", "1", "F", "H", "H"],
        ["H", "2", "1", "1", "1", "2", "2", "1", "H"],
        ["H", "F", "1", "2", "M", "2", "1", "H", "H"],
        ["H", "H", "2", "2", "2", "1", "H", "H", "H"],
        ["H", "H", "H", "H", "H", "H", "H", "H", "H"],
    ]
    num_cols = {"1": (56, 189, 248), "2": (74, 222, 128), "3": (248, 113, 113)}
    f_ms = load_cjk_font(38)
    for r, row in enumerate(layout):
        for c, cell in enumerate(row):
            x0, y0 = ox + c * ts, oy + r * ts
            if cell in ("H", "F"):
                d.rounded_rectangle((x0 + 3, y0 + 3, x0 + ts - 3, y0 + ts - 3), radius=10, fill=(71, 85, 105, 255), outline=(148, 163, 184, 255), width=3)
                d.line((x0 + 7, y0 + 6, x0 + ts - 7, y0 + 6), fill=(226, 232, 240, 180), width=3)
                if cell == "F":
                    d.polygon([(x0 + 28, y0 + 18), (x0 + 56, y0 + 30), (x0 + 28, y0 + 42)], fill=(239, 68, 68, 255))
                    d.line((x0 + 28, y0 + 18, x0 + 28, y0 + 58), fill=(254, 240, 138, 255), width=4)
            else:
                bgc = (153, 27, 27, 255) if cell == "M" else (30, 41, 59, 240)
                d.rounded_rectangle((x0 + 3, y0 + 3, x0 + ts - 3, y0 + ts - 3), radius=10, fill=bgc, outline=(51, 65, 85, 255), width=2)
                if cell in num_cols:
                    d.text((x0 + ts // 2, y0 + ts // 2), cell, fill=num_cols[cell] + (255,), font=f_ms, anchor="mm")
                elif cell == "M":
                    draw_sphere(im, x0 + ts // 2, y0 + ts // 2, 22, (254, 202, 202), (220, 38, 38), (69, 10, 10), shadow_off=(2, 3))
    im = add_studio_vignette(im, 0.34)
    sz = save_webp(im, WEB_ASSETS / "cover_minesweeper.webp", COVER_SIZE, quality=80)
    print(f"  [COVER-COMP] cover_minesweeper.webp  ({sz / 1024:.1f} KB)")


def main():
    WEB_ASSETS.mkdir(parents=True, exist_ok=True)
    print("=== Building v4.0.0 WebP Board Textures ===")
    boards = build_boards()
    print("=== Building v4.0.0 WebP Lobby Box-Art Covers (22 games) ===")
    build_covers(boards)
    webps = list(WEB_ASSETS.glob("*.webp"))
    total_kb = sum(p.stat().st_size for p in webps) / 1024.0
    print(f"[DONE] Generated {len(webps)} WebP assets, total size = {total_kb:.1f} KB ({total_kb/1024:.2f} MB)")


if __name__ == "__main__":
    main()
