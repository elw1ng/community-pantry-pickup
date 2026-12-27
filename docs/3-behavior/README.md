# Lab 3 — Behavior

## Sequence diagram: Request Pantry Pickup

~~~mermaid
sequenceDiagram
    actor Visitor as Pantry Visitor
    participant Web as Web App
    participant API as Pickup API
    participant DB as SQLite Database
    participant SMS as SMS Service

    Visitor->>Web: Submit pickup window and item quantities
    Web->>API: POST /requests
    API->>API: Validate visitor, timestamp, and positive quantities
    alt Invalid pickup window or request data
        API-->>Web: 400 Bad Request with reason
        Web-->>Visitor: Show validation reason
    else Valid request
        API->>DB: Begin immediate transaction and read visitor request and stock
        DB-->>API: Visitor, active request, and current item quantities
        alt An active request already exists for this window
            API-->>Web: 409 Conflict with the existing request reason
            Web-->>Visitor: Show the duplicate-request reason
        else Item is missing, inactive, or short on stock
            API-->>Web: 409 Conflict with reason and quantity when known
            Web-->>Visitor: Show why the request was refused
        else Request is unique and stock is available
            API->>DB: Insert Submitted request and lines and subtract reserved stock
            DB-->>API: Commit and return request reference
            API->>SMS: Send request reference and pickup window
            alt SMS Service accepts message
                SMS-->>API: Message accepted
                API-->>Web: 201 Created with request and simulated notification status
                Web-->>Visitor: Show request reference and status
            else SMS Service unavailable
                SMS-->>API: Delivery failed
                API-->>Web: 201 Created with notification unavailable
                Web-->>Visitor: Show request reference and SMS notice
            end
        end
    end
~~~

How it follows the use case:

| Use case | In the diagram |
|---|---|
| Steps 1–3 | Visitor submits the details; Web App sends POST /requests; Pickup API validates, reads stock, and stores the request and lines while reserving stock. |
| Extension 2a | The unavailable-item or stock-shortage branch returns 409 before any request or stock change is committed; it includes quantity when the item exists. |
| Extension 2b | The invalid-input branch returns 400 before database writes. |
| Extension 2c | The duplicate-request branch returns 409 before any request or stock change is committed. |
| Steps 4–6 and extension 5a | The API asks SMS Service to send the reference; either branch returns the stored request, including when delivery fails. |

## State machine: PickupRequest

~~~mermaid
stateDiagram-v2
    direction LR
    [*] --> Submitted : create request
    Submitted --> Approved : approve [pickup window is in the future]
    Submitted --> Rejected : reject / release reserved stock
    Submitted --> Cancelled : cancel / release reserved stock
    Approved --> Packed : pack
    Approved --> Cancelled : cancel / release reserved stock
    Packed --> Collected : collect
    Collected --> [*]
    Rejected --> [*]
    Cancelled --> [*]
~~~

The states are the values of PickupStatus in the [class diagram](../2-structure/README.md). Packed requests cannot be cancelled in this model because their food has already been prepared for handoff.

## State-event table

| State \ Event | approve | reject | cancel | pack | collect |
|---|---|---|---|---|---|
| **Submitted** | → Approved, if pickup window is in the future; else reject | → Rejected; release reserved stock | → Cancelled; release reserved stock | reject | reject |
| **Approved** | reject | reject | → Cancelled; release reserved stock | → Packed | reject |
| **Packed** | reject | reject | reject | reject | → Collected |
| **Collected** | n/a | n/a | n/a | n/a | n/a |
| **Rejected** | n/a | n/a | n/a | n/a | n/a |
| **Cancelled** | n/a | n/a | n/a | n/a | n/a |

## Findings

| # | Cell | What the table showed | Decision |
|---|---|---|---|
| F1 | Submitted × cancel | Cancelling a submitted request would leave its stock unavailable if the transition changed status only. | The transition releases each reserved quantity in the same transaction as the status change. The diagram and BR-3 include this effect. |

## Tests that follow from the model

| Test | Events | Expected | Covers |
|---|---|---|---|
| TC1 | Submitted → approve | Approved | An allowed transition while the pickup window is still in the future. |
| TC2 | Submitted → pack | Rejected with an error; state remains Submitted | A disallowed transition. |
| TC3 | Submitted → cancel | Cancelled and quantities restored | The F1 decision and its effect. |
