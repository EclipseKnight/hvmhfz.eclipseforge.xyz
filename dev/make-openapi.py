#!/usr/bin/env python3
"""Builds /openapi.json (OpenAPI 3.1, the public read-only API) and the example blocks of /api.html.

Sources, both in dev/:
  openapi-source.json    the endpoint list: path, tag, summary, description, parameters (types, defaults,
                         limits), how to pick the example call (query, path_from);
  openapi-captures.json  what the live API answered to those calls: per endpoint the url, status, capture
                         time, the response schema (worked out from the whole answer) and the example
                         (long lists cut to the first 3 items).

Usage:
  python3 dev/make-openapi.py                      rebuild openapi.json and api.html from the two files
  python3 dev/make-openapi.py --refresh-examples   first call the live API again (plain GETs, one per endpoint,
                                                   a pause between) and rewrite openapi-captures.json
  python3 dev/make-openapi.py --refresh-examples --only /api/public/guilds   (repeatable) refresh these paths only
  python3 dev/make-openapi.py --check              change nothing; exit 1 when openapi.json or api.html differ
"""
import argparse
import datetime
import json
import pathlib
import re
import sys
import time
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
SOURCE = ROOT / "dev" / "openapi-source.json"
CAPTURES = ROOT / "dev" / "openapi-captures.json"
SPEC = ROOT / "openapi.json"
API_HTML = ROOT / "api.html"
SITE = "https://frontier.hunsterverse.net"
PAUSE = 1.5          # seconds between live calls
MAX_ITEMS = 3        # longest list kept in an example
START = "<!-- openapi-examples:start (written by dev/make-openapi.py; do not edit by hand) -->"
END = "<!-- openapi-examples:end -->"

DATE_TIME = re.compile(r"^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d:\d\d)$")


# ---- schema from an example

def infer(value):
    """A JSON Schema for one value. A null gives a marker, {"_null": true}: merge() turns it into 'nullable'."""
    if value is None:
        return {"_null": True}
    if isinstance(value, bool):
        return {"type": "boolean"}
    if isinstance(value, int):
        return {"type": "integer"}
    if isinstance(value, float):
        return {"type": "number"}
    if isinstance(value, str):
        return {"type": "string", "format": "date-time"} if DATE_TIME.match(value) else {"type": "string"}
    if isinstance(value, list):
        item = None
        for entry in value:
            item = infer(entry) if item is None else merge(item, infer(entry))
        return {"type": "array", "items": item if item is not None else {}}
    props = {key: infer(entry) for key, entry in value.items()}
    return {"type": "object", "properties": props, "required": list(value)}


def kinds_of(schema):
    kinds = schema.get("type")
    return kinds if isinstance(kinds, list) else [kinds]


def with_null(schema):
    """The schema, also allowing null. {} (any value) already does."""
    if not schema or "type" not in schema:
        return schema
    kinds = kinds_of(schema)
    return dict(schema, type=kinds if "null" in kinds else kinds + ["null"])


def merge(a, b):
    """The schema both a and b fit (two samples of the same place). {} means any value and absorbs the other."""
    if a.get("_null") and b.get("_null"):
        return a
    if a.get("_null"):
        return with_null(b)
    if b.get("_null"):
        return with_null(a)
    if not a or not b:
        return {}
    la, lb = kinds_of(a), kinds_of(b)
    nullable = "null" in la or "null" in lb
    plain = [k for k in dict.fromkeys(la + lb) if k != "null"]
    if plain == ["object"]:
        props = dict(a["properties"])
        for key, sub in b["properties"].items():
            props[key] = merge(props[key], sub) if key in props else sub
        out = {"type": ["object", "null"] if nullable else "object", "properties": props,
               "required": [k for k in a["required"] if k in b["required"]]}
        return out
    if plain == ["array"]:
        return {"type": ["array", "null"] if nullable else "array", "items": merge(a["items"], b["items"])}
    if len(plain) > 1 and ({"array", "object"} & set(plain)):
        return {}                      # a mixed list (a tuple such as ["head", 14084, 7, [..]]): any value
    if set(plain) == {"integer", "number"}:
        plain = ["number"]
    out = {"type": plain[0] if len(plain) == 1 and not nullable else plain + (["null"] if nullable else [])}
    if a.get("format") and a.get("format") == b.get("format"):
        out["format"] = a["format"]
    return out


