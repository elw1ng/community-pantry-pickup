# Lab 5 — Build and check

## What was built

The Pickup API implements Request Pantry Pickup from HTTP input through atomic inventory reservation to a persistent SQLite request, and exposes the PickupRequest transition service.

| File | What it is | Model it follows |
|---|---|---|
| [src/database.js](../../src/database.js) | SQLite schema, connection setup, and demo records | Lab 2 ERD |
| [src/pantry.js](../../src/pantry.js) | Request creation, stock reservation, query, and state transition rules | Labs 1–3 |
| [src/server.js](../../src/server.js) | HTTP routes for the main use case and state events | Labs 1, 3, and 4 |
| [tests/pantry.test.js](../../tests/pantry.test.js) | Persistence, stock refusal, and state-transition tests | Lab 3 state-event table |

## How to run it

Install Node.js 26. The project has no third-party packages.

Start the API from the repository root:

~~~bash
node src/server.js
~~~

Run the automated tests in another terminal:

~~~bash
node --test
~~~

The API creates a local database under data/ on first start. Demo records use invented names and contact details. The database file is ignored by Git.

Example successful request (PowerShell):

~~~powershell
$body = '{"visitorId":1,"pickupWindow":"2030-03-20T12:00:00.000Z","items":[{"itemId":1,"quantity":2}]}'
Invoke-RestMethod -Method Post -Uri http://localhost:3000/requests -ContentType 'application/json' -Body $body
~~~

The response has HTTP 201 and contains the new request ID, Submitted state, pickup window, lines, and simulated notification status.

Example refused request:

~~~powershell
$body = '{"visitorId":1,"pickupWindow":"2030-03-21T12:00:00.000Z","items":[{"itemId":1,"quantity":9999}]}'
Invoke-RestMethod -Method Post -Uri http://localhost:3000/requests -ContentType 'application/json' -Body $body
~~~

The API returns HTTP 409 with the available quantity. It stores no request and changes no stock.

## The state machine in the code

All state changes are decided in transitionPickupRequest in src/pantry.js. The transition map and guard are:

~~~js
const transitions = {
  Submitted: { approve: "Approved", reject: "Rejected", cancel: "Cancelled" },
  Approved: { pack: "Packed", cancel: "Cancelled" },
  Packed: { collect: "Collected" },
};
const target = transitions[current.status]?.[event];
if (!target) throw new DomainError(409, "invalid_transition", "Event is not allowed in this state.");
if (event === "approve" && Date.parse(current.pickup_window) <= now.getTime()) {
  throw new DomainError(409, "pickup_window_passed", "The pickup window has passed.");
}
~~~

The method also returns reserved quantities to inventory when a Submitted or Approved request is rejected or cancelled.

## Code against the models

**Convergence** means the code follows the model. **Divergence** means code and model differ. **Absence** means a modeled element is not implemented.

| # | In the models | In the code | Verdict | Decision |
|---|---|---|---|---|
| 1 | Lab 1: Request Pantry Pickup creates a Submitted request after validating items and the pickup window. | POST /requests validates input and persists a Submitted request. | Convergence | Keep the names and success guarantee aligned. |
| 2 | Lab 1 BR-2: request quantity cannot exceed current stock. | createPickupRequest checks every item before any write. | Convergence | Keep the rule in the API and database checks. |
| 3 | Lab 2: PickupRequest has one or more PickupLines; lines connect requests and FoodItems. | pickup_requests and pickup_lines tables use the same keys and foreign-key directions. | Convergence | Keep the ERD mapping. |
| 4 | Lab 3: Submitted can be approved only while the pickup window is in the future. | transitionPickupRequest applies the same guard. | Convergence | Keep the transition in one service function. |
| 5 | Lab 3 F1: cancelling or rejecting before packing releases reserved stock. | The transition runs the release and state update in one transaction. | Convergence | Keep the effect atomic. |
| 6 | Lab 4: Web App is a separate container. | The repository implements the Pickup API; clients can call it directly. | Absence | Accept for Lab 5, which asks for one use case and explicitly allows a terminal-callable API without a web page. |
| 7 | Lab 4: SMS Service is external and sends pickup messages. | The code uses a simulated SMS result and makes no real network call. | Divergence | Accept for the course's permitted external-system simulation; replace the adapter when the pantry has an SMS provider. |
| 8 | Lab 4 ADR-001: stock check and reservation are atomic. | BEGIN IMMEDIATE wraps validation, request/line inserts, and stock subtraction. | Convergence | Keep the transaction boundary. |

**What the comparison showed.** The main use case, state transitions, and inventory rules use the same names and flow as the diagrams. The Web App and real SMS integration are intentionally outside this one-use-case implementation; the API and simulated notification keep the model testable without external credentials.
