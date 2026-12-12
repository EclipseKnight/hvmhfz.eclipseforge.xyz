/* API explorer: Swagger UI (self-hosted, assets/vendor/swagger-ui/) loading /openapi.json.
 * Only GET is offered: every public route is a read, and the API answers CORS for /api/public/**. */
(function () {
  "use strict";

  function start() {
    var holder = document.getElementById("swagger-ui");
    if (!holder) return;
    if (typeof window.SwaggerUIBundle !== "function") {
      holder.innerHTML = '<p class="note-text">The explorer could not load. Use the <a href="/api.html#examples">API page</a> or <a href="/openapi.json">openapi.json</a> instead.</p>';
      return;
    }
    window.SwaggerUIBundle({
      url: "/openapi.json",
      dom_id: "#swagger-ui",
      deepLinking: true,
      docExpansion: "list",
      defaultModelsExpandDepth: -1,
      displayRequestDuration: true,
      filter: true,
      supportedSubmitMethods: ["get"],
      tryItOutEnabled: true
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
