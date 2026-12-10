"""The site's names for skills the client's English shortens badly (dev/skill-name-fixes.json): applied to
hvmhfz_re's skills_db.json by dev/make-skill-data.py and to its armor_rules.json by dev/make-armor-data.py, so the
Skills pages, share pages and the Set builder say the same. Both files keep trees as [{"id", "name", ...}] and skills
as {"<id>": {"name", ...}}."""
import json
import pathlib

FIXES = pathlib.Path(__file__).resolve().parent / "skill-name-fixes.json"


def apply(doc, fixes=None):
    fixes = fixes or json.loads(FIXES.read_text(encoding="utf-8"))
    for t in doc["trees"]:
        t["name"] = fixes["trees"].get(str(t["id"]), t["name"])
    for k, s in doc["skills"].items():
        s["name"] = fixes["skills"].get(str(k), s["name"])
    return doc
