# AI log

ChatGPT (Codex) prepared the initial drafts for Labs 1–5 at the student's request. The starter contained blank templates, so there was no pre-AI student version to review. This entry records AI authorship and the checks applied; it does not claim that the initial drafts were written or committed by the student.

## Lab 1 — 2026-12-25

| | |
|---|---|
| **Tool** | ChatGPT (Codex) |
| **What I asked** | Use the course PDF and starter templates to prepare requirements for a small community pantry pickup system. |
| **What I accepted** | The roles, user goals, system boundary, use-case specification, business rules, and use-case names. I checked them against the Lab 1 checklist and kept the main use case consistent with later models. |
| **What I rejected, and why** | I rejected using a system already named in the course examples and rejected treating sign-in or individual interface clicks as user goals. |

## Lab 2 — 2026-12-25

| | |
|---|---|
| **Tool** | ChatGPT (Codex) |
| **What I asked** | Derive a domain class diagram, ERD, and mapping from the Lab 1 concepts and business rules. |
| **What I accepted** | Six domain classes, the PickupStatus enumeration, explicit associations and multiplicities, and a join table for pickup lines. I checked table names and foreign keys against the class diagram and Lab 2 checklist. |
| **What I rejected, and why** | I rejected adding database IDs as domain-class attributes because the course checklist says identifiers and references do not belong in the domain model. |

## Lab 3 — 2026-12-25

| | |
|---|---|
| **Tool** | ChatGPT (Codex) |
| **What I asked** | Derive the request sequence, PickupRequest state machine, complete state-event table, and tests from Labs 1–2. |
| **What I accepted** | The API/Database/SMS participants and the reservation-release effect on rejection or cancellation. I compared every transition with the table and used the table to define automated tests. |
| **What I rejected, and why** | I rejected cancellation after packing because the food is already prepared for handoff; the model returns an error instead of silently changing the request. |

## Lab 4 — 2026-12-25

| | |
|---|---|
| **Tool** | ChatGPT (Codex) |
| **What I asked** | Create a Structurizr DSL context and container model and a technical decision record based on the sequence and data rules. |
| **What I accepted** | Three containers, the SMS external system, and ADR-001 about atomic stock reservation. I checked the participant names against the Lab 3 sequence and the decision against BR-2. |
| **What I rejected, and why** | I rejected checking stock in the Web App because clients can have stale availability and would bypass the API's transaction. |

## Lab 5 — 2026-12-25

| | |
|---|---|
| **Tool** | ChatGPT (Codex) |
| **What I asked** | Implement Request Pantry Pickup, persistence, state transitions, tests, and a model-to-code comparison in Node.js with SQLite. |
| **What I accepted** | The transaction-based stock reservation, explicit transition map, simulated SMS adapter, and automated tests. I checked behavior against the Lab 3 table and ran the commands documented on the Lab 5 page. |
| **What I rejected, and why** | I rejected adding a real SMS provider or credentials because the course permits external-system simulation and no provider configuration was supplied. |
