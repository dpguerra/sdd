# Gate Adapter Evidence

## G-PERSIST-001

- Production adapter: `PostgresTenantRepository`, `PostgresIdentityRepository`, `PostgresAuditWriter`, `PostgresTenantConfigurationRepository`
- Test: `tests/integration/governance/production-adapters.test.ts`
- Named test: `G-PERSIST-001/002 tenant, identity, audit and configuration adapters stay in their owner schemas`
- Evidence: Real Prisma/PostgreSQL clients exercise owner-schema queries and least-privilege cross-schema denial.
- Defect found: ordinary audit effective-tenant handling was corrected in `PostgresAuditWriter`.

## G-PERSIST-002

- Production adapter: owner-migration and owner-schema adapters
- Test: `G-PERSIST-001/002 tenant, identity, audit and configuration adapters stay in their owner schemas`
- Evidence: real migrations and owner schemas are exercised before adapter operations.

## G-PERSIST-004

- Production adapter: `PostgresChildProvisioningStore`, `PostgresOutboxAdapter`, `PostgresInboxAdapter`
- Test: `G-PERSIST-004 production child store replays exact identity and conflicts on changed fingerprint`
- Test: `G-PERSIST-004 production outbox and inbox preserve commit, dedupe and tenant scope`
- Defect found: Inbox duplicate detection was fixed to return `duplicate` when `ON CONFLICT DO NOTHING` affects no row.

## G-IDENTITY-001

- Production adapter: `PostgresIdentityRepository`, `PostgresSessionStatus`
- Test: `G-IDENTITY-001 production repository enforces uniqueness and fail-closed session status`
- Evidence: real PostgreSQL uniqueness and session status; adapter maps raw `23505` uniqueness to `email_conflict`.
- Defect found: identity adapter raw PostgreSQL unique violations were corrected.

## FR-014

- Production adapter: `parseEventDeliveryPolicy`, `nextExponentialBackoff`, `relayCommittedOutbox`, `RabbitMqEventBusAdapter`
- Test: `applies bounded exponential backoff and rejects an exhausted retry policy`
- Test: `fails startup policy without a missing or invalid value`
- Test: `routes persistent failures to a subscriber dead-letter queue`
- Test: `relays a committed outbox entry once and never publishes a rollback entry`
- Evidence: real RabbitMQ topology and policy behavior.

## G-EVENT-001

- Production adapter: `RabbitMqEventBusAdapter`
- Test: `publishes to independent tenant-bound subscriber queues with manual acknowledgements`
- Test: `RabbitMqEventBusAdapter preserves tenant routing and excludes a second tenant marker`
- Test: `recovers a connection and retains published durable messages`
- Test: `deduplicates duplicate broker delivery in an inbox-style effect`
- Defect found: `RabbitMqEventBusAdapter.publish` accepted an empty tenant ID; tenant validation was added.
