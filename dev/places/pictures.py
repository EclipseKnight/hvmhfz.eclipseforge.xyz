#!/usr/bin/env python3
"""Turns the drawn pictures of today's places into the site's WebP files.

    python3 dev/places/pictures.py FOLDER          everything the table names
    python3 dev/places/pictures.py FOLDER NAME...  only these: a picture's name, 200-28 (a person), map-square (a room)

FOLDER holds what hvmhfz_re tools/scenes/town_pictures.py writes (PNG): final/ (`draw data/place_pictures.tsv`, 1600 x 900),
rooms/por/ (`all AREA`, 480 x 600), rooms/plan-AREA.png with its .json, and big/plan-AREA.png (the same, larger) where there is one.
Written: assets/guide/places/<name>.webp and <name>-800.webp, people/<area>-<kind>.webp (320 x 400), map-<room>.webp and
map-<room>-700.webp (cut to the room's box in table.py; dark rooms made brighter)."""
import json
import pathlib
import sys

from PIL import Image, ImageEnhance

sys.dont_write_bytecode = True
HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from places import table  # noqa: E402

OUT = HERE.parent.parent / "assets" / "guide" / "places"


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
    return pics - {None}, faces - {None}


def main(folder, *names):
    folder, (pics, faces) = pathlib.Path(folder), wanted()
    want = lambda name: not names or name in names
    for name in sorted(pics):
        if want(name):
            im = Image.open(folder / "final" / (name + ".png")).convert("RGB")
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
    main(*sys.argv[1:])
