"""Idempotent startup database seeding and studio WebP asset generation for BorrowLoop."""

from datetime import date, datetime, timedelta, timezone
import math
import os
from pathlib import Path
from typing import Callable, Optional

from PIL import Image, ImageDraw, ImageFilter, ImageFont
from sqlalchemy.orm import Session

from auth import hash_password
from models import BorrowRequest, Complaint, Item, KarmaLog, User

SEED_USER_PROFILES: dict[str, dict] = {
    "aarav@campus.edu": {
        "username": "aarav",
        "phone": "+91 98765 43210",
        "show_phone": True,
        "college": "MIET Meerut",
        "address": "Hostel Block A, Room 204",
        "bio": "3rd-year CSE student. Happy to lend calculators, books & tech gear before exams.",
        "show_karma": True,
    },
    "priya@campus.edu": {
        "username": "priya",
        "phone": "+91 98111 22334",
        "show_phone": False,
        "college": "MIET Meerut",
        "address": "Hostel Block C, Room 112",
        "bio": "Systems enthusiast & badminton regular. Please return gear clean and on time.",
        "show_karma": True,
    },
    "kabir@campus.edu": {
        "username": "kabir",
        "phone": "+91 97123 45678",
        "show_phone": False,
        "college": "MIET Meerut",
        "address": "Hostel Block B, Room 308",
        "bio": "Rebuilding my campus Karma score.",
        "show_karma": True,
    },
}

BACKEND_DIR = Path(__file__).resolve().parent
UPLOADS_DIR = Path(
    os.getenv("BORROWLOOP_UPLOADS_DIR", str(BACKEND_DIR / "uploads"))
).resolve()
SEED_UPLOADS_DIR = UPLOADS_DIR / "seed"

CATEGORY_DEFAULT_IMAGES: dict[str, str] = {
    "Books": "/uploads/seed/default-books.webp",
    "Calculators": "/uploads/seed/default-calculators.webp",
    "Sports": "/uploads/seed/default-sports.webp",
    "Tools": "/uploads/seed/default-tools.webp",
    "Electronics": "/uploads/seed/default-electronics.webp",
}

_TITLE_IMAGE_RULES: tuple[tuple[tuple[str, ...], str], ...] = (
    (
        ("fx-991ex", "classwiz", "scientific calculator"),
        "/uploads/seed/calculator.webp",
    ),
    (("introduction to algorithms", "clrs"), "/uploads/seed/clrs-book.webp"),
    (
        ("badminton", "astrox", "yonex", "shuttlecock"),
        "/uploads/seed/badminton.webp",
    ),
    (("screwdriver", "bosch", "precision bit"), "/uploads/seed/screwdriver.webp"),
    (("usb-c hub", "anker", "4k hdmi"), "/uploads/seed/usbc-hub.webp"),
    (("designing data-intensive", "ddia"), "/uploads/seed/ddia-book.webp"),
    (("basketball", "spalding"), "/uploads/seed/basketball.webp"),
    (("g305", "wireless mouse", "logitech"), "/uploads/seed/wireless-mouse.webp"),
)

_CANVAS_W = 1600
_CANVAS_H = 1000
_FINAL_SIZE = (800, 500)


def default_image_for_category(category: Optional[str]) -> str:
    """Return the default .webp path for a BorrowLoop item category."""
    if not category:
        return "/uploads/seed/default-electronics.webp"
    if category in CATEGORY_DEFAULT_IMAGES:
        return CATEGORY_DEFAULT_IMAGES[category]
    lowered = category.strip().lower()
    for key, path in CATEGORY_DEFAULT_IMAGES.items():
        if key.lower() == lowered:
            return path
    return "/uploads/seed/default-electronics.webp"


def infer_image_for_item(title: Optional[str], category: Optional[str]) -> str:
    """Infer a seeded .webp path from title keywords or fall back to category default."""
    normalized = (title or "").strip().lower()
    for keywords, image_path in _TITLE_IMAGE_RULES:
        if any(keyword in normalized for keyword in keywords):
            return image_path
    return default_image_for_category(category)


def _load_font(size: int, bold: bool = False):
    """Load a crisp TrueType font or fall back cleanly to Pillow's sized default font."""
    candidates = (
        ("segoeuib.ttf", "arialbd.ttf", "DejaVuSans-Bold.ttf")
        if bold
        else ("segoeui.ttf", "arial.ttf", "DejaVuSans.ttf")
    )
    for candidate in candidates:
        try:
            return ImageFont.truetype(candidate, size=size)
        except OSError:
            continue
    try:
        return ImageFont.load_default(size=size)
    except TypeError:
        return ImageFont.load_default()


def _lerp_rgb(
    c1: tuple[int, int, int],
    c2: tuple[int, int, int],
    t: float,
) -> tuple[int, int, int]:
    return (
        int(c1[0] + (c2[0] - c1[0]) * t),
        int(c1[1] + (c2[1] - c1[1]) * t),
        int(c1[2] + (c2[2] - c1[2]) * t),
    )


def _create_studio_backdrop(
    top_rgb: tuple[int, int, int],
    mid_rgb: tuple[int, int, int],
    bottom_rgb: tuple[int, int, int],
    glow_rgb: tuple[int, int, int],
    accent_rgb: tuple[int, int, int],
    glow_pos: tuple[int, int] = (800, 420),
) -> Image.Image:
    """Build a smooth multi-stop studio gradient with radial spotlight and subtle grid."""
    strip = Image.new("RGB", (1, 256))
    for y in range(256):
        t = y / 255.0
        if t < 0.55:
            col = _lerp_rgb(top_rgb, mid_rgb, t / 0.55)
        else:
            col = _lerp_rgb(mid_rgb, bottom_rgb, (t - 0.55) / 0.45)
        strip.putpixel((0, y), col)
    bg = strip.resize((_CANVAS_W, _CANVAS_H), Image.Resampling.BICUBIC).convert("RGBA")

    # Soft off-center studio spotlight
    glow_layer = Image.new("RGBA", (_CANVAS_W, _CANVAS_H), (0, 0, 0, 0))
    gdraw = ImageDraw.Draw(glow_layer)
    gx, gy = glow_pos
    gdraw.ellipse((gx - 560, gy - 420, gx + 560, gy + 420), fill=(*glow_rgb, 95))
    gdraw.ellipse((gx - 300, gy - 240, gx + 300, gy + 240), fill=(*accent_rgb, 65))
    glow_layer = glow_layer.filter(ImageFilter.GaussianBlur(radius=110))
    bg = Image.alpha_composite(bg, glow_layer)

    # Subtle studio dot matrix & ambient framing arcs
    pattern = Image.new("RGBA", (_CANVAS_W, _CANVAS_H), (0, 0, 0, 0))
    pdraw = ImageDraw.Draw(pattern)
    for x in range(80, _CANVAS_W, 72):
        for y in range(80, _CANVAS_H - 140, 72):
            pdraw.ellipse((x - 2, y - 2, x + 2, y + 2), fill=(255, 255, 255, 22))
    pdraw.arc(
        (gx - 520, gy - 520, gx + 520, gy + 520),
        start=200,
        end=340,
        fill=(255, 255, 255, 24),
        width=3,
    )
    pdraw.arc(
        (gx - 640, gy - 640, gx + 640, gy + 640),
        start=15,
        end=115,
        fill=(*accent_rgb, 34),
        width=3,
    )
    bg = Image.alpha_composite(bg, pattern)

    # Floor horizon glow shadow band
    floor = Image.new("RGBA", (_CANVAS_W, _CANVAS_H), (0, 0, 0, 0))
    fdraw = ImageDraw.Draw(floor)
    fdraw.ellipse((320, 670, 1460, 810), fill=(5, 10, 22, 115))
    floor = floor.filter(ImageFilter.GaussianBlur(radius=42))
    return Image.alpha_composite(bg, floor)


