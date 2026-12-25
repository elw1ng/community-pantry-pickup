# Lab 4 — Architecture

The model is one text file: [workspace.dsl](workspace.dsl) (Structurizr DSL). Both pictures below are views of that model.

## System context view

![System context view](context.svg)

## Container view

![Container view](containers.svg)

| Container | Technology | What it is responsible for |
|---|---|---|
| **Web App** | Browser; HTML, CSS, JavaScript | Lets visitors request and review pickups and lets coordinators record donations and prepare handoffs. |
| **Pickup API** | Node.js HTTP server | Validates requests, applies business rules, changes PickupRequest states, and coordinates persistence and notification. |
| **SQLite Database** | SQLite | Stores visitors, coordinators, food items, donations, requests, lines, and reserved quantities. |

How the model agrees with the other labs:

- Pantry Visitor, Pantry Coordinator, and SMS Service use the same names as the actors in [Lab 1](../1-requirements/README.md).
- Web App, Pickup API, SQLite Database, and SMS Service are the participants in the [Lab 3 sequence](../3-behavior/README.md).
- The Pickup API to SQLite Database relationship implements the atomic inventory reservation in ADR-001 and BR-2.

## ADR-001 — Reserve stock in one SQLite transaction

**Status:** accepted

**Context.** In Request Pantry Pickup, the API must compare every requested quantity with current stock and then create the request and its lines. If two visitors request the last units at the same time, separate reads and writes could both accept the request and oversell the pantry. BR-2 and the database mapping in Lab 2 need one consistent decision point.

**Decision.** The Pickup API starts an immediate SQLite transaction, checks all requested lines, creates the request, and subtracts the reserved stock before committing.

**Consequences.**

- ✓ The inventory check and reservation are atomic, so a refused or failed request leaves stock unchanged.
- ✗ SQLite serializes writers, so a long write transaction can delay another request.

**Alternatives that were rejected.** Checking stock in the Web App was rejected because two clients could make the same decision from stale data and would bypass the API's business rules.
