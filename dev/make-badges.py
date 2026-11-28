#!/usr/bin/env python3
"""Makes the badge art (design hvmhfz_re docs/bounties.md 7.1): the site's own monster and item icons set on
four tier frames (Bronze, Silver, Gold, Frontier), drawn here.

Input:  dev/badges/badges.tsv   one row per badge: code, list (v1/v2), name, tiers, icon, label, notes
        dev/badges/hand-made.txt file names (without .png) of hand-made art: never written here
Output: assets/badges/<name>.png (64 px) and <name>@2x.png (128 px), where <name> is
          - <code>            for a badge with one tier (every v1 badge),
          - <code>-t<tier>    for a stepped badge, one per tier it can reach (v2: it shows its highest step's tier);
        a badge with no art (or no file for its tier) shows the CSS tier frame with its initials (js/badges.js);
        js/badges.js        the ART table between the "make-badges:art" markers (which codes have art, which tiers);
        dev/badges/sheet.png a contact sheet of every file, labelled (--sheet only).

An artist's PNG replaces any badge: save it under the same name in both sizes and list the name in
dev/badges/hand-made.txt. A new badge is a row in the TSV and a run of this script (then bump ?v= on
js/badges.js in the four pages that load it).

Same input, same bytes: no randomness, no dates, files written only when their bytes change. Needs Python 3,
Pillow and the DejaVu fonts (Ubuntu: fonts-dejavu-core).

Usage: python3 dev/make-badges.py [--sheet] [--out DIR]   (--out writes the PNGs there, not to assets/badges)
"""
import argparse
import io
import json
import math
import pathlib
import re
import sys

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont, ImageOps

ROOT = pathlib.Path(__file__).resolve().parent.parent
LIST = ROOT / "dev" / "badges" / "badges.tsv"
HAND_MADE = ROOT / "dev" / "badges" / "hand-made.txt"
OUT = ROOT / "assets" / "badges"
JS = ROOT / "js" / "badges.js"
SHEET = ROOT / "dev" / "badges" / "sheet.png"
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSansCondensed-Bold.ttf"
FONT_TEXT = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"

SIZES = {"": 64, "@2x": 128}
BIG = 512  # frames are drawn at this size, then scaled down
TIER_NAMES = {1: "Bronze", 2: "Silver", 3: "Gold", 4: "Frontier"}
# metal: dark, mid, light (the rim's gradient); field: the inner disc, edge and centre; ink: the ribbon's text.
TIERS = {
    1: {"metal": ((86, 46, 20), (170, 104, 56), (240, 190, 136)), "field": ((30, 20, 14), (74, 46, 28)), "ink": (255, 236, 214)},
    2: {"metal": ((80, 90, 100), (168, 178, 190), (246, 250, 253)), "field": ((22, 28, 36), (56, 68, 82)), "ink": (255, 255, 255)},
    3: {"metal": ((118, 80, 10), (220, 166, 44), (255, 236, 150)), "field": ((34, 24, 6), (84, 62, 16)), "ink": (255, 246, 210)},
    4: {"metal": ((118, 80, 10), (220, 166, 44), (255, 236, 150)), "field": ((24, 14, 58), (70, 46, 150)), "ink": (244, 238, 255)},
}
TEAL = ((20, 110, 104), (64, 214, 196), (190, 255, 246))
RED = ((110, 10, 24), (214, 36, 56), (255, 170, 176))
OUTLINE = (18, 12, 8, 235)


# ---------- the list ----------

def read_list(path=LIST):
    """The badges, in file order: dicts with code, list, name, tiers (sorted ints), icon, label, notes."""
    badges, seen = [], set()
    lines = [l for l in path.read_text(encoding="utf-8").splitlines() if l.strip() and not l.startswith("#")]
    head = lines[0].split("\t")
    for n, line in enumerate(lines[1:], 2):
        row = dict(zip(head, line.split("\t")))
        code, tiers = row.get("code", ""), row.get("tiers", "")
        if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", code) or re.search(r"-t[1-4]$", code):
            raise SystemExit(f"{path.name}: bad code {code!r} (row {n})")
        if code in seen:
            raise SystemExit(f"{path.name}: {code} twice")
        if not re.fullmatch(r"1?2?3?4?", tiers) or not tiers:
            raise SystemExit(f"{path.name}: {code}: tiers {tiers!r} is not digits 1-4 in order")
        seen.add(code)
        badges.append({"code": code, "list": row.get("list", ""), "name": row.get("name", ""),
                       "tiers": [int(t) for t in tiers], "icon": row.get("icon", ""),
                       "label": row.get("label", ""), "notes": row.get("notes", "")})
    return badges


