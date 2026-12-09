#!/usr/bin/env python3
"""Automated OG image pipeline for every PinNote blog post.

Scans `src/content/*.md` (Vietnamese source, optional `*.en.md` pair),
detects posts that have no generated cover image yet, and renders a
deterministic 1200x630 Open Graph PNG per post into `public/og/<slug>.png`
plus `public/og/blog.png` for the blog index. Also rewrites
`src/assets/og-manifest.json` so the web app knows which slugs have art.

Usage:
  python3 scripts/generate_og_images.py           # generate/refresh all
  python3 scripts/generate_og_images.py --check   # list missing, exit 1 if any

Design (reference layout rhythm):
  1. Clean light scene (#F8F9FA) with a flat mock of the PinNote workspace.
  2. Vibrant gradient band (coral -> magenta -> violet family, rotated
     deterministically per slug) with the white PN brand block on the left
     and the right-aligned tagline on the right.
  3. White editorial footer band: domain label, bold dark VI headline
     (auto-shrunk + wrapped, never clipped), smaller EN subtitle,
     date/tag row.
No drop shadows, sharp 0px geometry everywhere.
"""

from __future__ import annotations

import hashlib
import json
import os
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
CONTENT_DIR = ROOT / "src" / "content"
OG_DIR = ROOT / "public" / "og"
MANIFEST_PATH = ROOT / "src" / "assets" / "og-manifest.ts"

W, H = 1200, 630

GRADIENT_VARIANTS = [
    [(255, 77, 109), (181, 23, 158), (94, 43, 255)],      # coral -> magenta -> violet
    [(66, 133, 244), (52, 168, 83), (23, 162, 184)],      # blue -> green -> teal
    [(255, 138, 36), (240, 65, 150), (124, 58, 237)],     # amber -> pink -> purple
    [(16, 185, 129), (59, 130, 246), (139, 92, 246)],     # emerald -> blue -> violet
]

# Canonical content files whose slug does not follow the `blog-<slug>.md` rule.
SLUG_OVERRIDES = {
    "techblog1.md": "google-sign-in-unauthorized-domain-production",
}


def find_font_pair() -> tuple[Path, Path]:
    """Locate a bold+regular sans pair with Vietnamese coverage."""
    env_bold = os.environ.get("OG_FONT_BOLD")
    env_regular = os.environ.get("OG_FONT_REGULAR")
    candidates: list[tuple[Path, Path]] = []
    home = Path.home()
    candidates.append((home / "Library/Fonts/NotoSansNerdFont-Bold.ttf", home / "Library/Fonts/NotoSansNerdFont-Regular.ttf"))
    candidates.append((home / "Library/Fonts/NotoSansNerdFont-SemiBold.ttf", home / "Library/Fonts/NotoSansNerdFont-Regular.ttf"))
    try:
        import matplotlib

        mpl = Path(matplotlib.__file__).parent / "mpl-data" / "fonts" / "ttf"
        candidates.append((mpl / "DejaVuSans-Bold.ttf", mpl / "DejaVuSans.ttf"))
    except Exception:
        pass
    candidates.append((
        Path("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"),
        Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
    ))
    candidates.append((
        Path("/System/Library/Fonts/Supplemental/Arial Bold.ttf"),
        Path("/System/Library/Fonts/Supplemental/Arial.ttf"),
    ))
    if env_bold and env_regular:
        candidates.insert(0, (Path(env_bold), Path(env_regular)))
    for bold, regular in candidates:
        if bold.exists() and regular.exists():
            return bold, regular
    raise SystemExit("No suitable TTF font pair found. Set OG_FONT_BOLD / OG_FONT_REGULAR.")


FONT_BOLD_PATH, FONT_REGULAR_PATH = find_font_pair()


def font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(FONT_BOLD_PATH if bold else FONT_REGULAR_PATH), size)


def first_heading(text: str) -> str:
    for line in text.splitlines():
        stripped = line.strip()
        if stripped.startswith("# "):
            return stripped[2:].strip()
    return ""


def slug_for_file(path: Path) -> str:
    if path.name in SLUG_OVERRIDES:
        return SLUG_OVERRIDES[path.name]
    stem = path.stem
    return stem[5:] if stem.startswith("blog-") else stem


def discover_posts() -> list[dict]:
    posts: list[dict] = []
    for md_path in sorted(CONTENT_DIR.glob("*.md")):
        if md_path.name.endswith(".en.md"):
            continue
        slug = slug_for_file(md_path)
        vi_text = md_path.read_text(encoding="utf-8")
        en_path = md_path.with_suffix("").with_suffix(".en.md") if False else Path(str(md_path)[:-3] + ".en.md")
        en_title = ""
        if en_path.exists():
            en_title = first_heading(en_path.read_text(encoding="utf-8"))
        posts.append(
            {
                "slug": slug,
                "source": md_path.name,
                "titleVi": first_heading(vi_text) or slug,
                "titleEn": en_title,
            }
        )
    posts.append(
        {
            "slug": "blog",
            "source": "(blog index)",
            "titleVi": "Nhật ký kỹ thuật PinNote",
            "titleEn": "The PinNote technical journal",
        }
    )
    return posts


