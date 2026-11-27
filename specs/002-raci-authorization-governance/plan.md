# Implementation Plan: RACI Authorization Governance

**Feature**: `002-raci-authorization-governance` | **Date**: 2026-11-23 | **Spec**: [spec.md](./spec.md)

**Git branch at planning**: `005-sync-module-data-sovereignty`. The feature directory
is independently set to `specs/002-raci-authorization-governance`; no branch was
created or switched for this plan.

**Input**: RACI-driven responsibility, risk-based authorization, delegation,
emergency access, evidence and its non-dissociable Platform Core lifecycle.

## Summary

Plan RACI as a first-class Platform Core bounded context that owns its governance
decisions and private state while remaining inseparable from Platform Core product,
release, startup/readiness, upgrade and recovery. Foundation IAM/RBAC remains
authoritative for identity, tenant context, session validity and foundational
permission eligibility; RACI determines the additional responsibility, risk,
approval, consultation and policy requirements. Governed operations fail closed
when either authority is missing or invalid.

The design follows the Constitution's context-first Clean Architecture and
Contract-First sequence. Platform Core may invoke RACI Application capabilities
in-process without loopback HTTP. External synchronous exposure uses a canonical
REST/OpenAPI contract through the governed Platform API Gateway; asynchronous
completed occurrences use versioned Integration Events through the Platform Event
Bus. RACI alone owns its private persistence boundary, migrations, Outbox and
consumer Inbox/idempotency state. No Gateway product, physical database topology,
or concrete encryption/idempotency storage technology is selected.

## Technical Context