def files(badge):
    """(file name without .png, tier) for each file the badge needs."""
    if len(badge["tiers"]) == 1:
        return [(badge["code"], badge["tiers"][0])]
    return [(f"{badge['code']}-t{t}", t) for t in badge["tiers"]]


def expected(badges):
    """Every file name (without .png) assets/badges should hold."""
    names = []
    for b in badges:
        names += [n for n, _ in files(b)]
    return names


def hand_made(path=HAND_MADE):
    if not path.is_file():
        return set()
    return {l.split("#")[0].strip() for l in path.read_text(encoding="utf-8").splitlines() if l.split("#")[0].strip()}


# ---------- drawing ----------

def metal(size, colours, angle=-35):
    """A square of brushed metal: light at the top left to dark at the bottom right."""
    g = Image.linear_gradient("L").rotate(angle, resample=Image.BICUBIC, expand=True)
    w = g.width // 2
    g = g.crop((w - 64, w - 64, w + 64, w + 64)).resize((size, size), Image.BICUBIC)
    g = ImageOps.invert(g)
    return ImageOps.colorize(g, black=colours[0], mid=colours[1], white=colours[2]).convert("RGBA")


def disc(size, r, cx=None, cy=None):
    m = Image.new("L", (size, size), 0)
    cx = size / 2 if cx is None else cx
    cy = size / 2 if cy is None else cy
    ImageDraw.Draw(m).ellipse((cx - r, cy - r, cx + r, cy + r), fill=255)
    return m


def ring(size, r_out, r_in):
    return ImageChops.subtract(disc(size, r_out), disc(size, r_in))


def scallops(size, r, bumps, bump_r):
    """A circle with round bumps all round its edge (the Gold and Frontier medals)."""
    m = disc(size, r)
    d = ImageDraw.Draw(m)
    c = size / 2
    for i in range(bumps):
        a = 2 * math.pi * i / bumps - math.pi / 2
        x, y = c + r * math.cos(a), c + r * math.sin(a)
        d.ellipse((x - bump_r, y - bump_r, x + bump_r, y + bump_r), fill=255)
    return m


def star(size, r_out, r_in, points):
    m = Image.new("L", (size, size), 0)
    c = size / 2
    pts = []
    for i in range(points * 2):
        a = math.pi * i / points - math.pi / 2
        r = r_out if i % 2 == 0 else r_in
        pts.append((c + r * math.cos(a), c + r * math.sin(a)))
    ImageDraw.Draw(m).polygon(pts, fill=255)
    return m


def paint(base, mask, fill):
    """Lays fill (a colour or an RGBA image) on base through mask."""
    layer = Image.new("RGBA", base.size, fill) if isinstance(fill, tuple) else fill
    clear = Image.new("RGBA", base.size, (0, 0, 0, 0))
    base.alpha_composite(Image.composite(layer, clear, mask))


def gem(base, cx, cy, r, colours):
    s = base.size[0]
    paint(base, disc(s, r + 7, cx, cy), OUTLINE)
    paint(base, disc(s, r, cx, cy), metal(s, colours, angle=-60))
    paint(base, disc(s, r * 0.32, cx - r * 0.35, cy - r * 0.38), colours[2] + (230,))


FIELD_R = 0.348  # the inner disc's radius, as a share of the badge's width


def frame(tier):
    """The frame at BIG px: the rim in its tier's metal and the dark field the icon sits on."""
    s, t = BIG, TIERS[tier]
    c = s / 2
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    if tier == 4:
        burst = star(s, 254, 206, 16)
        paint(img, burst.filter(ImageFilter.MaxFilter(9)), OUTLINE)
        paint(img, burst, metal(s, TEAL))
        rim = scallops(s, 214, 20, 18)
    elif tier == 3:
        rim = scallops(s, 226, 20, 22)
    else:
        rim = disc(s, 244)
    paint(img, rim.filter(ImageFilter.MaxFilter(9)), OUTLINE)
    paint(img, rim, metal(s, t["metal"]))
    if tier == 2:  # Silver: a groove inside the rim
        paint(img, ring(s, 222, 214), t["metal"][0] + (255,))
    if tier == 4:  # Frontier: a teal band inside the gold
        paint(img, ring(s, 206, 196), metal(s, TEAL, angle=145))
    field_r = FIELD_R * s
    paint(img, disc(s, field_r + 12), t["metal"][0] + (255,))
    field = Image.radial_gradient("L").resize((s, s), Image.BICUBIC)
    field = ImageOps.colorize(field.point(lambda v: min(255, int(v * 1.25))), black=t["field"][1], white=t["field"][0]).convert("RGBA")
    field = ImageChops.offset(field, 0, -int(s * 0.08))
    paint(img, disc(s, field_r), field)
    paint(img, ring(s, field_r, field_r - 6), (0, 0, 0, 90))  # a shade at the field's edge
    if tier == 4:
        gem(img, c, c - 222, 30, RED)
        gem(img, c - 222, c, 22, TEAL)
        gem(img, c + 222, c, 22, TEAL)
    return img


