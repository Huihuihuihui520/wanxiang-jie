"""Generate 24 custom top-down Xianxia pixel-art VFX sprite sheets into public/assets/vfx/."""

import math
from pathlib import Path
from PIL import Image, ImageDraw

from vfx_reactions import (
    HI,
    LOW,
    MID,
    WHITE,
    draw_bagua_pulse_frames,
    draw_lightning_rod_frames,
    draw_line_grid,
    draw_reaction_frames,
    draw_ring_grid,
    draw_star_impact_frames,
    draw_sword_scar_frames,
    draw_whisk_sweep_frames,
    draw_zone_crater_frames,
    draw_zone_mire_frames,
    draw_zone_steam_frames,
    put_px,
)

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "assets" / "vfx"
PREVIEW_PATH = Path(
    r"C:\Users\黄辉\.gemini\antigravity\brain\d916e5e7-0f81-4fb9-82cc-aba9bc442530\scratch\vfx_preview.png"
)


def save_sheet(name: str, frames: list[Image.Image]) -> tuple[str, Image.Image]:
    fw, fh = frames[0].size
    sheet = Image.new("RGBA", (fw * len(frames), fh), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        sheet.paste(f, (i * fw, 0))
    sheet.save(OUT_DIR / f"{name}.png", optimize=True)
    return name, frames[len(frames) // 2]


def draw_flying_sword() -> list[Image.Image]:
    # 48x24 (grid 24x12 @ scale 2), pointing right (+X)
    frames: list[Image.Image] = []
    for fi in range(4):
        img = Image.new("RGBA", (48, 24), (0, 0, 0, 0))
        # Pommel & hilt
        draw_line_grid(img, 3, 6, 7, 6, LOW, 2)
        put_px(img, 2, 6, MID, 2)
        # Cloud crossguard
        draw_line_grid(img, 8, 3, 8, 9, HI, 2)
        put_px(img, 7, 4, MID, 2)
        put_px(img, 7, 8, MID, 2)
        # Blade body & bright core spine
        draw_line_grid(img, 9, 5, 20, 5, HI, 2)
        draw_line_grid(img, 9, 7, 20, 7, MID, 2)
        draw_line_grid(img, 9, 6, 22, 6, WHITE, 2)
        # Shimmering qi trailing pixel
        put_px(img, 4 - fi, 4, LOW, 2)
        put_px(img, 6 - fi, 8, LOW, 2)
        frames.append(img)
    return frames


def draw_needle() -> list[Image.Image]:
    # 32x16 (grid 16x8 @ scale 2), pointing right (+X)
    frames: list[Image.Image] = []
    for fi in range(4):
        img = Image.new("RGBA", (32, 16), (0, 0, 0, 0))
        draw_line_grid(img, 4, 4, 14, 4, WHITE, 2)
        draw_line_grid(img, 5, 3, 12, 3, HI, 2)
        draw_line_grid(img, 5, 5, 12, 5, MID, 2)
        put_px(img, 3 - (fi % 3), 4, HI, 2)
        put_px(img, 1, 3 if fi % 2 == 0 else 5, LOW, 2)
        frames.append(img)
    return frames


def draw_orb() -> list[Image.Image]:
    # 32x32 (grid 16x16 @ scale 2)
    frames: list[Image.Image] = []
    for fi in range(6):
        img = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
        draw_ring_grid(img, 8, 8, 5.5, 1.0, LOW, 2)
        draw_ring_grid(img, 8, 8, 4.0, 1.5, HI, 2)
        draw_ring_grid(img, 8, 8, 2.0, 2.0, WHITE, 2)
        a = fi * (math.pi / 3)
        put_px(img, round(8 + math.cos(a) * 4), round(8 + math.sin(a) * 4), WHITE, 2)
        put_px(img, round(8 - math.cos(a) * 4), round(8 - math.sin(a) * 4), WHITE, 2)
        frames.append(img)
    return frames


def draw_boomerang() -> list[Image.Image]:
    # 36x36 (grid 18x18 @ scale 2), spinning fuller curved jade-needle blossom
    frames: list[Image.Image] = []
    cx, cy = 9, 9
    for fi in range(6):
        img = Image.new("RGBA", (36, 36), (0, 0, 0, 0))
        rot = fi * (math.pi / 3)
        for arm in range(3):
            a = rot + arm * (2 * math.pi / 3)
            for s in range(2, 8):
                ang = a + s * 0.15
                px = round(cx + math.cos(ang) * s)
                py = round(cy + math.sin(ang) * s)
                put_px(img, px, py, WHITE if s >= 6 else HI, 2)
                put_px(img, px, py - 1 if py > 1 else py + 1, MID, 2)
        draw_ring_grid(img, cx, cy, 1.5, 1.0, WHITE, 2)
        frames.append(img)
    return frames


def draw_shield_plate() -> list[Image.Image]:
    # 32x32 (grid 16x16 @ scale 2): octagonal rune plate
    frames: list[Image.Image] = []
    cx, cy = 8, 8
    for fi in range(4):
        img = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
        pts = [(cx + math.cos(k * math.pi / 4 + math.pi / 8) * 6.5, cy + math.sin(k * math.pi / 4 + math.pi / 8) * 6.5) for k in range(8)]
        for k in range(8):
            draw_line_grid(img, pts[k][0], pts[k][1], pts[(k + 1) % 8][0], pts[(k + 1) % 8][1], WHITE if k % 2 == fi % 2 else HI, 2)
        draw_line_grid(img, cx - 2, cy, cx + 2, cy, MID, 2)
        draw_line_grid(img, cx, cy - 2, cx, cy + 2, WHITE, 2)
        frames.append(img)
    return frames


def draw_qi_blade() -> list[Image.Image]:
    # 40x40 (grid 20x20 @ scale 2), sleek crescent wave facing right (+X)
    frames: list[Image.Image] = []
    for fi in range(4):
        img = Image.new("RGBA", (40, 40), (0, 0, 0, 0))
        for deg in range(-72, 74, 6):
            a = math.radians(deg)
            rx = round(7 + math.cos(a) * 9)
            ry = round(10 + math.sin(a) * 8)
            put_px(img, rx, ry, WHITE, 2)
            put_px(img, rx - 1, ry, HI, 2)
            if abs(deg) < 55:
                put_px(img, rx - 2, ry, MID, 2)
        put_px(img, 5 - (fi % 2), 6, LOW, 2)
        put_px(img, 5 - (fi % 2), 14, LOW, 2)
        frames.append(img)
    return frames


def draw_meteor() -> list[Image.Image]:
    # 48x48 (grid 24x24 @ scale 2), tumbling blazing star-hammer / meteor
    frames: list[Image.Image] = []
    cx, cy = 12, 12
    for fi in range(6):
        img = Image.new("RGBA", (48, 48), (0, 0, 0, 0))
        rot = fi * (math.pi / 3)
        draw_ring_grid(img, cx, cy, 7.5, 1.5, HI, 2)
        draw_ring_grid(img, cx, cy, 4.5, 2.5, MID, 2)
        for k in range(5):
            a = rot + k * (2 * math.pi / 5)
            draw_line_grid(img, cx, cy, cx + math.cos(a) * 9.5, cy + math.sin(a) * 9.5, WHITE if k % 2 == 0 else HI, 2)
        put_px(img, cx, cy, WHITE, 2)
        frames.append(img)
    return frames


def draw_mirror() -> list[Image.Image]:
    # 32x96 (grid 16x48 @ scale 2), upright reflective mirror curtain facing +X
    frames: list[Image.Image] = []
    for fi in range(6):
        img = Image.new("RGBA", (32, 96), (0, 0, 0, 0))
        draw_line_grid(img, 5, 3, 5, 44, MID, 2)
        draw_line_grid(img, 10, 3, 10, 44, MID, 2)
        draw_line_grid(img, 7, 2, 7, 45, HI, 2)
        draw_line_grid(img, 8, 2, 8, 45, WHITE, 2)
        # Animated reflection shimmer sweeping down
        band_y = 6 + ((fi * 7) % 36)
        draw_line_grid(img, 6, band_y, 9, band_y + 2, WHITE, 2)
        draw_line_grid(img, 6, band_y + 1, 9, band_y + 3, WHITE, 2)
        # End caps
        draw_line_grid(img, 4, 2, 11, 2, WHITE, 2)
        draw_line_grid(img, 4, 45, 11, 45, WHITE, 2)
        frames.append(img)
    return frames


def draw_vortex() -> list[Image.Image]:
    # 128x128 (grid 64x64 @ scale 2), thick lush swirling black-hole vortex arms (diameter 112px)
    frames: list[Image.Image] = []
    cx, cy = 32, 32
    for fi in range(8):
        img = Image.new("RGBA", (128, 128), (0, 0, 0, 0))
        rot = -fi * (math.pi / 4)
        draw_ring_grid(img, cx, cy, 28.0, 1.0, MID, 2)
        draw_ring_grid(img, cx, cy, 7.0, 2.2, WHITE, 2)
        for arm in range(3):
            a0 = rot + arm * (2 * math.pi / 3)
            for s in range(12, 54):
                r = s * 0.5
                a = a0 + r * 0.16
                c = WHITE if r < 12 else HI if r < 20 else MID
                px, py = round(cx + math.cos(a) * r), round(cy + math.sin(a) * r)
                put_px(img, px, py, c, 2)
                put_px(img, px + 1, py, LOW, 2)
        frames.append(img)
    return frames


def draw_turret() -> list[Image.Image]:
    # 48x48 (grid 24x24 @ scale 2): Bagua Astrolabe turret
    frames: list[Image.Image] = []
    cx, cy = 12, 12
    for fi in range(8):
        img = Image.new("RGBA", (48, 48), (0, 0, 0, 0))
        rot = fi * (math.pi / 4)
        draw_ring_grid(img, cx, cy, 9.0, 1.0, HI, 2)
        draw_ring_grid(img, cx, cy, 4.0, 1.0, WHITE, 2)
        for k in range(4):
            a = rot + k * (math.pi / 2)
            draw_line_grid(img, cx + math.cos(a) * 4, cy + math.sin(a) * 4, cx + math.cos(a) * 9, cy + math.sin(a) * 9, MID, 2)
            put_px(img, round(cx + math.cos(a) * 10), round(cy + math.sin(a) * 10), WHITE, 2)
        put_px(img, cx, cy, WHITE, 2)
        frames.append(img)
    return frames


def draw_dew() -> list[Image.Image]:
    # 24x24 (grid 12x12 @ scale 2): sparkling spirit/blood dewdrop
    frames: list[Image.Image] = []
    for fi in range(4):
        img = Image.new("RGBA", (24, 24), (0, 0, 0, 0))
        bob = -1 if fi in (1, 2) else 0
        draw_ring_grid(img, 6, 7 + bob, 2.5, 1.5, HI, 2)
        put_px(img, 6, 4 + bob, WHITE, 2)
        put_px(img, 6, 5 + bob, HI, 2)
        put_px(img, 5, 6 + bob, WHITE, 2)
        frames.append(img)
    return frames


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    PREVIEW_PATH.parent.mkdir(parents=True, exist_ok=True)

    specs = [
        ("proj-flying-sword", draw_flying_sword()),
        ("proj-needle", draw_needle()),
        ("proj-orb", draw_orb()),
        ("proj-boomerang", draw_boomerang()),
        ("proj-shield-plate", draw_shield_plate()),
        ("proj-qi-blade", draw_qi_blade()),
        ("proj-meteor", draw_meteor()),
        ("deploy-mirror", draw_mirror()),
        ("deploy-vortex", draw_vortex()),
        ("deploy-turret", draw_turret()),
        ("pickup-dew", draw_dew()),
        ("fx-whisk-sweep", draw_whisk_sweep_frames()),
        ("fx-bagua-pulse", draw_bagua_pulse_frames()),
        ("fx-star-impact", draw_star_impact_frames()),
        ("fx-sword-scar", draw_sword_scar_frames()),
        ("fx-zone-steam", draw_zone_steam_frames()),
        ("fx-zone-mire", draw_zone_mire_frames()),
        ("fx-zone-crater", draw_zone_crater_frames()),
        ("fx-react-water-fire", draw_reaction_frames("water_fire")),
        ("fx-react-fire-metal", draw_reaction_frames("fire_metal")),
        ("fx-react-metal-wood", draw_reaction_frames("metal_wood")),
        ("fx-react-wood-earth", draw_reaction_frames("wood_earth")),
        ("fx-react-earth-water", draw_reaction_frames("earth_water")),
        ("fx-lightning-rod", draw_lightning_rod_frames()),
    ]

    samples: list[tuple[str, Image.Image]] = []
    for name, frames in specs:
        samples.append(save_sheet(name, frames))

    # Build a dark-background QA sheet (4 cols x 6 rows, 160x160 cells)
    cols, rows = 4, 6
    cell_w, cell_h = 160, 160
    board = Image.new("RGBA", (cols * cell_w, rows * cell_h), (12, 16, 28, 255))
    draw = ImageDraw.Draw(board)
    for idx, (name, frame) in enumerate(samples):
        cx = (idx % cols) * cell_w
        cy = (idx // cols) * cell_h
        draw.rectangle([cx + 4, cy + 4, cx + cell_w - 5, cy + cell_h - 5], outline=(45, 58, 82, 255))
        fw, fh = frame.size
        board.alpha_composite(frame, (cx + (cell_w - fw) // 2, cy + (cell_h - 18 - fh) // 2))
        draw.text((cx + 8, cy + cell_h - 20), name, fill=(220, 232, 248, 255))
    board.save(PREVIEW_PATH)
    print(f"Generated {len(samples)} custom VFX sheets -> {OUT_DIR}")


if __name__ == "__main__":
    main()
