# Implementation Plan: Platform Core Foundation

**Feature**: `001-platform-core-foundation` | **Date**: 2026-11-24 | **Spec**: [spec.md](./spec.md)

**Git branch at planning**: `005-sync-module-data-sovereignty`.

## Summary

Plan a contract-first, multi-tenant modular monolith for tenant and identity management,
provider-neutral Platform Notification, governed synchronous APIs through the Platform
API Gateway, asynchronous Integration Events through the Platform Event Bus, reviewed
module lifecycle, configuration, governance, documentation and developer portals, and
an extension SDK. Module-owned contracts remain independent of Gateway product and
deployment topology. Dependency Inversion and module-owned private data apply to Core
and all modules. Every implemented channel is subject to pre-exposure and revalidation
gates. Parent-child relationships are organizational only; delegated child
administration requires an explicit scoped grant and executes in child tenant context.
The Platform Operator creates root and child tenants in v1, suspends and reactivates
tenants, and bootstraps the initial Tenant Admin when none exists; non-admin users do
not by themselves prevent bootstrap. `ChildProvisioningRequest` is a current,
internal Foundation Application capability through which an authorized Tenant Admin
may record child-provisioning business intent; it does not create or authorize the
child, reserve identity or resources, or expose an external channel. The separately
authorized Platform Operator `createTenant` operation remains the sole authoritative
tenant-creation operation. Business modules and a general administrative dashboard
are out of scope.

## Technical Context

**Language/Version**: Node.js 22+ and TypeScript 5+ with constitution-mandated strict
compiler options, including `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`.

**Primary Dependencies**: The frozen Constitution's existing stack constraints are
Node.js 22+, TypeScript 5+, NestJS with Fastify, PostgreSQL, Prisma, Redis,
OpenTelemetry, RabbitMQ as the expected initial broker, and Docker with Kubernetes
readiness. JWT/refresh-token support and external secret management follow the
specification. RabbitMQ is behind the Platform Event Bus contract. EMAIL uses a
provider-neutral Application-owned delivery port. These are existing mandates, not
new choices made by this plan. The concrete Gateway product remains subject to
G-GATEWAY-001; no product is selected. No delivery provider, template engine, key
manager, exporter/backend, or deployment orchestrator is selected. Kafka is not a
transparent substitute for the expected initial broker. Framework, ORM,
broker client, Gateway product, and provider APIs remain in Infrastructure adapters.

**Storage**: PostgreSQL and Prisma are existing stack constraints; Redis is required
for applicable cache/session/rate-limit roles. They do not determine physical
database/schema/cluster topology, private-boundary layout, transient-state key format,
idempotency mechanism, or key management. Every bounded context owns its persistence
port, private authoritative state, migration authority and runtime identity; shared
physical infrastructure grants no cross-context access. Tenant predicates and
row-level security apply where required by the existing design. Tenant-keyed transient
state must identify its owner, scope, allowed data, authoritative/derived status,
lifetime source, invalidation, recovery, security/classification, observability and
consistency semantics before implementation. Module-owned Outbox, consumer-owned
Inbox/idempotency state where applicable, Notification delivery/attempt state, audit
records, and event obligations remain within their owners' boundaries. The
implementation sequence is Application-owned persistence ports, a technology-neutral
private persistence model, accepted G-PERSIST decision evidence, then Infrastructure
adapters and owner-controlled migrations; Prisma remains Infrastructure-only. The
database-versus-schema/topology decision is gated before provisioning. Unprocessed
delivery obligations are never discarded by retention or uninstall.
The Event Bus Outbox uses a persisted claim lease owned by the Event Bus, with attempts
consumed atomically at claim, token-fenced completion, database-clock expiry, and
retained terminal failures (`publish_failure`,
`lease_expired_budget_exhausted`, or `invalid_payload`). Every completion/failure
transition is fenced by the current claim token. The lease migration is Event Bus-owned
and follows the existing migration sequence. This design and C0 are implemented in
commit `ae8c216e93f2e8871421e6236cd23f6bdf6389a5`; independent review D10 FAIL formal
reclassified PASS_WITH_FINDINGS by human; `/speckit-converge` pending. Lease duration and
broker confirmation timeout are explicit deployment-configured values with no production
defaults; startup validates that the lease exceeds the timeout plus margin. The committed
broker adapter returns `RABBITMQ_CONFIRMATION_TIMEOUT` after the configured wait. Test results are reported by the developer on commit `ae8c216e93f2e8871421e6236cd23f6bdf6389a5` and were not reproduced by the reviewer.

**Testing**: Unit, real-adapter integration, OpenAPI/JSON Schema contract, architecture,
cross-channel security, concurrency, recovery, accessibility, performance, and end-to-end
tests. Notification certification adds positive and negative evidence for provider-neutral
delivery facts, authority boundaries, and the prohibition on delivery/open telemetry
mutating consumer business state; these gates are independent of coverage percentages.
Jest and Supertest are candidate tools from the existing plan; confirm package selection
when implementation is scaffolded. CI independently enforces the Constitution v2.4.1
targets: Domain and Application each 85%, critical Domain and Application each
95%, Infrastructure 70%, Presentation 60%, and generated-feature unit tests 85%.
Security/authorization code receives 95% when classified in a critical Domain or
Application scope; there is no blanket 95% target for all security code.

**Target Platform**: Docker-compatible deployment and Kubernetes readiness are existing
constraints. This plan does not select Kubernetes, a cloud provider, or deployment
topology. TLS and externally managed secrets remain required.

**Project Type**: API-first modular monolith with bounded contexts, a governed Gateway,
and governed MCP, CLI, portal, SDK, and automation adapters. REST is the default
external API style; an alternative protocol requires an ADR and equivalent
machine-readable contract. Notification API and other channel exposure are conditional;
the in-scope Application capability does not imply a new external route. No business
module is implemented in this feature.

**Performance Goals**: Use the applicable measurable criteria in SC-001–SC-005,
SC-009–SC-011, and SC-014 with their stated thresholds and qualifiers. Each production
deployment must define and test its workload, tenant-count/profile, concurrency,
latency/throughput objectives, availability, saturation limits and recovery objectives.
There is no platform-wide active-tenant cap or universal capacity target. Capacity may
change through approved deployment configuration without business-domain redesign
where feasible; the specification does not promise unlimited scale or zero-code
evolution for new platform capabilities. Establish test conditions before implementation
and make no unverified performance claims.