def _composite_with_shadow(
    base: Image.Image,
    draw_fn: Callable[[Image.Image], None],
    shadow_offset: tuple[int, int] = (0, 26),
    shadow_blur: int = 24,
    shadow_alpha: int = 125,
) -> Image.Image:
    """Render an RGBA foreground layer, generate a soft drop shadow, and composite onto base."""
    fg = Image.new("RGBA", (_CANVAS_W, _CANVAS_H), (0, 0, 0, 0))
    draw_fn(fg)

    alpha = fg.getchannel("A")
    shadow_mask = alpha.point(lambda a: int(a * (shadow_alpha / 255.0)))
    shadow = Image.new("RGBA", (_CANVAS_W, _CANVAS_H), (4, 9, 20, 0))
    shadow.putalpha(shadow_mask)
    shifted = Image.new("RGBA", (_CANVAS_W, _CANVAS_H), (0, 0, 0, 0))
    shifted.paste(shadow, shadow_offset)
    shifted = shifted.filter(ImageFilter.GaussianBlur(radius=shadow_blur))

    out = Image.alpha_composite(base, shifted)
    return Image.alpha_composite(out, fg)


def _draw_studio_metadata(
    base: Image.Image,
    badge: str,
    title: str,
    subtitle: str,
    accent_rgb: tuple[int, int, int],
) -> Image.Image:
    """Add bottom gradient scrim, top-left pill badge, and crisp product subtitle."""
    overlay = Image.new("RGBA", (_CANVAS_W, _CANVAS_H), (0, 0, 0, 0))
    # Smooth bottom scrim for crisp typography contrast
    scrim_strip = Image.new("RGBA", (1, 260))
    for y in range(260):
        alpha = int(178 * ((y / 259.0) ** 1.4))
        scrim_strip.putpixel((0, y), (7, 12, 24, alpha))
    scrim = scrim_strip.resize((_CANVAS_W, 260), Image.Resampling.BILINEAR)
    overlay.paste(scrim, (0, _CANVAS_H - 260))

    draw = ImageDraw.Draw(overlay)
    badge_font = _load_font(26, bold=True)
    brand_font = _load_font(24, bold=True)
    title_font = _load_font(44, bold=True)
    sub_font = _load_font(28, bold=False)

    # Top-left category pill
    bbox = draw.textbbox((0, 0), badge, font=badge_font)
    text_w = bbox[2] - bbox[0]
    text_h = bbox[3] - bbox[1]
    pw = text_w + 76
    ph = 52
    px, py = 68, 56
    draw.rounded_rectangle(
        (px, py, px + pw, py + ph),
        radius=26,
        fill=(15, 23, 42, 175),
        outline=(*accent_rgb, 210),
        width=3,
    )
    draw.ellipse((px + 20, py + 19, px + 34, py + 33), fill=(*accent_rgb, 255))
    text_y = py + (ph - text_h) // 2 - bbox[1]
    draw.text((px + 48, text_y), badge, font=badge_font, fill=(248, 250, 252, 245))

    # Subtle BorrowLoop studio mark top-right
    mark_text = "BORROWLOOP"
    mbbox = draw.textbbox((0, 0), mark_text, font=brand_font)
    mw = mbbox[2] - mbbox[0]
    draw.text(
        (_CANVAS_W - 68 - mw, 66),
        mark_text,
        font=brand_font,
        fill=(255, 255, 255, 115),
    )

    # Bottom-left product title & subtitle
    draw.text((68, _CANVAS_H - 148), title, font=title_font, fill=(248, 250, 252, 250))
    draw.text((68, _CANVAS_H - 86), subtitle, font=sub_font, fill=(203, 213, 225, 235))

    return Image.alpha_composite(base, overlay)


def _draw_scientific_calculator(layer: Image.Image) -> None:
    """Draw a Casio fx-991EX style scientific calculator silhouette."""
    draw = ImageDraw.Draw(layer)
    cx, cy = 800, 435
    bw, bh = 420, 660
    x0, y0 = cx - bw // 2, cy - bh // 2
    x1, y1 = cx + bw // 2, cy + bh // 2

    # Outer chassis & metallic inner frame
    draw.rounded_rectangle(
        (x0, y0, x1, y1),
        radius=36,
        fill=(24, 30, 46, 255),
        outline=(96, 165, 250, 210),
        width=4,
    )
    draw.rounded_rectangle(
        (x0 + 18, y0 + 18, x1 - 18, y1 - 18),
        radius=26,
        fill=(30, 41, 59, 255),
        outline=(71, 85, 105, 180),
        width=2,
    )

    # Top brand header + solar cell
    draw.text((x0 + 38, y0 + 38), "fx-991EX", font=_load_font(22, bold=True), fill=(226, 232, 240, 240))
    sx0, sy0, sx1, sy1 = x1 - 178, y0 + 34, x1 - 36, y0 + 72
    draw.rounded_rectangle((sx0, sy0, sx1, sy1), radius=8, fill=(49, 36, 28, 255), outline=(148, 163, 184, 150), width=2)
    for i in range(1, 4):
        gx = sx0 + (sx1 - sx0) * i // 4
        draw.line((gx, sy0 + 3, gx, sy1 - 3), fill=(120, 95, 78, 180), width=2)

    # High-contrast LCD screen
    lx0, ly0, lx1, ly1 = x0 + 36, y0 + 92, x1 - 36, y0 + 216
    draw.rounded_rectangle((lx0, ly0, lx1, ly1), radius=14, fill=(15, 23, 42, 255), outline=(56, 189, 248, 130), width=3)
    draw.rounded_rectangle((lx0 + 10, ly0 + 10, lx1 - 10, ly1 - 10), radius=9, fill=(186, 212, 186, 255))
    draw.text((lx0 + 24, ly0 + 22), "D  MATH", font=_load_font(16, bold=True), fill=(30, 41, 59, 210))
    draw.text((lx0 + 24, ly0 + 48), "sin(pi/6) =", font=_load_font(26, bold=True), fill=(15, 23, 42, 235))
    draw.text((lx1 - 86, ly0 + 76), "0.5", font=_load_font(34, bold=True), fill=(15, 23, 42, 255))

    # Navigation ring & function pills
    dpad_cx, dpad_cy = cx, y0 + 278
    draw.ellipse((dpad_cx - 46, dpad_cy - 34, dpad_cx + 46, dpad_cy + 34), fill=(51, 65, 85, 255), outline=(148, 163, 184, 220), width=3)
    draw.ellipse((dpad_cx - 20, dpad_cy - 14, dpad_cx + 20, dpad_cy + 14), fill=(30, 41, 59, 255))

    # Left & right accent pills (SHIFT / ALPHA / MENU)
    draw.rounded_rectangle((x0 + 42, y0 + 244, x0 + 106, y0 + 270), radius=10, fill=(37, 99, 235, 255))
    draw.rounded_rectangle((x0 + 116, y0 + 244, x0 + 180, y0 + 270), radius=10, fill=(217, 119, 6, 255))
    draw.rounded_rectangle((x1 - 180, y0 + 244, x1 - 116, y0 + 270), radius=10, fill=(71, 85, 105, 255))
    draw.rounded_rectangle((x1 - 106, y0 + 244, x1 - 42, y0 + 270), radius=10, fill=(37, 99, 235, 255))

    # Scientific button rows (2 rows of 6)
    for row in range(2):
        by0 = y0 + 328 + row * 42
        for col in range(6):
            bx0 = x0 + 40 + col * 58
            draw.rounded_rectangle(
                (bx0, by0, bx0 + 46, by0 + 28),
                radius=8,
                fill=(15, 23, 42, 255),
                outline=(71, 85, 105, 160),
                width=2,
            )

    # Numeric keypad (4 rows of 5)
    for row in range(4):
        by0 = y0 + 424 + row * 52
        for col in range(5):
            bx0 = x0 + 40 + col * 70
            is_ac_del = row == 0 and col in (3, 4)
            is_eq = row == 3 and col == 4
            fill_col = (
                (234, 88, 12, 255)
                if is_ac_del
                else (37, 99, 235, 255)
                if is_eq
                else (226, 232, 240, 245)
                if col < 3
                else (71, 85, 105, 255)
            )
            draw.rounded_rectangle((bx0, by0, bx0 + 56, by0 + 38), radius=10, fill=fill_col)


