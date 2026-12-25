class DomainError extends Error {
  constructor(status, code, message, details = undefined) {
    super(message);
    this.name = "DomainError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function positiveInteger(value, label) {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new DomainError(400, "invalid_quantity", label + " must be a positive integer.");
  }
}

function normalizeRequest(input, now) {
  if (!input || !Number.isSafeInteger(input.visitorId) || input.visitorId <= 0) {
    throw new DomainError(400, "invalid_visitor", "visitorId must be a positive integer.");
  }
  const pickupTime = Date.parse(input.pickupWindow);
  if (!Number.isFinite(pickupTime) || pickupTime <= now.getTime()) {
    throw new DomainError(400, "invalid_pickup_window", "pickupWindow must be a future ISO 8601 timestamp.");
  }
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new DomainError(400, "empty_request", "At least one food item is required.");
  }

  const lines = new Map();
  for (const item of input.items) {
    if (!item || !Number.isSafeInteger(item.itemId) || item.itemId <= 0) {
      throw new DomainError(400, "invalid_item", "Every itemId must be a positive integer.");
    }
    positiveInteger(item.quantity, "quantity");
    lines.set(item.itemId, (lines.get(item.itemId) || 0) + item.quantity);
  }
  return [...lines.entries()].map(([itemId, quantity]) => ({ itemId, quantity }));
}

function withImmediateTransaction(db, work) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = work();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

function simulateSms() {
  return { ok: true, simulated: true };
}

function createPickupRequest(db, input, options = {}) {
  const now = options.now || new Date();
  const lines = normalizeRequest(input, now);
  const result = withImmediateTransaction(db, () => {
    const visitor = db.prepare(
      "SELECT id, phone FROM pantry_visitors WHERE id = ?"
    ).get(input.visitorId);
    if (!visitor) {
      throw new DomainError(404, "visitor_not_found", "Pantry Visitor was not found.");
    }

    const duplicate = db.prepare(
      "SELECT id FROM pickup_requests WHERE visitor_id = ? AND pickup_window = ? " +
      "AND status IN ('Submitted', 'Approved', 'Packed')"
    ).get(input.visitorId, input.pickupWindow);
    if (duplicate) {
      throw new DomainError(409, "duplicate_request", "An active request already exists for this pickup window.");
    }

    const foodItems = [];
    const findItem = db.prepare(
      "SELECT id, name, unit, available_quantity, is_active FROM food_items WHERE id = ?"
    );
    for (const line of lines) {
      const item = findItem.get(line.itemId);
      if (!item || !item.is_active) {
        throw new DomainError(409, "food_item_unavailable", "A requested food item is missing or inactive.", {
          itemId: line.itemId,
        });
      }
      if (line.quantity > item.available_quantity) {
        throw new DomainError(409, "insufficient_stock", "The requested quantity exceeds available stock.", {
          itemId: item.id,
          itemName: item.name,
          availableQuantity: item.available_quantity,
          requestedQuantity: line.quantity,
        });
      }
      foodItems.push({ ...line, name: item.name, unit: item.unit });
    }

    const inserted = db.prepare(
      "INSERT INTO pickup_requests (visitor_id, requested_at, pickup_window, status) " +
      "VALUES (?, ?, ?, 'Submitted')"
    ).run(input.visitorId, now.toISOString(), input.pickupWindow);
    const requestId = Number(inserted.lastInsertRowid);
    const insertLine = db.prepare(
      "INSERT INTO pickup_lines (pickup_request_id, food_item_id, quantity) VALUES (?, ?, ?)"
    );
    const reserveStock = db.prepare(
      "UPDATE food_items SET available_quantity = available_quantity - ? WHERE id = ? AND available_quantity >= ?"
    );
    for (const line of lines) {
      insertLine.run(requestId, line.itemId, line.quantity);
      const updated = reserveStock.run(line.quantity, line.itemId, line.quantity);
      if (Number(updated.changes) !== 1) {
        throw new DomainError(409, "insufficient_stock", "Stock changed before it could be reserved.", {
          itemId: line.itemId,
        });
      }
    }
    return {
      id: requestId,
      visitorPhone: visitor.phone,
      pickupWindow: input.pickupWindow,
      lines: foodItems,
    };
  });

  let notificationStatus = "simulated";
  try {
    const notify = options.sendSms || simulateSms;
    const delivery = notify({
      phone: result.visitorPhone,
      message: "Pickup request " + result.id + " is submitted for " + result.pickupWindow + ".",
    });
    if (delivery && delivery.ok === false) notificationStatus = "unavailable";
  } catch {
    notificationStatus = "unavailable";
  }

  return {
    id: result.id,
    status: "Submitted",
    pickupWindow: result.pickupWindow,
    lines: result.lines,
    notificationStatus,
  };
}

function getPickupRequest(db, requestId) {
  const request = db.prepare(
    "SELECT id, visitor_id AS visitorId, coordinator_id AS coordinatorId, " +
    "requested_at AS requestedAt, pickup_window AS pickupWindow, status " +
    "FROM pickup_requests WHERE id = ?"
  ).get(requestId);
  if (!request) {
    throw new DomainError(404, "request_not_found", "PickupRequest was not found.");
  }
  request.lines = db.prepare(
    "SELECT lines.food_item_id AS itemId, items.name AS itemName, lines.quantity " +
    "FROM pickup_lines AS lines JOIN food_items AS items ON items.id = lines.food_item_id " +
    "WHERE lines.pickup_request_id = ? ORDER BY lines.id"
  ).all(requestId);
  return request;
}

function transitionPickupRequest(db, requestId, event, now = new Date()) {
  const transitions = {
    Submitted: { approve: "Approved", reject: "Rejected", cancel: "Cancelled" },
    Approved: { pack: "Packed", cancel: "Cancelled" },
    Packed: { collect: "Collected" },
  };

  return withImmediateTransaction(db, () => {
    const current = db.prepare(
      "SELECT id, status, pickup_window FROM pickup_requests WHERE id = ?"
    ).get(requestId);
    if (!current) {
      throw new DomainError(404, "request_not_found", "PickupRequest was not found.");
    }
    const target = transitions[current.status]?.[event];
    if (!target) {
      throw new DomainError(409, "invalid_transition", "Event " + event + " is not allowed from " + current.status + ".");
    }
    if (event === "approve" && Date.parse(current.pickup_window) <= now.getTime()) {
      throw new DomainError(409, "pickup_window_passed", "The pickup window has passed.");
    }

    if (target === "Rejected" || target === "Cancelled") {
      const reservedLines = db.prepare(
        "SELECT food_item_id, quantity FROM pickup_lines WHERE pickup_request_id = ?"
      ).all(requestId);
      const releaseStock = db.prepare(
        "UPDATE food_items SET available_quantity = available_quantity + ? WHERE id = ?"
      );
      for (const line of reservedLines) releaseStock.run(line.quantity, line.food_item_id);
    }
    db.prepare("UPDATE pickup_requests SET status = ? WHERE id = ?").run(target, requestId);
    return { id: requestId, from: current.status, status: target };
  });
}

module.exports = {
  DomainError,
  createPickupRequest,
  getPickupRequest,
  transitionPickupRequest,
};