**Constraints**: Tenant isolation, delegation, and authorization fail closed; source
dependencies point inward; module and Core contracts are independently owned; external
business routes use the governed Gateway; control-plane outages retain only the last
validated route configuration and pause route changes while application capabilities
fail closed when disabled or unavailable. Audit is immutable; only exact
operator-reviewed artifacts can be installed; reviewer/approver separation follows
deployment policy; event delivery is at least once with idempotent effects and no
historical backfill to new subscriptions; failed optional modules and their dependents
stay unavailable without stopping unaffected modules; uninstall remains pending while
assigned events are unprocessed; database URL changes are staged until restart; the
in-scope documentation and developer portals meet WCAG 2.2 Level AA. Notification
uses governed logical recipients, authoritative tenant/scope and classification, truthful
provider-neutral lifecycle outcomes, existing audit/readiness/persistence governance,
and safe templates/action links. Providers supply transport facts only. Open tracking is
optional telemetry, never human receipt or business authority. Tenant Admin user
deactivation immediately invalidates all of that user's access/refresh tokens and
sessions, blocks new authentication, and retains the account/audit history. Developer
API credentials are limited to authorized developer/extension tooling and MUST NOT
invoke tenant business capabilities or substitute for tenant identity/RBAC. Notification
callers cannot select or impersonate recipients, substitute physical addresses, choose
providers, bypass governed templates/action links, or downgrade authoritative
classification; denied choices fail closed and remain auditable.
Compliance validation uses the platform's stated standards; no additional external
compliance framework is assumed.

**Scale/Scope**: Foundation only. Startup with 10+ modules and governance checks for
50+ modules are explicit test cases, not production capacity commitments. V1 sets no
platform-wide active-tenant limit; each deployment documents and tests its capacity,
workload and concurrency profile. Each production deployment defines and tests its
own recovery objectives; v1 sets no platform-wide numeric data-loss or
restoration-time target.

## Constitution Check

**Initial architecture gate: conditional pass.** No Constitution exception is proposed.
The tenant-provisioning and user-deactivation clarifications are resolved; implementation
and release remain subject to the applicable design, test, and operational gates below.

- Use the contract-first sequence: resource/capability model, canonical API contract,
  application port/use case, inbound adapter, contract/architecture tests, Gateway
  publication, then agent and presentation channels where applicable.
- REST is the default external API style and uses OpenAPI. An alternative synchronous
  protocol requires an ADR and equivalent versioned machine-readable contracts.
- Each module owns its canonical API and business semantics; Platform Core governs
  external Gateway publication and never implements module business capabilities.
  Modules without external synchronous capabilities need no artificial API.
- External business routes are Gateway-only; Gateway acceptance is not authoritative
  authorization. Application capabilities revalidate identity, tenant, policy, and
  authorization and fail closed.
- A data plane may use its last successfully validated routes for available
  capabilities during control-plane outage; route changes pause and application
  authorization remains authoritative.
- Every implemented channel must pass its applicable contract, architecture, security,
  governance and channel compatibility gates before new or materially changed
  capability exposure; failed, missing, expired or stale gates prevent activation.
  MCP compatibility permits composition, and absent channels are not required.
- Dependency Inversion applies uniformly to Platform Core and every module. Inner layers
  own meaningful capability ports; infrastructure adapters implement them. No vendor
  or concrete infrastructure dependencies leak into Domain or authoritative Application
  code.
- The Platform Event Bus remains the only governed asynchronous cross-module channel.
  Outbox publication, at-least-once delivery, idempotency, and assigned-delivery
  obligations remain intact.
  An event or asynchronous message contains only fields required by at least one
  documented authorized consumer, required canonical envelope metadata, and fields
  permitted by applicable classification, privacy, and tenant policy. Every
  non-envelope field needs a documented consumer or governance justification;
  unjustified fields are excluded. This rule does not create a Child Provisioning
  event without a current consumer need.
- Platform Notification is an Application capability: consuming contexts own intent
  meaning and business consequences; Notification owns provider-neutral delivery facts;
  providers supply transport only. Invocation must preserve authoritative recipient,
  tenant, provider, template, action-context and classification controls and fail closed.
- Notification states report only evidence-supported facts. Acceptance, queueing,
  submission, provider acceptance, delivery and unknown/indeterminate remain distinct;
  no human-received state is introduced. Delivery/open tracking is neither identity nor
  business authority, and cannot mutate consumer state. Optional open telemetry is not a
  required feature.
- Notification certification requires positive evidence for truthful state reporting
  and authenticated consumer-owned business actions, plus negative evidence for
  prohibited state promotion, authorization and consumer-state mutation. These gates
  block independently of coverage.
- Module Autonomy & Data Sovereignty requires one authoritative owner per business fact,
  independently governed private persistence, owner-controlled migrations and credentials,
  explicitly derived local projections, and publisher/consumer ownership of Outbox/Inbox.
  Shared physical infrastructure never weakens logical or tenant isolation.
- Tenant operations, delegated grants, audit, channel adapters, reviewed-code
  lifecycle, security, and resilience preserve their constitutional controls.
- Unit, contract, architecture, integration, E2E, security, authorization, tenant
  isolation, lifecycle/recovery, migration, Notification, and applicable module
  certification suites remain independently blocking. CI independently enforces
  Domain >=85%, critical Domain >=95%, Application >=85%, critical Application >=95%,
  Infrastructure >=70%, Presentation >=60%, and each generated feature's unit tests
  >=85%; it reports each scope and fails any missed threshold. Coverage is not averaged
  across layers and cannot substitute for a passing test suite or boundary gate.
- The [requirements checklist](./checklists/requirements.md) is not in this planning
  operation's edit scope. It retains stale assertions for 15 stories, FR-001–FR-121,
  SC-001–SC-073, and Constitution v2.3.0. Leave its text and checkbox states unchanged;
  resolve those metadata assertions in the later checklist gate.