def _draw_hardcover_book(
    layer: Image.Image,
    cover_rgb: tuple[int, int, int],
    spine_rgb: tuple[int, int, int],
    accent_rgb: tuple[int, int, int],
    code_label: str,
    motif: str = "tree",
) -> None:
    """Draw a 3D angled hardcover textbook with page stack and bookmark."""
    draw = ImageDraw.Draw(layer)
    cx, cy = 800, 430

    top_left = (cx - 210, cy - 185)
    top_right = (cx + 165, cy - 255)
    bot_right = (cx + 205, cy + 190)
    bot_left = (cx - 170, cy + 235)

    # Consistent 3D extrusion vector for book depth
    dx, dy = 42, 28
    back_tr = (top_right[0] + dx, top_right[1] + dy)
    back_br = (bot_right[0] + dx, bot_right[1] + dy)
    back_bl = (bot_left[0] + dx, bot_left[1] + dy)

    # Back hardboard edge
    draw.polygon(
        [
            (back_bl[0] - 8, back_bl[1] + 10),
            (back_br[0] + 6, back_br[1] + 10),
            (back_tr[0] + 6, back_tr[1] - 4),
            back_tr,
            back_br,
            back_bl,
        ],
        fill=(*spine_rgb, 255),
    )

    # Crisp layered cream page stack (right edge + bottom edge)
    draw.polygon([top_right, back_tr, back_br, bot_right], fill=(236, 230, 216, 255))
    draw.polygon([bot_left, bot_right, back_br, back_bl], fill=(246, 241, 230, 255))

    # Subtle page line grooves along bottom & right edges
    for frac in (0.28, 0.56, 0.82):
        ox, oy = int(dx * frac), int(dy * frac)
        draw.line(
            (bot_left[0] + ox + 12, bot_left[1] + oy, bot_right[0] + ox, bot_right[1] + oy),
            fill=(203, 195, 180, 175),
            width=2,
        )
        draw.line(
            (top_right[0] + ox, top_right[1] + oy, bot_right[0] + ox, bot_right[1] + oy),
            fill=(190, 182, 168, 175),
            width=2,
        )

    # Ribbon bookmark emerging cleanly from bottom page edge
    bx = (bot_left[0] + bot_right[0]) // 2 + 28
    by = (bot_left[1] + bot_right[1]) // 2 + 12
    draw.polygon(
        [
            (bx - 16, by),
            (bx + 18, by - 4),
            (bx + 18, by + 76),
            (bx + 1, by + 56),
            (bx - 16, by + 76),
        ],
        fill=(*accent_rgb, 255),
    )

    # Main front cover face
    draw.polygon([top_left, top_right, bot_right, bot_left], fill=(*cover_rgb, 255))

    # Left spine band
    spine_tr = (top_left[0] + 64, top_left[1] - 12)
    spine_br = (bot_left[0] + 64, bot_left[1] - 7)
    draw.polygon([top_left, spine_tr, spine_br, bot_left], fill=(*spine_rgb, 255))

    # Accent banner stripe on cover
    draw.polygon(
        [
            (cx - 125, cy - 135),
            (cx + 145, cy - 185),
            (cx + 152, cy - 108),
            (cx - 118, cy - 58),
        ],
        fill=(*accent_rgb, 240),
    )
    draw.text(
        (cx - 98, cy - 135),
        code_label,
        font=_load_font(34, bold=True),
        fill=(255, 255, 255, 250),
    )

    # Cover geometric CS/Systems diagram motif
    if motif == "tree":
        nodes = [
            (cx + 20, cy + 10),
            (cx - 50, cy + 85),
            (cx + 90, cy + 68),
            (cx - 85, cy + 155),
            (cx - 15, cy + 145),
            (cx + 60, cy + 135),
            (cx + 125, cy + 125),
        ]
        edges = [(0, 1), (0, 2), (1, 3), (1, 4), (2, 5), (2, 6)]
        for a, b in edges:
            draw.line((*nodes[a], *nodes[b]), fill=(255, 255, 255, 190), width=5)
        for nx, ny in nodes:
            draw.ellipse((nx - 14, ny - 14, nx + 14, ny + 14), fill=(255, 255, 255, 245), outline=(*accent_rgb, 255), width=4)
    else:
        # Distributed ring replication motif
        rcx, rcy = cx + 25, cy + 65
        draw.ellipse((rcx - 85, rcy - 85, rcx + 85, rcy + 85), outline=(255, 255, 255, 165), width=4)
        for angle_deg in (0, 72, 144, 216, 288):
            rad = math.radians(angle_deg)
            nx = int(rcx + 85 * math.cos(rad))
            ny = int(rcy + 85 * math.sin(rad))
            draw.line((rcx, rcy, nx, ny), fill=(*accent_rgb, 180), width=4)
            draw.ellipse((nx - 16, ny - 16, nx + 16, ny + 16), fill=(255, 255, 255, 245))
        draw.ellipse((rcx - 24, rcy - 24, rcx + 24, rcy + 24), fill=(*accent_rgb, 255), outline=(255, 255, 255, 240), width=4)

    # Crisp edge highlight
    draw.line([top_left, top_right, bot_right], fill=(255, 255, 255, 95), width=3)