def clean(schema):
    """Drops the markers merge() uses and gives every object an empty 'required' only when it has fields."""
    if isinstance(schema, dict):
        if schema.get("_null"):
            return {}
        out = {}
        for key, val in schema.items():
            if key == "required" and not val:
                continue
            out[key] = clean(val)
        return out
    return schema


def cut(value):
    """Example: every list cut to its first MAX_ITEMS items."""
    if isinstance(value, list):
        return [cut(v) for v in value[:MAX_ITEMS]]
    if isinstance(value, dict):
        return {k: cut(v) for k, v in value.items()}
    return value


# ---- live capture

def dig(value, pick):
    for part in pick.split("."):
        value = value[int(part)] if isinstance(value, list) else value[part]
    return value


def fetch(base, path, query):
    url = base + path + ("?" + "&".join("%s=%s" % (k, urllib.request.quote(str(v), safe="")) for k, v in query.items())
                         if query else "")
    request = urllib.request.Request(url, headers={"User-Agent": "hvmhfz-openapi-examples/1", "Accept": "application/json, text/plain"})
    try:
        with urllib.request.urlopen(request, timeout=40) as response:
            return url, response.status, response.read()
    except urllib.error.HTTPError as error:
        return url, error.code, error.read()


def refresh(source, only):
    captures = json.loads(CAPTURES.read_text()) if CAPTURES.exists() else {}
    by_path = {ep["path"]: ep for ep in source["endpoints"]}
    full = {}                                    # whole answers of this run, for the path_from picks
    stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%MZ")

    def capture(path):
        """One GET for this endpoint (its path_from sources first, once each); the answer is kept in full."""
        if path in full:
            return
        ep = by_path[path]
        concrete = path
        for name, ref in ep.get("path_from", {}).items():
            capture(ref["from"])
            concrete = concrete.replace("{%s}" % name, str(dig(full[ref["from"]], ref["pick"])))
        url, status, body = fetch(source["server"], concrete, ep.get("query", {}))
        print(status, url, len(body), flush=True)
        time.sleep(PAUSE)
        entry = {"url": url[len(source["server"]):], "status": status, "capturedAt": stamp}
        if status == 204 or not body:
            entry["example"] = None
            full[path] = None
        elif ep.get("text") and status == 200:
            entry["example"] = body.decode("utf-8").strip()
            full[path] = entry["example"]
        elif status == 200:
            answer = json.loads(body)
            full[path] = answer
            entry["schema"] = clean(infer(answer))
            entry["example"] = cut(answer)
        else:
            raise SystemExit("%s answered %s: not captured (nothing written)" % (url, status))
        captures[path] = entry

    for ep in source["endpoints"]:
        if not only or ep["path"] in only:
            capture(ep["path"])
    CAPTURES.write_text(json.dumps(captures, indent=1, ensure_ascii=False) + "\n")


# ---- the spec

def param(spec, common):
    if isinstance(spec, str):
        spec = common[spec]
    elif "ref" in spec:
        spec = dict(common[spec["ref"]], **{k: v for k, v in spec.items() if k != "ref"})
    schema = {"type": spec["type"]}
    for key in ("format", "default", "enum", "minimum", "maximum", "items", "maxItems"):
        if key in spec:
            schema[key] = spec[key]
    where = spec.get("in", "query")
    out = {"name": spec["name"], "in": where, "required": where == "path", "description": spec["description"], "schema": schema}
    if "example" in spec:
        out["example"] = spec["example"]
    return out


MESSAGE = {"$ref": "#/components/schemas/Message"}
ERRORS = {
    400: ("Bad input (a value out of range or not one of the allowed ones).", True),
    404: ("Nothing with that id.", True),
}


