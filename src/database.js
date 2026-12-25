const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");

function openDatabase(filename = path.join("data", "community-pantry.sqlite")) {
  if (filename !== ":memory:") {
    fs.mkdirSync(path.dirname(path.resolve(filename)), { recursive: true });
  }

  const db = new DatabaseSync(filename);
  db.exec("PRAGMA foreign_keys = ON");
  db.exec(
    "CREATE TABLE IF NOT EXISTS pantry_visitors (" +
    "id INTEGER PRIMARY KEY, full_name TEXT NOT NULL, phone TEXT NOT NULL UNIQUE);" +
    "CREATE TABLE IF NOT EXISTS pantry_coordinators (" +
    "id INTEGER PRIMARY KEY, full_name TEXT NOT NULL, work_email TEXT NOT NULL UNIQUE);" +
    "CREATE TABLE IF NOT EXISTS food_items (" +
    "id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, unit TEXT NOT NULL, " +
    "available_quantity INTEGER NOT NULL CHECK (available_quantity >= 0), " +
    "is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)));" +
    "CREATE TABLE IF NOT EXISTS donations (" +
    "id INTEGER PRIMARY KEY, coordinator_id INTEGER NOT NULL REFERENCES pantry_coordinators(id), " +
    "food_item_id INTEGER NOT NULL REFERENCES food_items(id), quantity INTEGER NOT NULL CHECK (quantity > 0), " +
    "donated_at TEXT NOT NULL, expires_at TEXT);" +
    "CREATE TABLE IF NOT EXISTS pickup_requests (" +
    "id INTEGER PRIMARY KEY, visitor_id INTEGER NOT NULL REFERENCES pantry_visitors(id), " +
    "coordinator_id INTEGER REFERENCES pantry_coordinators(id), requested_at TEXT NOT NULL, " +
    "pickup_window TEXT NOT NULL, status TEXT NOT NULL CHECK (status IN " +
    "('Submitted', 'Approved', 'Packed', 'Collected', 'Rejected', 'Cancelled')));" +
    "CREATE UNIQUE INDEX IF NOT EXISTS one_active_request_per_window " +
    "ON pickup_requests(visitor_id, pickup_window) " +
    "WHERE status IN ('Submitted', 'Approved', 'Packed');" +
    "CREATE TABLE IF NOT EXISTS pickup_lines (" +
    "id INTEGER PRIMARY KEY, pickup_request_id INTEGER NOT NULL " +
    "REFERENCES pickup_requests(id) ON DELETE CASCADE, " +
    "food_item_id INTEGER NOT NULL REFERENCES food_items(id), " +
    "quantity INTEGER NOT NULL CHECK (quantity > 0), UNIQUE (pickup_request_id, food_item_id));"
  );
  return db;
}

function seedDemoData(db) {
  db.prepare(
    "INSERT OR IGNORE INTO pantry_visitors (id, full_name, phone) VALUES (1, ?, ?)"
  ).run("Demo Visitor", "+380000000000");
  db.prepare(
    "INSERT OR IGNORE INTO pantry_coordinators (id, full_name, work_email) VALUES (1, ?, ?)"
  ).run("Demo Coordinator", "coordinator@example.test");
  db.prepare(
    "INSERT OR IGNORE INTO food_items (id, name, unit, available_quantity, is_active) VALUES (1, ?, ?, ?, 1)"
  ).run("Rice", "kg", 20);
  db.prepare(
    "INSERT OR IGNORE INTO food_items (id, name, unit, available_quantity, is_active) VALUES (2, ?, ?, ?, 1)"
  ).run("Lentils", "kg", 12);
}

module.exports = { openDatabase, seedDemoData };