- **Tenant-provisioning authority**: User Story 1 maps the Organization Administrator
  persona to the platform-global Platform Operator for tenant provisioning,
  suspension/reactivation, and initial Tenant Admin bootstrap, not to a new role.
  The operator creates root and child tenants in v1, suspends and reactivates tenants,
  and bootstraps the initial Tenant Admin when none exists; non-admin users do not
  by themselves prevent bootstrap. A Tenant Admin cannot create a root tenant.
  `ChildProvisioningRequest` is a current, internal Application capability. Submission
  requires an authenticated principal with a valid session, authoritative tenant
  context, applicable Foundation IAM/RBAC, and Tenant Admin authority under policy.
  Requester and parent tenant are derived from that authority, never caller input.
  The application flow is authenticated Tenant Admin → inbound Child Provisioning
  Application port → authoritative Application capability → inward-owned persistence
  and evidence ports → Infrastructure adapters. It supports submitting a request,
  obtaining internal request state, withdrawing an open request, recording a governed
  not-approved outcome, and correlating an independently created tenant to record
  fulfillment. It defines no external controller or public endpoint, and submission
  never invokes `createTenant`.

  The request records business intent only. `creationAuthorized` remains `false`;
  the request creates no tenant, authorizes no tenant creation, reserves no tenant
  identity, slug, namespace, or capacity, and allocates no infrastructure. Cross-tenant
  attempts without explicit Platform authority fail closed, have zero accepted-request,
  reservation, or tenant-creation effect, and retain attributable denial evidence.
  The separate `createTenant` operation is the sole authoritative Foundation
  tenant-creation operation and executes only under applicable Platform Operator
  authority. Request acceptance, existence, or fulfillment is not creation authority.
  `CLOSED` is terminal and has exactly one outcome: `NOT_APPROVED`, `WITHDRAWN`, or
  `FULFILLED`. Fulfillment is recorded only after the separate `createTenant` succeeds,
  the resulting Tenant is identified, and authoritative correlated evidence exists.
  Any future delegated child-creation policy remains separate and explicitly governed.

### Post-design assessment

**Conditional design pass.** The design must preserve child-owned delegated access,
digest-bound review and approval, WCAG 2.2 AA, deployment-specific recovery and capacity,
delivery obligations, module-owned contracts, data sovereignty and uniform Dependency
Inversion. It must also cover session-scoped revocation, tenant-qualified identity,
sensitive-data protection and channel exposure gates. No Constitution exception is
proposed. The implementation and evidence described below remain release prerequisites,
not claims of completed tests.

### Decision-gate discipline

The full gate records, owners, reviewers, alternatives, constraints, required evidence,
stopping conditions, and blocked implementation are in [research.md](./research.md).
These stable gates are prerequisites, not technology decisions made by this plan:

| Gate | Decision boundary | Downstream work blocked until evidence is accepted |
|---|---|---|
| G-PERSIST-001 | Private-state/AuditRecord topology and enforceable ownership | Physical provisioning, persistence/audit adapters, migration layout |
| G-PERSIST-002 | Owner-controlled migration and recovery lifecycle | Migration tooling, ordering, upgrade/rollback implementation |
| G-PERSIST-003 | Tenant-keyed transient-state ownership and lifecycle | Cache/session/rate-limit key and invalidation implementation |
| G-PERSIST-004 | Idempotency mechanism, replay, terminal concurrency, and retention | Stateful idempotency/replay, terminal-concurrency implementation, and Outbox/Inbox integration |
| G-PERSIST-005 | AES-256 key custody, rotation, revocation, and recovery | Encryption/key integration and protected-copy implementation |
| G-PERSIST-006 | Deployment-specific backup/restore and recovery evidence | Production backup/restore configuration and readiness sign-off |
| G-IDENTITY-001 | Session-revocation and atomic uniqueness mechanisms | Revocation adapter and uniqueness implementation |
| G-GATEWAY-001 | Concrete Gateway product and control/data-plane topology | Product adapter, route configuration, production deployment |
| G-EVENT-001 | RabbitMQ-backed Event Bus topology and operations | Production broker topology, subscription provisioning, replay operations |
| G-OBS-001 | OpenTelemetry collection/export and deployment observability | Exporter/backend-specific instrumentation, dashboards, alert rules |
| G-DEPLOY-001 | Workload/capacity and service-objective profile | Production sizing, capacity claims, deployment acceptance thresholds |
| G-RESILIENCE-001 | Deployment-specific failover and recovery procedures | Production failover/restore settings and recovery runbooks |
| G-NOTIF-001 | Provider routing and failover policy | Provider adapter routing/failover configuration |
| G-NOTIF-002 | Safe template rendering implementation | Rendering-engine selection and engine-specific implementation |
| G-NOTIF-003 | Necessity and governance of optional telemetry | Tracking collection and telemetry schema, if any |
| G-NOTIF-004 | Deployment/channel retry, timeout, and retention values | Numeric operational settings and provider-specific retry configuration |
| G-NOTIF-005 | Whether an independent consumer needs a delivery event | Event contract/publication only if a real consumer is approved |
| G-COMPLIANCE-001 | Applicability of any future additional external framework | Framework-specific controls or certification claims only if required |

Constitution/specification-mandated stack constraints are not reopened by these gates.
Each gate must close with the prescribed evidence before its blocked implementation
begins. Normative behavior, schemas, provider-neutral contracts, and architecture tests
may be developed before a mechanism gate closes, provided they do not encode a deferred
technology choice.

The planning artifacts require syntax parsing, local-reference resolution, schema
validation against OpenAPI 3.1 / JSON Schema Draft 2020-12, and validation of fixtures,
operation mappings, and required headers. Structural parsing or fixture checks alone
are not semantic conformance evidence. No external operation may be exposed until its
machine-readable contract and semantic contract tests pass. No Notification REST
operation is added by this plan: the specification makes external exposure conditional,
and no consumer requirement currently justifies an Integration Event for delivery
outcomes. The Notification Application contract describes synchronous intent
acceptance/rejection and authorized provider-neutral status access without implying an
HTTP route. The current Child Provisioning Application capability is internal only:
no REST or other external channel is implied, and actual child creation remains the
separate Platform Operator-authorized `createTenant` operation.

## Authoritative Planning Baseline and Task Gate

The current [specification](./spec.md) is the normative source for US1–US16,
FR-001–FR-160, and SC-001–SC-089. User Story 16 is the independently testable
Platform Notification scenario. The specification also makes Child Provisioning a
current internal Application capability without external exposure. This plan records
architecture, implementation boundaries, validation, and decision gates; it does not
replace or weaken the specification's normative behavior. Detailed Notification
requirements remain in FR-122–FR-157, Child Provisioning requirements in
FR-158–FR-160 and SC-084–SC-089, canonical data semantics in
[data-model.md](./data-model.md), and interactions in [contracts/](./contracts/).

