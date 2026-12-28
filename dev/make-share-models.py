#!/usr/bin/env python3
"""Write dev/share-models.json: which picture of the models site (https://eclipseknight.github.io/hv-models/,
js/models.js) shows each monster page, weapon and armour piece, for the link preview cards (dev/make-share-pages.py,
dev/make-og.py). Run it after the models site got new models.

    python3 dev/make-share-models.py [folder of the models site's checkout; default: read the site itself]

monsters: slug -> [plain model's key, Zenith model's key] ("" when there is none); picture thumb/monster/<key>.webp.
melee, ranged: weapon id -> picture name (thumb/weapon/<name>.webp) or 0; the same rules as js/models.js.
head, chest, arms, waist, legs: armour id -> "m15" (thumb/armour/m/<slot>/15.webp, "f..." the female one) or 0:
no model, or one with nothing to see (BARE).
"""
import json
import pathlib
import re
import sys
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
BASE = "https://eclipseknight.github.io/hv-models/"
ARMOUR = ("head", "chest", "arms", "waist", "legs")
BARE = {"waist": ("m1048", "m1905")}     # empty pictures; model 0 of every slot is a hunter without armour there


def manifest(name):
    if len(sys.argv) > 1:
        return json.loads((pathlib.Path(sys.argv[1]) / "manifest" / name).read_text())
    with urllib.request.urlopen(BASE + "manifest/" + name, timeout=60) as r:
        return json.loads(r.read())


def main():
    monsters = {}
    for entry in sorted(manifest("monsters.json")["monsters"], key=lambda m: (-m["parts"], m["id"])):
        if entry.get("page"):
            keys = monsters.setdefault(entry["page"], ["", ""])
            at = 1 if entry["form"] else 0
            keys[at] = keys[at] or entry["key"]
    man, out = manifest("weapon.json"), {"monsters": dict(sorted(monsters.items()))}
    for slot in ("melee", "ranged"):
        names = []
        for model in man[slot]:
            if model is None:
                names.append(0)
                continue
            path = f"weapon/w{chr(101 + model // 1000)}{model % 1000:03d}.glb"
            names.append(man["alias"].get(path, path)[len("weapon/"):-len(".glb")])
        out[slot] = names
    for slot in ARMOUR:   # the male model, the female one when only female hunters can wear it (js/models.js modelOf)
        man, names = manifest(f"armour-{slot}.json"), []
        for male, female in zip(man["m"], man["f"]):
            g, model = ("m", male) if male is not None else ("f", female)
            path = f"armour/{g}/{slot}/{model}.glb"
            m = re.fullmatch(rf"armour/([mf])/{slot}/(\d+)\.glb", man["alias"].get(path, path))
            name = m.group(1) + m.group(2) if m and model else 0
            names.append(0 if name in BARE.get(slot, ()) or name in ("m0", "f0") else name)
        out[slot] = names
    (ROOT / "dev" / "share-models.json").write_text(json.dumps(out, separators=(",", ":")) + "\n")
    print(f"share models: {len(monsters)} monsters, {sum(1 for s in ('melee', 'ranged') for n in out[s] if n)} weapons, "
          f"{sum(1 for s in ARMOUR for n in out[s] if n)} armour pieces")


if __name__ == "__main__":
    main()