def load_icon(path, size):
    """The icon at size px: the 1x item file for 32 px where there is one (sharper than scaling the 2x)."""
    p = ROOT / path
    if size <= 32 and "/icons/2x/" in path and (ROOT / path.replace("/icons/2x/", "/icons/1x/")).is_file():
        p = ROOT / path.replace("/icons/2x/", "/icons/1x/")
    if not p.is_file():
        raise SystemExit(f"icon {path} does not exist")
    icon = Image.open(p).convert("RGBA")
    if icon.size != (size, size):  # fit the box, keeping the shape
        scale = size / max(icon.size)
        icon = icon.resize((max(1, round(icon.width * scale)), max(1, round(icon.height * scale))), Image.LANCZOS)
    return icon


def badge_image(tier, size, icon_path=None, label="", frames=None):
    img = frames[tier].resize((size, size), Image.LANCZOS)
    if icon_path:
        box = size // 2
        icon = load_icon(icon_path, box)
        lift = round(size * 0.05) if label else 0
        x, y = (size - icon.width) // 2, (size - icon.height) // 2 - lift
        layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        layer.alpha_composite(icon, (x, y))
        mask = disc(size, FIELD_R * size + 0.5)
        layer.putalpha(ImageChops.multiply(layer.getchannel("A"), mask))
        img.alpha_composite(layer)
    if label:
        ribbon(img, label, tier)
    return img