The [task backlog](./tasks.md) is reconciled as T001–T155: US1–US16 are represented,
FR-001–FR-160 are mapped exactly once, and SC-001–SC-089 are classified exactly once.
T155 is the independent release-blocking architecture review. Planning and traceability
reconciliation do not establish that tasks have been executed or completed, runtime
evidence exists, or release readiness has passed.

**Release gate: BLOCKED pending implementation evidence.** The design artifacts and checklist do
not demonstrate that application code, security, architecture, contract, accessibility,
recovery, or cross-channel tests exist or pass. Establish performance test conditions
before treating the stated thresholds as verified.

## Design and Delivery Approach

1. Define canonical, versioned resource and operation contracts. Platform Core owns its
   platform contracts; each module owns its own synchronous API contract, request,
   response, and error semantics. Authentication bootstrap validates credentials
   without requiring a pre-existing access token.
   Platform-scoped operations require explicit platform authority; tenant-scoped
   operations enforce tenant identity and permissions on every channel. Under the
   v1 policy, Platform Operator authority is required for root and child creation,
   suspension/reactivation, and initial Tenant Admin bootstrap. The current internal
   ChildProvisioningRequest records business intent only and does not create tenants
   or confer authority. Define Notification intent acceptance and authorized status-
   query semantics at the Application boundary; define an external contract only if a
   real exposure requirement is approved.
2. Implement context-specific use cases and inner-owned capability ports, then inbound
   API adapters and outbound infrastructure adapters. Apply Dependency Inversion to
   Core, every module, and standalone extensions without creating artificial ports for
   pure domain collaborators. Put EMAIL delivery behind the inner-owned Notification
   port and provider-specific translation in Infrastructure. Use the same guards and
   application controls for direct in-process adapters as for HTTP, without mandating
   loopback HTTP calls.
3. Use PostgreSQL tenant predicates and row-level security, with transaction-scoped
   tenant context; validate pooled-connection reuse and isolation in integration tests.
   A global path must be explicit, separately authorized and audited.
4. Model the tenant hierarchy separately from authorization. A child tenant's
   authority creates/revokes a scoped grant for its direct parent. Revalidate each
   grant per operation, intersect it with the actor's permissions, run all child data
   access under the child tenant context, and retain parent actor/grant attribution in
   audit. Do not infer access from ancestry or make grants transitive.
5. Persist business changes and outbox records atomically. Use RabbitMQ behind a port
   and stable event identities for idempotent subscribers. The Event Bus Outbox uses
   the approved persisted claim lease: claims atomically consume attempts, completion
   is fenced by the current claim token, and expired exhausted claims become retained
   terminal failures. Delivery remains at least once, without exactly-once claims. A
   new subscription receives no historical events, while already-assigned delivery
   obligations remain subject to governed retry/replay and survive archive or module
   drain. Eligible claims order by `created_at`; no global order is guaranteed unless
   the specification requires it.
6. Accept authenticated partner release submissions without core-repository access;
   compute and retain the exact artifact digest. Record review and approval as distinct
   attributable decisions; at approval, enforce the deployment's reviewer/approver
   separation policy and capture both identities and its policy version. Publication
   and installation revalidate the active approval for that exact digest. Validate
   manifests and dependency graphs before activation. Shared deployments have
   tenant-owned enablements; removing one tenant's enablement must not stop another
   tenant's modules. Failed optional modules and their transitive dependents remain
   unavailable. In-process module boundaries are not a hostile-code sandbox.
   The submission starts `pending_review`; only a Platform Operator may transition it
   to `approved` after positive review and separate approval, or to `rejected` after
   a negative decision, revoke a pending, approved or published submission, or publish
   an approved submission after manifest validation and active exact-digest approval.
   `rejected` and `revoked` are terminal, and a resubmission or changed approved
   artifact is a new submission. Review, approval, publication and revocation use
   the current submission version and applicable idempotency controls; an invalid
   transition returns 409 `lifecycle_conflict`, while stale or missing `If-Match`
   returns 412 or 428, respectively, without mutation.
   Persist immutable, redacted transition evidence. Submission approval and catalog
   publication do not replace separate certification, installation, route lifecycle
   or mandatory channel-exposure gates; revoked exposure is reconciled without
   discarding assigned delivery obligations.
7. Resolve configuration by source priority, then scope specificity. Changes to a
   database URL are validated and staged until restart. Keep secrets in external
   management and out of configuration audit payloads; authorize and audit developer
   credential issuance only for governed developer/extension tooling, expose its secret
   only once and store a verifier or secret reference.
8. Release channel adapters only after their underlying canonical contract and controls
   exist. Include documentation and developer portals, conforming to WCAG 2.2 Level AA;
   apply the same Application capability and pre-exposure gates to any Notification
   channel actually exposed. Exclude a general admin dashboard. Do not implement the
   separate feature 002 RACI workflow as part of this foundation.
9. Authenticate using short-lived JWT access tokens and refresh tokens. Authorize in
   shared application capabilities, not only controllers; use explicit errors, input
   validation, output encoding, transport encryption and encryption of sensitive data
   at rest. Record immutable, redacted audit evidence and propagate correlation and
   trace context across every channel and message. Tenant Admin deactivation rejects
   future authentication and immediately invalidates all of that user's sessions'
   refresh and already-issued access tokens while preserving account and audit history.
10. Put infrastructure and external integrations behind ports and adapters with bounded
   timeouts, retries, circuit breakers and bulkheads. Do not convert an unavailable
   security, audit or tenant control into a successful operation.
11. Before each production deployment, document its measurable data-loss and
    restoration-time objectives and validate them with recovery tests. Do not introduce
    a platform-wide numeric objective; define operational ownership, test type and
    cadence per deployment.
12. Publish externally consumable business APIs exclusively through the governed
   Platform API Gateway. Platform Core owns the Gateway-management application port;
   a product-specific infrastructure adapter performs route registration, update, and
   withdrawal. Gateway configuration owns edge policy, not business semantics,
   application authorization, tenant authorization, or domain rules. Select a mature
   Gateway product only through an ADR; no product is selected.
