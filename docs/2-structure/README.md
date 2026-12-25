# Lab 2 — Structure and data

## Class diagram (domain model)

~~~mermaid
classDiagram
    direction LR
    class PantryVisitor {
        fullName
        phone
    }
    class PantryCoordinator {
        fullName
        workEmail
    }
    class FoodItem {
        name
        unit
        availableQuantity : integer
        isActive : boolean
    }
    class Donation {
        quantity : integer
        donatedAt : datetime
        expiresAt : datetime
    }
    class PickupRequest {
        requestedAt : datetime
        pickupWindow : datetime
        status : PickupStatus
    }
    class PickupLine {
        quantity : integer
    }
    class PickupStatus {
        <<enumeration>>
        Submitted
        Approved
        Packed
        Collected
        Rejected
        Cancelled
    }
    PantryVisitor "1" -- "0..*" PickupRequest : submits
    PantryCoordinator "0..1" -- "0..*" PickupRequest : coordinates
    PantryCoordinator "1" -- "0..*" Donation : records
    FoodItem "1" -- "0..*" Donation : replenished by
    PickupRequest "1" *-- "1..*" PickupLine : contains
    FoodItem "1" -- "0..*" PickupLine : selected as
    PickupRequest ..> PickupStatus
~~~

How to read the associations:

- A PantryVisitor may submit any number of PickupRequests; every PickupRequest belongs to exactly one PantryVisitor.
- A PantryCoordinator may coordinate any number of PickupRequests; a request may be unassigned or have one coordinator.
- A PantryCoordinator records any number of Donations; every Donation has exactly one recording coordinator.
- A FoodItem can be replenished by many Donations; each Donation replenishes one FoodItem.
- A PickupRequest contains one or more PickupLines; each line belongs to exactly one request and is deleted with it.
- A FoodItem can appear in many PickupLines; every line selects one FoodItem. PickupLine resolves the many-to-many relation between requests and items.

A rule that the diagram cannot show: BR-2 requires an atomic comparison of requested quantity with the current FoodItem.availableQuantity before the request and reservation are committed. The API enforces this in one SQLite transaction.

## ERD

~~~mermaid
erDiagram
    pantry_visitors ||--o{ pickup_requests : submits
    pantry_coordinators o|--o{ pickup_requests : coordinates
    pantry_coordinators ||--o{ donations : records
    food_items ||--o{ donations : replenished_by
    pickup_requests ||--|{ pickup_lines : contains
    food_items ||--o{ pickup_lines : selected_as

    pantry_visitors {
        integer id PK
        text full_name
        text phone
    }
    pantry_coordinators {
        integer id PK
        text full_name
        text work_email
    }
    food_items {
        integer id PK
        text name
        text unit
        integer available_quantity
        integer is_active
    }
    donations {
        integer id PK
        integer coordinator_id FK
        integer food_item_id FK
        integer quantity
        text donated_at
        text expires_at
    }
    pickup_requests {
        integer id PK
        integer visitor_id FK
        integer coordinator_id FK
        text requested_at
        text pickup_window
        text status
    }
    pickup_lines {
        integer id PK
        integer pickup_request_id FK
        integer food_item_id FK
        integer quantity
    }
~~~

## From the class diagram to the ERD

| In the class diagram | In the ERD | Rule used |
|---|---|---|
| class PantryVisitor | table pantry_visitors | A class becomes a singularly named table; the table name is plural and snake_case. |
| PantryVisitor submits PickupRequest | pickup_requests.visitor_id | One-to-many: the foreign key is on the many side. |
| PickupRequest contains PickupLine | pickup_lines.pickup_request_id | Composition becomes a foreign key with ON DELETE CASCADE; the API requires at least one line. |
| FoodItem selected as PickupLine | pickup_lines.food_item_id | Many-to-many between requests and food items is resolved through pickup_lines. |
| PickupStatus enumeration | pickup_requests.status | Store the state name as text and restrict it to the enumeration values. |
| PantryCoordinator records Donation | donations.coordinator_id | One-to-many: each donation stores the recording coordinator's foreign key. |

**A rule the ERD cannot express — and where it will be enforced:**

- A line's quantity must not exceed the live available quantity of its FoodItem, and all lines must be reserved together. The request service checks every line and updates stock inside one SQLite transaction. Database CHECK constraints also keep quantities positive and available stock nonnegative.
