"""Area, ground-zone, Bagua diagram, and 5-element annihilation reaction VFX drawers."""

import math
from PIL import Image

WHITE = (255, 255, 255, 255)
HI = (232, 240, 248, 255)
MID = (176, 198, 220, 235)
LOW = (120, 148, 178, 150)

# 8 classical Bagua trigrams (1=Yang solid bar, 0=Yin broken bar, inner->outer)
BAGUA_TRIGRAMS = [
    (1, 1, 1),  # 乾 Qian (N)
    (0, 1, 1),  # 兑 Dui (NE)
    (1, 0, 1),  # 离 Li (E)
    (0, 0, 1),  # 震 Zhen (SE)
    (0, 0, 0),  # 坤 Kun (S)
    (1, 0, 0),  # 艮 Gen (SW)
    (0, 1, 0),  # 坎 Kan (W)
    (1, 1, 0),  # 巽 Xun (NW)
]


def put_px(img: Image.Image, gx: int, gy: int, col: tuple[int, int, int, int], scale: int = 2) -> None:
    w, h = img.size
    x0, y0 = gx * scale, gy * scale
    if x0 < 0 or y0 < 0 or x0 >= w or y0 >= h:
        return
    for dy in range(scale):
        for dx in range(scale):
            if 0 <= x0 + dx < w and 0 <= y0 + dy < h:
                cur = img.getpixel((x0 + dx, y0 + dy))
                if col[3] >= cur[3] or cur[3] == 0:
                    img.putpixel((x0 + dx, y0 + dy), col)


def blend_px(img: Image.Image, gx: int, gy: int, col: tuple[int, int, int, int], scale: int = 2) -> None:
    w, h = img.size
    x0, y0 = gx * scale, gy * scale
    if x0 < 0 or y0 < 0 or x0 + scale > w or y0 + scale > h:
        return
    a = col[3] / 255.0
    bg = img.getpixel((x0, y0))
    if bg[3] == 0:
        r, g, b, na = col
    else:
        r = min(255, int(bg[0] * (1 - a) + col[0] * a))
        g = min(255, int(bg[1] * (1 - a) + col[1] * a))
        b = min(255, int(bg[2] * (1 - a) + col[2] * a))
        na = min(255, max(bg[3], col[3]))
    for dy in range(scale):
        for dx in range(scale):
            img.putpixel((x0 + dx, y0 + dy), (r, g, b, na))


def draw_ring_grid(img: Image.Image, cx: int, cy: int, r: float, thick: float, col: tuple[int, int, int, int], scale: int = 2) -> None:
    gw, gh = img.size[0] // scale, img.size[1] // scale
    r_in2 = max(0.0, r - thick) ** 2
    r_out2 = (r + thick) ** 2
    for gy in range(max(0, int(cy - r - thick - 1)), min(gh, int(cy + r + thick + 2))):
        for gx in range(max(0, int(cx - r - thick - 1)), min(gw, int(cx + r + thick + 2))):
            d2 = (gx - cx) ** 2 + (gy - cy) ** 2
            if r_in2 <= d2 <= r_out2:
                put_px(img, gx, gy, col, scale)


def draw_line_grid(img: Image.Image, x0: float, y0: float, x1: float, y1: float, col: tuple[int, int, int, int], scale: int = 2) -> None:
    steps = max(1, int(math.hypot(x1 - x0, y1 - y0) * 1.6))
    for i in range(steps + 1):
        u = i / steps
        put_px(img, round(x0 + (x1 - x0) * u), round(y0 + (y1 - y0) * u), col, scale)


def draw_whisk_sweep_frames() -> list[Image.Image]:
    # 128x128 (grid 64x64 @ scale 2), center at (11, 32) => originX ~ 0.18, originY = 0.5, reach ~ 49 grid units (98px)
    frames: list[Image.Image] = []
    cx, cy = 11, 32
    max_r = 49.0
    half_arc = math.radians(55.0)
    for fi in range(8):
        img = Image.new("RGBA", (128, 128), (0, 0, 0, 0))
        t = fi / 7.0
        fade = int(255 * (1.0 - max(0.0, (t - 0.55) / 0.45)))
        lead_r = max_r * min(1.0, 0.38 + t * 0.85)
        tail_r = max(4.0, lead_r - (16.0 if t < 0.7 else 16.0 * (1.0 - (t - 0.7) / 0.3)))
        # Sweeping brush angle frontier across [-55deg, +55deg]
        sweep_start = -half_arc
        sweep_end = -half_arc + (2 * half_arc) * min(1.0, t * 1.45 + 0.15)
        for gy in range(64):
            for gx in range(cx - 2, 64):
                dx, dy = gx - cx, gy - cy
                dist = math.hypot(dx, dy)
                if dist < tail_r or dist > lead_r:
                    continue
                ang = math.atan2(dy, dx)
                if abs(ang) > half_arc or ang > sweep_end:
                    continue
                # Crisp layered horsetail-silk strands along radial arcs
                radial_u = (dist - tail_r) / max(1.0, lead_r - tail_r)
                strand = (int(abs(ang * 14)) + fi) % 3 == 0
                if radial_u > 0.76:
                    c = (WHITE[0], WHITE[1], WHITE[2], fade)
                elif radial_u > 0.45 or strand:
                    c = (HI[0], HI[1], HI[2], int(fade * 0.9))
                else:
                    c = (MID[0], MID[1], MID[2], int(fade * 0.6))
                put_px(img, gx, gy, c, 2)
        # Whisk handle flash near origin
        if fi < 4:
            draw_line_grid(img, cx - 5, cy, cx + 2, cy, WHITE, 2)
        frames.append(img)
    return frames