13. Gate Gateway route creation, publication and activation, new API versions and
   changed contracts on all mandatory applicable tests and lifecycle checks. Treat
   Gateway publication as a lifecycle with contract, version, compatibility,
   availability, and observable outcome checks. During control-plane outage, retain
   the last validated data-plane routes only for available capabilities, pause route
   changes, fail closed for disabled or unavailable application capabilities, and
   surface discrepancy and recovery. Do not bypass the Gateway through module
   listeners or claim an unconfirmed publication or withdrawal succeeded.
14. Each bounded context owns its authoritative data, private persistence adapters and
    credentials or equivalent identities, migrations and Outbox; consumer Inbox and local
    projections remain consumer-owned. Explicitly classify projections as derived, track
    their source/version/tenant and protect them against duplicate events. Each applicable
    module design defines consistency expectations, stale/unavailable-source behavior,
    incompatible versions, replay, reconciliation, rebuild and observable health without
    imposing a universal freshness target. Never use
    another module's database, schema, repository, ORM, migrations or privileged runtime
    credential as an integration contract. Record the physical-isolation ADR before
    provisioning; shared PostgreSQL is acceptable only with enforceable logical ownership.
15. Enforce deployment-wide case-insensitive slug uniqueness and tenant-qualified,
    case-insensitive e-mail uniqueness atomically, including concurrent writes. Require
    tenant-qualified sign-in. Choose and document normalization and storage comparison
    before implementation rather than assuming application checks prevent races.
16. Associate access and refresh tokens with a session. Logout invalidates that session's
    refresh tokens and immediately rejects its already-issued access tokens for subsequent
    requests, without invalidating other sessions. Authorization fails closed when
    required current session status is unavailable. Select revocation persistence,
    consistency, failure handling and retention before implementation.
17. Deny suspended tenants' initiated business operations. Allow explicitly authorized
    background work and maintenance under the affected tenant context, with isolation,
    audit and delivery obligations intact; decide how that authorization is enforced
    before implementing the worker paths.
18. Complete canonical contract and architecture tests, then applicable security,
    governance and channel compatibility tests before exposing or materially changing
    any capability. Validate API, MCP, CLI, GUI, SDK, automation and external
    integrations only where implemented. MCP compositions preserve canonical semantics;
    cross-channel tests reject privileged bypass. Invalidate eligibility on relevant
    contract, policy, tenancy, certification or lifecycle changes; failed, stale, expired
    or missing gates block activation, and existing exposure is withdrawn, disabled or
    reconciled under FR-078 and FR-090. Last-validated Gateway outage behavior cannot
    activate new or changed routes or versions.
19. Define each applicable state-changing contract's idempotency, operation identity,
    duplicate/retry, concurrency, stale/conflict and error behavior. Use a governed
    protection only where needed; do not require idempotency keys for every operation.
    Preserve classification, tenant controls and AES-256 protection for applicable
    sensitive persisted state and copies, with the encryption mechanism selected later.
20. Keep Notification acceptance, queueing, provider submission, provider acceptance,
    evidenced delivery, retryable/terminal failure and unknown/indeterminate distinct.
    Preserve the strongest fact supported by evidence; ambiguous and timeout outcomes
    are not success. No human-received canonical state is introduced. Delivery/open
    telemetry is not identity, approval, acknowledgment, consent, authorization, or
    consumer business-state input. Consuming contexts retain business obligations and
    actions; Notification owns delivery records, attempts and retry state. Require
    positive tests for truthful state reporting and authenticated business actions
    through the consuming context's Application capability, and negative tests for
    prohibited state promotion, authorization and consumer-state mutation. These gates
    block independently of coverage.

## Phased Delivery

1. **Planning and design**: Reconcile the current specification, frozen Constitution,
   research, data model, and canonical contracts. Tenant-provisioning authority is
   specified: the current internal Tenant Admin request is non-authoritative, while actual
   child creation remains Platform Operator-only in v1. Close each applicable decision
   gate before its blocked technology-dependent implementation. Record deployment-owned
   retry/dead-letter policy, capacity, and recovery objectives without introducing
   universal numeric values.
2. **Foundation and identity**: Establish context boundaries, tenant isolation,
   session-aware authentication, audit, configuration and observability with their
   unit, contract and integration tests.
3. **Module and event boundaries**: Implement reviewed module lifecycle, ownership
   certification, local persistence, event contracts, Outbox and idempotent subscribers;
   verify sovereignty and tenant isolation with architecture and integration tests.
4. **Governed exposure**: Implement canonical capability adapters, Gateway publication
   and applicable channels, including Notification only where an exposure is required;
   require pre-exposure and revalidation evidence, channel compatibility and lifecycle
   recovery tests before activation.
5. **Release evidence**: Verify independent coverage and test gates, accessibility,
   deployment-specific performance and recovery objectives, and full end-to-end flows.
   Tests accompany the corresponding implementation rather than being deferred to
   this final phase.

## Validation Strategy

- Map the design to FR-001–011 (tenancy and identity), FR-012–017 (events),
  FR-018–028 (modules and scaffolding), FR-029–039 (configuration and governance),
  FR-040–054 (portals and SDK), FR-055–070 (communication governance and delegated
  tenant access), FR-071–080 (Gateway governance), FR-081–091 (Dependency Inversion,
  certification, channel gates and observability), FR-092–120 (module data sovereignty),
  FR-121 (constitutional test assurance), FR-122–157 (Platform Notification), and
  FR-158–160 (Child Provisioning). Cover all 16 user stories, FR-001–FR-160, and
  SC-001–SC-089. Include explicit acceptance cases for requirements not covered by
  a user-story scenario.
- Verify each tenant operation and asynchronous subscription rejects missing, mismatched
  and unauthorized cross-tenant contexts; test delegated grant creation/revocation,
  scope limits, child-context execution, non-transitivity, suspended/re-parented tenants,
  concurrent requests, and pooled connection reuse.
- Verify API bootstrap, RBAC, platform authority, developer/extension-tooling credential
  issuance/revocation and scope,
  configuration secret redaction, output encoding, transport and at-rest protection,
  audit integrity and correlation/trace propagation. Prove developer API credentials
  are rejected for tenant business capabilities and cannot substitute for separately
  authorized tenant identity or applicable RBAC.
