# Community Pantry Pickup

Community Pantry Pickup helps a neighborhood pantry keep food donations and visitor pickups in one place. Visitors can check the available food and request a pickup window; pantry coordinators record donations and prepare requests. The system reserves requested quantities when a request is submitted, which prevents two active requests from claiming the same stock. Today the pantry uses messages and paper notes, so availability and pickup status can become unclear. The main use case is **Request Pantry Pickup**, implemented in Lab 5.

| | |
|---|---|
| **Author** | Смеречук Адам, ІПЗ-33 |
| **Roles** | Pantry Visitor; Pantry Coordinator |
| **Main use case** | Request Pantry Pickup |
| **Entity with a life cycle** | PickupRequest: Submitted → Approved, Rejected or Cancelled; Approved → Packed or Cancelled; Packed → Collected |
| **External system** | SMS Service (simulated in Lab 5) |

## Labs

| Lab | What is in it | Page |
|---|---|---|
| 1 — Requirements | use case diagram; specification of Request Pantry Pickup | [docs/1-requirements](docs/1-requirements/README.md) |
| 2 — Structure and data | class diagram; ERD; mapping between them | [docs/2-structure](docs/2-structure/README.md) |
| 3 — Behavior | sequence diagram; PickupRequest state machine and state-event table | [docs/3-behavior](docs/3-behavior/README.md) |
| 4 — Architecture | C4 context and container views; ADR-001 | [docs/4-architecture](docs/4-architecture/README.md) |
| 5 — Build and check | request API, SQLite persistence, state transitions, tests, model comparison | [docs/5-build](docs/5-build/README.md) |

AI use is recorded in [docs/ai-log.md](docs/ai-log.md).

## Run the API

Install Node.js 26, then run these commands from the repository root:

~~~bash
node src/server.js
~~~

~~~bash
node --test
~~~

## Business rules

| # | Rule |
|---|---|
| BR-1 | A pickup request contains at least one line; every line has a positive integer quantity for an active food item. |
| BR-2 | A visitor cannot request more of an item than is currently available. Availability checks, request creation and stock reservation happen in one database transaction. |
| BR-3 | A visitor may have only one active request for the same pickup window. Cancelling or rejecting an unpacked request releases its reserved quantities. |
