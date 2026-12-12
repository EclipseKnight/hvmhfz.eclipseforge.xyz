#!/usr/bin/env python3
"""Checks /openapi.json (the public API as OpenAPI 3.1) and the example blocks of /api.html.

  1. openapi.json is valid OpenAPI 3.1 by structure (no extra pip packages): version, info, servers, paths,
     one GET per path, every parameter (name, in, schema; path parameters match the path template and are
     required), every response (description; $ref targets exist), unique operationIds, declared tags, and
     every 200 answer has an example that fits its schema.
  2. It is up to date: rebuilding it from dev/openapi-source.json and dev/openapi-captures.json gives the
     same openapi.json and the same example blocks in api.html (python3 dev/make-openapi.py rewrites them).
  3. Every path of the spec has an example block in api.html.
  4. When /root/mhfz/hvmhfz_rest_api exists: every public GET mapping of its source (/api/public/** and
     /actuator/health) is in the spec, and every spec path is a GET mapping there. Skipped with a note when
     the repo is absent. (Not public reads and so not listed: POST /api/public/telemetry, the /share/ link
     pages, /api/internal/**.)

Usage: python3 dev/check-openapi.py        prints "openapi OK ..." and exits 0, or the problems and exits 1
"""
import importlib.util
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
API_SRC = pathlib.Path("/root/mhfz/hvmhfz_rest_api/src/main/java")
TYPES = {"string", "integer", "number", "boolean", "array", "object", "null"}
IN = {"query", "path", "header", "cookie"}