- Verify Platform Operator root and child creation, suspension/reactivation, and
  initial Tenant Admin bootstrap; deny those operations to tenant-scoped roles in v1.
  Deny attempts by a Tenant Admin to grant platform-global authority to itself or
  another tenant role, with no change in effective authority.
  Test bootstrap with no users, with only non-admin users, and with an existing Tenant
  Admin; non-admin users alone do not prevent it, but an existing Tenant Admin does.
  For the current internal Child Provisioning Application capability, verify
  authenticated Tenant Admin authority, authoritative requester and parent context,
  lifecycle/outcomes, idempotency, terminal concurrency, and attributable evidence.
  Prove `creationAuthorized` remains false and the request creates no tenant, reserves
  no identity or resources, and allocates no infrastructure. Fulfillment requires
  evidence of a separately authorized Platform Operator `createTenant` operation.
  Hierarchy and existing child-administration grants do not authorize creation.
  Cover FR-158–FR-160 and SC-084–SC-089 explicitly: verify zero provisioning or
  reservation effects and attributable cross-tenant denials; independently evidenced
  fulfillment; exact replay and conflicting reuse; terminal concurrency and zero
  conflicting losing effects; zero external-channel exposure; and unchanged request
  state and creation authority after Notification outcomes.
- Test duplicate tenant slugs across the deployment and duplicate e-mail within a tenant
  ignoring case, including concurrent writes and separate-tenant accounts; reject
  unqualified sign-in. Verify tenant suspension blocks tenant-initiated operations but
  permits only authorized background processing in the correct tenant context.
- Test two sessions for the same user: logout revokes the targeted session's refresh and
  already-issued access tokens immediately while the other session remains usable.
  Simulate session-status unavailability and verify fail-closed authorization and
  observable failure. Verify Tenant Admin user deactivation revokes all of the target
  user's access/refresh tokens and active sessions immediately, prevents new
  authentication, and retains the account and audit history; deactivation is not
  deletion.
- Verify event outbox crash recovery, duplicate and concurrent deliveries, tenant-scoped
  subscriptions, no historical backfill to new subscriptions, dead-letter recovery,
  retained delivery obligations and uninstall drain.
  Exercise claim-token fencing, lease expiry/reclaim, exhausted-budget promotion, and
  crash windows with PostgreSQL concurrency and a controlled publisher; the S2 regression
  must not depend on an AMQP handshake. Startup must reject lease settings that do not
  exceed the explicit broker confirmation timeout plus margin.
- Verify Notification's authorized intent acceptance, tenant/scope and logical-recipient
  resolution, classification, templates/action links, idempotency equivalence, normalized
  provider-neutral outcomes, bounded observable and attributable retries, terminal
  failure, status access, audit and readiness. Exact NotificationIntent replay must not
  create another obligation; materially different reuse must conflict, and retry must
  not duplicate a consumer business action. Reject arbitrary or impersonated recipients,
  cross-tenant principal/group references, caller-supplied physical-address substitution,
  overridden tenant/platform scope, and unrestricted relay attempts. Test
  accepted/queued/submitted/provider-
  accepted/delivered/unknown as distinct evidence-backed facts, including timeout and
  ambiguous results. Reject classification downgrades and retain denial evidence. Test
  template rejection of missing/undeclared parameters, header injection, HTML/script
  injection, unsafe URLs, and sensitive/secret leakage. Verify action URLs use approved
  hosts/routes, prevent open redirects and permanent authorization credentials, minimize
  sensitive path/query data, carry correlation only, remain compatible with downstream
  authentication, and provide no authentication, session, tenant authority, or business
  authorization. Status queries test request/delivery identity, tenant-scope
  authorization, redaction/classification, correlation/trace, and normalized errors.
  Verify provider-adapter transport uses TLS 1.2+ and certificate validation, with
  Infrastructure-only credentials, rotation, and least privilege. Positive evidence must
  show truthful reporting and authenticated business actions through the consuming
  context's Application capability. Negative evidence must reject provider acceptance as
  human receipt/action, delivery failure as business rejection, delivery/open tracking as
  approval/acknowledgment/consent/authorization, and delivery/open-driven consumer-state
  mutation. Test these as independently blocking certification gates, not
  percentage-coverage proxies.
- Verify open tracking is not required, is not identity or tenant proof, and remains
  optional channel telemetry under tenant, classification, privacy, minimization,
  retention, correlation/trace and authorized-access controls where retained.
- Verify Notification uses existing audit, observability, readiness, persistence,
  Outbox/Event Bus and dead-letter governance as applicable, without a competing
  subsystem or generic exactly-once claim. No provider, external route, tracking
  technology, template engine, token technology, persistence topology or universal
  retry/backoff/timeout/retention value is selected by this plan.
- Verify partner submission, platform-computed digest integrity, separate review and
  approval, same-identity denial only when deployment policy requires it, audit identity
  recording, invalid modules, dependency cycles, failed optional modules and dependents,
  governance upgrades and non-weakening security controls.
- Exercise all FR-019 submission transitions and terminal-state denials, exact retries,
  concurrent updates, stale/missing submission ETags and attributable audit evidence;
  verify new-submission resubmission, gate independence and governed revocation of
  already-published releases.
- Test OpenAPI and integration-event contracts, backwards compatibility, idempotency
  and concurrency. Check equivalent authorization and audit behavior through each
  exposed channel and enforce dependency boundaries with architecture tests.
- Test safe duplicate requests, conflicting concurrent mutations, unsafe retry and
  stale-state errors across applicable contracts. Require MCP semantic contract tests
  where exposed, including compositions, and cross-channel governance tests for the
  channels actually present. For every exposed capability/channel combination, test
  applicable authentication, tenant scope, IAM/RBAC, policy, validation, canonical
  Application semantics, audit/evidence, idempotency, concurrency/preconditions,
  correlation/trace, and error behavior; no GUI or CLI is required only to run these
  tests.
- Test all new or materially changed capability exposures against mandatory contract,
  architecture, security, policy, tenancy and applicable channel gates before activation.
  Reject failed, missing, expired or stale evidence; revalidate changes and reconcile
  invalidated exposure. Verify no new or changed route or version is activated during a
  Gateway control-plane outage.
- Test certification rejection of private-state cross-module reads or writes, shared
  authoritative tables, foreign migrations and overprivileged credentials. Verify
  derived projection ownership, idempotency and tenant/classification propagation,
  Outbox/Inbox ownership, extraction readiness and AES-256 for applicable sensitive
  primary, projection, backup, restore, export, archival and dead-letter persistence.
  Validate each constitutional coverage scope and mandatory test gate independently.
