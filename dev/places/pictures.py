#!/usr/bin/env python3
"""Turns the drawn pictures of today's places into the site's WebP files.

    python3 dev/places/pictures.py FOLDER          everything the table names
    python3 dev/places/pictures.py FOLDER NAME...  only these: a picture's name, 200-28 (a person), map-square (a room)
    python3 dev/places/pictures.py chips           the small pictures beside the names in the guides, cut from the site's own files:
                                                   those of data/place-cards.json, so run dev/make-places.py first

FOLDER holds what hvmhfz_re tools/scenes/town_pictures.py writes (PNG): final/ (`draw data/place_pictures.tsv`, 1600 x 900),
rooms/por/ (`all AREA`, 480 x 600), rooms/plan-AREA.png with its .json, and big/plan-AREA.png (the same, larger) where there is one.
Written: assets/guide/places/<name>.webp and <name>-800.webp, people/<area>-<kind>.webp (320 x 400), map-<room>.webp and
map-<room>-700.webp, ground-<id>-400.webp (cut to the room's box in table.py; dark rooms made brighter)."""
import json
import pathlib
import sys

from PIL import Image, ImageEnhance, ImageStat

sys.dont_write_bytecode = True
HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from places import table  # noqa: E402

OUT = HERE.parent.parent / "assets" / "guide" / "places"

# where the face is, for the chips: middle across, middle down, side, all in per cent of the picture's width.
# A portrait is 320 x 400; a picture is 800 x 450 (without a line here: the middle, as high as the picture)
FACES = {
    "173-6f": (42, 35, 45), "173-71": (40, 35, 45), "200-26": (48, 31, 24), "200-28": (48, 32, 24), "200-40": (44, 43, 29), "200-42": (52, 30, 26),
    "200-4f": (52, 30, 26), "200-77": (42, 35, 46), "200-79": (48, 38, 25), "200-7a": (43, 44, 38), "200-7c": (50, 30, 24), "200-7d": (48, 29, 27),
    "200-7e": (50, 32, 24), "200-b3": (51, 31, 24), "200-c1": (46, 46, 38), "200-c2": (51, 29, 24), "200-c9": (42, 38, 48), "200-e0": (55, 30, 24),
    "200-eb": (49, 31, 26), "200-f3": (49, 31, 25), "200-f6": (44, 34, 38), "201-93": (40, 34, 43), "202-98": (43, 38, 43), "202-99": (41, 36, 43),
    "202-f4": (41, 36, 43), "204-fb": (39, 38, 48), "205-25": (43, 36, 43), "205-8a": (51, 28, 24), "205-8d": (48, 30, 26), "211-29": (50, 31, 24),
    "211-2a": (50, 27, 25), "211-2e": (50, 24, 24), "211-c8": (51, 29, 24), "211-da": (48, 29, 26), "211-e8": (50, 30, 25), "211-fa": (43, 36, 45), "257-27": (43, 36, 45),
    "257-55": (50, 23, 25), "257-aa": (50, 31, 27), "257-e1": (47, 34, 40), "257-f4": (48, 35, 43), "260-79": (49, 39, 25),
    "260-7a": (43, 45, 40), "260-b4": (54, 43, 28), "260-b6": (51, 27, 27),
    "260-b7": (42, 35, 45), "260-bb": (44, 43, 52), "260-bc": (49, 38, 27), "260-e5": (47, 43, 52), "262-c3": (49, 34, 42),
    "262-c4": (48, 28, 25), "263-cb": (50, 33, 38), "263-cd": (59, 40, 50), "264-96": (52, 26, 24), "265-94": (41, 37, 48), "265-95": (42, 36, 45),
    "265-a3": (40, 36, 43), "265-ea": (43, 37, 48), "283-ec": (50, 31, 27), "286-f0": (48, 30, 25), "286-f2": (51, 28, 24), "379-f8": (43, 35, 43),
    "445-24": (24, 38, 45), "445-fc": (44, 38, 50),
    "diva-hall": (50, 27, 13), "support": (71, 28.1, 56.2), "hiden-s": (52, 14, 13),
}


def save(im, path, quality):
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path, "WEBP", quality=quality, method=5)


