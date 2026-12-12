#!/usr/bin/env python3
"""OG image pipeline v2 — 1200x630 PNG per public route + per blog post.

Layout skeleton preserved (3 tiers):
  1. y 0-298    flat workspace mock on a light technical grid
  2. y 298-394  deep-tone 2-stop brand band (PN | PinNote + VI tagline)
  3. y 394-630  white editorial footer (real domain, VI headline, meta row)

Color system: curated deep-tone 2-stop overlays per page group, with
automatic WCAG 2.1 AAA enforcement (>= 7.0:1) — ensure_contrast() darkens
or lightens any text/background pair in 5% steps until it passes.
Fonts are bundled in scripts/fonts/ (Be Vietnam Pro + JetBrains Mono, OFL).

Usage:
  python3 scripts/generate_og_images.py           # render everything
  python3 scripts/generate_og_images.py --check   # verify size/contrast
Outputs: public/og/<route>.png, src/assets/og-manifest.ts, scripts/og-routes.json
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
CONTENT_DIR = ROOT / "src" / "content"
OG_DIR = ROOT / "public" / "og"
FONTS_DIR = ROOT / "scripts" / "fonts"
MANIFEST_PATH = ROOT / "src" / "assets" / "og-manifest.ts"
ROUTES_JSON_PATH = ROOT / "scripts" / "og-routes.json"
ORIGIN = "https://shday.app"
OG_VERSION = 2

W, H = 1200, 630
BAND_Y0, BAND_Y1 = 298, 394
WHITE = (255, 255, 255)
INK = (15, 23, 42)  # #0F172A
META_GREY = (71, 85, 105)  # #475569 -> 7.58:1 on white
SUBLINE = (203, 213, 225)  # #CBD5E1, lightened until AAA on the band

# Bundled fonts (scripts/fonts/) — hard requirement, no system fallback.
FONT_FILES = {
    "bold": FONTS_DIR / "BeVietnamPro-Bold.ttf",
    "semibold": FONTS_DIR / "BeVietnamPro-SemiBold.ttf",
    "medium": FONTS_DIR / "BeVietnamPro-Medium.ttf",
    "mono": FONTS_DIR / "JetBrainsMono-Medium.ttf",
}
for _k, _p in FONT_FILES.items():
    if not _p.exists():
        raise SystemExit(f"Missing bundled font {_p} (role {_k}). See scripts/fonts/.")

_cache: dict[tuple[str, int], ImageFont.FreeTypeFont] = {}


def font(size: int, role: str = "bold") -> ImageFont.FreeTypeFont:
    key = (role, size)
    if key not in _cache:
        _cache[key] = ImageFont.truetype(str(FONT_FILES[role]), size)
    return _cache[key]


def hx(value: str) -> tuple[int, int, int]:
    value = value.lstrip("#")
    return tuple(int(value[i : i + 2], 16) for i in (0, 2, 4))  # type: ignore[return-value]


def _lin(c: int) -> float:
    c = c / 255.0
    return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4


def luminance(rgb: tuple[int, int, int]) -> float:
    r, g, b = (_lin(rgb[0]), _lin(rgb[1]), _lin(rgb[2]))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast_ratio(a: tuple[int, int, int], b: tuple[int, int, int]) -> float:
    la, lb = luminance(a), luminance(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


def _blend(c: tuple[int, int, int], target: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    return tuple(round(c[i] + (target[i] - c[i]) * t) for i in range(3))  # type: ignore[return-value]


def ensure_contrast(
    fg: tuple[int, int, int],
    bg: tuple[int, int, int],
    minimum: float = 7.0,
    darken_fg: bool = True,
) -> tuple[int, int, int]:
    """Step fg 5% toward black (darken_fg) or white until contrast >= minimum."""
    if contrast_ratio(fg, bg) >= minimum:
        return fg
    target = (0, 0, 0) if darken_fg else WHITE
    out = fg
    for _ in range(40):
        out = _blend(out, target, 0.05)
        if contrast_ratio(out, bg) >= minimum:
            return out
    return target


def lerp_color(a: tuple[int, int, int], b: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    return _blend(a, b, t)


# --- Theme system: curated deep-tone 2-stop overlays per page group -------
# band_light is auto-darkened until white text passes AAA on it; accent is
# auto-darkened until it passes AAA as text on white. Raw hex values below
# are the design starting points from the brand spec.
THEMES: dict[str, dict] = {
    "home": {
        "bg": "#F4F7FB", "grid": "#DCE5F2",
        "band": ("#0B132B", "#1D4ED8"), "accent": "#1D4ED8",
    },
    "commerce": {
        "bg": "#F2F9F6", "grid": "#D5ECE2",
        "band": ("#052E24", "#0F766E"), "accent": "#047857",
    },
    "blog": {
        "bg": "#F5F6FA", "grid": "#DFE3F0",
        "band": ("#0F172A", "#312E81"), "accent": "#2563EB",
    },
    "guide": {
        "bg": "#F8F7F4", "grid": "#E6E2DA",
        "band": ("#1C1917", "#44403C"), "accent": "#B45309",
    },
    "play": {
        "bg": "#F6F4FB", "grid": "#E4DDF5",
        "band": ("#1E1B4B", "#5B21B6"), "accent": "#6D28D9",
    },
}
BLOG_ACCENTS = ["#2563EB", "#059669", "#D97706", "#DC2626"]


def resolve_theme(name: str, accent_hex: str | None = None) -> dict:
    raw = THEMES[name]
    band = tuple(hx(c) for c in raw["band"])
    # AAA: white text on the lightest band stop.
    band = tuple(ensure_contrast(c, WHITE, 7.0, darken_fg=True) for c in band)
    lightest = max(band, key=luminance)
    accent = hx(accent_hex or raw["accent"])
    return {
        "name": name,
        "bg": hx(raw["bg"]),
        "grid": hx(raw["grid"]),
        "band_dark": band[0],
        "band_light": band[1],
        "lightest_band": lightest,
        "accent_raw": accent,
        "accent_text": ensure_contrast(accent, WHITE, 7.0, darken_fg=True),
        "subline": ensure_contrast(SUBLINE, lightest, 7.0, darken_fg=False),
        "sidebar": _blend(hx(raw["bg"]), WHITE, 0.35),
        "soft": _blend(hx(raw["bg"]), accent, 0.10),
    }


def theme_contrast_report(theme: dict) -> dict[str, float]:
    return {
        "band_white": round(contrast_ratio(WHITE, theme["lightest_band"]), 2),
        "subline": round(contrast_ratio(theme["subline"], theme["lightest_band"]), 2),
        "domain": round(contrast_ratio(theme["accent_text"], WHITE), 2),
        "meta": round(contrast_ratio(META_GREY, WHITE), 2),
        "title": round(contrast_ratio(INK, WHITE), 2),
    }


# --- Static page registry (single source for artwork copy + stub meta) ----
# path, file key, theme, OG headline (VI), tagline 1, tagline 2, badge,
# domain label, footer-left, footer-right, meta title/description (seoEngine
# verbatim), ogType, indexable.
def P(path, key, theme, title, tag1, tag2, badge, domain, foot_l, foot_r, meta_t, meta_d, og_type="website", indexable=True):
    return {
        "path": path, "key": key, "theme": theme, "titleVi": title,
        "tag1": tag1, "tag2": tag2, "badge": badge, "domain": domain,
        "footerLeft": foot_l, "footerRight": foot_r,
        "metaTitle": meta_t, "metaDescription": meta_d,
        "ogType": og_type, "indexable": indexable,
    }


STATIC_PAGES = [
    P("/", "home", "home",
      "Ghi chú hai màn hình cho iPhone Duo",
      "GHI CHÚ HAI MÀN HÌNH 780PX", "NHANH · PHẲNG · ĐỒNG BỘ ĐA THIẾT BỊ", "780PX DUO", "SHDAY.APP",
      "Ghi nhanh · Lưu tức thì · Đồng bộ đa thiết bị", "MIỄN PHÍ · PRO · TRỌN ĐỜI",
      "PinNote — Dual-Screen Quick Notes for iPhone Duo, iPad & Desktop",
      "PinNote is a zero-latency dual-screen note PWA and Chrome Extension: Markdown slash commands, split 780px Duo layout, offline-first capture, and encrypted sync across devices. PinNote — app ghi chú cho iPhone Duo: app thích hợp với iPhone Duo nhờ hai màn hình 780px, ứng dụng note cho DUO iPhone ghi nhanh, lưu tức thì."),
    P("/features/iphone-duo-tablet", "features", "home",
      "iPhone Duo & iPad: hai màn hình, một mạch ghi chú",
      "TÍNH NĂNG CHO MÀN HÌNH ĐÔI", "780PX DUO · 390PX ĐƠN · IPAD", "IPHONE DUO", "SHDAY.APP/FEATURES",
      "Soạn bên trái · Xem trước bên phải · Không chuyển ngữ cảnh", "SPLIT-SCREEN 780PX",
      "PinNote iPhone Duo & iPad Split-Screen Quick Notes",
      "Explore PinNote dual-screen 780px iPhone Duo, iPad split view, 390px Single Phone mode, live Markdown slash commands, and zero-latency offline PWA design."),
    P("/chrome-extension", "chrome-extension", "blog",
      "PinNote cho Chrome: ghi nhanh trên mọi tab",
      "TIỆN ÍCH CHROME MANIFEST V3", "ALT+SHIFT+P · LƯU TỨC THÌ · OFFLINE", "CHROME EXTENSION", "SHDAY.APP/CHROME-EXTENSION",
      "Ghép link, đoạn trích và checklist trong một chạm", "MANIFEST V3",
      "PinNote Chrome Extension (Manifest V3) – Quick Capture",
      "Pin a zero-latency Markdown scratchpad to your Chrome toolbar. Capture links, snippets, and checklists with Alt+Shift+P and local-first privacy."),
    P("/templates", "templates", "guide",
      "Mẫu ghi chú Markdown dùng ngay",
      "MẪU GHI CHÚ SẴN DÙNG", "NGÀY MỚI · SPRINT · CHECKLIST", "TEMPLATES", "SHDAY.APP/TEMPLATES",
      "Sao chép vào sổ ghi chú của bạn trong vài giây", "6 MẪU SẴN DÙNG",
      "PinNote Markdown Templates – Daily, Sprint & HCMC Expat",
      "Browse ready-to-use Markdown scratchpad templates for daily priorities, engineering standups, Ho Chi Minh City expat checklists, and Chrome clipping.", "article"),
    P("/templates/daily-pinned-priorities", "templates/daily-pinned-priorities", "guide",
      "Ưu tiên đầu ngày trên 3 ô ghi chú ghim",
      "MẪU ƯU TIÊN NGÀY MỚI", "3 Ô GHIM · CHECKLIST TƯƠNG TÁC", "DAILY", "SHDAY.APP/TEMPLATES/DAILY-PINNED-PRIORITIES",
      "Bắt đầu mỗi buổi sáng bằng 3 việc quan trọng nhất", "MẪU DAILY",
      "Daily Pinned Priorities Scratchpad Template – PinNote",
      "Start each morning with 3 pinned priorities, interactive Markdown checkboxes, and a quick distraction-free scratchpad on iPhone, iPad, and Chrome.", "article"),
    P("/templates/sprint-meeting-scratchpad", "templates/sprint-meeting-scratchpad", "guide",
      "Ghi chú sprint & họp nhóm gọn một trang",
      "MẪU SPRINT & HỌP NHÓM", "QUYẾT ĐỊNH · HÀNH ĐỘNG · STANDUP", "SPRINT", "SHDAY.APP/TEMPLATES/SPRINT-MEETING-SCRATCHPAD",
      "Quyết định và việc cần làm, không lạc mất sau cuộc họp", "MẪU SPRINT",
      "Engineering Sprint & Meeting Notes Template – PinNote",
      "Capture live standup updates, decisions, blockers, and Markdown action items side-by-side in PinNote iPhone Duo or Chrome Extension.", "article"),
    P("/templates/hcmc-expat-arrival-checklist", "templates/hcmc-expat-arrival-checklist", "guide",
      "Checklist đến Sài Gòn cho người nước ngoài",
      "MẪU HCMC EXPAT", "VISA · NGÂN HÀNG · KHÔNG GIAN LÀM VIỆC", "HCMC LIFE", "SHDAY.APP/TEMPLATES/HCMC-EXPAT-ARRIVAL-CHECKLIST",
      "Offline-ready: visa, căn hộ và quán cà phê để làm việc", "MẪU HCMC",
      "Ho Chi Minh City Expat & Remote Work Checklist – PinNote",
      "Offline-ready Ho Chi Minh City & Vietnam expat checklist for visa/TRC dates, District 1 & Thao Dien coworking spots, banking, and local essentials.", "article"),
    P("/templates/chrome-research-web-clipper", "templates/chrome-research-web-clipper", "guide",
      "Tờ clip nghiên cứu từ Chrome trong một chạm",
      "MẪU NGHIÊN CỨU CHROME", "TRÍCH DẪN · LINK · ĐIỂM CẦN ĐỌC LẠI", "RESEARCH", "SHDAY.APP/TEMPLATES/CHROME-RESEARCH-WEB-CLIPPER",
      "Ghép highlight khi đọc, khỏi lạc tab nghiên cứu", "MẪU RESEARCH",
      "Chrome Research & Reading Clipper Sheet – PinNote",
      "Clip quotes, research links, and key takeaways directly from Chrome into a fast, zero-bloat Markdown scratchpad.", "article"),
    P("/templates/ipad-iphone-duo-comparison", "templates/ipad-iphone-duo-comparison", "guide",
      "Ma trận so sánh iPad & iPhone Duo hai bên",
      "MẪU MA TRẬN SO SÁNH", "LỰA CHỌN A · LỰA CHỌN B · ĐIỂM SỐ", "DUO", "SHDAY.APP/TEMPLATES/IPAD-IPHONE-DUO-COMPARISON",
      "Đặt hai phương án cạnh nhau và quyết định một lần", "MẪU DUO",
      "iPad & iPhone Duo Split-Screen Comparison Template – PinNote",
      "Compare options, drafts, or budgets side-by-side using PinNote dual-screen 780px Duo mode on iPhone, iPad, and desktop.", "article"),
    P("/templates/lightweight-notion-alternative-inbox", "templates/lightweight-notion-alternative-inbox", "guide",
      "Hộp đến ghi nhanh thay thế Notion nặng nề",
      "MẪU HỘP ĐẾN NHANH", "GHI NGAY · PHÂN LOẠI CUỐI NGÀY", "FAST INBOX", "SHDAY.APP/TEMPLATES/LIGHTWEIGHT-NOTION-ALTERNATIVE-INBOX",
      "Bắt ý tưởng ngay, dọn hộp đến lúc cuối ngày", "MẪU FAST",
      "Lightweight Notion Alternative Scratchpad Template – PinNote",
      "Replace slow, bloated note apps with an instant 3-slot Markdown capture inbox that opens in under 50ms on mobile and Chrome.", "article"),
    P("/guides", "guides", "blog",
      "Hướng dẫn năng suất từ đội PinNote",
      "HƯỚNG DẪN THỰC TẾ", "IPHONE PWA · CHROME · LÀM VIỆC TỪ XA", "GUIDES", "SHDAY.APP/GUIDES",
      "Bài hướng dẫn ngắn, làm theo được ngay", "4 HƯỚNG DẪN",
      "PinNote Productivity Guides – iPhone PWA & Remote Work",
      "Practical guides on iPhone & iPad PWA setup, Chrome quick-capture workflows, and offline-first remote productivity in Ho Chi Minh City and worldwide.", "article"),
    P("/guides/install-pinnote-pwa-iphone-ipad", "guides/install-pinnote-pwa-iphone-ipad", "blog",
      "Cài PinNote PWA trên iPhone & iPad trong 10 giây",
      "HƯỚNG DẪN CÀI ĐẶT", "THÊM VÀO MÀN HÌNH CHÍNH · TOÀN MÀN HÌNH", "PWA GUIDE", "SHDAY.APP/GUIDES/INSTALL-PINNOTE-PWA-IPHONE-IPAD",
      "Không App Store: mở Safari, thêm vào màn hình chính", "HƯỚNG DẪN PWA",
      "Install PinNote Quick-Note PWA on iPhone & iPad – Guide",
      "Step-by-step guide to adding PinNote to your iPhone or iPad Home Screen via Safari for full-screen, zero-latency offline Markdown note-taking.", "article"),
    P("/guides/remote-expat-productivity-ho-chi-minh-city", "guides/remote-expat-productivity-ho-chi-minh-city", "blog",
      "Năng suất offline cho dân remote tại Sài Gòn",
      "HƯỚNG DẪN EXPAT & REMOTE", "QUÁN CÀ PHÊ · COWORKING · MẠNG YẾU", "HCMC REMOTE", "SHDAY.APP/GUIDES/REMOTE-EXPAT-PRODUCTIVITY-HO-CHI-MINH-CITY",
      "Mất Wi-Fi vẫn không mất chữ nào khi đang chạy việc", "HƯỚNG DẪN REMOTE",
      "Remote & Expat Productivity Workflow in Ho Chi Minh City – PinNote",
      "Stay productive across Ho Chi Minh City cafes, coworking hubs, and flights with an offline-first quick-note PWA and Chrome Extension built for zero-latency work.", "article"),
    P("/guides/chrome-extension-quick-capture-workflow", "guides/chrome-extension-quick-capture-workflow", "blog",
      "Ghim PinNote vào Chrome: bắt ý tưởng một chạm",
      "HƯỚNG DẪN CHROME", "ALT+SHIFT+P · CLIP LINK NHANH", "CHROME GUIDE", "SHDAY.APP/GUIDES/CHROME-EXTENSION-QUICK-CAPTURE-WORKFLOW",
      "Ghi lại link và đoạn trích ngay trên tab đang đọc", "HƯỚNG DẪN CHROME",
      "Chrome Extension Quick-Capture Scratchpad Guide – PinNote",
      "Learn how to pin the PinNote Manifest V3 Chrome Extension, trigger Alt+Shift+P quick capture, and move notes effortlessly between Chrome and iPhone.", "article"),
    P("/guides/lightweight-alternative-to-heavy-note-apps", "guides/lightweight-alternative-to-heavy-note-apps", "blog",
      "Vì sao sổ ghi 3 ô thắng ứng dụng ghi chú nặng",
      "HƯỚNG DẪN WORKFLOW", "BẮT Ý TƯỞNG 5 GIÂY · ÍT TAB HƠN", "WORKFLOW", "SHDAY.APP/GUIDES/LIGHTWEIGHT-ALTERNATIVE-TO-HEAVY-NOTE-APP",
      "Phương pháp 3 ô ghim: bắt nhanh, dọn sau", "HƯỚNG DẪN WORKFLOW",
      "Lightweight Alternative to Heavy Note Apps – PinNote Guide",
      "Discover why pairing a zero-latency 3-note Markdown scratchpad with your main knowledge base eliminates tab overload and boosts daily execution.", "article"),
    P("/pricing", "pricing", "commerce",
      "Bảng giá PinNote: miễn phí, Pro và trọn đời",
      "BẢNG GIÁ MINH BẠCH", "MIỄN PHÍ · PRO · TRỌN ĐỜI", "PRO & TRỌN ĐỜI", "SHDAY.APP/PRICING",
      "Miễn phí dùng đủ ghi chú offline, không cần đăng nhập", "MIỄN PHÍ · PRO · TRỌN ĐỜI",
      "PinNote Pricing – Free Forever, Pro & Lifetime Plans",
      "Compare PinNote Free, Pro ($4/mo yearly), Multi-Device Pack, and Lifetime ($99) plans with Focus Mode, AES-256 backups, Paid Sync API, and clean A4 PDF export."),
    P("/checkout", "checkout", "commerce",
      "Thanh toán an toàn cho PinNote Pro",
      "THANH TOÁN BẢO MẬT", "POLAR · VIETQR · XÁC NHẬN TỨC THÌ", "THANH TOÁN AN TOÀN", "SHDAY.APP/CHECKOUT",
      "Xác nhận tức thì, mở quyền Pro trên mọi thiết bị", "PRO & TRỌN ĐỜI",
      "PinNote Checkout – Thanh toán an toàn",
      "Thanh toán PinNote Pro và Lifetime an toàn qua Polar/VietQR, kích hoạt tức thì trên mọi thiết bị.",
      "website", False),
    P("/developers", "developers", "blog",
      "API đồng bộ cá nhân cho website của bạn",
      "DEVELOPER API", "REST · API KEY · WEBHOOK KÝ HMAC", "DEVELOPER API", "SHDAY.APP/DEVELOPERS",
      "Đẩy ghi chú Markdown lên blog, site cá nhân, thiết bị khác", "API ĐỒNG BỘ",
      "PinNote Paid Sync API – Personal Website & Device Sync Docs",
      "Sync PinNote Markdown notes to Astro, Next.js, static blogs, and personal devices via authenticated REST endpoints, scoped API keys, and HMAC-signed webhooks."),
    P("/changelog", "changelog", "guide",
      "Nhật ký thay đổi PinNote",
      "CHANGELOG SẢN PHẨM", "PHIÊN BẢN · SỬA LỖI · NÂNG CẤP", "CHANGELOG", "SHDAY.APP/CHANGELOG",
      "Theo dõi từng lần phát hành của PWA và Extension", "NHẬT KÝ THAY ĐỔI",
      "PinNote Changelog – Product Releases & Updates",
      "Track the latest PinNote PWA and Chrome Extension updates, including Markdown slash commands, iPhone Duo layout upgrades, and offline tools."),
    P("/branding-identity", "branding-identity", "guide",
      "Nhận diện thương hiệu PinNote phẳng 0px",
      "NHẬN DIỆN THƯƠNG HIỆU", "PHẲNG 0PX · BẢNG MÀU CHUẨN", "BRANDING", "SHDAY.APP/BRANDING-IDENTITY",
      "Kiến trúc hình ảnh và thông cáo chính thức của PinNote", "BRAND IDENTITY",
      "PinNote Brand Identity & Press Notices",
      "Explore PinNote flat 0px visual architecture, Google 4-color palette tokens, Vietnamese Telex-safe naming, and official notices."),
    P("/pet-club", "pet-club", "play",
      "Nuôi Labubu & Pikachu pixel miễn phí",
      "LABUBU & PIKACHU CLUB", "MỞ KHÓA THEO MỐC THỜI GIAN CHƠI", "PET CLUB", "SHDAY.APP/PET-CLUB",
      "Nuôi thú pixel, tích độ thân thiết, mở khóa miễn phí", "Không bốc thăm · không trả phí",
      "Nuôi Labubu & Pikachu pixel miễn phí – Labubu & Pikachu Club | PinNote",
      "Trại nuôi thú pixel Labubu & Pikachu miễn phí: chăm bé, tích độ thân thiết và mở khóa đủ 38 nhân vật theo mốc thời gian chơi Word Break công khai — không bốc thăm, không trả phí."),
    P("/word-break", "word-break", "play",
      "Word Break: nối chữ, ghi nhớ mỗi ngày",
      "TRÒ CHƠI NỐI CHỮ", "GIẢI TRÍ NHANH NGAY TRONG PINNOTE", "WORD BREAK", "SHDAY.APP/WORD-BREAK",
      "Một lượt giải trí ngắn giữa giờ làm việc", "MINI-GAME",
      "Word Break – PinNote",
      "Word Break trên PinNote: trò chơi nối chữ giải trí nhanh ngay trong không gian ghi chú của bạn.",
      "website", False),
    P("/user-guide", "user-guide", "guide",
      "Hướng dẫn sử dụng PinNote đầy đủ",
      "HƯỚNG DẪN NGƯỜI DÙNG", "ADMIN · PRO · MIỄN PHÍ · KHÁCH", "USER GUIDE", "SHDAY.APP/USER-GUIDE",
      "Chọn đúng bản hướng dẫn theo quyền của bạn", "ĐẦY ĐỦ 4 NHÓM NGƯỜI DÙNG",
      "PinNote Bilingual User Guide (Tiếng Việt & English)",
      "Official Vietnamese–English paired PinNote User Guides for Admin, Paid Plan Users, Free Logged-In Google SSO Users, and Guests with verified offline downloads.", "article"),
    P("/user-guide/admin", "user-guide/admin", "guide",
      "Hướng dẫn quản trị PinNote cho Admin",
      "HƯỚNG DẪN ADMIN", "VẬN HÀNH · NỘI DUNG · BLOG", "ADMIN GUIDE", "SHDAY.APP/USER-GUIDE/ADMIN",
      "Quản trị nội dung, đơn hàng và nhật ký triển khai", "HƯỚNG DẪN ADMIN",
      "PinNote Bilingual User Guide (Tiếng Việt & English)",
      "Official Vietnamese–English paired PinNote User Guides for Admin, Paid Plan Users, Free Logged-In Google SSO Users, and Guests with verified offline downloads.", "article"),
    P("/user-guide/paid", "user-guide/paid", "guide",
      "Hướng dẫn người dùng Pro & Lifetime",
      "HƯỚNG DẪN PRO", "FOCUS · SAO LƯU MÃ HÓA · XUẤT PDF", "PRO GUIDE", "SHDAY.APP/USER-GUIDE/PAID",
      "Khai thác trọn gói Pro trên mọi thiết bị", "HƯỚNG DẪN PRO",
      "PinNote Bilingual User Guide (Tiếng Việt & English)",
      "Official Vietnamese–English paired PinNote User Guides for Admin, Paid Plan Users, Free Logged-In Google SSO Users, and Guests with verified offline downloads.", "article"),
    P("/user-guide/free", "user-guide/free", "guide",
      "Hướng dẫn người dùng miễn phí đã đăng nhập",
      "HƯỚNG DẪN MIỄN PHÍ", "GHI CHÚ OFFLINE · ĐỒNG BỘ ĐA THIẾT BỊ", "FREE GUIDE", "SHDAY.APP/USER-GUIDE/FREE",
      "Đăng nhập Google để đồng bộ mà vẫn miễn phí", "HƯỚNG DẪN MIỄN PHÍ",
      "PinNote Bilingual User Guide (Tiếng Việt & English)",
      "Official Vietnamese–English paired PinNote User Guides for Admin, Paid Plan Users, Free Logged-In Google SSO Users, and Guests with verified offline downloads.", "article"),
    P("/user-guide/guest", "user-guide/guest", "guide",
      "Hướng dẫn khách truy cập không cần đăng nhập",
      "HƯỚNG DẪN KHÁCH", "DÙNG NGAY · KHÔNG CẦN TÀI KHOẢN", "GUEST GUIDE", "SHDAY.APP/USER-GUIDE/GUEST",
      "Mở là ghi được ngay, dữ liệu nằm trên máy của bạn", "HƯỚNG DẪN KHÁCH",
      "PinNote Bilingual User Guide (Tiếng Việt & English)",
      "Official Vietnamese–English paired PinNote User Guides for Admin, Paid Plan Users, Free Logged-In Google SSO Users, and Guests with verified offline downloads.", "article"),
]

BLOG_INDEX_PAGE = P("/blog", "blog", "blog",
    "Nhật ký kỹ thuật PinNote",
    "NHẬT KÝ KỸ THUẬT PINNOTE", "CHẨN ĐOÁN LỖI THẬT · BÀI HỌC VẬN HÀNH", "TECH BLOG", "SHDAY.APP/BLOG",
    "Câu chuyện phía sau code, mỗi tuần một bài", "NHẬT KÝ KỸ THUẬT PINNOTE",
    "Tech Blog · Nhật ký kỹ thuật PinNote — App Thích Hợp Với iPhone Duo",
    "Bài viết kỹ thuật song ngữ Việt–English của PinNote về app thích hợp với iPhone Duo, app ghi chú cho iPhone DUO và ứng dụng note cho DUO iPhone: chẩn đoán lỗi thật, quy trình split-screen 780px và bài học vận hành. · Bilingual Vietnamese–English technical writing from the PinNote team.",
    "article")

SLUG_OVERRIDES = {"techblog1.md": "google-sign-in-unauthorized-domain-production"}


def first_heading(text: str) -> str:
    for line in text.splitlines():
        if line.strip().startswith("# "):
            return line.strip()[2:].strip()
    return ""


def first_paragraph(text: str) -> str:
    body = []
    for line in text.splitlines():
        stripped = line.strip()
        if stripped.startswith("#") or stripped.startswith("!") or stripped.startswith("|"):
            if body:
                break
            continue
        if not stripped:
            if body:
                break
            continue
        body.append(stripped)
    return meta_description(" ".join(body))


def meta_description(text: str, limit: int = 160) -> str:
    """Plain-text meta description: strip inline Markdown (links, bold,
    italics, code) so crawler stubs never show raw `**`, then cut at a word
    boundary within `limit` chars instead of mid-word."""
    text = re.sub(r"!?\[([^\]]*)\]\([^)]*\)", r"\1", text)
    text = re.sub(r"(\*\*|__|\*|`)", "", text)
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) <= limit:
        return text
    cut = text[: limit - 1].rsplit(" ", 1)[0].rstrip(" ,;:—–-")
    return f"{cut}…"


def slug_for_file(path: Path) -> str:
    if path.name in SLUG_OVERRIDES:
        return SLUG_OVERRIDES[path.name]
    stem = path.stem
    return stem[5:] if stem.startswith("blog-") else stem


def discover_blog_posts() -> list[dict]:
    posts = []
    for md_path in sorted(CONTENT_DIR.glob("*.md")):
        if md_path.name.endswith(".en.md"):
            continue
        slug = slug_for_file(md_path)
        text = md_path.read_text(encoding="utf-8")
        accent = BLOG_ACCENTS[int(hashlib.md5(slug.encode("utf-8")).hexdigest(), 16) % len(BLOG_ACCENTS)]
        domain = f"SHDAY.APP/BLOG/{slug.upper()}"
        if len(domain) > 36:
            domain = "SHDAY.APP/BLOG/" + "-".join(slug.upper().split("-")[:3])
        posts.append(P(
            f"/blog/{slug}", slug, "blog",
            first_heading(text) or slug,
            "NHẬT KÝ KỸ THUẬT PINNOTE", "CHẨN ĐOÁN LỖI THẬT · BÀI HỌC VẬN HÀNH", "TECH BLOG",
            domain,
            "Nhật ký kỹ thuật PinNote", "TECH BLOG",
            f"{first_heading(text) or slug} | PinNote Tech Blog",
            first_paragraph(text),
            "article",
        ) | {"accentHex": accent})
    return posts


def all_pages() -> list[dict]:
    return STATIC_PAGES + [BLOG_INDEX_PAGE] + discover_blog_posts()


def file_for(page: dict) -> Path:
    return OG_DIR / f"{page['key'].replace('/', '-')}.png" if "/" in page["key"] and not page["key"].startswith("blog") else OG_DIR / f"{page['key']}.png"


def manifest_file(page: dict) -> str:
    return f"/og/{page['key'].replace('/', '-')}.png" if page["key"] not in ("home", "blog") and ("/" in page["key"]) else f"/og/{page['key']}.png"


def wrap_text(draw: ImageDraw.ImageDraw, text: str, fnt, max_width: int) -> list[str]:
    lines, current = [], ""
    for word in text.split():
        trial = f"{current} {word}".strip()
        if draw.textlength(trial, font=fnt) <= max_width or not current:
            current = trial
        else:
            lines.append(current)
            current = word
    if current:
        lines.append(current)
    return lines


def fit_title(draw: ImageDraw.ImageDraw, text: str, max_width: int):
    """Shrink 46->32px; prefer <=2 lines with no orphan single word on line 2."""
    fallback = None
    for size in range(46, 31, -2):
        fnt = font(size, "bold")
        lines = wrap_text(draw, text, fnt, max_width)
        fallback = (fnt, lines, size)
        if len(lines) > 2:
            continue
        if len(lines) == 2 and len(lines[1].split()) == 1 and size > 34:
            continue
        return fnt, lines, size
    return fallback


def draw_centered_text(draw, cx, cy, text, fnt, fill):
    bbox = draw.textbbox((0, 0), text, font=fnt)
    w, h = bbox[2] - bbox[0], bbox[3] - bbox[1]
    draw.text((cx - w / 2 - bbox[0], cy - h / 2 - bbox[1]), text, font=fnt, fill=fill)


def render(page: dict) -> Image.Image:
    theme = resolve_theme(page["theme"], page.get("accentHex"))
    img = Image.new("RGB", (W, H), theme["bg"])
    draw = ImageDraw.Draw(img)

    # --- Tier 1: light scene + technical grid + refined flat mockup -------
    for gx in range(0, W + 1, 24):
        draw.line([(gx, 0), (gx, BAND_Y0)], fill=theme["grid"], width=1)
    for gy in range(0, BAND_Y0 + 1, 24):
        draw.line([(0, gy), (W, gy)], fill=theme["grid"], width=1)
    draw.rectangle([0, 0, 210, 96], fill=_blend(theme["bg"], theme["accent_raw"], 0.07))
    draw.rectangle([W - 230, BAND_Y0 - 104, W, BAND_Y0], fill=_blend(theme["bg"], theme["accent_raw"], 0.06))

    win_x, win_y, win_w, win_h = 210, 26, 780, 252
    draw.rectangle([win_x, win_y, win_x + win_w, win_y + win_h], fill=WHITE, outline=INK, width=2)
    draw.rectangle([win_x, win_y, win_x + win_w, win_y + 30], fill=INK)
    draw.text((win_x + 16, win_y + 7), "shday.app", font=font(15, "mono"), fill=WHITE)
    for i in range(3):
        sx = win_x + win_w - 22 - i * 20
        draw.rectangle([sx, win_y + 10, sx + 10, win_y + 20], outline=WHITE, width=1)
    body_y = win_y + 30
    # sidebar
    draw.rectangle([win_x, body_y, win_x + 150, win_y + win_h], fill=theme["sidebar"])
    for i in range(4):
        ly = body_y + 22 + i * 34
        wline = 104 if i == 0 else 78
        draw.rectangle([win_x + 16, ly, win_x + 16 + wline, ly + 7], fill=theme["accent_raw"] if i == 0 else (176, 192, 214))
    # pane 1 (writing) — 7px text lines + accent heading highlight
    draw.rectangle([win_x + 172, body_y + 24, win_x + 172 + 150, body_y + 33], fill=theme["accent_raw"])
    for i, wline in enumerate([150, 176, 96, 140, 72]):
        ly = body_y + 52 + i * 26
        draw.rectangle([win_x + 172, ly, win_x + 172 + wline, ly + 7], fill=(60, 64, 67))
    draw.rectangle([win_x + 330, body_y + 162, win_x + 338, body_y + 178], fill=theme["accent_raw"])
    # divider + pane 2 (Markdown preview)
    mid = win_x + 465
    draw.line([(mid, body_y), (mid, win_y + win_h)], fill=(203, 213, 225), width=1)
    draw.rectangle([mid + 1, body_y, win_x + win_w, body_y + 28], fill=_blend(theme["accent_raw"], WHITE, 0.88))
    draw.rectangle([mid + 24, body_y + 40, mid + 24 + 130, body_y + 49], fill=theme["accent_raw"])
    for i, wline in enumerate([140, 110, 164, 88]):
        ly = body_y + 62 + i * 26
        draw.rectangle([mid + 24, ly, mid + 24 + wline, ly + 7], fill=(95, 99, 104))
    # context badge overlapping the window's top-right corner
    badge = page["badge"]
    f_badge = font(13, "bold")
    bw = int(draw.textlength(badge, font=f_badge)) + 24
    bx1, by1 = win_x + win_w - bw + 18, win_y - 14
    draw.rectangle([bx1, by1, bx1 + bw, by1 + 28], fill=theme["accent_text"])
    draw.text((bx1 + 12, by1 + 6), badge, font=f_badge, fill=WHITE)
    # redraw the 2px window outline last so pane fills never cover the border
    draw.rectangle([win_x, win_y, win_x + win_w, win_y + win_h], outline=INK, width=2)

    # --- Tier 2: deep-tone band + accent bar + brand block -----------------
    for x in range(W):
        draw.line([(x, BAND_Y0), (x, BAND_Y1)], fill=lerp_color(theme["band_dark"], theme["band_light"], x / W), width=1)
    draw.rectangle([0, BAND_Y0, W, BAND_Y0 + 4], fill=theme["accent_raw"])
    # PN block 60x60, centered by real textbbox (no vertical drift)
    draw.rectangle([48, BAND_Y0 + 18, 108, BAND_Y0 + 78], fill=WHITE)
    draw_centered_text(draw, 78, BAND_Y0 + 48, "PN", font(34, "bold"), INK)
    draw_centered_text(draw, 124 + draw.textlength("PinNote", font=font(36, "bold")) / 2, BAND_Y0 + 48, "PinNote", font(36, "bold"), WHITE)
    f_tag1, f_tag2 = font(20, "bold"), font(15, "medium")
    tag1 = page["tag1"]
    draw.text((W - 48 - draw.textlength(tag1, font=f_tag1), BAND_Y0 + 24), tag1, font=f_tag1, fill=WHITE)
    tag2 = page["tag2"]
    draw.text((W - 48 - draw.textlength(tag2, font=f_tag2), BAND_Y0 + 56), tag2, font=f_tag2, fill=theme["subline"])

    # --- Tier 3: white editorial footer ------------------------------------
    draw.rectangle([0, BAND_Y1, W, H], fill=WHITE)
    draw.line([(0, BAND_Y1), (W, BAND_Y1)], fill=(218, 220, 224), width=1)
    draw.text((56, BAND_Y1 + 18), page["domain"], font=font(17, "mono"), fill=theme["accent_text"])
    fnt, lines, size = fit_title(draw, page["titleVi"], W - 112)
    y = BAND_Y1 + 52
    line_h = int(size * 1.22)
    for line in lines[:2]:
        draw.text((56, y), line, font=fnt, fill=INK)
        y += line_h
    f_meta = font(17, "medium")
    meta_y = H - 28 - 20
    draw.text((56, meta_y), page["footerLeft"], font=f_meta, fill=META_GREY)
    fr = page["footerRight"]
    draw.text((W - 56 - draw.textlength(fr, font=f_meta), meta_y), fr, font=f_meta, fill=META_GREY)
    return img


def expected_outputs(pages: list[dict]) -> dict[str, Path]:
    return {page["key"]: file_for(page) for page in pages}


def contrast_fails(pages: list[dict]) -> list[str]:
    fails = []
    for page in pages:
        theme = resolve_theme(page["theme"], page.get("accentHex"))
        for name, ratio in theme_contrast_report(theme).items():
            if ratio < 7.0:
                fails.append(f"{page['key']}: {name} = {ratio}:1 (< 7.0)")
    return fails


def main() -> int:
    check_only = "--check" in sys.argv
    pages = all_pages()
    outputs = expected_outputs(pages)

    if check_only:
        problems = []
        missing = [k for k, p in outputs.items() if not p.exists()]
        problems += [f"missing {k} -> {outputs[k]}" for k in missing]
        for key, path in outputs.items():
            if not path.exists():
                continue
            with Image.open(path) as im:
                if im.size != (W, H):
                    problems.append(f"{key}: size {im.size} != 1200x630")
            size_kb = path.stat().st_size
            if size_kb >= 120 * 1024:
                problems.append(f"{key}: {size_kb} bytes >= 120KB")
        problems += contrast_fails(pages)
        print(f"Checked {len(pages)} OG pages (themes: {sorted(set(p['theme'] for p in pages))})")
        themes_seen = {}
        for page in pages:
            themes_seen[(page["theme"], page.get("accentHex"))] = theme_contrast_report(
                resolve_theme(page["theme"], page.get("accentHex")))
        for (tname, acc), rep in sorted(themes_seen.items(), key=lambda kv: str(kv[0])):
            print(f"  theme {tname} accent={acc or 'group'}: " + ", ".join(f"{k} {v}:1" for k, v in rep.items()))
        if problems:
            print("OG CHECK FAILED:")
            for p in problems:
                print(f"  - {p}")
            return 1
        print(f"All {len(outputs)} OG images present, 1200x630, <120KB, WCAG AAA >= 7.0:1 everywhere.")
        return 0

    OG_DIR.mkdir(parents=True, exist_ok=True)
    manifest: dict[str, str] = {}
    routes: list[dict] = []
    for page in pages:
        out = outputs[page["key"]]
        img = render(page)
        img.save(out, format="PNG", optimize=True)
        manifest[page["key"]] = manifest_file(page)
        routes.append({
            "path": page["path"],
            "key": page["key"],
            "image": f"{ORIGIN}{manifest_file(page)}?v={OG_VERSION}",
            "title": page["metaTitle"],
            "description": page["metaDescription"],
            "alt": page["titleVi"],
            "ogType": page["ogType"],
            "indexable": page["indexable"],
        })
        print(f"generated {out.relative_to(ROOT)} ({out.stat().st_size} bytes)")

    entries = ",\n".join(f'  "{k}": "{v}"' for k, v in sorted(manifest.items()))
    MANIFEST_PATH.write_text(
        "/** Generated by scripts/generate_og_images.py — do not edit by hand. */\n"
        f"export const OG_IMAGE_BY_SLUG: Record<string, string> = {{\n{entries},\n}};\n",
        encoding="utf-8",
    )
    ROUTES_JSON_PATH.write_text(json.dumps(routes, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {MANIFEST_PATH.relative_to(ROOT)} ({len(manifest)} entries), {ROUTES_JSON_PATH.relative_to(ROOT)} ({len(routes)} routes)")
    fails = contrast_fails(pages)
    if fails:
        print("CONTRAST FAILURES:")
        for f in fails:
            print(f"  - {f}")
        return 1
    print("WCAG AAA verified: every text/background pair >= 7.0:1 after ensure_contrast().")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
