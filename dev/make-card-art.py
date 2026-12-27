#!/usr/bin/env python3
"""Write data/card-art.json: the pictures of the hunter card (js/hunter-card.js) and of a hunter's link preview (the
API's share/HunterCard.java, which reads the same file from the site), and with --render the big weapon pictures.

    python3 dev/make-card-art.py            only the JSON (after new monster pages or dev/share-models.json)
    python3 dev/make-card-art.py --render   also assets/card/weapon/<class>.webp

places: the backgrounds a hunter can pick, the first is the default. weapons: the picture of each weapon class.
monsters: the game's monster id -> its picture. A path starting with /assets is on this site, models/ is the models site.

--render needs the models site's checkout (HV_MODELS, default /root/work/hv-models), hvmhfz_re's picture maker (HV_RE,
default /root/mhfz/hvmhfz_re: tools/models/render_thumbs.py) and node with Playwright (NODE_PATH). The pictures of the
models site itself are 256 px, too small for the card. To show another weapon change its id below: a plain, well known
look of its class, nothing funny.
"""
import json
import os
import pathlib
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
MODELS = json.loads((ROOT / "dev" / "share-models.json").read_text())
SIZE = 800   # the card draws it up to 720 px wide (480 at 1.5x)

PLACES = [   # key, name on the button, picture in assets/guide/places
    ("mezeporta", "Mezeporta", "square"),
    ("smithy", "Blacksmith", "blacksmith"),
    ("hall", "Guild Hall", "hall-3"),
    ("house", "My House", "my-house-2"),
    ("garden", "My Garden", "garden"),
    ("mezfes", "MezFes", "mezfes-wide"),
    ("road", "Hunting Road", "ground-hunting-road"),
    ("sky", "Sky Corridor", "ground-sky-corridor"),
]

WEAPONS = {  # the class as the API names it (js/hunters.js WEAPON_NAMES), as a file name: the weapon id shown
    "great-sword": 9719, "heavy-bowgun": 2680, "hammer": 13402, "lance": 12830, "sword-and-shield": 14343,
    "light-bowgun": 3186, "dual-blades": 16337, "long-sword": 13647, "hunting-horn": 15814, "gunlance": 13648,
    "bow": 3780, "tonfa": 17383, "switch-axe": 16332, "magnet-spike": 17395,
}


def monsters():
    out = {}
    for entry in json.loads((ROOT / "data" / "monsters" / "index.json").read_text()):
        key = next((k for k in MODELS["monsters"].get(entry["slug"], []) if k), None)
        icon = f"/assets/monsters/icons/{entry['icon']}" if entry.get("icon") else None
        path = f"models/thumb/monster/{key}.webp" if key else icon
        for mid in entry.get("ids") or []:
            if path:
                out.setdefault(mid, path)
    return {str(k): out[k] for k in sorted(out)}


def render():
    tool = pathlib.Path(os.environ.get("HV_RE", "/root/mhfz/hvmhfz_re")) / "tools" / "models"
    site = os.environ.get("HV_MODELS", "/root/work/hv-models")
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(tool))
    import render_thumbs as rt
    classes = rt.weapon_classes(json.loads((pathlib.Path(site) / "manifest" / "weapon.json").read_text()))
    jobs = []
    for slug, wid in WEAPONS.items():
        slot = "ranged" if slug in ("bow", "light-bowgun", "heavy-bowgun") else "melee"
        glb = f"weapon/{MODELS[slot][wid]}.glb"
        jobs.append(json.dumps({"glb": glb, "out": str(ROOT / "assets" / "card" / "weapon" / f"{slug}.webp"), "size": SIZE,
                                "quality": 0.85, "rule": rt.rule_of(rt.kind_of(glb, classes))}))
    subprocess.run(["node", rt.DRIVER, site, "1"], input="\n".join(jobs) + "\n", text=True, check=True,
                   env={**os.environ, "NODE_PATH": rt.NODE_PATH})


def main():
    if "--render" in sys.argv:
        render()
    art = {
        "places": [{"key": k, "name": n, "src": f"/assets/guide/places/{p}.webp"} for k, n, p in PLACES],
        "weapons": {slug: f"/assets/card/weapon/{slug}.webp" for slug in WEAPONS},
        "monsters": monsters(),
    }
    for path in [p["src"] for p in art["places"]] + list(art["weapons"].values()) + list(art["monsters"].values()):
        if path.startswith("/") and not (ROOT / path[1:]).exists():
            sys.exit(f"{path} does not exist")
    (ROOT / "data" / "card-art.json").write_text(json.dumps(art, indent=1) + "\n")
    print(f"card art: {len(art['places'])} places, {len(art['weapons'])} weapons, {len(art['monsters'])} monsters")


if __name__ == "__main__":
    main()