def draw_bagua_pulse_frames() -> list[Image.Image]:
    # 128x128 @ native scale=1 so all 8 classical trigrams (☰☱☲☳☴☵☶☷) + Taiji curve are razor crisp!
    frames: list[Image.Image] = []
    cx, cy = 64, 64
    for fi in range(10):
        img = Image.new("RGBA", (128, 128), (0, 0, 0, 0))
        t = fi / 9.0
        scale_r = 0.56 + 0.44 * min(1.0, t * 1.4)
        alpha = 255 if t < 0.65 else int(255 * (1.0 - (t - 0.65) / 0.35))
        c_white = (255, 255, 255, alpha)
        c_hi = (228, 240, 250, alpha)
        c_mid = (165, 192, 218, int(alpha * 0.85))
        rot = fi * 0.06

        outer_r = 58.0 * scale_r
        inner_r = 35.0 * scale_r
        taiji_r = 16.0 * scale_r

        # Crisp octagon outer & inner borders (scale=1)
        for r_oct, col in ((outer_r, c_white), (outer_r - 1.5, c_hi), (inner_r, c_mid), (inner_r + 1.5, c_hi)):
            pts = [(cx + math.cos(rot + k * math.pi / 4 + math.pi / 8) * r_oct,
                    cy + math.sin(rot + k * math.pi / 4 + math.pi / 8) * r_oct) for k in range(8)]
            for k in range(8):
                draw_line_grid(img, pts[k][0], pts[k][1], pts[(k + 1) % 8][0], pts[(k + 1) % 8][1], col, 1)

        # Crisp 2px-thick trigrams spaced evenly between r=39 and r=53
        for k, trig in enumerate(BAGUA_TRIGRAMS):
            ang = rot + k * (math.pi / 4) - math.pi / 2
            ux, uy = math.cos(ang), math.sin(ang)
            tx, ty = -uy, ux
            half_len = 8.5 * scale_r
            for bar_idx, is_yang in enumerate(trig):
                br = (inner_r + 5.5 * scale_r) + bar_idx * (5.0 * scale_r)
                for sub in (-0.5, 0.5):
                    bx, by = cx + ux * (br + sub), cy + uy * (br + sub)
                    if is_yang:
                        draw_line_grid(img, bx - tx * half_len, by - ty * half_len, bx + tx * half_len, by + ty * half_len, c_white, 1)
                    else:
                        gap = 2.4 * scale_r
                        draw_line_grid(img, bx - tx * half_len, by - ty * half_len, bx - tx * gap, by - ty * gap, c_hi, 1)
                        draw_line_grid(img, bx + tx * gap, by + ty * gap, bx + tx * half_len, by + ty * half_len, c_hi, 1)

        # Crisp central Taiji Yin-Yang symbol
        draw_ring_grid(img, cx, cy, taiji_r, 1.0, c_white, 1)
        for gy in range(int(cy - taiji_r), int(cy + taiji_r) + 1):
            for gx in range(int(cx - taiji_r), int(cx + taiji_r) + 1):
                dx, dy = gx - cx, gy - cy
                if dx * dx + dy * dy > taiji_r * taiji_r:
                    continue
                rx = dx * math.cos(-rot * 2) - dy * math.sin(-rot * 2)
                ry = dx * math.sin(-rot * 2) + dy * math.cos(-rot * 2)
                d_top = math.hypot(rx, ry + taiji_r * 0.5)
                d_bot = math.hypot(rx, ry - taiji_r * 0.5)
                if d_top <= taiji_r * 0.16:
                    put_px(img, gx, gy, c_mid, 1)
                elif d_bot <= taiji_r * 0.16:
                    put_px(img, gx, gy, c_white, 1)
                elif d_top <= taiji_r * 0.5:
                    put_px(img, gx, gy, c_white, 1)
                elif d_bot <= taiji_r * 0.5:
                    put_px(img, gx, gy, c_mid, 1)
                elif rx >= 0:
                    put_px(img, gx, gy, c_white, 1)
                else:
                    put_px(img, gx, gy, (90, 118, 150, int(alpha * 0.72)), 1)

        frames.append(img)
    return frames