- Verify every externally published business route maps to a module-owned or
  Platform-Core-owned canonical API contract and supported version. Test route
  registration, update, and withdrawal, compatibility rejection, exclusively governed
  Gateway exposure, topology-independent consumers, and the narrowly scoped health
  endpoints. Confirm modules without an external synchronous capability do not acquire
  an artificial API requirement.
- Simulate Gateway control-plane loss with active data planes: previously validated
  routes continue only for available capabilities, route changes pause, application
  authorization denies disabled or unavailable capabilities, and outage/recovery
  status is observable. Verify no module listener, Gateway edge decision, or agent
  channel bypasses application authorization or Gateway governance.
- Run architecture certification against Core and module samples: permit
  Application-owned ports implemented by Infrastructure adapters and governed
  application capability calls; reject prohibited Domain framework/ORM/broker/Gateway/
  provider imports, concrete Application adapter dependencies, vendor-owned ports,
  infrastructure leakage in canonical contracts, and unmanaged routes. Allow pure
  domain collaborators without artificial interfaces.
- Verify the measurable Gateway, Dependency Inversion, observability, and deployment
  outcomes in SC-039–SC-051, including zero unmanaged routes and prohibited dependency
  violations, complete Gateway publication coverage, the product-selection ADR, and
  deployment-specific capacity evidence.
- For SC-003, prepare a clean supported generation workspace with authoritative
  Foundation templates and no prior artifacts for a representative version-controlled
  module fixture. Invoke the canonical scaffold workflow using only declared required
  inputs, then mechanically compare the result with the fixture's authoritative
  applicable artifact inventory: module and Domain/Application/Infrastructure/
  Presentation boundaries, manifest and governed metadata, canonical contract and
  declaration templates, configuration/bootstrap integration points, test structure,
  required documentation/README, and certification architecture/dependency rules.
  Measure from invocation after preparation to successful generation with the inventory
  present; require under five seconds and entry into normal validation/certification
  without manual file creation or edits, registration or dependency-wiring edits,
  hidden allowlist edits, or existing Core Domain/Application source changes. Declared
  business implementation work is not manual scaffold configuration.
- For SC-008, test a valid authorized runtime-reloadable change becoming effective
  without restart, including ordinary business, tenant, and policy values. Check that
  each item's governed schema/policy declares its mode, and only stages for restart
  when its documented Infrastructure or process bootstrap dependency cannot safely
  be replaced in place. A valid staged change preserves the old effective value until
  restart; an invalid candidate never becomes effective. Verify secret redaction in
  captured inputs, outputs, logs, traces, and evidence without selecting a reload or
  configuration technology.
- For SC-010, use a version-controlled corpus and query-to-expected-identifier fixtures
  covering module scaffolding, API-first/Application capability usage, IAM/RBAC,
  tenant context, Event Bus, and module contracts/certification. Include
  `module-scaffolding/quickstart`, `module-scaffolding/template-contract`,
  `api-first/application-capability`, `identity-access/rbac`,
  `multi-tenancy/tenant-context`, `event-bus/publish-and-consume`, and
  `module-governance/contracts-and-certification`. Every query must return an expected
  identifier within the normal user-visible result window in under one second; deny
  cross-tenant/private-scope results and return the documented no-match response for
  an absent topic without fabricated results. Do not select search or ranking technology.
- For SC-012, use the existing type-check/build toolchain to compile positive canonical
  Domain/Application, generated-module, and applicable extension/SDK contract fixtures.
  Require negative fixtures for incompatible request/response shapes, invalid or missing
  required field types, prohibited cross-layer typed dependencies where statically checked,
  and incompatible contract versions where statically detectable to fail static
  validation without reaching runtime. Do not claim static detection of runtime business,
  authorization, network, persistence, schema, or external-data failures.
- For SC-016, use a representative compliant module entering canonical Application
  capabilities through a governed API/channel and existing observability abstractions,
  without operation-specific telemetry calls, provider SDK calls, tracing/metrics
  boilerplate, or vendor-specific observability code. Verify automatically emitted
  success and failure telemetry includes applicable operation/capability and request
  identity, safe tenant/scope, correlation, trace, outcome, duration, and normalized
  failure classification. Prove correlation/trace linkage, redaction of sensitive and
  secret data, no need for vendor instrumentation, and module independence from the
  observability backend; select no vendor or backend.
- Verify the scaffold-to-first valid Integration Event workflow against SC-017, including
  its two-hour completion target in a documented environment.
- Verify a representative external request propagates validated identity, tenant,
  correlation, and trace context across Gateway, inbound adapter, application,
  infrastructure, and applicable event publication without leaking credentials,
  secrets, or cross-tenant data. Keep traffic limits and quotas deployment-policy
  driven unless assigned by policy.
- Exercise the applicable performance criteria under recorded workload and environment;
  include deployment-specific active-tenant capacity and concurrency, without
  introducing a global tenant-count ceiling; document gaps before implementation.
  Verify each deployment's recorded recovery objectives against measured
  recovery-test results without assuming common numeric targets. Gate portal release
  on WCAG 2.2 AA checks, including automated regression tests and human evaluation of
  representative pages and complete flows.
- For each externally exposed operation, require a canonical machine-readable contract
  before controllers/adapters. Contract tests cover request schema, path/query/header
  behavior, response schemas/statuses, Problem/error envelopes, authentication,
  authorization, tenant context, idempotency, If-Match/ETag preconditions where
  applicable, correlation/trace, invalid input, stale state, conflicts, and dependency
  unavailability. Notification and Child Provisioning remain Application capabilities
  without external routes in the current release; Child Provisioning is not exposed
  through REST or another external channel.
- Test standards evolution with a compliant module registration and a standards-version
  update driven through governed metadata, versioned contracts, certification, or
  configuration without edits to existing Core Domain/Application source. Reject or
  lifecycle-gate incompatible modules; verify that no hard-coded module allowlist is
  the extension mechanism. Bound the zero-Core-source-change claim to metadata and
  compatible standards evolution; a genuinely new Core capability requires code.