def ribbon(img, text, tier):
    size = img.size[0]
    font = ImageFont.truetype(FONT, round(size * 0.16))
    d = ImageDraw.Draw(img)
    w = d.textlength(text, font=font)
    h = round(size * 0.2)
    pad = round(size * 0.06)
    width = min(size - 2, w + 2 * pad)
    x0, y0 = (size - width) / 2, round(size * 0.71)
    line = max(1, size // 64)
    d.rounded_rectangle((x0, y0, x0 + width, y0 + h), radius=h / 2, fill=(20, 14, 10, 240),
                        outline=TIERS[tier]["metal"][2] + (255,), width=line)
    d.text((size / 2, y0 + h / 2 + line / 2), text, font=font, fill=TIERS[tier]["ink"] + (255,), anchor="mm")


def png_bytes(img):
    """A palette PNG (256 colours, alpha kept): a quarter of the size, no visible change at these sizes."""
    buf = io.BytesIO()
    img.quantize(256, method=Image.Quantize.FASTOCTREE).save(buf, "PNG", optimize=True)
    return buf.getvalue()


def write(path, data):
    """Writes only when the bytes change. True when it wrote."""
    if path.is_file() and path.read_bytes() == data:
        return False
    path.write_bytes(data)
    return True


# ---------- js/badges.js ----------

JS_BEGIN = "  /* make-badges:art"
JS_END = "  /* /make-badges:art */"


def art_table(badges):
    """The ART table for js/badges.js: code -> the tiers it has art for, as a string of digits."""
    pairs = [json.dumps(b["code"]) + ":" + json.dumps("".join(map(str, b["tiers"]))) for b in badges]
    lines, line = [], "  var ART = {"
    for i, p in enumerate(pairs):
        piece = p + ("," if i < len(pairs) - 1 else "")
        if len(line) + len(piece) + 1 > 118:
            lines.append(line.rstrip())
            line = "    "
        line += piece + " "
    lines.append(line.rstrip() + "};")
    return (JS_BEGIN + " (written by dev/make-badges.py from dev/badges/badges.tsv; do not edit by hand) */\n"
            + "\n".join(lines) + "\n" + JS_END)


def js_with_table(text, badges):
    start, end = text.find(JS_BEGIN), text.find(JS_END)
    if start < 0 or end < 0:
        raise SystemExit("js/badges.js: no make-badges:art markers")
    return text[:start] + art_table(badges) + text[end + len(JS_END):]


# ---------- the contact sheet ----------

def sheet(badges, folder, frames):
    font = ImageFont.truetype(FONT_TEXT, 13)
    bold = ImageFont.truetype(FONT, 20)
    cell_w, cell_h, cols, pad = 230, 180, 7, 16
    groups = [("The four tier frames (drawn by the script)", [(None, TIER_NAMES[t] + " frame", t) for t in TIERS])]
    for lst, title in (("v1", "v1: the API's badges.tsv (built, switched off)"),
                       ("v2", "v2: docs/bounty-milestones.md (proposed codes; a stepped badge has one file per tier)")):
        cells = []
        for b in badges:
            if b["list"] == lst:
                cells += [(n, b["code"] + ("" if n == b["code"] else f" (t{t})"), t) for n, t in files(b)]
        groups.append((title, cells))
    height = pad
    for _, cells in groups:
        height += 36 + math.ceil(len(cells) / cols) * cell_h
    sheet_img = Image.new("RGB", (cols * cell_w + 2 * pad, height + pad), (244, 236, 220))
    d = ImageDraw.Draw(sheet_img)
    y = pad
    for title, cells in groups:
        d.text((pad, y + 6), title, font=bold, fill=(43, 33, 24))
        y += 36
        for i, (name, caption, tier) in enumerate(cells):
            x0 = pad + (i % cols) * cell_w
            y0 = y + (i // cols) * cell_h
            d.rectangle((x0 + 2, y0 + 2, x0 + cell_w - 4, y0 + cell_h - 4), fill=(250, 245, 236), outline=(214, 200, 176))
            if name is None:
                big, small = (badge_image(tier, SIZES[k], frames=frames) for k in ("@2x", ""))
            else:
                big = Image.open(folder / f"{name}@2x.png").convert("RGBA")
                small = Image.open(folder / f"{name}.png").convert("RGBA")
            sheet_img.paste(big, (x0 + 10, y0 + 8), big)
            sheet_img.paste(small, (x0 + 148, y0 + 8), small)
            d.rectangle((x0 + 144, y0 + 76, x0 + 216, y0 + 136), fill=(27, 22, 18))
            sheet_img.paste(small, (x0 + 148, y0 + 74), small)
            d.text((x0 + 10, y0 + 140), caption, font=font, fill=(43, 33, 24))
            d.text((x0 + 10, y0 + 155), TIER_NAMES[tier], font=font, fill=(110, 92, 70))
        y += math.ceil(len(cells) / cols) * cell_h
    return sheet_img


# ---------- main ----------

def build(out, badges, keep, frames):
    """Writes every file not in keep to out. Returns (written, unchanged, kept) counts."""
    counts = [0, 0, 0]
    jobs = []
    for b in badges:
        jobs += [(n, t, b["icon"], b["label"]) for n, t in files(b)]
    for name, tier, icon, label in jobs:
        if name in keep:
            counts[2] += 1
            continue
        for suffix, size in SIZES.items():
            wrote = write(out / f"{name}{suffix}.png", png_bytes(badge_image(tier, size, icon, label, frames)))
            counts[0 if wrote else 1] += 1
    return counts


def main(argv):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--sheet", action="store_true", help="also write dev/badges/sheet.png")
    ap.add_argument("--out", type=pathlib.Path, help="write the PNGs here instead of assets/badges (js/badges.js is left alone)")
    args = ap.parse_args(argv)
    badges = read_list()
    keep = hand_made()
    unknown = keep - set(expected(badges))
    if unknown:
        raise SystemExit("dev/badges/hand-made.txt names files no badge has: " + ", ".join(sorted(unknown)))
    out = args.out or OUT
    out.mkdir(parents=True, exist_ok=True)
    frames = {t: frame(t) for t in TIERS}
    written, same, kept = build(out, badges, keep if not args.out else set(), frames)
    print(f"badges: {len(badges)} badges, {len(expected(badges))} pictures; files written {written}, unchanged {same}, hand-made kept {kept}")
    if not args.out:
        text = JS.read_text(encoding="utf-8")
        if write(JS, js_with_table(text, badges).encode("utf-8")):
            print("js/badges.js: ART table updated (bump ?v= on js/badges.js in the pages that load it)")
        missing = [n for n in keep if not (out / f"{n}.png").is_file() or not (out / f"{n}@2x.png").is_file()]
        if missing:
            print("hand-made art missing (add both sizes): " + ", ".join(sorted(missing)))
            return 1
    if args.sheet:
        write(SHEET, png_bytes(sheet(badges, out, frames)))
        print(f"sheet: {SHEET.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