def lerp_color(a: tuple[int, ...], b: tuple[int, ...], t: float) -> tuple[int, int, int]:
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))  # type: ignore[return-value]


def gradient_color(stops: list[tuple[int, int, int]], t: float) -> tuple[int, int, int]:
    if t <= 0:
        return stops[0]
    if t >= 1:
        return stops[-1]
    seg = t * (len(stops) - 1)
    idx = int(seg)
    frac = seg - idx
    return lerp_color(stops[idx], stops[idx + 1], frac)


def wrap_text(draw: ImageDraw.ImageDraw, text: str, fnt: ImageFont.FreeTypeFont, max_width: int) -> list[str]:
    words = text.split()
    lines: list[str] = []
    current = ""
    for word in words:
        trial = f"{current} {word}".strip()
        if draw.textlength(trial, font=fnt) <= max_width or not current:
            current = trial
        else:
            lines.append(current)
            current = word
    if current:
        lines.append(current)
    return lines


def draw_pixel_heart(draw: ImageDraw.ImageDraw, x: int, y: int, px: int, color: tuple[int, int, int]) -> None:
    rows = [".XX.XX", "XXXXXX", "XXXXXX", ".XXXX.", "..XX.."]
    for ry, row in enumerate(rows):
        for rx, ch in enumerate(row):
            if ch == "X":
                draw.rectangle([x + rx * px, y + ry * px, x + (rx + 1) * px - 1, y + (ry + 1) * px - 1], fill=color)


