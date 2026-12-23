"""The source keys of an item file (data/items/<id>.json) and the count the item index shows (5th value of a row in
data/items/index.json): one rule for dev/make-source-data.py, which writes the keys, and dev/make-item-data.py, which
keeps them, so the order the two run in does not matter."""

SOURCE_KEYS = ("where", "gather", "fish", "supply", "offered", "custom", "unlisted")  # dev/make-source-data.py says what each holds


def count_sources(d):
    """The index count of an item file: drop rows, quest needs, reward rows of quests players can start ("offered";
    rows of quests no list offers are left out), other sources and quest lists."""
    offered = set(d.get("offered") or [])   # the reward rows of custom quests are in "custom", all offered
    return (sum(len(d.get(k) or []) for k in ("drops", "quests", "where", "gather", "fish", "supply", "custom"))
            + sum(1 for r in d.get("rewards") or [] if r[0] in offered))
