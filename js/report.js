/* Bug report and feature request forms. Each form posts JSON to POST /api/feedback on the
   REST API, which checks Turnstile and rate limits and stores the report; the Discord bot then posts it
   as a thread in #bug-reports or #feature-requests on our Discord server (the same desk threads as the
   bot's own forms), and the page shows the thread link once it is there (GET /api/feedback/{id}).
   With attachments the same JSON goes as the "report" part of a multipart upload, next to the
   files. When the API can't be reached, the player gets their report as text to post on Discord.
   Only signed-in accounts can report: a signed-out visitor sees a short explanation and a Sign in
   button (back to this page, js/signin-next.js) instead of the forms. The report carries the sign-in
   token; the public thread is signed with the account's latest character and its linked Discord, never
   the login name. Nobody types their own
   name, so nobody can sign as someone else. If the API answers 401 (the sign-in ran out), what was typed
   is kept in sessionStorage and put back after signing in again. */
(function () {
  "use strict";

  var API = "https://api.hvmhfz.eclipseforge.xyz";
  // Invite to the Hunsterverse Frontier server (the new one; never the old server's #mhfrontier).
  var DISCORD = "https://discord.gg/NQrvRdRwU8";
  // The desk channel each form's reports go to on that server.
  var CHANNELS = { bug: "#bug-reports", feature: "#feature-requests" };
  // After sending, ask for the thread link after these pauses (ms; about 3 minutes in all). The bot looks for
  // new reports every minute.
  var POLL_DELAYS = [3000, 5000, 10000, 10000, 10000, 15000, 15000, 15000, 20000, 20000, 20000, 20000, 20000];
  var THREAD_URL = /^https:\/\/discord\.com\/channels\/\d{17,20}\/\d{17,20}$/;
  var TIMEOUT_MS = 15000;
  // Uploading and storing up to 6 MB takes longer than a plain report.
  var UPLOAD_TIMEOUT_MS = 60000;
  // Same limits as the API (README, "Feedback endpoint"). The API also checks the content.
  var MAX_FILES = 3;
  var MAX_FILE_BYTES = 2 * 1024 * 1024;
  var FILE_TYPES = /\.(png|jpe?g|gif|txt|log)$/i;
  var LABELS = {
    title: "Title", platform: "Platform", description: "Details", steps: "Steps to reproduce",
    expected: "Expected", reason: "Why it helps"
  };

  // For local testing only: on localhost, ?api=http://localhost:8099 points the forms at a mock
  // (dev/mock-feedback.py). Never honoured on the real site, so a link can't redirect reports.
  function apiBase() {
    var local = ["localhost", "127.0.0.1"].indexOf(window.location.hostname) >= 0;
    var override = new URLSearchParams(window.location.search).get("api");
    return local && override ? override.replace(/\/+$/, "") : API;
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  /* The sign-in token from the home page, while it is still valid (the account page uses the same
     key), and the account name in it. Shown to the player only; the API reads the token itself. */
  var TOKEN_KEY = "hvmhfz.token";
  function signIn() {
    try {
      var value = localStorage.getItem(TOKEN_KEY) || "";
      var claims = JSON.parse(atob(value.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
      if (!claims.exp || claims.exp * 1000 < Date.now() + 30000) return null;
      return { token: value, username: claims.sub || "" };
    } catch (error) {
      return null;
    }
  }

  /* "Signed in as X. The thread is signed with your character's name and your linked Discord, never your login name." */
  function showSigner(session) {
    var notes = document.querySelectorAll("[data-signer]");
    function fill(build) {
      Array.prototype.forEach.call(notes, function (note) {
        while (note.firstChild) note.removeChild(note.firstChild);
        build(note);
      });
    }
    function signed(discordText) {
      fill(function (note) {
        note.appendChild(document.createTextNode("Signed in as "));
        note.appendChild(el("b", null, session.username));
        note.appendChild(document.createTextNode(". The thread on Discord is signed with your latest character's name" + discordText));
      });
    }
    signed(", never your login name.");
    fetch(apiBase() + "/api/account", { headers: { Authorization: "Bearer " + session.token }, cache: "no-store" })
      .then(function (response) { return response.ok ? response.json() : null; })
      .then(function (account) {
        if (!account) return;
        if (account.discordLinked) {
          signed(" and your linked Discord, never your login name.");
        } else {
          fill(function (note) {
            note.appendChild(document.createTextNode("Signed in as "));
            note.appendChild(el("b", null, session.username));
            note.appendChild(document.createTextNode(". The thread on Discord is signed with your latest character's name, never your login name. Your Discord isn't linked yet; "));
            var link = el("a", null, "link it");
            link.href = "/account.html#overview"; // the Discord link command is on the Overview tab
            note.appendChild(link);
            note.appendChild(document.createTextNode(" so you can follow the thread."));
          });
        }
      })
      .catch(function () { /* the account line above stays */ });
  }

  /* The sign-in address that comes back to this page (and its #bug or #feature). */
  function signinHref() {
    var here = window.location.pathname + window.location.search + window.location.hash;
    return window.HvNext ? window.HvNext.signinUrl(here) : "/#login-form";
  }

  /* What was typed, kept in sessionStorage per form while the sign-in is redone (this tab only). */
  var DRAFT_KEY = "hvmhfz.report-draft";
  var DRAFT_FIELDS = ["title", "platform", "description", "steps", "expected", "reason"];

  function drafts() {
    try {
      var all = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || "{}");
      return all && typeof all === "object" ? all : {};
    } catch (error) {
      return {};
    }
  }

  function saveDraft(type, body) {
    try {
      var all = drafts();
      all[type] = {};
      DRAFT_FIELDS.forEach(function (name) { if (body[name]) all[type][name] = body[name]; });
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(all));
    } catch (error) { /* storage blocked: the form on this page still has the text */ }
  }

  function clearDraft(type) {
    try {
      var all = drafts();
      delete all[type];
      if (Object.keys(all).length) sessionStorage.setItem(DRAFT_KEY, JSON.stringify(all));
      else sessionStorage.removeItem(DRAFT_KEY);
    } catch (error) { /* nothing to clear */ }
  }

  function restoreDraft(form) {
    var draft = drafts()[form.getAttribute("data-type")];
    if (!draft) return;
    DRAFT_FIELDS.forEach(function (name) {
      var field = form.elements.namedItem(name);
      if (field && typeof draft[name] === "string" && !field.value) field.value = draft[name];
    });
  }

  function discordLink(text) {
    var link = el("a", null, text);
    link.href = DISCORD;
    return link;
  }

  /* The JSON body the API expects; see README.md, "Feedback endpoint". Only named fields are
     sent: Turnstile adds its own hidden input to the form, and its token goes in turnstileToken. */
  var FIELDS = ["title", "platform", "description", "steps", "expected", "reason", "website"];

  function readForm(form) {
    var body = { type: form.getAttribute("data-type") };
    FIELDS.forEach(function (name) {
      var field = form.elements.namedItem(name);
      if (field) body[name] = field.value.trim();
    });
    return body;
  }

  function chosenFiles(form) {
    var input = form.elements.namedItem("files");
    return input && input.files ? Array.prototype.slice.call(input.files) : [];
  }

  /* Returns what is wrong with the chosen files, or null. Checked before the spam check is used up. */
  function checkFiles(files) {
    if (files.length > MAX_FILES) return "Attach at most " + MAX_FILES + " files.";
    for (var i = 0; i < files.length; i++) {
      if (!FILE_TYPES.test(files[i].name)) return files[i].name + ": only PNG, JPEG or GIF images and .txt or .log files can be attached.";
      if (files[i].size === 0) return files[i].name + " is empty.";
      if (files[i].size > MAX_FILE_BYTES) return files[i].name + " is larger than 2 MB. Crop or shrink it, or attach part of the log.";
    }
    return null;
  }

  /* The report as plain text, for pasting into Discord when the API is down. */
  function asText(body) {
    var lines = [(body.type === "bug" ? "Bug: " : "Feature request: ") + body.title];
    ["platform", "description", "steps", "expected", "reason"].forEach(function (key) {
      if (body[key]) lines.push("", LABELS[key] + ":", body[key]);
    });
    return lines.join("\n");
  }

  function showStatus(form, kind, nodes) {
    var status = form.querySelector(".report-status");
    status.className = "report-status " + kind;
    while (status.firstChild) status.removeChild(status.firstChild);
    nodes.forEach(function (node) { status.appendChild(node); });
    status.hidden = false;
    status.scrollIntoView({ block: "nearest" });
  }

  /* No valid sign-in (it ran out, or the API refused it): keep what was typed, ask to sign in again. */
  function showSignInAgain(form, body) {
    saveDraft(body.type, body);
    try { localStorage.removeItem(TOKEN_KEY); } catch (error) { /* ignore */ }
    var link = el("a", "btn btn-primary", "Sign in again");
    link.href = signinHref();
    showStatus(form, "error", [
      el("p", null, "Your sign-in has run out, so the report was not sent. Sign in again; what you typed is kept and you come back to this page (attached files have to be chosen again)."),
      link
    ]);
  }

  function channelOf(form) {
    return CHANNELS[form.getAttribute("data-type")] || CHANNELS.bug;
  }

  /* "Thanks, sent. It goes to #bug-reports on our Discord", then the thread link once the bot has posted it.
     data: the API's 201 answer, {reportId, channel} (or {taskId} while the API still sends to Kanboard). */
  function showSuccess(form, data) {
    var channel = channelOf(form);
    if (!data.reportId) {
      var text = data.taskId ? "Thanks, reported as task #" + data.taskId + "." : "Thanks, reported.";
      var nodes = [el("p", null, text)];
      if (data.attachmentsFailed > 0) {
        // The task exists; only some files are missing from it, so don't ask for the whole report again.
        var missing = el("p", "report-hint", data.attachmentsFailed + (data.attachmentsFailed === 1 ? " attachment" : " attachments")
          + " could not be saved. ");
        missing.appendChild(discordLink("Post them in " + channel + " on Discord"));
        missing.appendChild(document.createTextNode(data.taskId ? " with the task number." : "."));
        nodes.push(missing);
      }
      showStatus(form, "good", nodes);
      return;
    }
    var line = el("p", "report-thread", "Thanks, sent. It is being posted in " + channel + " on our ");
    line.appendChild(discordLink("Discord"));
    line.appendChild(document.createTextNode(" as a thread you can follow; the link appears here in a minute or two."));
    showStatus(form, "good", [line]);
    watchThread(form, data.reportId, line, channel);
  }

  /* Asks the API for the report's thread until it is posted (or about 3 minutes passed), then links it. */
  function watchThread(form, reportId, line, channel) {
    var watch = {};
    form.reportWatch = watch; // a newer report from this form stops the older watch
    var tries = 0;
    function settle(url) {
      if (form.reportWatch !== watch) return;
      while (line.firstChild) line.removeChild(line.firstChild);
      if (url) {
        line.appendChild(document.createTextNode("Thanks, sent. Posted in " + channel + ": "));
        var link = el("a", null, "open the thread on Discord");
        link.href = url;
        link.rel = "noopener";
        line.appendChild(link);
        line.appendChild(document.createTextNode(". Replies from staff and other players appear there."));
      } else {
        line.appendChild(document.createTextNode("Thanks, sent. It will appear in " + channel + " on our "));
        line.appendChild(discordLink("Discord"));
        line.appendChild(document.createTextNode(" shortly, as a thread you can follow."));
      }
    }
    function next() {
      if (form.reportWatch !== watch) return;
      if (tries >= POLL_DELAYS.length) { settle(null); return; }
      setTimeout(ask, POLL_DELAYS[tries++]);
    }
    function ask() {
      var session = signIn();
      if (form.reportWatch !== watch || !session) { settle(null); return; }
      fetch(apiBase() + "/api/feedback/" + encodeURIComponent(reportId),
        { headers: { Authorization: "Bearer " + session.token }, cache: "no-store" })
        .then(function (response) {
          if (!response.ok) throw new Error("status " + response.status);
          return response.json();
        })
        .then(function (report) {
          if (report && report.posted && THREAD_URL.test(report.threadUrl || "")) settle(report.threadUrl);
          else next();
        })
        .catch(function () { settle(null); });
    }
    next();
  }

  // A problem the player can fix (input, spam check, rate limit). The form keeps its contents.
  function showError(form, message) {
    var hint = el("p", "report-hint", "Still stuck? ");
    hint.appendChild(discordLink("Post in " + channelOf(form) + " on Discord"));
    hint.appendChild(document.createTextNode(" instead."));
    showStatus(form, "error", [el("p", null, message), hint]);
  }

  // The service is down or not deployed: hand the report over for Discord.
  function showFallback(form, body, files) {
    var intro = el("p", null, "The report service isn't reachable right now. Copy your report and post it in " + channelOf(form) + " on ");
    intro.appendChild(discordLink("Discord"));
    intro.appendChild(document.createTextNode(files.length ? ", with your attachments." : "."));
    var text = el("textarea", "report-copy");
    text.readOnly = true;
    text.rows = 6;
    text.value = asText(body);
    text.setAttribute("aria-label", "Your report as text");
    var copy = el("button", "ghost-btn small copy-btn", "Copy report");
    copy.type = "button";
    copy.addEventListener("click", function () {
      text.select();
      var done = function () { copy.textContent = "Copied"; };
      if (navigator.clipboard) {
        navigator.clipboard.writeText(text.value).then(done, function () { document.execCommand("copy"); done(); });
      } else {
        document.execCommand("copy");
        done();
      }
    });
    showStatus(form, "fallback", [intro, text, copy]);
  }

  function errorMessage(status) {
    if (status === 400) return "Some fields or attachments were not accepted. Check that the required fields are filled in and not too long, and that attachments are PNG, JPEG or GIF images or plain text logs.";
    if (status === 413) return "The attachments are too large: at most 3 files of 2 MB each.";
    if (status === 403) return "The spam check failed. Complete it again, then send.";
    if (status === 429) return "Too many reports from your connection. Wait a few minutes and try again.";
    return null;
  }

  function send(body, files) {
    var controller = new AbortController();
    var request = { method: "POST", signal: controller.signal, headers: {} };
    var session = signIn();
    if (session) request.headers.Authorization = "Bearer " + session.token;
    if (files.length) {
      // No Content-Type header here: the browser sets it with the multipart boundary.
      var data = new FormData();
      data.append("report", new Blob([JSON.stringify(body)], { type: "application/json" }));
      files.forEach(function (file) { data.append("files", file, file.name); });
      request.body = data;
    } else {
      request.headers["Content-Type"] = "application/json";
      request.body = JSON.stringify(body);
    }
    var timer = setTimeout(function () { controller.abort(); }, files.length ? UPLOAD_TIMEOUT_MS : TIMEOUT_MS);
    return fetch(apiBase() + "/api/feedback", request).finally(function () { clearTimeout(timer); });
  }

  function setUp(form) {
    var fields = form.querySelector(".report-fields");
    var button = form.querySelector(".report-send");
    var buttonText = button.textContent;
    var widget = window.HvTurnstile.mount(form.querySelector(".turnstile-slot"), {
      action: "feedback",
      onError: function () {
        showError(form, "The spam check failed to load. Reload the page and try again.");
      }
    });
    fields.disabled = false;
    restoreDraft(form);

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var body = readForm(form);
      var files = chosenFiles(form);
      if (!signIn()) {
        showSignInAgain(form, body);
        return;
      }
      var fileProblem = checkFiles(files);
      if (fileProblem) {
        showError(form, fileProblem);
        return;
      }
      body.turnstileToken = widget.token();
      if (!body.turnstileToken) {
        widget.render();
        showError(form, "Complete the spam check, then press send.");
        return;
      }

      button.disabled = true;
      button.textContent = "Sending...";
      send(body, files).then(function (response) {
        if (response.ok) {
          return response.json().catch(function () { return {}; }).then(function (data) {
            showSuccess(form, data || {});
            form.reset();
            clearDraft(body.type);
          });
        }
        if (response.status === 401) {
          showSignInAgain(form, body);
          return;
        }
        var message = errorMessage(response.status);
        if (message) showError(form, message);
        else showFallback(form, body, files);
      }).catch(function () {
        showFallback(form, body, files);
      }).finally(function () {
        button.disabled = false;
        button.textContent = buttonText;
        widget.reset();
      });
    });
  }

  var session = signIn();
  if (session) {
    Array.prototype.forEach.call(document.querySelectorAll(".report-form"), setUp);
    showSigner(session);
  } else {
    // Signed out (or expired): explain and offer the sign-in, no forms, no spam check.
    var panel = document.getElementById("report-signin");
    var signin = document.getElementById("report-signin-link");
    if (signin) signin.href = signinHref();
    Array.prototype.forEach.call(document.querySelectorAll(".report-panel, .report-jump"), function (node) { node.hidden = true; });
    if (panel) panel.hidden = false;
  }
})();
