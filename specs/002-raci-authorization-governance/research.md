# Research: RACI Authorization Governance

This design applies the RACI feature specification under
[Constitution v2.3.0](../../.specify/memory/constitution.md) and the finalized
[Platform Core Foundation specification](../001-platform-core-foundation/spec.md).
The Foundation plan and research establish the platform-wide implementation
conventions. No new technology selection is required for this bounded context.

## Bounded-context and capability boundaries

- **Decision**: Implement RACI as a first-class, non-dissociable Platform Core
  bounded context in the modular monolith. Platform Core may invoke its
  Application capability in-process; external and cross-context consumers use
  canonical, versioned contracts. RACI remains the sole authority for its
  private governance state.
- **Rationale**: This preserves the required lifecycle coupling without
  creating source-code or persistence coupling. In-process invocation avoids
  loopback HTTP while preserving the same identity, tenant, authorization,
  audit, idempotency, concurrency, error, correlation and trace controls.
- **Alternatives considered**: Deploy RACI as a separate service immediately
  (unnecessary operational separation); let Platform Core call RACI private
  services or repositories (violates bounded-context ownership); use loopback
  HTTP for all internal calls (not required by the Constitution).

## IAM/RBAC and RACI authority

- **Decision**: Resolve authenticated identity, session validity, tenant
  membership/context, platform-versus-tenant authority and foundational
  permission eligibility through Foundation IAM/RBAC. RACI evaluates
  responsibility policy, role bindings, risk, approvals, consultations,
  delegations, emergency authorization and governance evidence. Authorization
  requires both applicable foundation eligibility and a valid RACI decision.
- **Rationale**: The two capabilities answer different questions: whether an
  actor may request the operation and whether the operation satisfies its
  governance controls. Neither an IAM grant nor a RACI assignment substitutes
  for the other.
- **Alternatives considered**: Make RACI assignments grant platform
  permissions (conflates authority); make IAM eligibility a complete
  authorization decision (bypasses governance); trust Gateway or channel
  decisions as business authority (violates application-level authorization).

## Canonical APIs and channel exposure

- **Decision**: Use the Foundation's API-First delivery sequence and REST /
  OpenAPI 3.1 convention for externally consumable RACI capabilities. Publish
  external routes only through the governed Platform API Gateway after
  contract, architecture, security, tenant and governance gates pass. MCP,
  when useful, consumes the same authoritative Application capability and may
  compose operations. Other channels are supported only when implemented and
  must not add independent authorization logic.
- **Rationale**: The canonical contract defines behavior independently from
  Gateway products and presentation channels. Application authorization
  remains authoritative even if the Gateway is bypassed or compromised.
