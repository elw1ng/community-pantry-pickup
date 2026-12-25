# Lab 1 — Requirements

## Use case diagram

![Use case diagram](use-case-diagram.svg)

Source: [use-case-diagram.puml](use-case-diagram.puml)

| Actor | Kind | What they want from the system |
|---|---|---|
| **Pantry Visitor** | primary, a person | Find available food, request a pickup, and cancel a request before it is packed. |
| **Pantry Coordinator** | primary, a person | Record donations, prepare approved pickups, and mark handoffs complete. |
| **SMS Service** | supporting, an external system | Deliver a pickup confirmation or ready-for-pickup message to a visitor. |

## Use case specification: Request Pantry Pickup

| Field | Content |
|---|---|
| **Primary actor** | Pantry Visitor |
| **Level** | user goal |
| **Precondition** | The visitor has a record in the pantry system, and the requested food items are active in the catalogue. |
| **Success guarantee** | A PickupRequest in Submitted state and its PickupLines are stored; requested quantities are reserved; the visitor receives a request reference even if SMS delivery is unavailable. |

**Main success scenario**

1. Pantry Visitor submits a pickup window and one or more food items with quantities.
2. System validates the visitor, pickup window, quantities, and current availability.
3. System creates a Submitted PickupRequest and its PickupLines, then reserves the requested quantities atomically.
4. System asks the SMS Service to send the request reference and pickup window.
5. SMS Service accepts the message.
6. System returns the request reference and Submitted status to Pantry Visitor.

**Extensions**

- **2a.** A requested item is missing or inactive, or its quantity exceeds current availability: the system returns the reason and the available quantity when known; it stores no request and changes no stock. The use case ends.
- **2b.** The pickup window is missing, malformed, or in the past: the system explains the invalid value and stores nothing. The use case ends.
- **2c.** The visitor already has an active request for the same pickup window: the system returns the existing-request conflict and stores nothing. The use case ends.
- **5a.** SMS Service is unavailable: the request remains stored and reserved; the system returns the request reference with a notice that SMS delivery failed. The use case ends successfully.

**Words used above.** An active request is one in Submitted, Approved, or Packed state. A pickup window is a date and time represented as an ISO 8601 timestamp. Reserving food means reducing FoodItem.availableQuantity in the same transaction that stores the request.