def build_spec(source, captures):
    paths = {}
    for ep in source["endpoints"]:
        cap = captures.get(ep["path"])
        if cap is None:
            raise SystemExit("no capture for %s: run with --refresh-examples" % ep["path"])
        ok = {"description": "OK"}
        if ep.get("text"):
            ok["content"] = {"text/plain": {"schema": {"type": "string"}, "example": cap["example"]}}
        elif cap.get("example") is None:
            ok = {"description": "No content (nothing to show yet)."}
            if not ep.get("no_content_ok"):
                raise SystemExit("%s: the live answer had no example" % ep["path"])
        else:
            schema = json.loads(json.dumps(cap["schema"]))
            schema.get("properties", {}).update(ep.get("schema_extra", {}))     # not captured yet: not in "required"
            media = {"schema": schema}
            extra = ep.get("examples_extra")
            if extra:
                examples = {"default": {"summary": "Live answer", "value": cap["example"]}}
                for name, how in extra.items():
                    value = dict(cap["example"], **how["merge"])
                    examples[name] = {"summary": how.get("summary", name), "value": value}
                media["examples"] = examples
            else:
                media["example"] = cap["example"]
            ok["content"] = {"application/json": media}
        responses = {"200": ok}
        if ep.get("no_content_ok"):
            responses["204"] = {"description": "No content: nothing to show yet."}
        for code in ep.get("errors", []):
            responses[str(code)] = {"description": ERRORS[code][0],
                                    "content": {"application/json": {"schema": MESSAGE}}}
        responses["429"] = {"$ref": "#/components/responses/RateLimited"}
        sample = "GET " + cap["url"]
        description = ep["description"] + "\n\nExample captured with `%s` on %s." % (sample, cap["capturedAt"][:10])
        op = {
            "tags": [ep["tag"]],
            "summary": ep["summary"],
            "description": description,
            "operationId": operation_id(ep["path"]),
            "parameters": [param(p, source["common_params"]) for p in ep["params"]],
            "responses": responses,
        }
        if not op["parameters"]:
            del op["parameters"]
        paths[ep["path"]] = {"get": op}
    return {
        "openapi": "3.1.0",
        "info": {
            "title": source["info"]["title"],
            "version": source["info"]["version"],
            "description": source["info"]["description"],
        },
        "servers": [{"url": source["server"], "description": "Live server"}],
        "tags": source["tags"],
        "externalDocs": {"description": "The API page on the website", "url": source["docs_url"]},
        "paths": paths,
        "components": {
            "schemas": {"Message": {"type": "object", "properties": {"message": {"type": "string"}}, "required": ["message"]}},
            "responses": {"RateLimited": {"description": "Too many requests from this client: wait and try again.",
                                           "content": {"application/json": {"schema": MESSAGE}}}},
        },
    }


def operation_id(path):
    words = re.sub(r"[{}]", "", path.replace("/api/public/", "").replace("/actuator/", "actuator/"))
    parts = [w for w in re.split(r"[/\-_]+", words) if w]
    return "get" + "".join(w[:1].upper() + w[1:] for w in parts)


# ---- api.html

def esc(text):
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;").replace("'", "&#x27;")


def md_inline(text):
    """The few markdown bits the descriptions use: `code` and **bold**."""
    text = esc(text)
    text = re.sub(r"`([^`]+)`", r"<code>\1</code>", text)
    return re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", text)


def pretty(value):
    if isinstance(value, str):
        return value
    return json.dumps(value, indent=2, ensure_ascii=False)