def load_generator():
    spec = importlib.util.spec_from_file_location("make_openapi", ROOT / "dev" / "make-openapi.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def resolve(doc, ref):
    if not ref.startswith("#/"):
        return None
    node = doc
    for part in ref[2:].split("/"):
        if not isinstance(node, dict) or part not in node:
            return None
        node = node[part]
    return node


def fits(value, schema, where, problems):
    """A small JSON Schema check: type, enum, properties/required, items. Anything it does not know passes."""
    if not isinstance(schema, dict) or not schema:
        return
    kinds = schema.get("type")
    if kinds is not None:
        kinds = kinds if isinstance(kinds, list) else [kinds]
        ok = False
        for kind in kinds:
            if (kind == "null" and value is None) or (kind == "string" and isinstance(value, str)) \
                    or (kind == "boolean" and isinstance(value, bool)) \
                    or (kind == "integer" and isinstance(value, int) and not isinstance(value, bool)) \
                    or (kind == "number" and isinstance(value, (int, float)) and not isinstance(value, bool)) \
                    or (kind == "array" and isinstance(value, list)) or (kind == "object" and isinstance(value, dict)):
                ok = True
        if not ok:
            problems.append("%s: %s does not fit type %s" % (where, json.dumps(value)[:60], kinds))
            return
    if "enum" in schema and value not in schema["enum"]:
        problems.append("%s: %r not in enum" % (where, value))
    if isinstance(value, dict):
        for name in schema.get("required", []):
            if name not in value:
                problems.append("%s: required %s missing" % (where, name))
        for name, sub in schema.get("properties", {}).items():
            if name in value:
                fits(value[name], sub, where + "." + name, problems)
    if isinstance(value, list) and "items" in schema:
        for i, entry in enumerate(value):
            fits(entry, schema["items"], "%s[%d]" % (where, i), problems)


def check_structure(doc, problems):
    if not str(doc.get("openapi", "")).startswith("3.1."):
        problems.append("openapi must be 3.1.x, is %r" % doc.get("openapi"))
    info = doc.get("info", {})
    for key in ("title", "version"):
        if not isinstance(info.get(key), str) or not info[key]:
            problems.append("info.%s missing" % key)
    servers = doc.get("servers")
    if not servers or not all(isinstance(s.get("url"), str) and s["url"].startswith("https://") for s in servers):
        problems.append("servers: at least one https url")
    paths = doc.get("paths")
    if not isinstance(paths, dict) or not paths:
        problems.append("paths missing")
        return
    tags = {t["name"] for t in doc.get("tags", [])}
    seen_ids = set()
    for path, item in paths.items():
        if not path.startswith("/"):
            problems.append("%s: a path starts with /" % path)
        if set(item) != {"get"}:
            problems.append("%s: only GET is documented, found %s" % (path, sorted(item)))
            continue
        op = item["get"]
        where = "GET " + path
        for key in ("summary", "description", "operationId", "tags", "responses"):
            if not op.get(key):
                problems.append("%s: %s missing" % (where, key))
        if op.get("operationId") in seen_ids:
            problems.append("%s: operationId %s used twice" % (where, op.get("operationId")))
        seen_ids.add(op.get("operationId"))
        for tag in op.get("tags", []):
            if tag not in tags:
                problems.append("%s: tag %s is not declared" % (where, tag))
        template = set(re.findall(r"\{([^}]+)\}", path))
        declared = set()
        for prm in op.get("parameters", []):
            if prm.get("in") not in IN or not prm.get("name") or not isinstance(prm.get("schema"), dict):
                problems.append("%s: a parameter needs name, in and schema: %s" % (where, prm.get("name")))
                continue
            if not prm.get("description"):
                problems.append("%s: parameter %s has no description" % (where, prm["name"]))
            if prm["in"] == "path":
                declared.add(prm["name"])
                if prm.get("required") is not True:
                    problems.append("%s: path parameter %s must be required" % (where, prm["name"]))
            types = prm["schema"].get("type")
            for kind in (types if isinstance(types, list) else [types]):
                if kind not in TYPES:
                    problems.append("%s: parameter %s has type %r" % (where, prm["name"], kind))
            if "default" in prm["schema"]:
                fits(prm["schema"]["default"], prm["schema"], where + " default of " + prm["name"], problems)
        if declared != template:
            problems.append("%s: path parameters %s do not match the path %s" % (where, sorted(declared), sorted(template)))
        responses = op.get("responses", {})
        if "200" not in responses:
            problems.append("%s: no 200 response" % where)
        for code, resp in responses.items():
            if "$ref" in resp:
                if resolve(doc, resp["$ref"]) is None:
                    problems.append("%s: response %s: $ref %s not found" % (where, code, resp["$ref"]))
                continue
            if not resp.get("description"):
                problems.append("%s: response %s has no description" % (where, code))
            for mime, media in resp.get("content", {}).items():
                schema = media.get("schema", {})
                if "$ref" in schema and resolve(doc, schema["$ref"]) is None:
                    problems.append("%s: response %s: $ref %s not found" % (where, code, schema["$ref"]))
                if code == "200":
                    if "example" not in media and "examples" not in media:
                        problems.append("%s: the 200 answer has no example" % where)
                    values = [media["example"]] if "example" in media else [e["value"] for e in media.get("examples", {}).values()]
                    for value in values:
                        fits(value, schema, where + " example", problems)
            if code == "200" and not resp.get("content") and not op.get("responses", {}).get("204"):
                problems.append("%s: the 200 answer has no content" % where)
    return paths


def source_routes():
    """Public GET mappings of the API source: class-level @RequestMapping plus the method's @GetMapping."""
    found = set()
    for file in sorted(API_SRC.rglob("*.java")):
        text = file.read_text(errors="replace")
        base = re.search(r'@RequestMapping\(\s*(?:value\s*=\s*)?"([^"]*)"', text)
        base = base.group(1) if base else ""
        for m in re.finditer(r"@GetMapping(?:\(([^)]*)\))?", text):
            part = re.search(r'"([^"]*)"', m.group(1) or "")
            route = base + (part.group(1) if part else "")
            if route.startswith("/api/public") or route == "/actuator/health":
                found.add(route)
    # the actuator's health probe has no mapping of its own: the security rules name it as public
    security = next(API_SRC.rglob("SecurityConfiguration.java"), None)
    if security is not None and '"/actuator/health"' in security.read_text(errors="replace"):
        found.add("/actuator/health")
    return found


def main():
    problems = []
    spec_file = ROOT / "openapi.json"
    if not spec_file.exists():
        print("openapi.json is missing: run python3 dev/make-openapi.py")
        return 1
    doc = json.loads(spec_file.read_text())
    paths = check_structure(doc, problems) or {}

    generator = load_generator()
    spec, text = generator.build_all()
    html = (ROOT / "api.html").read_text()
    if spec_file.read_text() != text:
        problems.append("openapi.json is not what dev/openapi-source.json and dev/openapi-captures.json give: run python3 dev/make-openapi.py")
    if generator.build_html(html, spec) != html:
        problems.append("the example blocks of api.html are out of date: run python3 dev/make-openapi.py")
    for path in paths:
        if 'id="ex-%s"' % re.sub(r"[^a-z0-9]+", "-", path.lower()).strip("-") not in html:
            problems.append("api.html has no example block for %s" % path)

    note = ""
    if API_SRC.exists():
        routes = source_routes()
        for route in sorted(routes - set(paths)):
            problems.append("public GET %s is in the API source but not in openapi.json" % route)
        for route in sorted(set(paths) - routes):
            problems.append("%s is in openapi.json but is not a public GET mapping in the API source" % route)
        note = ", all %d public GET mappings of the API source match" % len(routes)
    else:
        note = ", API source not found at %s: route check skipped" % API_SRC

    if problems:
        print("\n".join(problems))
        print("%d problem(s)" % len(problems))
        return 1
    print("openapi OK: %d paths, examples fit their schemas, api.html in sync%s" % (len(paths), note))
    return 0


if __name__ == "__main__":
    sys.exit(main())
