#!/usr/bin/env python3
"""Local stand-in for POST /api/feedback and GET /api/feedback/{id}, to test report.html without the REST API.

    python3 dev/mock-feedback.py [status] [port]     # defaults: 201 8099
    python3 -m http.server 8000                      # in another terminal
    open http://localhost:8000/report.html?api=http://localhost:8099

status is the HTTP code every submission gets: 201 (success: {"reportId", "channel"} as the API answers with
Discord delivery), 400, 401 (sign-in refused), 403 or 429 (errors the player can fix), 413 (attachments too large),
502 (service down: Discord fallback). GET /api/feedback/{id} says "not posted yet" the first time it is asked about
a report and gives a made-up thread link after that, as when the Discord bot has posted it. Each report is printed,
with the name and size of each attached file (the files themselves are not kept). Run it from the repo root. Never
used by the live site.
"""
import re
import json
import sys
from email.parser import BytesParser
from email.policy import HTTP
from http.server import BaseHTTPRequestHandler, HTTPServer

STATUS = int(sys.argv[1]) if len(sys.argv) > 1 else 201
PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 8099


def read_report(content_type, raw):
    """The report JSON, plus (name, size) for each attached file of a multipart upload."""
    if not content_type.startswith("multipart/form-data"):
        return json.loads(raw or b"{}"), []
    message = BytesParser(policy=HTTP).parsebytes(b"Content-Type: " + content_type.encode() + b"\r\n\r\n" + raw)
    report, files = {}, []
    for part in message.iter_parts():
        name = part.get_param("name", header="content-disposition")
        content = part.get_payload(decode=True) or b""
        if name == "report":
            report = json.loads(content)
        elif name == "files":
            files.append((part.get_filename(), len(content)))
    return report, files


class Handler(BaseHTTPRequestHandler):
    report_id = 100
    asked = {}  # report id -> times GET asked about it
    types = {}  # report id -> "bug" or "feature"

    def cors(self):
        self.send_header("Access-Control-Allow-Origin", self.headers.get("Origin") or "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")

    def do_OPTIONS(self):
        self.send_response(204)
        self.cors()
        self.end_headers()

    def reply(self, status, reply):
        data = json.dumps(reply).encode()
        self.send_response(status)
        self.cors()
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        match = re.fullmatch(r"/api/feedback/(\d+)", self.path)
        if not match or int(match.group(1)) > Handler.report_id:
            self.reply(404, {"message": "No such report."})
            return
        report_id = int(match.group(1))
        Handler.asked[report_id] = Handler.asked.get(report_id, 0) + 1
        posted = Handler.asked[report_id] > 1
        thread = f"https://discord.com/channels/1567923258794442853/15800000000000{report_id:05d}"
        kind = Handler.types.get(report_id, "bug")
        self.reply(200, {"id": report_id, "type": kind, "channel": "feature-requests" if kind == "feature" else "bug-reports",
                         "posted": posted,
                         "threadUrl": thread if posted else None})

    def do_POST(self):
        if self.path != "/api/feedback":
            self.send_response(404)
            self.cors()
            self.end_headers()
            return
        raw = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        body, files = read_report(self.headers.get("Content-Type", ""), raw)
        print(json.dumps(body), flush=True)
        for name, size in files:
            print(f"  file: {name} ({size} bytes)", flush=True)
        reply = {}
        if STATUS == 201:
            Handler.report_id += 1
            Handler.types[Handler.report_id] = "feature" if body.get("type") == "feature" else "bug"
            channel = "feature-requests" if body.get("type") == "feature" else "bug-reports"
            reply = {"reportId": Handler.report_id, "channel": channel, "attachmentsFailed": 0}
        self.reply(STATUS, reply)


if __name__ == "__main__":
    print(f"mock /api/feedback (and /api/feedback/{{id}}) on http://localhost:{PORT}, replying {STATUS}", flush=True)
    HTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
