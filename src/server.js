const http = require("node:http");
const { openDatabase, seedDemoData } = require("./database");
const {
  DomainError,
  createPickupRequest,
  getPickupRequest,
  transitionPickupRequest,
} = require("./pantry");

function sendJson(response, status, body) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.setEncoding("utf8");
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        reject(new DomainError(413, "request_too_large", "Request body is too large."));
        request.destroy();
      }
    });
    request.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new DomainError(400, "invalid_json", "Request body must be valid JSON."));
      }
    });
    request.on("error", reject);
  });
}

function createPantryServer(db) {
  return http.createServer(async (request, response) => {
    try {
      const url = new URL(request.url, "http://localhost");
      if (request.method === "GET" && url.pathname === "/items") {
        const items = db.prepare(
          "SELECT id, name, unit, available_quantity AS availableQuantity " +
          "FROM food_items WHERE is_active = 1 ORDER BY id"
        ).all();
        return sendJson(response, 200, { items });
      }

      if (request.method === "POST" && url.pathname === "/requests") {
        const input = await readJson(request);
        const created = createPickupRequest(db, input);
        return sendJson(response, 201, created);
      }

      const requestMatch = url.pathname.match(/^\/requests\/(\d+)$/);
      if (request.method === "GET" && requestMatch) {
        return sendJson(response, 200, getPickupRequest(db, Number(requestMatch[1])));
      }

      const eventMatch = url.pathname.match(/^\/requests\/(\d+)\/events$/);
      if (request.method === "POST" && eventMatch) {
        const input = await readJson(request);
        const result = transitionPickupRequest(db, Number(eventMatch[1]), input.event);
        return sendJson(response, 200, result);
      }

      return sendJson(response, 404, { error: "route_not_found", message: "Route was not found." });
    } catch (error) {
      if (error instanceof DomainError) {
        return sendJson(response, error.status, {
          error: error.code,
          message: error.message,
          ...(error.details ? { details: error.details } : {}),
        });
      }
      return sendJson(response, 500, { error: "internal_error", message: "The request could not be completed." });
    }
  });
}

if (require.main === module) {
  const db = openDatabase(process.env.PANTRY_DB_PATH || undefined);
  seedDemoData(db);
  const server = createPantryServer(db);
  const port = Number(process.env.PORT || 3000);
  server.listen(port, () => {
    console.log("Community Pantry Pickup API listening on http://localhost:" + port);
  });
  server.on("close", () => db.close());
}

module.exports = { createPantryServer };