**Language/Version**: Node.js 22+ and TypeScript 5+ with Constitution-mandated
strict compiler options, including `strictNullChecks`, `noImplicitAny`,
`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, and
`useUnknownInCatchVariables`.

**Primary Dependencies**: NestJS with the Fastify adapter; Prisma through
RACI-owned persistence adapters; PostgreSQL as the platform's primary data store;
RabbitMQ only behind the Platform Event Bus and an inward-owned messaging port;
OpenTelemetry and Foundation-owned identity, IAM/RBAC, audit/evidence and
correlation/trace capabilities. Redis may be used only through an owned port for
an applicable transient concern; it is not an authoritative RACI store. Gateway
product APIs and broker SDKs remain Infrastructure concerns.

**Storage**: RACI-owned private relational state and local transaction boundaries.
Shared PostgreSQL infrastructure is allowed only with enforceable logical
ownership, scoped identities, independent migration authority, tenant enforcement,
auditable access and future extraction readiness. Physical database/schema
topology is a deployment decision. RACI does not own Foundation Tenant, User,
Role, IAM/RBAC or global immutable audit records.

**Testing**: Domain and Application unit tests; real-adapter PostgreSQL
integration tests; OpenAPI and Integration Event contract tests; architecture and
dependency-direction tests; tenant-isolation, authorization, security,
idempotency, concurrency, lifecycle/recovery, cross-channel and end-to-end tests.
Use the repository's selected test runner when implementation is scaffolded.
Coverage gates follow the Constitution: Domain and Application 85% minimum and
95% for critical scope; Infrastructure 70%; Presentation 60%.

**Target Platform**: Cloud-native Docker deployment, Kubernetes-ready, with
authenticated and encrypted transport and Foundation-managed secret integration.

**Project Type**: Platform Core bounded context in the modular monolith, organized
by business capability with Domain, Application, Presentation and Infrastructure
layers. It is microservices-ready but is not independently deployed in this plan.

**Performance Goals**: Verify the behavioral outcomes in SC-001–SC-016, including
zero execution under invalid or unavailable authorization, deterministic repeated
evaluation, idempotent event consumption and pre-exposure gates. No feature-wide
latency, throughput or capacity target is specified; each production deployment
records and tests its workload and capacity profile.

**Constraints**: IAM/RBAC and RACI authority remain distinct; tenant context and
all applicable policy, evidence, audit, idempotency, concurrency, correlation and
trace controls are preserved across channels. No fallback authorization is
permitted. Dependencies point inward. RACI cannot access another context's private
state, and no context can access RACI private persistence. The Gateway is
non-authoritative. The Event Bus is the only asynchronous cross-context path.
Required consultation has a policy-defined deadline and expires fail-closed.
Applicable sensitive data and persisted copies follow Constitution classification,
retention and AES-256 protection requirements.

**Scale/Scope**: Twelve user stories, FR-001–FR-056 and SC-001–SC-016. Scope is
RACI governance and its Platform Core lifecycle and contracts, not replacement of
Foundation IAM/RBAC, a general BPM/HR product, independent microservice deployment,
or implementation of every possible channel. No universal tenant, request-volume,
freshness, retention or RPO/RTO target is introduced.

## Constitution Check

**Initial architecture gate: PASS.** No Constitution exception is proposed.

- **Bounded context and Clean Architecture**: RACI is first-class and
  non-dissociable at the Platform Core lifecycle level, while retaining independent
  source and data ownership. Domain remains framework/vendor independent; Application
  owns required ports; adapters depend inward.
- **Dependency Inversion and data sovereignty**: RACI owns its private persistence,
  migrations, transaction boundaries, Outbox and Inbox. Direct cross-context
  persistence, repository, ORM, migration, private-service and Infrastructure
  dependencies are forbidden. Shared physical PostgreSQL is permitted only with
  enforceable logical and tenant isolation.
- **API-First and Contract-First**: RACI capabilities use canonical machine-readable
  contracts before Application adapters and mandatory contract/architecture/security
  gates. REST/OpenAPI is the default external contract; alternative protocols require
  an ADR and equivalent contract coverage.
- **Gateway and channels**: External RACI APIs are published through the governed
  Platform API Gateway, which is not an authorization authority. Application
  capabilities revalidate identity, tenant, policy and permission context. MCP,
  CLI, GUI, SDK and automation consume canonical behavior and are tested only when
  actually exposed.
- **Event-Driven Architecture**: Completed cross-context occurrences use versioned
  Integration Events through the Platform Event Bus. Domain Events remain internal
  unless mapped. RACI Domain/Application code does not depend on RabbitMQ/Kafka SDKs.
  Atomic local Outbox acceptance, at-least-once delivery and idempotent
  consumer-owned Inbox behavior are required; exactly-once delivery is not claimed.
- **Tenant isolation and authority**: Foundation IAM/RBAC remains authoritative for
  identity, session, tenant and foundational permission eligibility. RACI adds
  governance authorization but cannot grant IAM permission. Missing or invalid
  required tenant context fails closed.
- **Audit, security and lifecycle**: Use Foundation immutable audit/evidence and
  correlation/trace capabilities. Preserve applicable classification, seven-year
  immutable audit retention, least-privilege persistence credentials and AES-256
  protection for sensitive persisted data/copies. Readiness, upgrade and recovery
  cannot expose governed operations without compatible, validated RACI authority.
- **Testing gates**: Apply Constitution layer-specific coverage thresholds and
  unit, integration, contract, architecture, security/tenant, cross-channel,
  concurrency, recovery and end-to-end evidence before channel exposure.

**Post-design assessment: PASS.** The research, conceptual data model, canonical
API contract and future validation guide preserve the authority split, inward
dependency direction, RACI-owned private state, tenant isolation, Event Bus
boundary, and non-dissociable Platform Core lifecycle. No technology or topology
decision in those artifacts weakens the Constitution, and no Constitution
exception is required. The OpenAPI document parses as 3.1.0, its local references
resolve, and documented quickstart routes correspond to contract operations.

## Design and Delivery Approach

1. **RACI Domain**: Model versioned policies, role bindings, risk classification,
   authorization request/plan/decision, responses, delegations, emergency
   authorization and lifecycle states as RACI-owned governance concepts. Reference
   Foundation identity and tenant identifiers without copying their authority.
2. **RACI Application**: Implement commands and queries through use cases that
   compose Foundation identity/IAM, tenant, audit/evidence and observability
   capabilities through canonical contracts or owned ports. Revalidate at the
   execution boundary; coordinate races using explicit preconditions and atomic
   local state transitions.
3. **RACI Infrastructure**: Implement only RACI-owned persistence adapters and
   migrations. Publish integration events through the Foundation Event Bus port
   from the RACI Outbox; consume events through an inbound adapter with RACI-owned
   Inbox/idempotency state. Keep broker and Prisma models in Infrastructure.
4. **Canonical exposure**: Define a versioned OpenAPI contract for applicable RACI
   operations. The Platform API Gateway publishes eligible external routes only
   after contract, architecture, security, tenancy, authorization and governance
   gates. MCP may compose the same Application capabilities; no separate channel
   authorization is allowed.
5. **Evidence and lifecycle**: Use the Foundation immutable audit/evidence service.
   Foundation owns platform lifecycle orchestration and the final aggregate
   readiness, resume, rollback and safe-stop decisions. RACI validates its own
   governance state and contributes readiness/recovery results; preserve tenant
   and classification controls for backups, exports, archives and other copies.

### Platform Core lifecycle and RACI recovery authority

Platform Core Foundation owns Platform Core startup coordination, lifecycle
orchestration, readiness aggregation, compatible-version activation, upgrade
orchestration, recovery orchestration, the post-validation resume decision, and
platform-level rollback/safe-stop coordination. RACI owns only the validity of
its governance state: its persistence migration result, policy/RoleBinding/schema
compatibility, authorization-state consistency, evidence consistency, tenant
isolation, version compatibility and required authoritative-state availability.
RACI returns its bounded readiness/recovery-validation result; Foundation
evaluates aggregate platform state and alone decides whether to resume.
Foundation must not independently declare RACI governance state valid, and RACI
must not independently resume the complete Platform Core.
Every lifecycle call crosses the approved Foundation contract and the
RACI-owned Application port; no controller, Gateway, or persistence adapter
may bypass that boundary.

The finalized Feature 001 artifacts do not define a suitable internal
Foundation-owned lifecycle/readiness/recovery contribution contract. Public
`GET /health/ready` (`getReadiness`) is a health check, and the defined module
lifecycle operations are scoped to module lifecycle rather than Platform
Core/RACI coordination.
Task T106 is therefore a blocking design deliverable: the Foundation lifecycle
owner must approve the integration contract before T004's RACI contribution
ports or T091/T068 adapters are implemented. T106 must reuse an exact canonical
capability if Foundation approves one; it must not invent or implement a
competing RACI lifecycle API.

The required handshake is:

1. Platform Core requests or coordinates a lifecycle action.
2. RACI performs only its bounded-context validation and required work.
3. RACI returns its canonical readiness/recovery result and immutable evidence
   where applicable.
4. Platform Core evaluates aggregate platform state.
5. Platform Core authorizes resume, continues rollback, or safe-stops.

For backup, restore, migration or repair, RACI validates policy and RoleBinding
consistency, authorization lifecycle state, evidence integrity, tenant
isolation, version compatibility and required persistence state. The result
returns to Foundation before Foundation decides whether governed operations may
resume. No RACI-governed operation resumes before both required Platform Core
and RACI validation gates pass.

Initialization or migration failure, incompatible Platform Core/RACI versions,
partial RACI upgrade, restore-validation failure, evidence inconsistency,
tenant-isolation failure, or unavailable required RACI authoritative state all
keep governed operations unavailable and make Platform Core readiness reflect
the failure. There is no silent degraded authorization mode or bypass
authorization. RACI contributes its failure result and retains immutable
evidence where applicable; Foundation owns rollback or safe-stop coordination.
Technology-dependent recovery implementation remains behind T097–T105 as
applicable.

The task dependency chain is T106 approved Foundation contract → T004 RACI
contribution ports → T091 bounded RACI validation adapter → T068 RACI readiness
composition → T092 migration/recovery validation and integrated Platform
Core/RACI recovery exercise → T096 pre-exposure evidence. T092's
resume-eligibility evidence informs the Foundation decision and does not itself
authorize resume.

## Phased Delivery

1. **Design and boundary verification**: Complete research, data model, OpenAPI
   contract and quickstart. Confirm no shared authoritative state, prohibited
   dependency direction or implicit Foundation/RACI authority assumption.
2. **Policy and request planning (US1–US3)**: Establish versioned policies,
   role bindings, risk classification, governed-operation registration and
   deterministic authorization plans. Test scope inheritance and missing
   responsibility fail-closed behavior.
3. **Responses and authorization lifecycle (US4–US6)**: Add approval, consultation
   with policy-defined deadlines, request state transitions, duplicate response
   handling, expiry/staleness, concurrency and pre-execution revalidation.
4. **Delegation, notice, evidence and emergency access (US7–US10)**: Add bounded
   delegation, policy-based notifications, immutable reconstruction evidence and
   break-glass with review obligation. Preserve Foundation audit and IAM authority.
5. **Agent/channel and Platform Core integration (US11–US12)**: Add contract-backed
   explanatory access and capability composition, lifecycle/readiness gates,
   canonical synchronous cross-context access, applicable event publication and
   consumption, projections and isolation certification. Activate only after all
   applicable gates pass.
6. **Release evidence**: Run all feature and constitutional gates, recovery and
   cross-channel tests, and deployment-specific capacity/recovery checks. Tests
   accompany each preceding increment; this phase does not defer test creation.

## Validation Strategy

- Map all 56 functional requirements and 16 success criteria to story scenarios,
  contract operations, data-model invariants and focused validation. Preserve the
  feature specification's explicit mappings; add contract/architecture tests for
  FR-042–FR-056 and SC-010–SC-016.
- For US1–US3, test policy versioning, scope precedence, registration, deterministic
  resolution, unresolved bindings and mandatory higher-scope controls.
- For US4–US6, test eligible and rejected responses, duplicate submissions,
  policy-defined consultation expiry, invalid transitions, changed inputs, expired
  or revoked authorization, concurrent approval/cancellation/execution and
  at-most-once execution.
- For US7–US10, test delegation scope/expiry/revocation, notification visibility
  and retry, reconstructable evidence, tenant-scoped evidence access, emergency
  justification/expiry/notification and retrospective review.
- For US11–US12, test MCP composition through the same authoritative capability,
  Gateway bypass denial, Application-level revalidation, in-process invocation
  parity, readiness under unavailable/incompatible RACI, safe upgrade/rollback,
  recovery evidence consistency and shared-physical-persistence isolation.
- Test event identity/version/tenant/correlation/trace metadata; internal
  Domain-Event mapping; atomic state-plus-Outbox acceptance; at-least-once
  duplicate delivery; consumer-owned idempotency; observable retry/replay/dead-letter
  outcomes; and declared ordering behavior for each event contract.
- Test projections as RACI-owned, tenant-isolated and non-authoritative; verify
  stale, incompatible-version, replay/rebuild and unavailable-source behavior.
  When current source state is inherently required, verify that authorization uses
  the canonical synchronous capability and never a stale projection.
- Run architecture checks that reject Domain/Application dependencies on
  infrastructure/vendor models and reject cross-context persistence, repository,
  ORM, migration, private-service or broker bypasses. Verify logical isolation
  when physical PostgreSQL infrastructure is shared.
- Validate the OpenAPI contract, request/response/error behavior, supported-version
  compatibility, idempotency and concurrency preconditions. For each implemented
  channel, verify equivalent authorization, tenant, validation, audit, error,
  correlation and trace behavior before exposure; do not require absent channels.
- Verify encryption/classification/retention/access controls for applicable
  sensitive primary data, projections, backups, restores, exports, archives,
  analytics and persisted dead-letter copies. Validate Constitution coverage
  thresholds independently by layer and criticality.
- Use deployment-defined workload and recovery objectives; report conditions and
  evidence without asserting universal latency, capacity, freshness, RPO or RTO.

## Operational Risks

- Treating IAM eligibility or RACI assignment as sufficient alone would collapse
  the authority boundary; require both applicable Foundation checks and RACI
  governance before execution.
- A race between revalidation and execution may authorize changed state; preserve
  atomic preconditions and concurrency semantics in the canonical capability.
- Consultation deadline expiration can race a response; ensure one attributable
  terminal/pending outcome and never interpret silence as consent.
- Duplicate or out-of-order Integration Events can repeat or regress effects;
  use consumer-owned idempotency and each event contract's declared ordering rules.
- A RACI outage or incompatible upgrade can leave a route apparently available;
  readiness and Application decisions must deny governed execution regardless of
  Gateway or channel state.
- A projection may be stale or incomplete; current authoritative data requires a
  synchronous capability, otherwise apply its declared stale and rebuild behavior.
- Shared physical PostgreSQL can become hidden shared authority; enforce separate
  ownership, identities, migrations, tenant controls, auditable access and extraction
  readiness.
- Notification delivery failures must remain observable and retryable; never
  report delivery or approval based on an attempted notification.
- Evidence copies, exports and recovery artifacts can weaken privacy/classification;
  preserve the Foundation's audit, tenant, retention and sensitive-data controls.
- Premature service extraction, Gateway product selection or database topology
  selection can create unnecessary coupling; require the applicable ADR or deployment
  decision rather than encode it in RACI Domain/Application contracts.

## Project Structure

### Documentation

```text
specs/002-raci-authorization-governance/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── README.md
│   └── openapi.yaml
└── checklists/
    └── requirements.md
```

### Source Code

```text
src/
├── contexts/
│   └── raci-authorization-governance/
│       ├── domain/
│       ├── application/
│       │   ├── commands/
│       │   ├── queries/
│       │   ├── handlers/
│       │   └── ports/
│       ├── presentation/
│       │   ├── api/
│       │   ├── mcp/             # only if agent exposure is implemented
│       │   └── event-consumers/
│       └── infrastructure/
│           ├── persistence/
│           ├── messaging/
│           └── audit-adapters/
└── composition/
test/
├── unit/
├── integration/
├── contract/
├── architecture/
├── security/
└── e2e/
```

**Structure Decision**: Use the Constitution's context-first layout with
Domain, Application, Presentation and Infrastructure boundaries inside the RACI
bounded context. Keep each adapter and persistence implementation private.
Platform Core integration targets only canonical Application capabilities;
Infrastructure models, repositories, migrations and broker/Gateway vendor models
do not cross the bounded-context boundary. The tree describes planned locations,
not existing implementation files. It does not prescribe a Gateway product,
physical database topology or separate service deployment.

## Complexity Tracking

No Constitution exceptions have been approved.
