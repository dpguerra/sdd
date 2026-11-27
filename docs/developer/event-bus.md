# Platform Event Bus

## Publish and consume

Modules publish versioned Integration Events through the canonical Platform Event Bus
application capability. Consumers use their own Inbox/deduplication state and preserve
tenant, correlation and trace context.

## Contract guidance

- Publish only the versioned event contract.
- Preserve at-least-once semantics.
- Repeat the business operation safely for duplicate delivery.
- Do not expose broker clients or broker-specific models to application code.