- **Alternatives considered**: Channel-first business logic (duplicates and
  weakens controls); Gateway-owned RACI decisions (places business authority
  outside the bounded context); requiring every possible channel (contradicts
  the specification's absent-channel rule).

## Private persistence and tenant isolation

- **Decision**: RACI owns its private state, persistence ports and adapters,
  invariants, transactions, migrations, Outbox, consumer Inbox/idempotency
  state, derived projections and lifecycle data. Tenant identity is explicit
  on applicable records and operations; missing or invalid required tenant
  context fails closed. Shared PostgreSQL infrastructure is allowed only with
  enforceable logical ownership, scoped identities, independent migrations,
  tenant enforcement, auditable access and extraction readiness.
- **Rationale**: Logical data sovereignty is mandatory; physical topology is a
  deployment decision. Projections may copy source facts but never become
  authoritative for them.
- **Alternatives considered**: Shared authoritative tables or cross-context
  queries (violate sovereignty); database-per-context as a universal
  requirement (not mandated); application filters as the only isolation
  mechanism (insufficient boundary enforcement).

## Synchronous and asynchronous integration

- **Decision**: Use a canonical synchronous capability only when an immediate
  authoritative result is inherently required. Publish completed,
  integration-relevant occurrences as versioned Integration Events through
  the Platform Event Bus. Keep Domain Events internal unless explicitly
  mapped. RACI Domain and Application code depend on inward-owned ports, not
  RabbitMQ or other broker SDKs.
- **Rationale**: This follows the Foundation communication decision rule and
  distinguishes current authorization facts from independent downstream
  reactions. RACI uses a synchronous source capability when current
  authoritative data is required; a stale projection cannot authorize.
- **Alternatives considered**: Direct cross-context persistence or private
  services (violates ownership); publishing every internal state change
  (creates unnecessary public coupling); using the Gateway for asynchronous
  propagation (bypasses the Event Bus).

## Event durability and projections

- **Decision**: Persist an authoritative state change and its pending
  RACI-owned Outbox record atomically when an Integration Event is required.
  Publish with at-least-once delivery and no exactly-once claim. Consumers own
  Inbox/idempotency state and make duplicate effects impossible. Projection
  consumers use the event contract's declared ordering behavior, retain
  source/version/checkpoint and trace metadata, and define stale,
  incompatible-version, replay/rebuild and unavailable-source behavior.
- **Rationale**: Local transaction ownership plus idempotent consumption
  supports recovery without distributed transactions. The Foundation does not
  impose universal event-ordering or freshness numbers; each applicable
  contract and projection declares its behavior.
- **Alternatives considered**: Exactly-once delivery claims (not supportable
  across independent systems); a shared Outbox/Inbox as an integration
  contract (violates ownership); silently applying stale or incompatible
  projection state to an authorization decision (fails open).

## State changes, audit and lifecycle

- **Decision**: Each state-changing canonical contract defines operation
  identity, idempotency, duplicate and retry behavior, preconditions,
  conflicts, deterministic errors, correlation and audit. Naturally
  idempotent operations do not require an idempotency key. Governance actions
  use the Foundation's immutable audit/evidence capability. RACI startup,
  readiness, upgrade and recovery fail safely whenever compatible policy,
  authorization state or evidence cannot be established.
- **Rationale**: Contract-owned semantics preserve safe retries and concurrency
  without choosing a storage technology. Platform readiness cannot imply that
  a governed operation is executable if its required RACI capability is
  unavailable.
- **Alternatives considered**: A universal idempotency store or retention
  duration (deployment-specific); a separate platform-wide RACI audit system
  (duplicates Foundation authority); fallback authorization during RACI
  failure (forbidden).

## Security and verification

- **Decision**: Apply the Constitution's tenant isolation, least-privilege
  persistence identities, separately governed migration/admin identities,
  immutable audit, classification, retention and applicable AES-256
  at-rest-protection requirements to primary data and persisted copies.
  Validate the context with unit, real-adapter integration, OpenAPI and event
  contract, architecture, security/tenant, concurrency, recovery, cross-channel
  and end-to-end tests. Apply the Constitution's layer-specific coverage
  thresholds, including critical-domain thresholds.
- **Rationale**: These are platform gates, not optional implementation
  preferences. Testing must prove both the authorization behavior and
  bounded-context isolation before a capability is exposed.
- **Alternatives considered**: Relying on Gateway checks alone (not an
  authorization boundary); testing only the happy path (misses failure and
  tenant isolation); using one blanket coverage percentage (does not satisfy
  layer-specific constitutional targets).

## Decisions intentionally left to deployment or later ADR

- No Gateway product, physical database topology, concrete encryption/key
  management, idempotency storage, retention duration beyond constitutional
  audit requirements, universal capacity/latency target, or universal RPO/RTO
  is selected by this feature.
- RabbitMQ is the Constitution's expected initial broker behind the Platform
  Event Bus; RACI does not depend on its SDK or topology.
- Deployment policies define capacity/concurrency and recovery objectives.
  Applicable RACI contracts define operation-specific retry/idempotency
  details and event-ordering behavior.
- No unresolved technical unknown blocks the design artifacts. Choices above
  are inherited from the Constitution and Foundation contracts, or explicitly
  reserved for deployment policy/ADR rather than treated as feature
  clarifications.