def wanted():
    pics, faces = set(), {r[0] for r in table.RASTAS}
    for room in table.ROOMS:
        pics |= {room["hero"], *room.get("more", [])}
        for p in room["places"]:
            pics.add(p.pic)
            faces.add(p.who)
    return pics - {None} | {"ground-" + row[0] for row in table.OUTSIDE}, faces - {None}


def chips():
    """The small pictures: a face, or the middle of a place. 72 px, shown at about 24: sharp on a phone too."""
    from places import names as called
    (OUT / "chip").mkdir(exist_ok=True)
    rooms = {r["id"]: r["hero"] or next(p.pic for p in r["places"] if p.pic) for r in table.ROOMS}
    of = {**rooms, **{p.id: p.who or p.pic for r in table.ROOMS for p in r["places"]},
          **{"rasta-" + name.lower(): who for who, name, _weapon in table.RASTAS}, **called.CHIP}
    want = {of[id] for id in json.loads((OUT.parent.parent.parent / "data/place-cards.json").read_text())}
    for old in (OUT / "chip").glob("*.webp"):
        if old.stem not in want:
            old.unlink()
    for name in sorted(want):
        person = OUT / "people" / (name + ".webp")
        im = Image.open(person if person.exists() else OUT / (name + ".webp")).convert("RGB")
        x, y, side = (v * im.width / 100 for v in FACES.get(name, (50, 28.1, 56.2)))
        box = [max(0, x - side / 2), max(0, y - side / 2)]
        im = im.crop([round(v) for v in (*box, box[0] + side, box[1] + side)]).resize((72, 72), Image.LANCZOS)
        im = ImageEnhance.Brightness(im).enhance(min(1.6, max(1, 95 / max(1, ImageStat.Stat(im.convert("L")).mean[0]))))      # dark rooms
        save(im, OUT / "chip" / (name + ".webp"), 80)
    print("written to", OUT / "chip")


def main(folder, *names):
    folder, (pics, faces) = pathlib.Path(folder), wanted()
    want = lambda name: not names or name in names
    tiles = {"ground-" + id for id, _title, _area, at in table.OUTSIDE if at}
    for name in sorted(pics):
        if want(name):
            im = Image.open(folder / "final" / (name + ".png")).convert("RGB")
            if name in tiles:                             # a hunting ground that is only a tile
                save(im.resize((400, 225), Image.LANCZOS), OUT / (name + "-400.webp"), 74)
                continue
            save(im, OUT / (name + ".webp"), 78)
            save(im.resize((800, 450), Image.LANCZOS), OUT / (name + "-800.webp"), 76)
    for name in sorted(faces):
        if want(name):
            im = Image.open(folder / "rooms" / "por" / (name + ".png")).convert("RGB")
            save(im.resize((320, 400), Image.LANCZOS), OUT / "people" / (name + ".webp"), 78)
    for room in table.ROOMS:
        if not room["box"] or not want("map-" + room["id"]):
            continue
        plan = folder / "big" / ("plan-%d.png" % room["area"])
        plan = plan if plan.exists() else folder / "rooms" / plan.name
        im, at = Image.open(plan).convert("RGB"), json.loads(plan.with_suffix(".json").read_text())
        k, (x0, z0, x1, z1) = im.width / at["wide"], room["box"]
        box = [round(v) for v in ((x0 - at["x0"]) * k, (z0 - at["z0"]) * k, (x1 - at["x0"]) * k, (z1 - at["z0"]) * k)]
        ground = Image.new("RGB", (box[2] - box[0], box[3] - box[1]), im.getpixel((2, im.height - 3)))
        ground.paste(im, (-box[0], -box[1]))              # a box may reach over the drawing's edge
        im, light = ground, room["light"]
        if light != 1:
            im = im.point([min(255, round(255 * (v / 255) ** (1 / light))) for v in range(256)] * 3)
            im = ImageEnhance.Contrast(im).enhance(1.1)
        im = im.resize((1200, round(1200 * im.height / im.width)), Image.LANCZOS)
        save(im, OUT / ("map-%s.webp" % room["id"]), 78)
        save(im.resize((700, round(700 * im.height / im.width)), Image.LANCZOS), OUT / ("map-%s-700.webp" % room["id"]), 76)
    print("written to", OUT)


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    chips() if sys.argv[1:] == ["chips"] else main(*sys.argv[1:])