def _draw_shuttlecock(layer: Image.Image, cx: int, cy: int, angle_deg: float, scale: float = 1.0) -> None:
    """Draw a crisp feathered shuttlecock on a rotated temporary canvas and paste cleanly."""
    size = int(280 * scale)
    sub = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    sdraw = ImageDraw.Draw(sub)
    mid = size // 2

    # Feather cone skirt
    top_y = int(42 * scale)
    bot_y = int(185 * scale)
    hw_top = int(68 * scale)
    hw_bot = int(26 * scale)
    sdraw.polygon(
        [
            (mid - hw_top, top_y),
            (mid + hw_top, top_y),
            (mid + hw_bot, bot_y),
            (mid - hw_bot, bot_y),
        ],
        fill=(248, 250, 252, 240),
        outline=(148, 163, 184, 200),
    )
    # Feather spine ribs & cross bands
    for offset in (-0.65, -0.32, 0.0, 0.32, 0.65):
        tx = int(mid + offset * hw_top)
        bx = int(mid + offset * hw_bot)
        sdraw.line((tx, top_y + 4, bx, bot_y), fill=(148, 163, 184, 190), width=max(2, int(3 * scale)))
    sdraw.line((mid - int(hw_top * 0.72), int(104 * scale), mid + int(hw_top * 0.72), int(104 * scale)), fill=(16, 185, 129, 210), width=max(3, int(4 * scale)))
    sdraw.line((mid - int(hw_top * 0.52), int(146 * scale), mid + int(hw_top * 0.52), int(146 * scale)), fill=(15, 23, 42, 150), width=max(2, int(3 * scale)))

    # Cork base
    cork_r = int(28 * scale)
    sdraw.ellipse((mid - cork_r, bot_y - 10, mid + cork_r, bot_y + int(40 * scale)), fill=(241, 245, 249, 255))
    sdraw.rectangle((mid - cork_r, bot_y - 6, mid + cork_r, bot_y + 10), fill=(16, 185, 129, 255))

    rotated = sub.rotate(angle_deg, resample=Image.Resampling.BICUBIC, expand=True)
    layer.alpha_composite(rotated, (cx - rotated.width // 2, cy - rotated.height // 2))


def _draw_badminton(layer: Image.Image) -> None:
    """Draw an angled graphite badminton racket and two shuttlecocks."""
    # Draw racket upright on a 1000x1000 sub-canvas then rotate cleanly
    r_canvas = Image.new("RGBA", (900, 900), (0, 0, 0, 0))
    rdraw = ImageDraw.Draw(r_canvas)
    rx, ry = 450, 250

    # String grid clipped to oval interior
    string_layer = Image.new("RGBA", (900, 900), (0, 0, 0, 0))
    sdraw = ImageDraw.Draw(string_layer)
    for sx in range(rx - 125, rx + 126, 22):
        sdraw.line((sx, ry - 180, sx, ry + 180), fill=(226, 232, 240, 210), width=3)
    for sy in range(ry - 175, ry + 176, 22):
        sdraw.line((rx - 135, sy, rx + 135, sy), fill=(226, 232, 240, 210), width=3)
    mask = Image.new("L", (900, 900), 0)
    ImageDraw.Draw(mask).ellipse((rx - 126, ry - 172, rx + 126, ry + 172), fill=255)
    clipped_strings = Image.new("RGBA", (900, 900), (0, 0, 0, 0))
    clipped_strings.paste(string_layer, (0, 0), mask)
    r_canvas = Image.alpha_composite(r_canvas, clipped_strings)
    rdraw = ImageDraw.Draw(r_canvas)

    # Carbon-graphite oval frame
    rdraw.ellipse(
        (rx - 138, ry - 184, rx + 138, ry + 184),
        outline=(15, 23, 42, 255),
        width=22,
    )
    rdraw.ellipse(
        (rx - 136, ry - 182, rx + 136, ry + 182),
        outline=(52, 211, 153, 235),
        width=6,
    )
    # T-joint & carbon shaft
    rdraw.polygon([(rx - 22, ry + 170), (rx + 22, ry + 170), (rx + 10, ry + 225), (rx - 10, ry + 225)], fill=(15, 23, 42, 255))
    rdraw.rounded_rectangle((rx - 9, ry + 215, rx + 9, ry + 455), radius=6, fill=(30, 41, 59, 255))
    # Wrapped emerald grip
    rdraw.rounded_rectangle((rx - 22, ry + 445, rx + 22, ry + 615), radius=12, fill=(16, 185, 129, 255), outline=(6, 78, 59, 255), width=3)
    for gy in range(ry + 465, ry + 605, 22):
        rdraw.line((rx - 20, gy, rx + 20, gy + 12), fill=(6, 95, 70, 210), width=4)
    rdraw.rounded_rectangle((rx - 25, ry + 605, rx + 25, ry + 628), radius=6, fill=(15, 23, 42, 255))

    rotated_racket = r_canvas.rotate(-36, resample=Image.Resampling.BICUBIC, expand=True)
    layer.alpha_composite(rotated_racket, (740 - rotated_racket.width // 2, 425 - rotated_racket.height // 2))

    # Pair of crisp feather shuttlecocks
    _draw_shuttlecock(layer, 995, 505, angle_deg=-24, scale=1.05)
    _draw_shuttlecock(layer, 1125, 580, angle_deg=18, scale=0.88)


def _draw_screwdriver_kit(layer: Image.Image) -> None:
    """Draw a precision ratcheting screwdriver and 8-piece magnetic bit rack."""
    draw = ImageDraw.Draw(layer)

    # Bit organizer rack (right side)
    rx0, ry0, rx1, ry1 = 830, 215, 1210, 665
    draw.rounded_rectangle(
        (rx0, ry0, rx1, ry1),
        radius=28,
        fill=(30, 41, 59, 255),
        outline=(100, 116, 139, 210),
        width=4,
    )
    draw.rounded_rectangle((rx0 + 22, ry0 + 22, rx1 - 22, ry0 + 82), radius=14, fill=(15, 23, 42, 255))
    draw.text((rx0 + 44, ry0 + 36), "32-PC CR-V STEEL BITS", font=_load_font(22, bold=True), fill=(251, 191, 36, 240))

    ring_colors = [
        (245, 158, 11, 255),
        (59, 130, 246, 255),
        (16, 185, 129, 255),
        (239, 68, 68, 255),
    ]
    for row in range(2):
        for col in range(4):
            bx = rx0 + 52 + col * 74
            by = ry0 + 132 + row * 155
            # Bit socket recess
            draw.rounded_rectangle((bx - 8, by + 58, bx + 42, by + 112), radius=8, fill=(15, 23, 42, 255))
            # Metallic S2 hex bit shaft & tip
            draw.polygon(
                [(bx + 8, by - 10), (bx + 26, by - 10), (bx + 34, by + 18), (bx, by + 18)],
                fill=(226, 232, 240, 255),
            )
            draw.rectangle((bx, by + 18, bx + 34, by + 95), fill=(148, 163, 184, 255), outline=(226, 232, 240, 200), width=2)
            draw.rectangle((bx, by + 48, bx + 34, by + 62), fill=ring_colors[(row * 4 + col) % len(ring_colors)])

    # Angled precision ratcheting screwdriver (left-center)
    sc_canvas = Image.new("RGBA", (800, 800), (0, 0, 0, 0))
    sc_draw = ImageDraw.Draw(sc_canvas)
    sx = 400
    # Chrome shaft & magnetic tip
    sc_draw.rectangle((sx - 12, 95, sx + 12, 345), fill=(203, 213, 225, 255), outline=(248, 250, 252, 220), width=2)
    sc_draw.polygon([(sx - 10, 62), (sx + 10, 62), (sx + 13, 96), (sx - 13, 96)], fill=(100, 116, 139, 255))
    # Knurled ratcheting collar
    sc_draw.rounded_rectangle((sx - 34, 330, sx + 34, 385), radius=10, fill=(15, 23, 42, 255), outline=(245, 158, 11, 235), width=3)
    # Contoured amber & charcoal ergonomic handle
    sc_draw.rounded_rectangle((sx - 46, 380, sx + 46, 650), radius=34, fill=(245, 158, 11, 255), outline=(180, 83, 9, 255), width=4)
    sc_draw.rounded_rectangle((sx - 30, 420, sx + 30, 610), radius=20, fill=(28, 25, 23, 245))
    for gy in range(445, 595, 26):
        sc_draw.line((sx - 24, gy, sx + 24, gy), fill=(245, 158, 11, 180), width=4)
    # Swivel end cap
    sc_draw.ellipse((sx - 34, 625, sx + 34, 678), fill=(15, 23, 42, 255), outline=(148, 163, 184, 210), width=3)

    rotated_driver = sc_canvas.rotate(-22, resample=Image.Resampling.BICUBIC, expand=True)
    layer.alpha_composite(rotated_driver, (560 - rotated_driver.width // 2, 430 - rotated_driver.height // 2))


def _draw_usbc_hub(layer: Image.Image) -> None:
    """Draw a sleek anodized aluminum 7-in-1 USB-C hub with ports and braided cable."""
    draw = ImageDraw.Draw(layer)

    # Braided USB-C host cable curving to left plug
    cable_pts = [(570, 445), (450, 445), (380, 410), (360, 335), (405, 270), (490, 255)]
    draw.line(cable_pts, fill=(51, 65, 85, 255), width=26, joint="curve")
    draw.line(cable_pts, fill=(100, 116, 139, 180), width=8, joint="curve")

    # USB-C host connector housing & tongue
    draw.rounded_rectangle((485, 226, 578, 284), radius=12, fill=(71, 85, 105, 255), outline=(203, 213, 225, 210), width=3)
    draw.rounded_rectangle((578, 239, 628, 271), radius=6, fill=(203, 213, 225, 255), outline=(15, 23, 42, 220), width=2)

    # Strain relief collar on hub body
    draw.rounded_rectangle((560, 416, 608, 474), radius=8, fill=(30, 41, 59, 255))

    # Main space-gray anodized aluminum unibody hub
    hx0, hy0, hx1, hy1 = 600, 340, 1230, 550
    draw.rounded_rectangle(
        (hx0, hy0, hx1, hy1),
        radius=30,
        fill=(71, 85, 105, 255),
        outline=(203, 213, 225, 230),
        width=4,
    )
    # Brushed top bezel highlight + dark port strip
    draw.rounded_rectangle((hx0 + 18, hy0 + 16, hx1 - 18, hy0 + 84), radius=18, fill=(100, 116, 139, 255))
    draw.text((hx0 + 44, hy0 + 34), "ANKER 7-IN-1", font=_load_font(26, bold=True), fill=(248, 250, 252, 240))
    # Glowing cyan status LED
    draw.ellipse((hx1 - 68, hy0 + 40, hx1 - 48, hy0 + 60), fill=(56, 189, 248, 255))

    # Front port bay recessed face
    draw.rounded_rectangle((hx0 + 24, hy0 + 98, hx1 - 24, hy1 - 24), radius=16, fill=(15, 23, 42, 255))

    # Port 1: 4K HDMI trapezoid
    px = hx0 + 52
    py = hy0 + 124
    draw.polygon([(px, py), (px + 86, py), (px + 78, py + 44), (px + 8, py + 44)], fill=(30, 41, 59, 255), outline=(148, 163, 184, 220), width=3)
    draw.rectangle((px + 14, py + 18, px + 72, py + 26), fill=(203, 213, 225, 220))

    # Port 2 & 3: Dual USB 3.0 Type-A with signature blue tongue
    for idx in range(2):
        ux = hx0 + 170 + idx * 112
        draw.rounded_rectangle((ux, py, ux + 86, py + 44), radius=6, fill=(30, 41, 59, 255), outline=(148, 163, 184, 220), width=3)
        draw.rectangle((ux + 8, py + 8, ux + 78, py + 22), fill=(37, 99, 235, 255))

    # Port 4 & 5: SD & microSD slots
    sdx = hx0 + 400
    draw.rounded_rectangle((sdx, py + 4, sdx + 76, py + 22), radius=4, fill=(51, 65, 85, 255), outline=(148, 163, 184, 200), width=2)
    draw.rounded_rectangle((sdx + 14, py + 30, sdx + 62, py + 44), radius=3, fill=(51, 65, 85, 255), outline=(148, 163, 184, 200), width=2)

    # Port 6: USB-C 100W PD
    cx_p = hx0 + 506
    draw.rounded_rectangle((cx_p, py + 10, cx_p + 56, py + 36), radius=12, fill=(30, 41, 59, 255), outline=(56, 189, 248, 220), width=3)
    draw.rectangle((cx_p + 12, py + 20, cx_p + 44, py + 26), fill=(203, 213, 225, 230))


def _draw_basketball(layer: Image.Image) -> None:
    """Draw a textured Spalding Size-7 basketball with curved channel seams."""
    cx, cy = 800, 435
    r = 255

    # Build sphere on a cropped square canvas so shading & seams mask cleanly to the circle
    size = r * 2 + 20
    mid = size // 2
    ball = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    bdraw = ImageDraw.Draw(ball)

    # Base burnt-orange leather sphere + shaded layers
    bdraw.ellipse((mid - r, mid - r, mid + r, mid + r), fill=(194, 65, 12, 255))
    bdraw.ellipse((mid - r + 14, mid - r + 8, mid + r - 24, mid + r - 28), fill=(234, 88, 12, 255))
    bdraw.ellipse((mid - r + 42, mid - r + 24, mid + 90, mid + 75), fill=(249, 115, 22, 255))

    # Soft blurred specular sheen (alpha-composited smoothly instead of hard flat disc)
    sheen = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ImageDraw.Draw(sheen).ellipse(
        (mid - r + 68, mid - r + 42, mid - 12, mid - 26),
        fill=(254, 215, 170, 135),
    )
    sheen = sheen.filter(ImageFilter.GaussianBlur(radius=28))
    ball = Image.alpha_composite(ball, sheen)

    # Subtle composite leather pebble dots
    pebbles = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    pdraw = ImageDraw.Draw(pebbles)
    for px in range(mid - r + 24, mid + r - 24, 26):
        for py in range(mid - r + 24, mid + r - 24, 26):
            if (px - mid) ** 2 + (py - mid) ** 2 < (r - 12) ** 2:
                pdraw.ellipse((px - 2, py - 2, px + 2, py + 2), fill=(124, 45, 18, 70))
    ball = Image.alpha_composite(ball, pebbles)

    # Channel seams on separate layer then clip to ball circle mask
    seams = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    sdraw = ImageDraw.Draw(seams)
    seam_col = (28, 25, 23, 245)
    # Equator & vertical rib
    sdraw.arc((mid - r - 120, mid - 45, mid + r + 120, mid + 95), start=175, end=365, fill=seam_col, width=12)
    sdraw.arc((mid - 45, mid - r - 120, mid + 95, mid + r + 120), start=80, end=275, fill=seam_col, width=12)
    # Symmetric curved side channels reaching rim cleanly
    sdraw.arc((mid - 330, mid - 210, mid - 42, mid + 240), start=275, end=85, fill=seam_col, width=12)
    sdraw.arc((mid + 42, mid - 240, mid + 350, mid + 210), start=95, end=265, fill=seam_col, width=12)

    circle_mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(circle_mask).ellipse((mid - r, mid - r, mid + r, mid + r), fill=255)
    clipped_seams = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    clipped_seams.paste(seams, (0, 0), circle_mask)
    ball = Image.alpha_composite(ball, clipped_seams)

    # Crisp rim outline
    bdraw = ImageDraw.Draw(ball)
    bdraw.ellipse((mid - r, mid - r, mid + r, mid + r), outline=(124, 45, 18, 220), width=4)
    layer.alpha_composite(ball, (cx - mid, cy - mid))


def _draw_wireless_mouse(layer: Image.Image) -> None:
    """Draw a Logitech G305 style wireless mouse and nano USB dongle."""
    draw = ImageDraw.Draw(layer)
    # Slightly angled mouse on sub-canvas
    m_canvas = Image.new("RGBA", (650, 760), (0, 0, 0, 0))
    mdraw = ImageDraw.Draw(m_canvas)
    mx, my = 325, 380

    # Contoured mouse shell
    mdraw.rounded_rectangle(
        (mx - 140, my - 245, mx + 140, my + 245),
        radius=135,
        fill=(30, 41, 59, 255),
        outline=(96, 165, 250, 220),
        width=5,
    )
    # Upper palm accent shell
    mdraw.rounded_rectangle(
        (mx - 122, my - 228, mx + 122, my + 225),
        radius=118,
        fill=(51, 65, 85, 255),
    )
    # Split L / R click line & horizontal seam
    mdraw.arc((mx - 124, my - 70, mx + 124, my + 35), start=185, end=355, fill=(15, 23, 42, 240), width=6)
    mdraw.line((mx, my - 230, mx, my - 46), fill=(15, 23, 42, 240), width=7)

    # Tactile scroll wheel & DPI indicator LED
    mdraw.rounded_rectangle((mx - 20, my - 178, mx + 20, my - 98), radius=14, fill=(15, 23, 42, 255), outline=(148, 163, 184, 210), width=3)
    for wy in range(my - 166, my - 106, 12):
        mdraw.line((mx - 14, wy, mx + 14, wy), fill=(100, 116, 139, 220), width=3)
    mdraw.rounded_rectangle((mx - 10, my - 76, mx + 10, my - 46), radius=6, fill=(37, 99, 235, 255))
    mdraw.ellipse((mx - 6, my - 30, mx + 6, my - 18), fill=(56, 189, 248, 255))

    # Subtle 'G' emblem on palm rest
    mdraw.arc((mx - 34, my + 78, mx + 34, my + 146), start=35, end=320, fill=(148, 163, 184, 200), width=8)
    mdraw.line((mx, my + 112, mx + 32, my + 112), fill=(148, 163, 184, 200), width=8)

    rotated_mouse = m_canvas.rotate(-18, resample=Image.Resampling.BICUBIC, expand=True)
    layer.alpha_composite(rotated_mouse, (735 - rotated_mouse.width // 2, 435 - rotated_mouse.height // 2))

    # Compact USB nano receiver dongle beside the mouse
    dx, dy = 1075, 475
    draw.rounded_rectangle((dx - 38, dy - 65, dx + 38, dy - 10), radius=8, fill=(203, 213, 225, 255), outline=(100, 116, 139, 210), width=3)
    draw.rectangle((dx - 22, dy - 48, dx - 6, dy - 30), fill=(51, 65, 85, 220))
    draw.rectangle((dx + 6, dy - 48, dx + 22, dy - 30), fill=(51, 65, 85, 220))
    draw.rounded_rectangle((dx - 44, dy - 14, dx + 44, dy + 62), radius=14, fill=(15, 23, 42, 255), outline=(56, 189, 248, 200), width=3)
    draw.ellipse((dx - 6, dy + 22, dx + 6, dy + 34), fill=(56, 189, 248, 255))


def _draw_default_books(layer: Image.Image) -> None:
    """Draw a stacked trio of campus hardcover books for the Books category default."""
    draw = ImageDraw.Draw(layer)
    cx, cy = 800, 445
    books = [
        (-10, 120, (30, 58, 138, 255), (59, 130, 246, 255)),
        (16, 20, (51, 65, 85, 255), (14, 165, 233, 255)),
        (-6, -80, (37, 99, 235, 255), (245, 158, 11, 255)),
    ]
    for dx, dy, spine_col, accent_col in books:
        x0, y0 = cx - 220 + dx, cy + dy - 44
        x1, y1 = cx + 220 + dx, cy + dy + 44
        # Pages edge
        draw.rounded_rectangle((x0 + 18, y0 + 10, x1, y1 - 10), radius=14, fill=(248, 250, 252, 255), outline=(203, 213, 225, 220), width=2)
        # Cover wrap & spine
        draw.rounded_rectangle((x0, y0, x1 - 14, y0 + 20), radius=10, fill=spine_col)
        draw.rounded_rectangle((x0, y1 - 20, x1 - 14, y1), radius=10, fill=spine_col)
        draw.rounded_rectangle((x0, y0, x0 + 52, y1), radius=14, fill=spine_col)
        draw.rectangle((x0 + 14, y0 + 24, x0 + 38, y1 - 24), fill=accent_col)
    # Bookmark ribbon dropping off top book
    draw.polygon([(cx + 110, cy - 36), (cx + 144, cy - 36), (cx + 144, cy + 40), (cx + 127, cy + 20), (cx + 110, cy + 40)], fill=(245, 158, 11, 255))


def _draw_default_sports(layer: Image.Image) -> None:
    """Draw a sleek geometric court-and-ball composition for the Sports default."""
    draw = ImageDraw.Draw(layer)
    cx, cy = 800, 435
    # Dynamic emerald court ring
    draw.ellipse((cx - 250, cy - 250, cx + 250, cy + 250), outline=(52, 211, 153, 180), width=10)
    draw.arc((cx - 310, cy - 170, cx + 310, cy + 170), start=150, end=390, fill=(255, 255, 255, 130), width=6)
    # Stylized geometric sports ball + shuttle emblem
    draw.ellipse((cx - 145, cy - 145, cx + 145, cy + 145), fill=(16, 185, 129, 255), outline=(248, 250, 252, 235), width=6)
    draw.arc((cx - 190, cy - 110, cx - 10, cy + 110), start=285, end=75, fill=(6, 78, 59, 220), width=10)
    draw.arc((cx + 10, cy - 110, cx + 190, cy + 110), start=105, end=255, fill=(6, 78, 59, 220), width=10)


def _draw_default_tools(layer: Image.Image) -> None:
    """Draw a precision wrench and screwdriver tray for the Tools category default."""
    t_canvas = Image.new("RGBA", (800, 800), (0, 0, 0, 0))
    tdraw = ImageDraw.Draw(t_canvas)
    mx, my = 400, 400
    # Open-end chrome spanner wrench
    tdraw.rounded_rectangle((mx - 28, my - 210, mx + 28, my + 210), radius=14, fill=(203, 213, 225, 255), outline=(248, 250, 252, 220), width=3)
    tdraw.ellipse((mx - 74, my - 260, mx + 74, my - 135), fill=(226, 232, 240, 255))
    tdraw.polygon([(mx - 34, my - 268), (mx + 34, my - 268), (mx + 26, my - 192), (mx - 26, my - 192)], fill=(0, 0, 0, 0))
    tdraw.ellipse((mx - 58, my + 165, mx + 58, my + 265), fill=(226, 232, 240, 255))
    tdraw.ellipse((mx - 26, my + 190, mx + 26, my + 240), fill=(0, 0, 0, 0))
    wrench = t_canvas.rotate(38, resample=Image.Resampling.BICUBIC, expand=True)

    # Screwdriver crossing in front
    s_canvas = Image.new("RGBA", (800, 800), (0, 0, 0, 0))
    sdraw = ImageDraw.Draw(s_canvas)
    sdraw.rectangle((mx - 12, my - 240, mx + 12, my - 10), fill=(226, 232, 240, 255))
    sdraw.rounded_rectangle((mx - 42, my - 20, mx + 42, my + 235), radius=28, fill=(245, 158, 11, 255), outline=(180, 83, 9, 255), width=4)
    sdraw.rounded_rectangle((mx - 24, my + 20, mx + 24, my + 195), radius=16, fill=(28, 25, 23, 245))
    driver = s_canvas.rotate(-38, resample=Image.Resampling.BICUBIC, expand=True)

    layer.alpha_composite(wrench, (800 - wrench.width // 2, 435 - wrench.height // 2))
    layer.alpha_composite(driver, (800 - driver.width // 2, 435 - driver.height // 2))


def _draw_default_electronics(layer: Image.Image) -> None:
    """Draw a modern campus tech ensemble for the Electronics category default."""
    draw = ImageDraw.Draw(layer)
    cx, cy = 800, 435
    # Minimalist laptop/tablet outline + hub + glowing power node
    draw.rounded_rectangle((cx - 250, cy - 175, cx + 250, cy + 125), radius=24, fill=(15, 23, 42, 255), outline=(56, 189, 248, 220), width=5)
    draw.rounded_rectangle((cx - 226, cy - 152, cx + 226, cy + 102), radius=14, fill=(30, 41, 59, 255))
    # Subtle circuit trace + central chip
    draw.line((cx - 140, cy - 25, cx + 140, cy - 25), fill=(56, 189, 248, 160), width=5)
    draw.line((cx, cy - 110, cx, cy + 60), fill=(56, 189, 248, 160), width=5)
    draw.rounded_rectangle((cx - 54, cy - 78, cx + 54, cy + 30), radius=18, fill=(37, 99, 235, 255), outline=(147, 197, 253, 230), width=4)
    draw.ellipse((cx - 18, cy - 42, cx + 18, cy - 6), fill=(248, 250, 252, 245))
    # Sleek dock base
    draw.rounded_rectangle((cx - 290, cy + 125, cx + 290, cy + 165), radius=16, fill=(100, 116, 139, 255), outline=(203, 213, 225, 210), width=3)


def _render_studio_webp(
    target_path: Path,
    *,
    top_rgb: tuple[int, int, int],
    mid_rgb: tuple[int, int, int],
    bottom_rgb: tuple[int, int, int],
    glow_rgb: tuple[int, int, int],
    accent_rgb: tuple[int, int, int],
    badge: str,
    title: str,
    subtitle: str,
    draw_fn: Callable[[Image.Image], None],
) -> None:
    """Render a 2x-supersampled studio card and save as an 800x500 WebP asset."""
    canvas = _create_studio_backdrop(
        top_rgb=top_rgb,
        mid_rgb=mid_rgb,
        bottom_rgb=bottom_rgb,
        glow_rgb=glow_rgb,
        accent_rgb=accent_rgb,
    )
    canvas = _composite_with_shadow(canvas, draw_fn)
    canvas = _draw_studio_metadata(canvas, badge, title, subtitle, accent_rgb)
    final_img = canvas.convert("RGB").resize(_FINAL_SIZE, Image.Resampling.LANCZOS)
    final_img.save(target_path, format="WEBP", quality=82, method=6)


def ensure_seed_images() -> None:
    """Generate all 13 seeded and category-default .webp studio assets if missing."""
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    SEED_UPLOADS_DIR.mkdir(parents=True, exist_ok=True)

    specs: list[tuple[str, dict]] = [
        (
            "calculator.webp",
            {
                "top_rgb": (15, 23, 42),
                "mid_rgb": (30, 58, 138),
                "bottom_rgb": (15, 23, 42),
                "glow_rgb": (59, 130, 246),
                "accent_rgb": (56, 189, 248),
                "badge": "CALCULATORS",
                "title": "Casio fx-991EX ClassWiz",
                "subtitle": "Solar & Battery Scientific Calculator",
                "draw_fn": _draw_scientific_calculator,
            },
        ),
        (
            "clrs-book.webp",
            {
                "top_rgb": (15, 23, 42),
                "mid_rgb": (30, 64, 175),
                "bottom_rgb": (23, 37, 84),
                "glow_rgb": (96, 165, 250),
                "accent_rgb": (56, 189, 248),
                "badge": "BOOKS · DSA",
                "title": "Introduction to Algorithms",
                "subtitle": "CLRS 4th Edition · Hardcover",
                "draw_fn": lambda layer: _draw_hardcover_book(
                    layer,
                    cover_rgb=(30, 64, 175),
                    spine_rgb=(15, 23, 42),
                    accent_rgb=(245, 158, 11),
                    code_label="CLRS 4E",
                    motif="tree",
                ),
            },
        ),
        (
            "badminton.webp",
            {
                "top_rgb": (6, 44, 34),
                "mid_rgb": (6, 95, 70),
                "bottom_rgb": (15, 23, 42),
                "glow_rgb": (16, 185, 129),
                "accent_rgb": (52, 211, 153),
                "badge": "SPORTS · COURT",
                "title": "Yonex Astrox Racket Set",
                "subtitle": "Graphite Frame + Feather Shuttlecocks",
                "draw_fn": _draw_badminton,
            },
        ),
        (
            "screwdriver.webp",
            {
                "top_rgb": (28, 25, 23),
                "mid_rgb": (120, 53, 15),
                "bottom_rgb": (15, 23, 42),
                "glow_rgb": (245, 158, 11),
                "accent_rgb": (251, 191, 36),
                "badge": "TOOLS · HARDWARE",
                "title": "Bosch 32-Pc Precision Kit",
                "subtitle": "Magnetic Ratchet & CR-V Bits",
                "draw_fn": _draw_screwdriver_kit,
            },
        ),
        (
            "usbc-hub.webp",
            {
                "top_rgb": (15, 23, 42),
                "mid_rgb": (51, 65, 85),
                "bottom_rgb": (15, 23, 42),
                "glow_rgb": (56, 189, 248),
                "accent_rgb": (56, 189, 248),
                "badge": "ELECTRONICS",
                "title": "Anker 7-in-1 USB-C Hub",
                "subtitle": "4K HDMI · 100W PD · SD Reader",
                "draw_fn": _draw_usbc_hub,
            },
        ),
        (
            "ddia-book.webp",
            {
                "top_rgb": (15, 23, 42),
                "mid_rgb": (19, 78, 74),
                "bottom_rgb": (15, 23, 42),
                "glow_rgb": (20, 184, 166),
                "accent_rgb": (45, 212, 191),
                "badge": "BOOKS · SYSTEMS",
                "title": "Designing Data-Intensive Apps",
                "subtitle": "Distributed Systems & Replication",
                "draw_fn": lambda layer: _draw_hardcover_book(
                    layer,
                    cover_rgb=(15, 118, 110),
                    spine_rgb=(17, 24, 39),
                    accent_rgb=(249, 115, 22),
                    code_label="DDIA",
                    motif="ring",
                ),
            },
        ),
        (
            "basketball.webp",
            {
                "top_rgb": (28, 25, 23),
                "mid_rgb": (154, 52, 18),
                "bottom_rgb": (28, 25, 23),
                "glow_rgb": (249, 115, 22),
                "accent_rgb": (251, 146, 60),
                "badge": "SPORTS · OUTDOOR",
                "title": "Spalding NBA Basketball",
                "subtitle": "Size 7 Indoor/Outdoor Composite",
                "draw_fn": _draw_basketball,
            },
        ),
        (
            "wireless-mouse.webp",
            {
                "top_rgb": (11, 17, 32),
                "mid_rgb": (30, 58, 138),
                "bottom_rgb": (15, 23, 42),
                "glow_rgb": (59, 130, 246),
                "accent_rgb": (56, 189, 248),
                "badge": "ELECTRONICS",
                "title": "Logitech G305 Lightspeed",
                "subtitle": "Low-Latency Wireless Mouse + Nano USB",
                "draw_fn": _draw_wireless_mouse,
            },
        ),
        (
            "default-books.webp",
            {
                "top_rgb": (15, 23, 42),
                "mid_rgb": (37, 99, 235),
                "bottom_rgb": (30, 41, 59),
                "glow_rgb": (96, 165, 250),
                "accent_rgb": (96, 165, 250),
                "badge": "BOOKS",
                "title": "Campus Textbooks & Guides",
                "subtitle": "BorrowLoop Category Image",
                "draw_fn": _draw_default_books,
            },
        ),
        (
            "default-calculators.webp",
            {
                "top_rgb": (15, 23, 42),
                "mid_rgb": (51, 65, 85),
                "bottom_rgb": (30, 58, 138),
                "glow_rgb": (59, 130, 246),
                "accent_rgb": (96, 165, 250),
                "badge": "CALCULATORS",
                "title": "Scientific & Exam Calculators",
                "subtitle": "BorrowLoop Category Image",
                "draw_fn": _draw_scientific_calculator,
            },
        ),
        (
            "default-sports.webp",
            {
                "top_rgb": (6, 78, 59),
                "mid_rgb": (16, 185, 129),
                "bottom_rgb": (15, 23, 42),
                "glow_rgb": (52, 211, 153),
                "accent_rgb": (52, 211, 153),
                "badge": "SPORTS",
                "title": "Campus Sports & Gear",
                "subtitle": "BorrowLoop Category Image",
                "draw_fn": _draw_default_sports,
            },
        ),
        (
            "default-tools.webp",
            {
                "top_rgb": (28, 25, 23),
                "mid_rgb": (146, 64, 14),
                "bottom_rgb": (30, 41, 59),
                "glow_rgb": (245, 158, 11),
                "accent_rgb": (251, 191, 36),
                "badge": "TOOLS",
                "title": "Workshop & Repair Tools",
                "subtitle": "BorrowLoop Category Image",
                "draw_fn": _draw_default_tools,
            },
        ),
        (
            "default-electronics.webp",
            {
                "top_rgb": (15, 23, 42),
                "mid_rgb": (30, 64, 175),
                "bottom_rgb": (15, 23, 42),
                "glow_rgb": (56, 189, 248),
                "accent_rgb": (56, 189, 248),
                "badge": "ELECTRONICS",
                "title": "Adapters & Study Tech",
                "subtitle": "BorrowLoop Category Image",
                "draw_fn": _draw_default_electronics,
            },
        ),
    ]

    for filename, params in specs:
        target_path = SEED_UPLOADS_DIR / filename
        if target_path.exists():
            continue
        _render_studio_webp(target_path, **params)


def backfill_seed_user_profiles(db: Session) -> None:
    """Populate default demo profile fields on migrated seed users if still unset."""
    updated = False
    for email, profile in SEED_USER_PROFILES.items():
        user = db.query(User).filter(User.email == email).first()
        if user is None:
            continue
        if all(
            getattr(user, attr) is None
            for attr in ("phone", "college", "address", "bio")
        ):
            user.phone = profile["phone"]
            user.show_phone = profile["show_phone"]
            user.college = profile["college"]
            user.address = profile["address"]
            user.bio = profile["bio"]
            user.show_karma = profile["show_karma"]
            updated = True
    if updated:
        db.commit()


def seed_database(db: Session) -> None:
    """Populate initial demo users, items, karma logs, pending request, and initial complaint."""
    ensure_seed_images()

    now = datetime.now(timezone.utc)

    if db.query(User).first() is None:
        default_hash = hash_password("pass123")

        aarav = User(
            name="Aarav Sharma",
            email="aarav@campus.edu",
            password_hash=default_hash,
            hostel_block="Block A",
            karma_score=125,
            created_at=now - timedelta(days=10),
            **SEED_USER_PROFILES["aarav@campus.edu"],
        )
        priya = User(
            name="Priya Verma",
            email="priya@campus.edu",
            password_hash=default_hash,
            hostel_block="Block C",
            karma_score=110,
            created_at=now - timedelta(days=9),
            **SEED_USER_PROFILES["priya@campus.edu"],
        )
        kabir = User(
            name="Kabir Singh",
            email="kabir@campus.edu",
            password_hash=default_hash,
            hostel_block="Block B",
            karma_score=35,
            created_at=now - timedelta(days=8),
            **SEED_USER_PROFILES["kabir@campus.edu"],
        )
        db.add_all([aarav, priya, kabir])
        db.flush()

        items_data = [
            {
                "owner_id": aarav.id,
                "title": "Casio fx-991EX ClassWiz Scientific Calculator",
                "description": "Exam-approved solar and battery scientific calculator for engineering and calculus midterms.",
                "category": "Calculators",
                "condition": "Like New",
                "image_url": "/uploads/seed/calculator.webp",
                "created_at": now - timedelta(days=6),
            },
            {
                "owner_id": aarav.id,
                "title": "Introduction to Algorithms (CLRS 4th Ed)",
                "description": "Hardcover algorithms textbook with clean pages, ideal for DSA coursework and interview prep.",
                "category": "Books",
                "condition": "Good",
                "image_url": "/uploads/seed/clrs-book.webp",
                "created_at": now - timedelta(days=5, hours=12),
            },
            {
                "owner_id": aarav.id,
                "title": "Yonex Astrox Badminton Racket + Shuttlecocks",
                "description": "Lightweight graphite racket with fresh grip and two feather shuttlecocks in a carry sleeve.",
                "category": "Sports",
                "condition": "Good",
                "image_url": "/uploads/seed/badminton.webp",
                "created_at": now - timedelta(days=5),
            },
            {
                "owner_id": aarav.id,
                "title": "Bosch 32-Piece Precision Screwdriver Kit",
                "description": "Magnetic ratcheting driver with Phillips, Torx, and hex bits for laptop and cycle repairs.",
                "category": "Tools",
                "condition": "Like New",
                "image_url": "/uploads/seed/screwdriver.webp",
                "created_at": now - timedelta(days=4),
            },
            {
                "owner_id": aarav.id,
                "title": "Anker 7-in-1 USB-C Hub & 4K HDMI Adapter",
                "description": "Dual USB-A ports, SD card reader, 100W PD pass-through, and 4K HDMI output for presentations.",
                "category": "Electronics",
                "condition": "Like New",
                "image_url": "/uploads/seed/usbc-hub.webp",
                "created_at": now - timedelta(days=3, hours=12),
            },
            {
                "owner_id": priya.id,
                "title": "Designing Data-Intensive Applications",
                "description": "Clean paperback edition covering distributed systems, replication, and stream processing.",
                "category": "Books",
                "condition": "Like New",
                "image_url": "/uploads/seed/ddia-book.webp",
                "created_at": now - timedelta(days=3),
            },
            {
                "owner_id": priya.id,
                "title": "Spalding NBA Indoor/Outdoor Basketball (Size 7)",
                "description": "Composite leather basketball with solid grip and bounce; great for evening hostel court runs.",
                "category": "Sports",
                "condition": "Fair",
                "image_url": "/uploads/seed/basketball.webp",
                "created_at": now - timedelta(days=2),
            },
            {
                "owner_id": priya.id,
                "title": "Logitech G305 Lightspeed Wireless Mouse",
                "description": "Low-latency wireless mouse with USB nano receiver and fresh AA battery included.",
                "category": "Electronics",
                "condition": "Good",
                "image_url": "/uploads/seed/wireless-mouse.webp",
                "created_at": now - timedelta(days=1),
            },
        ]

        seeded_items = [Item(**entry, status="AVAILABLE") for entry in items_data]
        db.add_all(seeded_items)
        db.flush()

        karma_entries = [
            # Aarav Sharma: 100 + 3*5 + 10 = 125
            KarmaLog(
                user_id=aarav.id,
                delta=100,
                reason="Welcome bonus",
                created_at=now - timedelta(days=10),
            ),
            KarmaLog(
                user_id=aarav.id,
                delta=5,
                reason=f"Listed item: {seeded_items[0].title}",
                created_at=now - timedelta(days=6),
            ),
            KarmaLog(
                user_id=aarav.id,
                delta=5,
                reason=f"Listed item: {seeded_items[1].title}",
                created_at=now - timedelta(days=5, hours=12),
            ),
            KarmaLog(
                user_id=aarav.id,
                delta=5,
                reason=f"Listed item: {seeded_items[2].title}",
                created_at=now - timedelta(days=5),
            ),
            KarmaLog(
                user_id=aarav.id,
                delta=10,
                reason="On-time return: Digital Logic Lab Kit",
                created_at=now - timedelta(days=2),
            ),
            # Priya Verma: 100 + 3*5 + 15 - 20 = 110
            KarmaLog(
                user_id=priya.id,
                delta=100,
                reason="Welcome bonus",
                created_at=now - timedelta(days=9),
            ),
            KarmaLog(
                user_id=priya.id,
                delta=-20,
                reason="Late return penalty: Portable Tripod Stand",
                created_at=now - timedelta(days=7),
            ),
            KarmaLog(
                user_id=priya.id,
                delta=15,
                reason="Lend completed: Engineering Drawing Board",
                created_at=now - timedelta(days=5),
            ),
            KarmaLog(
                user_id=priya.id,
                delta=5,
                reason=f"Listed item: {seeded_items[5].title}",
                created_at=now - timedelta(days=3),
            ),
            KarmaLog(
                user_id=priya.id,
                delta=5,
                reason=f"Listed item: {seeded_items[6].title}",
                created_at=now - timedelta(days=2),
            ),
            KarmaLog(
                user_id=priya.id,
                delta=5,
                reason=f"Listed item: {seeded_items[7].title}",
                created_at=now - timedelta(days=1),
            ),
            # Kabir Singh: 100 - 20 - 20 - 25 = 35
            KarmaLog(
                user_id=kabir.id,
                delta=100,
                reason="Welcome bonus",
                created_at=now - timedelta(days=8),
            ),
            KarmaLog(
                user_id=kabir.id,
                delta=-20,
                reason="Late return penalty: Arduino Uno Starter Kit",
                created_at=now - timedelta(days=6),
            ),
            KarmaLog(
                user_id=kabir.id,
                delta=-20,
                reason="Late return penalty: Digital Multimeter",
                created_at=now - timedelta(days=4),
            ),
            KarmaLog(
                user_id=kabir.id,
                delta=-25,
                reason="Extended overdue penalty: Mechanics Reference Manual",
                created_at=now - timedelta(days=2),
            ),
        ]
        db.add_all(karma_entries)

        today = date.today()
        pending_request = BorrowRequest(
            item_id=seeded_items[0].id,
            borrower_id=priya.id,
            start_date=today + timedelta(days=1),
            end_date=today + timedelta(days=4),
            purpose="Need a scientific calculator for Friday's Numerical Methods midterm.",
            status="PENDING",
            created_at=now - timedelta(hours=3),
        )
        db.add(pending_request)
        db.commit()

    if db.query(Complaint).first() is None:
        priya_user = db.query(User).filter(User.email == "priya@campus.edu").first()
        kabir_user = db.query(User).filter(User.email == "kabir@campus.edu").first()
        if priya_user is not None and kabir_user is not None:
            db.add(
                Complaint(
                    reporter_id=priya_user.id,
                    reported_user_id=kabir_user.id,
                    rating=2,
                    category="Late Return",
                    description="Returned the multimeter two days past the agreed exam deadline without prior notice.",
                    has_prior_transaction=True,
                    status="UNDER_REVIEW",
                    created_at=now - timedelta(days=3),
                )
            )
            db.commit()