def render_og(post: dict) -> Image.Image:
    slug: str = post["slug"]
    variant = GRADIENT_VARIANTS[int(hashlib.md5(slug.encode("utf-8")).hexdigest(), 16) % len(GRADIENT_VARIANTS)]

    img = Image.new("RGB", (W, H), (248, 249, 250))
    draw = ImageDraw.Draw(img)

    # --- Scene: flat PinNote workspace mock (sharp 0px geometry) ---
    win_x, win_y, win_w, win_h = 250, 30, 700, 252
    draw.rectangle([win_x, win_y, win_x + win_w, win_y + win_h], fill=(255, 255, 255), outline=(32, 33, 36), width=3)
    draw.rectangle([win_x, win_y, win_x + win_w, win_y + 34], fill=(32, 33, 36))
    for i, c in enumerate([(234, 67, 53), (251, 188, 5), (52, 168, 83)]):
        x = win_x + 14 + i * 22
        draw.rectangle([x, win_y + 12, x + 10, win_y + 22], fill=c)
    # sidebar
    draw.rectangle([win_x, win_y + 34, win_x + 150, win_y + win_h], fill=(232, 240, 254))
    for i in range(4):
        ly = win_y + 54 + i * 34
        draw.rectangle([win_x + 16, ly, win_x + 16 + (110 if i == 0 else 84), ly + 10], fill=(66, 133, 244) if i == 0 else (176, 192, 214))
    # pane 1 (writing) + pane 2 (preview) text lines
    for i, wline in enumerate([120, 168, 96, 150, 72]):
        ly = win_y + 58 + i * 26
        draw.rectangle([win_x + 172, ly, win_x + 172 + wline, ly + 9], fill=(60, 64, 67))
    draw.rectangle([win_x + 172, win_y + 196, win_x + 182, win_y + 214], fill=(52, 168, 83))  # caret
    mid = win_x + 380
    draw.rectangle([mid, win_y + 34, mid + 2, win_y + win_h], fill=(218, 220, 224))
    draw.rectangle([mid + 2, win_y + 34, win_x + win_w, win_y + 62], fill=(230, 244, 234))
    for i, wline in enumerate([140, 110, 164, 88]):
        ly = win_y + 80 + i * 26
        draw.rectangle([mid + 24, ly, mid + 24 + wline, ly + 9], fill=(95, 99, 104))
    draw_pixel_heart(draw, win_x + win_w - 64, win_y + 52, 7, (234, 67, 53))
    draw_pixel_heart(draw, win_x - 52, win_y + 120, 6, (240, 98, 146))
    # sparkle pluses
    for sx, sy in [(win_x - 70, win_y + 60), (win_x + win_w + 36, win_y + 170)]:
        draw.rectangle([sx, sy + 6, sx + 18, sy + 12], fill=(251, 188, 5))
        draw.rectangle([sx + 6, sy, sx + 12, sy + 18], fill=(251, 188, 5))

    # --- Gradient band with brand mark + tagline ---
    band_y0, band_y1 = 298, 394
    for x in range(W):
        draw.line([(x, band_y0), (x, band_y1)], fill=gradient_color(variant, x / W))
    # brand block
    draw.rectangle([48, band_y0 + 14, 112, band_y1 - 14], fill=(255, 255, 255))
    f_pn = font(34, bold=True)
    pn_text = "PN"
    pn_w = draw.textlength(pn_text, font=f_pn)
    draw.text((48 + (64 - pn_w) / 2, band_y0 + 30), pn_text, font=f_pn, fill=(32, 33, 36))
    f_brand = font(36, bold=True)
    draw.text((132, band_y0 + 28), "PinNote", font=f_brand, fill=(255, 255, 255))
    f_tag = font(21, bold=True)
    f_tag2 = font(16)
    tag1 = "APP GHI CHÚ CHO IPHONE DUO"
    tag2 = "DUAL-SCREEN NOTES · 780PX"
    draw.text((W - 48 - draw.textlength(tag1, font=f_tag), band_y0 + 26), tag1, font=f_tag, fill=(255, 255, 255))
    draw.text((W - 48 - draw.textlength(tag2, font=f_tag2), band_y0 + 56), tag2, font=f_tag2, fill=(255, 255, 255))

    # --- Editorial footer band ---
    draw.rectangle([0, band_y1, W, H], fill=(255, 255, 255))
    f_domain = font(19, bold=True)
    draw.text((56, band_y1 + 20), "PINNOTE.SHDAY.APP/BLOG", font=f_domain, fill=(19, 115, 51))

    title_vi: str = post["titleVi"]
    title_en: str = post.get("titleEn", "")
    max_w = W - 112
    size = 56
    while size > 30:
        fnt = font(size, bold=True)
        lines = wrap_text(draw, title_vi, fnt, max_w)
        # Prefer at most 2 lines; allow 3 only once the font is small enough
        # that the block cannot collide with the footer meta row.
        if len(lines) <= 2 or (len(lines) == 3 and size <= 44):
            break
        size -= 4
    fnt = font(size, bold=True)
    lines = wrap_text(draw, title_vi, fnt, max_w)[:3]
    y = band_y1 + 52
    line_h = int(size * 1.14)
    for line in lines:
        draw.text((56, y), line, font=fnt, fill=(32, 33, 36))
        y += line_h

    if title_en and y + 30 < H - 44:
        f_en = font(24)
        en_lines = wrap_text(draw, title_en, f_en, max_w)
        if en_lines:
            draw.text((56, y + 4), en_lines[0], font=f_en, fill=(95, 99, 104))
            y += 34

    f_meta = font(19)
    meta_y = H - 46
    draw.text((56, meta_y), "TECH BLOG · VIETNAMESE + ENGLISH", font=f_meta, fill=(138, 145, 153))
    meta_right = "780PX DUO · 390PX SINGLE"
    draw.text((W - 56 - draw.textlength(meta_right, font=f_meta), meta_y), meta_right, font=f_meta, fill=(138, 145, 153))

    return img


def expected_outputs(posts: list[dict]) -> dict[str, Path]:
    return {post["slug"]: OG_DIR / f"{post['slug']}.png" for post in posts}


def main() -> int:
    check_only = "--check" in sys.argv
    posts = discover_posts()
    outputs = expected_outputs(posts)

    if check_only:
        missing = [slug for slug, path in outputs.items() if not path.exists()]
        manifest_ok = MANIFEST_PATH.exists()
        if missing or not manifest_ok:
            print("MISSING OG IMAGES:")
            for slug in missing:
                print(f"  - {slug} -> {outputs[slug]}")
            if not manifest_ok:
                print(f"  - manifest -> {MANIFEST_PATH}")
            return 1
        print(f"All {len(outputs)} OG images present.")
        return 0

    OG_DIR.mkdir(parents=True, exist_ok=True)
    manifest: dict[str, str] = {}
    for post in posts:
        slug = post["slug"]
        out = outputs[slug]
        img = render_og(post)
        img.save(out, format="PNG", optimize=True)
        manifest[slug] = f"/og/{slug}.png"
        print(f"generated {out.relative_to(ROOT)} ({out.stat().st_size} bytes)")

    MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)
    entries = ",\n".join(f'  "{k}": "{v}"' for k, v in sorted(manifest.items()))
    MANIFEST_PATH.write_text(
        "/** Generated by scripts/generate_og_images.py — do not edit by hand. */\n"
        f"export const OG_IMAGE_BY_SLUG: Record<string, string> = {{\n{entries},\n}};\n",
        encoding="utf-8",
    )
    print(f"wrote {MANIFEST_PATH.relative_to(ROOT)} ({len(manifest)} entries)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