def draw_star_impact_frames() -> list[Image.Image]:
    frames: list[Image.Image] = []
    cx, cy = 32, 32
    for fi in range(10):
        img = Image.new("RGBA", (128, 128), (0, 0, 0, 0))
        t = fi / 9.0
        alpha = int(255 * (1.0 - max(0.0, (t - 0.5) / 0.5)))
        c_w = (255, 255, 255, alpha)
        c_h = (225, 238, 250, alpha)
        c_l = (140, 175, 210, int(alpha * 0.7))
        r = 6.0 + 23.0 * min(1.0, t * 1.35)
        draw_ring_grid(img, cx, cy, r, 1.3, c_w, 2)
        draw_ring_grid(img, cx, cy, r * 0.65, 0.9, c_h, 2)
        for k in range(8):
            a = k * (math.pi / 4) + (0.2 if k % 2 else 0.0)
            r0 = 3.0 if fi < 5 else r * 0.45
            draw_line_grid(img, cx + math.cos(a) * r0, cy + math.sin(a) * r0, cx + math.cos(a) * (r + 1.5), cy + math.sin(a) * (r + 1.5), c_h if k % 2 == 0 else c_l, 2)
            px = round(cx + math.cos(a + 0.12) * min(29.0, r + 2.0))
            py = round(cy + math.sin(a + 0.12) * min(29.0, r + 2.0))
            put_px(img, px, py, c_w, 2)
        if fi < 4:
            draw_ring_grid(img, cx, cy, 3.5 - fi * 0.6, 2.0, c_w, 2)
        frames.append(img)
    return frames


def draw_sword_scar_frames() -> list[Image.Image]:
    frames: list[Image.Image] = []
    for fi in range(6):
        img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
        pulse = 200 + int(55 * math.sin(fi * math.pi / 3))
        c_w = (255, 255, 255, pulse)
        c_h = (210, 232, 250, int(pulse * 0.85))
        for off, a in ((-0.38, c_h), (0.38, c_h), (0.0, c_w)):
            x0 = 16 + int(math.cos(off) * -13)
            y0 = 16 + int(math.sin(off) * -13)
            x1 = 16 + int(math.cos(off) * 13)
            y1 = 16 + int(math.sin(off) * 13)
            draw_line_grid(img, x0, y0, x1, y1, a, 2)
        for k in range(4):
            sx = 8 + ((k * 5 + fi * 3) % 17)
            sy = 12 + ((k * 3 + fi * 2) % 9)
            put_px(img, sx, sy, c_w, 2)
        frames.append(img)
    return frames


def draw_zone_steam_frames() -> list[Image.Image]:
    frames: list[Image.Image] = []
    cx, cy = 32, 32
    cyan = (90, 230, 255, 165)
    mist = (225, 248, 255, 185)
    warm = (255, 168, 95, 145)
    for fi in range(8):
        img = Image.new("RGBA", (128, 128), (0, 0, 0, 0))
        rot = fi * (math.pi / 4)
        draw_ring_grid(img, cx, cy, 28.0, 1.0, (120, 235, 255, 140), 2)
        for arm in range(4):
            a0 = rot + arm * (math.pi / 2)
            col = warm if arm % 2 == 1 else cyan
            for s in range(18):
                r = 5.0 + s * 1.25
                a = a0 + s * 0.19
                px = round(cx + math.cos(a) * r)
                py = round(cy + math.sin(a) * r)
                put_px(img, px, py, mist if s % 5 == 0 else col, 2)
                put_px(img, px + 1, py, (col[0], col[1], col[2], 95), 2)
        frames.append(img)
    return frames


def draw_zone_mire_frames() -> list[Image.Image]:
    frames: list[Image.Image] = []
    cx, cy = 32, 32
    indigo = (65, 125, 215, 185)
    ochre = (205, 145, 80, 175)
    cyan = (100, 215, 250, 150)
    for fi in range(8):
        img = Image.new("RGBA", (128, 128), (0, 0, 0, 0))
        for r_base, col in ((28.0, ochre), (21.0, indigo), (13.0, cyan)):
            r = r_base - (fi % 4) * 1.1
            draw_ring_grid(img, cx, cy, r, 1.0, col, 2)
        for k in range(6):
            a = k * (math.pi / 3) - fi * 0.25
            r = 8.0 + ((k * 4 + fi * 2) % 18)
            put_px(img, round(cx + math.cos(a) * r), round(cy + math.sin(a) * r), ochre if k % 2 else cyan, 2)
        frames.append(img)
    return frames