- Validate every applicable sensitive persisted representation and copy—private state,
  projections, migrations, backups, restores, exports, archives, analytics, Outbox,
  Inbox, and persisted dead-letter payloads—for AES-256 where required, classification,
  tenant isolation, access, retention, disposition, and secret suppression. Validate
  key-management and copy lifecycle only after their decision gates close.
- Treat unit, contract, architecture, integration, E2E, security, authorization, tenant
  isolation, lifecycle/recovery, migration, Notification, and applicable module
  certification suites as independently blocking. Measure the constitutional coverage
  thresholds independently by layer/scope, without cross-layer averaging or substituting
  coverage for a passing suite.

## Operational Risks

- Tenant context must not leak between reused connections, requests or message handlers.
- A parent-child relationship can be mistaken for blanket access. Check an explicit,
  current, operation-scoped grant on every delegated request and use only the child
  tenant context for data access.
- The hierarchy's maximum depth is unspecified. Keep delegation direct and non-transitive;
  do not introduce a numeric depth limit without an approved requirement.
- Idempotency must be durable and atomic with local effects, not merely an in-memory cache.
- A session-status dependency outage must fail closed rather than accept logged-out tokens;
  determine consistency and recovery behavior before implementing session checks.
- Case-insensitive uniqueness needs concurrency-safe storage enforcement and a documented
  normalization policy. Suspended-tenant workers must not inherit blanket authority.
- A module's shared physical database is not a shared business boundary. Choose and
  verify physical topology separately without weakening logical isolation; protect all
  applicable sensitive persisted representations using AES-256.
- A permanently failed subscriber can hold an uninstall pending indefinitely. Alerting
  and authorized recovery are necessary; automatic discarding would violate the selected
  delivery and uninstall requirements.
- A provider response may prove less than a caller expects. Keep provider acceptance,
  delivery and human/business action distinct; fail closed on ambiguous outcomes and
  never let delivery or open telemetry mutate consumer-owned state.
- A standards grace period cannot override mandatory tenant isolation or security.
- Changes to critical infrastructure settings must not be reported as applied before
  restart, and audit records must not expose secret values or issued credentials.
- Module approval can be incorrectly reused across changed artifacts or evade
  separation-of-duties rules; bind decisions to immutable digests and enforce policy
  server-side.
- Recovery readiness cannot be inferred without deployment-owned objectives and test
  evidence; missing targets or failed tests must remain visible as release gaps.
- Portal conformance cannot be established by automated scans alone; preserve manual
  evaluation and the WCAG 2.2 AA release gate.
- A Gateway control-plane outage may leave data-plane routes active with stale
  configuration. Preserve last-validated behavior only for still-available
  capabilities, pause configuration changes, enforce authorization in application
  capabilities, and expose the discrepancy and recovery state.
- Gateway acceptance is not application authorization. Do not let edge policies,
  route configuration, alternate module listeners, MCP, or SDK behavior replace
  tenant-aware application checks or governed publication.
- Vendor-specific Gateway assumptions can leak through routes, ports, contracts, or
  the Extension SDK. Keep product models in the Gateway infrastructure adapter and
  select the product through an ADR before product-specific implementation.
- Tenant capacity is deployment-specific. G-DEPLOY-001 is complete only after an
  accountable deployment owner approves the applicable workload, tenant profile,
  peak and sustained concurrency, throughput and latency objectives, availability
  objective, saturation limit, horizontal/vertical scaling assumptions, recovery
  objectives including RTO/RPO where applicable, measurement methodology, test
  environment, and acceptance evidence. No universal numeric target is implied.
  Production sizing, scaling settings, capacity/performance claims, and
  deployment-specific release acceptance remain blocked until approval.
- Tenant-scoped roles must not acquire platform authority through hierarchy,
  child-administration grants, or a child-provisioning request. Any future delegated
  child-creation policy requires explicit governance and scoped authorization.
- G-PERSIST-004 idempotency retention remains deployment/policy-specific, with no
  universal duration. Its accountable owners must select and evidence a duration or
  lifecycle rule that is at least the maximum legitimate retry window and maximum
  reconciliation/recovery window, does not expire in-progress protection before
  completion, and is compatible with audit, classification, privacy, and disposition
  requirements. Stateful idempotency, terminal-concurrency, replay, and applicable
  Outbox/Inbox implementation remain blocked until the gate closes.

## Project Structure

### Documentation

```text
specs/001-platform-core-foundation/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── README.md
│   ├── openapi.yaml
│   ├── integration-events-v1.yaml
│   ├── module-api-declarations.schema.json
│   ├── notification-application.schema.json
│   └── child-provisioning-request.schema.json
└── checklists/
    └── requirements.md

docs/
└── operations/
decisions/
└── adr/
evidence/
└── reports/
```

### Source Code

```text
src/
├── contexts/
│   └── <bounded-context>/
│       ├── domain/
│       ├── application/
│       │   ├── commands/
│       │   ├── queries/
│       │   ├── handlers/
│       │   ├── dto/
│       │   └── ports/
│       ├── presentation/
│       └── infrastructure/
│           ├── adapters/
│           └── persistence/
│               └── migrations/   # owner-specific, technology-neutral location
├── channels/                    # governed inbound adapters only
├── shared/                      # cross-cutting primitives; no business ownership
└── main.ts                      # composition root
packages/
├── cli/
└── extension-sdk/
tests/
├── unit/
├── integration/
├── contract/
├── architecture/
├── accessibility/
├── performance/
├── security/
├── recovery/
└── e2e/
```

Every bounded context has its own Domain, Application, Presentation, and Infrastructure
layers; the Application owns commands, queries, handlers, DTOs, and meaningful outbound
ports. Infrastructure implements inward-owned ports and contains framework, ORM,
broker, Gateway, and provider adapters. Modules do not share private persistence or
migrations. `src/shared/` contains only truly cross-cutting primitives, not business
logic or a substitute for bounded-context ownership. `channels/` and packages consume
canonical Application capabilities and never own authoritative business rules.
Current context examples are tenant, identity-access, audit, event-bus, notification,
API-publication, module-catalog, configuration, and governance.
Physical migration paths and infrastructure layout are placeholders subject to
G-PERSIST-001/002; they do not choose a database/schema topology. Gateway product APIs
remain behind the Platform Core-owned Gateway-management port. All paths above are
planned locations, not existing implementation files.

## Complexity Tracking

No constitution exceptions have been approved.
