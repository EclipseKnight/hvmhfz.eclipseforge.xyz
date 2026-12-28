#!/usr/bin/env python3
"""Takes corrected texts of the served quest files over into the site: names, clients, descriptions and main objectives.

Why: data/quests.json and data/quest-details.json hold their own copies of the quest texts, and nothing refreshes them.
When the served files are corrected (first used for hvmhfz_re part 554, 28 Dec 2026: 1,560 quests named the wrong
monster form), the site would go on showing the old words. Only a text that CHANGED in the served files is touched, so
the site's own, longer wording of all other quests stays.

Input: two snapshots of the served quest folder, before and after, made with
  python3 dev/make-quest-objectives.py extract FOLDER > before.jsonl      (and after.jsonl)
Run:   python3 dev/apply-quest-texts.py before.jsonl after.jsonl [--dry]  (prints every change)
Then:  dev/make-quest-objectives.py build + dev/fix-quest-objectives.py (sub-objectives), the name checks
       (dev/fix-quest-text-names.py, dev/fix-quest-monster-names.py), dev/make-quest-pieces.py and the search index.
"""
import json
import pathlib
import re
import sys

DATA = pathlib.Path(__file__).resolve().parent.parent / "data"
TITLE, OBJECTIVE, CLIENT, DESCRIPTION = 0, 1, 6, 7   # the strings of a quest file
# short forms the game needs in its 28-character objective line; the site has room for the whole word
WHOLE = ((r"\bVar\.", "Variant"), (r"\bSubsp\.", "Subspecies"))


def snapshot(path):
    """{quest id: [8 strings]}, from the first variant (d0 before d1 ...) as dev/make-quest-objectives.py does."""
    first = {}
    for line in open(path, encoding="utf-8"):
        name, records, *rest = json.loads(line)
        m = re.match(r"(\d+)([dn]\d)\.bin$", name)
        if m and records != "ERR":
            q = int(m.group(1))
            if q not in first or m.group(2) < first[q][0]:
                first[q] = (m.group(2), rest[0])
    return {q: strings for q, (_, strings) in first.items()}


def one_line(text):
    return " ".join(text.split())


def whole(text):
    for short, word in WHOLE:
        text = re.sub(short, word, text)
    return text


def new_text(kind, text):
    """The served text the way the site stores it."""
    if kind == TITLE:
        text = re.sub(r"^≪.*?≫\n?", "", text)   # the tag line is the site's category
    return one_line(text) if kind != OBJECTIVE else whole(one_line(text))


def main(before_path, after_path, dry):
    before, after = snapshot(before_path), snapshot(after_path)
    quests_file, details_file = DATA / "quests.json", DATA / "quest-details.json"
    quests = json.loads(quests_file.read_text(encoding="utf-8"))
    details = json.loads(details_file.read_text(encoding="utf-8"))
    count = 0

    def put(qid, where, row, field, text):
        nonlocal count
        if row.get(field) and text and row[field] != text:   # an empty field has its reason: leave it
            print("quest %s %s %s: %r -> %r" % (qid, where, field, row[field], text))
            row[field] = text
            count += 1

    for quest in next(iter(quests.values())):
        qid = quest["id"]
        if qid not in before or qid not in after:
            continue
        detail = details.get(str(qid), {})
        for kind in (TITLE, OBJECTIVE, CLIENT, DESCRIPTION):
            text = new_text(kind, after[qid][kind])
            if text == new_text(kind, before[qid][kind]):
                continue
            if kind == TITLE:
                put(qid, "quests", quest, "name", text)
            elif kind == OBJECTIVE:
                put(qid, "quests", quest, "objective", text)
                put(qid, "details", detail, "objectiveEn", text)
            elif kind == CLIENT:                          # quests.json "client" is the Japanese line
                put(qid, "details", detail, "client", text)
                put(qid, "details", detail, "clientEn", text)
            else:
                put(qid, "details", detail, "description", text)
                put(qid, "details", detail, "descriptionEn", after[qid][kind].strip())   # keeps the game's lines
    print("%d texts changed" % count)
    if not dry:
        for path, data in ((quests_file, quests), (details_file, details)):
            end = "\n" if path.read_text(encoding="utf-8").endswith("\n") else ""
            path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + end, encoding="utf-8")


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if a != "--dry"]
    if len(args) != 2:
        sys.exit(__doc__)
    main(args[0], args[1], "--dry" in sys.argv)