def draw_zone_crater_frames() -> list[Image.Image]:
    frames: list[Image.Image] = []
    cx, cy = 32, 32
    dark = (92, 42, 24, 195)
    lava = (255, 125, 40, 225)
    hot = (255, 232, 145, 240)
    for fi in range(8):
        img = Image.new("RGBA", (128, 128), (0, 0, 0, 0))
        draw_ring_grid(img, cx, cy, 28.0, 1.5, dark, 2)
        draw_ring_grid(img, cx, cy, 26.5, 0.7, lava, 2)
        for k in range(7):
            a = k * (2 * math.pi / 7)
            for step in range(4, 26):
                jitter = math.sin(step * 0.9 + k) * 1.2
                px = round(cx + math.cos(a) * step - math.sin(a) * jitter)
                py = round(cy + math.sin(a) * step + math.cos(a) * jitter)
                c = hot if (step + fi) % 5 == 0 else lava
                put_px(img, px, py, c, 2)
        frames.append(img)
    return frames


def draw_reaction_frames(kind: str) -> list[Image.Image]:
    # 5 bespoke 128x128 10-frame multi-color annihilation bursts (diameter 118px -> radius ~ 29 grid units)
    frames: list[Image.Image] = []
    cx, cy = 32, 32
    palettes = {
        "water_fire": ((60, 210, 255), (255, 120, 38), (240, 252, 255)),
        "fire_metal": ((255, 122, 35), (250, 205, 75), (255, 248, 220)),
        "metal_wood": ((248, 202, 72), (76, 228, 125), (242, 255, 225)),
        "wood_earth": ((76, 225, 122), (205, 145, 82), (235, 255, 210)),
        "earth_water": ((205, 145, 82), (60, 205, 250), (225, 248, 255)),
    }
    c1, c2, c_core = palettes[kind]
    for fi in range(10):
        img = Image.new("RGBA", (128, 128), (0, 0, 0, 0))
        t = fi / 9.0
        alpha = int(255 * (1.0 - max(0.0, (t - 0.55) / 0.45)))
        col1 = (*c1, alpha)
        col2 = (*c2, alpha)
        colw = (*c_core, alpha)
        r = 6.0 + 23.5 * min(1.0, t * 1.25)

        draw_ring_grid(img, cx, cy, r, 1.4, col1, 2)
        draw_ring_grid(img, cx, cy, max(2.0, r - 3.2), 1.1, colw if fi < 5 else col2, 2)

        n_arms = 6 if kind in ("wood_earth", "water_fire") else 8
        for k in range(n_arms):
            a_base = k * (2 * math.pi / n_arms) + t * (1.6 if kind == "water_fire" else 0.7)
            col = col1 if k % 2 == 0 else col2
            if kind in ("fire_metal", "metal_wood"):
                # Angular shattering shards / flying blades
                dx = math.cos(a_base) * r
                dy = math.sin(a_base) * r
                draw_line_grid(img, cx + dx * 0.45, cy + dy * 0.45, cx + dx, cy + dy, col, 2)
                put_px(img, round(cx + dx), round(cy + dy), colw, 2)
            else:
                # Spiraling thorns / tidal droplets / steam swirls
                for s in range(4, int(r) + 1):
                    swirl = a_base + (s * 0.08 if kind == "water_fire" else math.sin(s * 0.6) * 0.14)
                    px = round(cx + math.cos(swirl) * s)
                    py = round(cy + math.sin(swirl) * s)
                    put_px(img, px, py, colw if s > r - 2 else col, 2)
        if fi < 4:
            draw_ring_grid(img, cx, cy, 4.5 - fi * 0.8, 2.2, colw, 2)
        frames.append(img)
    return frames


def draw_lightning_rod_frames() -> list[Image.Image]:
    # 48x64 (grid 24x32 @ scale 2): hovering spirit lightning needle with crackling arcs
    frames: list[Image.Image] = []
    cyan = (70, 215, 255, 240)
    blue = (125, 235, 255, 210)
    for fi in range(6):
        img = Image.new("RGBA", (48, 64), (0, 0, 0, 0))
        bob = -1 if fi in (1, 2) else 1 if fi in (4, 5) else 0
        draw_line_grid(img, 12, 5 + bob, 12, 26 + bob, WHITE, 2)
        draw_line_grid(img, 10, 9 + bob, 14, 9 + bob, cyan, 2)
        put_px(img, 12, 4 + bob, cyan, 2)
        # Crackling jagged mini arcs
        jag = (-1 if fi % 2 == 0 else 1)
        draw_line_grid(img, 12, 12 + bob, 12 + jag * 4, 15 + bob, blue, 2)
        draw_line_grid(img, 12 + jag * 4, 15 + bob, 12 + jag * 2, 19 + bob, WHITE, 2)
        draw_line_grid(img, 12, 18 + bob, 12 - jag * 4, 22 + bob, cyan, 2)
        frames.append(img)
    return frames
