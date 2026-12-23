"""How the site's item names (data/item-ids.json) follow the client's: the rules shared by dev/make-builder-data.py
(--dat writes the names), dev/make-armor-data.py, dev/make-skill-data.py and dev/check-item-names.py.

The client's name is taken when it differs in words. The site's name stays when
  - only the punctuation differs ("SnS Hiden? White" and our "SnS Hiden· White", "Large Chunks【Red】" and "[Red]");
  - the client's name is still Japanese, or a placeholder ("(dummy)", "－－－");
  - the client's name has a "?" for a letter the patch could not write in cp932 ("?cole D Tkt" for "École D Tkt");
  - the item is in dev/item-names-keep.tsv, the names we keep on purpose, each with its reason.
"""
import pathlib
import re
import struct
import unicodedata

KEEP = pathlib.Path(__file__).resolve().parent / "item-names-keep.tsv"
# kana and kanji; not "・", "ー", "【】" or full-width letters, which the client's English names use too
JAPANESE = re.compile("[\u3041-\u3096\u30a1-\u30fa\u3005\u3400-\u9fff\uff66-\uff9d]")


def is_japanese(name):
    return bool(JAPANESE.search(name))


def same_words(a, b):
    """True when two names differ only in punctuation, spaces, case or character width."""
    def words(name):
        return "".join(c for c in unicodedata.normalize("NFKC", name).casefold() if c.isalnum())
    return words(a) == words(b)


def site_name(names, item, name, keep):
    """The name a page shows for an item that comes with its own name from hvmhfz_re: the site's, when it differs in
    words (that file may be older than data/item-ids.json). The items of dev/item-names-keep.tsv are left as they come."""
    ours = names.get(item)
    return ours if ours and item not in keep and not same_words(ours, name) else name


def client_names(dat):
    """{item id: name} of a decoded mhfdat.bin: a pointer at 0x100 to a table of one pointer per item id to its
    cp932 name. Read up to the first pointer outside the file (the table's end)."""
    table = struct.unpack_from("<I", dat, 0x100)[0]
    names, item = {}, 1
    while table + 4 * item + 4 <= len(dat):
        at = struct.unpack_from("<I", dat, table + 4 * item)[0]
        if not 0 < at < len(dat):
            break
        names[item] = dat[at:dat.index(b"\0", at)].decode("cp932", "replace").replace("\n", " ")
        item += 1
    return names


def load_keep(path=KEEP):
    """{item id: (our name, the client's name it was kept against, why)}"""
    keep = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        if line and not line.startswith("#"):
            item, ours, client, why = line.split("\t")
            keep[int(item)] = (ours, client, why)
    return keep


def choose(item, client, current, keep):
    """(the name the site shows, why it is not the client's or None)."""
    if client == current:
        return current, None
    if item in keep:
        return current, "kept on purpose (dev/item-names-keep.tsv)"
    if is_japanese(client):
        return current, "Japanese"
    if not client.strip() or "dummy" in client.lower() or not client.strip("-－ "):
        return current, "placeholder"
    if same_words(client, current):
        return current, "only the punctuation differs"
    if "·" in current:
        client = client.replace("?", "·")  # the patch cannot write "·" either: "SAF Hiden? Red" is "SAF Hiden· Red"
    if "?" in client and "?" not in current:
        return current, "unwritable character"
    return client, None