def render_examples(spec):
    out = [START, '<h3 id="examples">Example responses</h3>',
           '<p>One real answer for each public endpoint, from the live API, cut to the first 2 or 3 items of long lists. '
           'The numbers move all the time. The same examples are in <a href="/openapi.json">/openapi.json</a>, '
           'and <a href="/api-explorer.html">the API explorer</a> runs the calls for you.</p>']
    tags = [t["name"] for t in spec["tags"]]
    for tag in tags:
        items = [(p, o["get"]) for p, o in spec["paths"].items() if tag in o["get"]["tags"]]
        if not items:
            continue
        out.append("<h4>%s</h4>" % esc(tag))
        for path, op in items:
            out.append('<details class="fold api-example" id="ex-%s">' % esc(re.sub(r"[^a-z0-9]+", "-", path.lower()).strip("-")))
            out.append('<summary><h3><code>GET %s</code></h3> <span class="fold-hint">%s · Example response</span></summary>'
                       % (esc(path), esc(op["summary"])))
            out.append("<p>%s</p>" % md_inline(op["description"].split("\n\n")[0]))
            params = op.get("parameters", [])
            if params:
                rows = []
                for p in params:
                    sch = p["schema"]
                    typ = sch["type"] + (" (%s)" % sch["format"] if "format" in sch else "")
                    notes = []
                    if sch.get("default", "") != "":
                        notes.append("default %s" % json.dumps(sch["default"]))
                    if "enum" in sch:
                        notes.append("one of " + ", ".join(x if x != "" else "empty" for x in sch["enum"]))
                    if "minimum" in sch and "maximum" in sch:
                        notes.append("%s to %s" % (sch["minimum"], sch["maximum"]))
                    elif "minimum" in sch:
                        notes.append("at least %s" % sch["minimum"])
                    elif "maximum" in sch:
                        notes.append("at most %s" % sch["maximum"])
                    rows.append("<tr><td><code>%s</code>%s</td><td>%s</td><td>%s</td></tr>" % (
                        esc(p["name"]), " (in the path)" if p["in"] == "path" else "", esc(typ),
                        md_inline(p["description"] + ((" " + "; ".join(notes) + ".") if notes else ""))))
                out.append('<div class="table-wrap"><table class="data-table"><thead><tr><th>Parameter</th><th>Type</th><th>Meaning</th></tr></thead><tbody>%s</tbody></table></div>' % "".join(rows))
            content = op["responses"]["200"].get("content", {})
            for mime, media in content.items():
                if "examples" in media:
                    for name, ex in media["examples"].items():
                        out.append("<p><strong>%s</strong></p>" % esc(ex["summary"]))
                        out.append("<pre><code>%s</code></pre>" % esc(pretty(ex["value"])))
                elif "example" in media:
                    out.append("<pre><code>%s</code></pre>" % esc(pretty(media["example"])))
            if not content:
                out.append("<p>The answer has no body.</p>")
            out.append("</details>")
    out.append(END)
    return "\n".join(out)


def build_html(html, spec):
    block = render_examples(spec)
    if START in html:
        return re.sub(re.escape(START) + r".*?" + re.escape(END), lambda m: block, html, flags=re.S)
    anchor = '<section id="errors">'
    if anchor not in html:
        raise SystemExit("api.html: no <section id=\"errors\"> to put the examples before")
    return html.replace("</section>\n" + anchor, block + "\n</section>\n" + anchor, 1)


def build_all():
    source = json.loads(SOURCE.read_text())
    captures = json.loads(CAPTURES.read_text())
    spec = build_spec(source, captures)
    return spec, json.dumps(spec, indent=2, ensure_ascii=False) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--refresh-examples", action="store_true")
    parser.add_argument("--only", action="append", default=[])
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    if args.refresh_examples:
        refresh(json.loads(SOURCE.read_text()), set(args.only))
    spec, text = build_all()
    html = API_HTML.read_text()
    new_html = build_html(html, spec)
    if args.check:
        stale = [name for name, cur, new in (("openapi.json", SPEC.read_text() if SPEC.exists() else "", text),
                                               ("api.html", html, new_html)) if cur != new]
        if stale:
            print("out of date (run python3 dev/make-openapi.py):", ", ".join(stale))
            return 1
        print("openapi.json and api.html are up to date")
        return 0
    SPEC.write_text(text)
    API_HTML.write_text(new_html)
    print("wrote openapi.json (%d paths) and the example blocks of api.html" % len(spec["paths"]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
