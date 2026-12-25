const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { openDatabase, seedDemoData } = require("../src/database");
const { createPantryServer } = require("../src/server");
const {
  DomainError,
  createPickupRequest,
  getPickupRequest,
  transitionPickupRequest,
} = require("../src/pantry");

function temporaryDatabase(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "community-pantry-"));
  const filename = path.join(directory, "test.sqlite");
  const db = openDatabase(filename);
  let closed = false;
  const close = () => {
    if (!closed) {
      db.close();
      closed = true;
    }
  };
  t.after(() => {
    close();
    fs.rmSync(directory, { recursive: true, force: true });
  });
  seedDemoData(db);
  return { db, filename, close };
}

function futureWindow() {
  return new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
}

test("successful request reserves stock and remains after reopening the database", (t) => {
  const { db, filename, close } = temporaryDatabase(t);
  const pickupWindow = futureWindow();
  const created = createPickupRequest(db, {
    visitorId: 1,
    pickupWindow,
    items: [{ itemId: 1, quantity: 3 }],
  });
  assert.equal(created.status, "Submitted");
  assert.equal(created.notificationStatus, "simulated");
  assert.equal(db.prepare("SELECT available_quantity FROM food_items WHERE id = 1").get().available_quantity, 17);
  close();

  const reopened = openDatabase(filename);
  try {
    const persisted = getPickupRequest(reopened, created.id);
    assert.equal(persisted.status, "Submitted");
    assert.equal(persisted.lines[0].quantity, 3);
    assert.equal(reopened.prepare("SELECT available_quantity FROM food_items WHERE id = 1").get().available_quantity, 17);
  } finally {
    reopened.close();
  }
});

test("insufficient stock is refused without storing a request or changing stock", (t) => {
  const { db } = temporaryDatabase(t);
  assert.throws(
    () => createPickupRequest(db, {
      visitorId: 1,
      pickupWindow: futureWindow(),
      items: [{ itemId: 1, quantity: 21 }],
    }),
    (error) => error instanceof DomainError && error.status === 409 && error.code === "insufficient_stock"
  );
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM pickup_requests").get().count, 0);
  assert.equal(db.prepare("SELECT available_quantity FROM food_items WHERE id = 1").get().available_quantity, 20);
});

test("state machine allows approval, refuses packing before approval, and releases stock on cancel", (t) => {
  const { db } = temporaryDatabase(t);
  const created = createPickupRequest(db, {
    visitorId: 1,
    pickupWindow: futureWindow(),
    items: [{ itemId: 1, quantity: 2 }],
  });
  assert.throws(
    () => transitionPickupRequest(db, created.id, "pack"),
    (error) => error instanceof DomainError && error.code === "invalid_transition"
  );
  assert.equal(getPickupRequest(db, created.id).status, "Submitted");

  const approved = transitionPickupRequest(db, created.id, "approve");
  assert.equal(approved.status, "Approved");
  const cancelled = transitionPickupRequest(db, created.id, "cancel");
  assert.equal(cancelled.status, "Cancelled");
  assert.equal(db.prepare("SELECT available_quantity FROM food_items WHERE id = 1").get().available_quantity, 20);
});

test("one visitor cannot create two active requests for the same pickup window", (t) => {
  const { db } = temporaryDatabase(t);
  const pickupWindow = futureWindow();
  createPickupRequest(db, {
    visitorId: 1,
    pickupWindow,
    items: [{ itemId: 1, quantity: 1 }],
  });
  assert.throws(
    () => createPickupRequest(db, {
      visitorId: 1,
      pickupWindow,
      items: [{ itemId: 2, quantity: 1 }],
    }),
    (error) => error instanceof DomainError && error.code === "duplicate_request"
  );
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM pickup_requests").get().count, 1);
});

test("HTTP request endpoint returns the created request and refuses an over-stock request", async (t) => {
  const { db } = temporaryDatabase(t);
  const server = createPantryServer(db);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const baseUrl = "http://127.0.0.1:" + address.port;

  try {
    const pickupWindow = futureWindow();
    const success = await fetch(baseUrl + "/requests", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ visitorId: 1, pickupWindow, items: [{ itemId: 1, quantity: 2 }] }),
    });
    const created = await success.json();
    assert.equal(success.status, 201);
    assert.equal(created.status, "Submitted");
    assert.equal(getPickupRequest(db, created.id).lines[0].quantity, 2);

    const refused = await fetch(baseUrl + "/requests", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        visitorId: 1,
        pickupWindow: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
        items: [{ itemId: 1, quantity: 9999 }],
      }),
    });
    assert.equal(refused.status, 409);
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM pickup_requests").get().count, 1);
    assert.equal(db.prepare("SELECT available_quantity FROM food_items WHERE id = 1").get().available_quantity, 18);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
