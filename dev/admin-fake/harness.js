/* Shared harness for the admin page checks (dev/check-admin-areas.js, dev/check-admin-requests.js): serves the site
   (this worktree, or the site as it was at a git commit), fakes the API with the fixtures in this folder, records
   every request the page sends and clicks through the two-click confirmations.

   Fixtures: a list of [method, path, handler]. path is a string (the exact path, query left out) or a RegExp tested
   on the path without the query; handler is (req, match) => data (sent as JSON, 200) or { status, json } or a plain
   value. The first match wins. An unmatched GET gets 404; an unmatched write gets 200 {} (it is recorded either way).
   req = { method, path (with the query), pathname, query (URLSearchParams), body (parsed JSON, or the raw text) }. */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT = path.join(__dirname, "..", "..");
const API = "https://api.hvmhfz.eclipseforge.xyz";
/* The admin page before the redesign (Dec 2026): dev/check-admin-requests.js compares against it. */
const OLD_REF = process.env.OLD_REF || "0af5fa394";

const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json",
  ".png": "image/png", ".gif": "image/gif", ".webp": "image/webp", ".svg": "image/svg+xml", ".jpg": "image/jpeg",
  ".ico": "image/x-icon", ".woff2": "font/woff2" };

/** Serves the worktree (ref null) or the site at a git commit (ref "abc123"); resolves to the base URL. */
function serve(ref) {
  const cache = new Map();
  function read(rel) {
    if (!ref) return fs.promises.readFile(path.join(ROOT, rel));
    if (!cache.has(rel)) {
      let data = null;
      try { data = execFileSync("git", ["-C", ROOT, "show", ref + ":" + rel], { maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] }); } catch (e) { data = null; }
      cache.set(rel, data);
    }
    const hit = cache.get(rel);
    return hit ? Promise.resolve(hit) : Promise.reject(new Error("missing"));
  }
  const server = http.createServer((req, res) => {
    let rel = decodeURIComponent(req.url.split("?")[0]).replace(/^\/+/, "");
    if (rel === "" || rel.endsWith("/")) rel += "index.html";
    if (rel.split("/").includes("..")) { res.writeHead(400); res.end(); return; }
    read(rel).then((data) => {
      res.writeHead(200, { "Content-Type": TYPES[path.extname(rel)] || "application/octet-stream" });
      res.end(data);
    }, () => { res.writeHead(404); res.end(); });
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve({ server, base: "http://127.0.0.1:" + server.address().port })));
}

function jwt(sub) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
  return b64({ alg: "HS256" }) + "." + b64({ sub: sub || "boss", exp: 4102444800 }) + ".sig";
}

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, PATCH, OPTIONS" };

/** A fake API over a fixture list; calls holds every request (method, path with query, body). */
function fakeApi(fixtures) {
  const api = { calls: [], fixtures: fixtures.slice() };
  api.handle = async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") { await route.fulfill({ status: 204, headers: CORS }); return; }
    const url = new URL(request.url());
    const raw = request.postData();
    let body = raw;
    if (raw != null) { try { body = JSON.parse(raw); } catch (e) { body = raw; } }
    const req = { method: request.method(), path: url.pathname + url.search, pathname: url.pathname, query: url.searchParams, body: body === undefined ? null : body };
    api.calls.push({ method: req.method, path: req.path, body: req.body });
    let out;
    for (const [method, match, handler] of api.fixtures) {
      if (method !== req.method && method !== "*") continue;
      const m = typeof match === "string" ? (match === req.pathname ? [match] : null) : req.pathname.match(match);
      if (!m) continue;
      out = typeof handler === "function" ? handler(req, m) : handler;
      break;
    }
    if (out === undefined) out = req.method === "GET" ? { status: 404, json: { message: "not in the fake API" } } : { status: 200, json: {} };
    const wrapped = out && typeof out === "object" && !Array.isArray(out) && "status" in out && ("json" in out || out.status === 204) ? out : { status: 200, json: out };
    if (wrapped.status === 204) { await route.fulfill({ status: 204, headers: CORS }); return; }
    await route.fulfill({ status: wrapped.status, headers: Object.assign({ "Content-Type": "application/json" }, CORS), body: JSON.stringify(wrapped.json) });
  };
  /** The writes (not GET) since index from, as {method, path, body}. */
  api.writes = (from) => api.calls.slice(from || 0).filter((c) => c.method !== "GET");
  return api;
}

/** Opens base/admin.html#hash signed in, with the fake API; other hosts are blocked. Returns { page, errors }. */
async function openAdmin(browser, base, hash, opts) {
  const o = opts || {};
  const context = await browser.newContext({ viewport: o.viewport || { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  const token = jwt(o.user);
  await context.addInitScript((t) => {
    try { localStorage.setItem("hvmhfz.token", t); localStorage.setItem("hvmhfz.consent", JSON.stringify({ choice: "declined", at: new Date().toISOString() })); } catch (e) { /* ignore */ }
    window.confirm = function () { return true; };
    window.prompt = function (message, value) { return window.__promptAnswer !== undefined ? window.__promptAnswer : "fake note"; };
  }, token);
  const page = await context.newPage();
  if (o.time) await page.clock.setFixedTime(new Date(o.time));
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e && e.message || e)));
  page.on("console", (m) => { if (m.type() === "error" && o.consoleErrors) errors.push("console: " + m.text()); });
  await page.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith(API)) return o.api.handle(route);
    if (url.startsWith(base)) return route.continue();
    return route.abort();
  });
  await page.goto(base + "/admin.html" + (hash ? "#" + hash : ""), { waitUntil: "load" });
  await page.waitForTimeout(o.settle || 600);
  return { page, errors, context };
}

/** Clicks; when that sent no write and the button now asks for a second click ("Click again", armed), clicks again.
    The same call does a one-click action on the old page and a two-click one on the new. */
async function confirmClick(page, api, selector, opts) {
  const o = opts || {};
  const before = api.calls.length;
  const loc = typeof selector === "string" ? page.locator(selector).first() : selector;
  await loc.click(o.click);
  await page.waitForTimeout(o.wait || 300);
  if (api.writes(before).length) return;
  const armed = await loc.evaluate((b) => b.classList.contains("is-armed") || b.hasAttribute("data-armed") || /^click again/i.test(b.textContent.trim())).catch(() => false);
  if (armed) {
    await loc.click(o.click);
    await page.waitForTimeout(o.wait || 300);
  }
}

module.exports = { ROOT, API, OLD_REF, serve, jwt, fakeApi, openAdmin, confirmClick, CORS };
