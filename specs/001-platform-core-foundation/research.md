# Research: Platform Core Foundation

Planning decisions below interpret [spec.md](./spec.md) under
[Constitution v2.4.0](../../.specify/memory/constitution.md). They do not authorize
unreviewed modules or weaken tenant isolation. These are local design evaluations,
not independent performance benchmarks or vendor certification claims.

## Authority and decision status (2026-11-24)

The frozen Constitution and current specification remain authoritative. This register
distinguishes existing technology constraints from unresolved implementation choices;
it records no new provider, vendor, physical topology, key-management product, or
deployment profile.

The existing Constitution names Node.js 22+, TypeScript 5+, NestJS/Fastify, PostgreSQL,
Prisma, Redis, RabbitMQ as the expected initial broker, OpenTelemetry, and Docker with
Kubernetes readiness. These are existing constraints, not selections made by this
planning run. RabbitMQ remains behind the Platform Event Bus contract. PostgreSQL and
Prisma do not select a physical database/schema/cluster topology or permit cross-context
data access. Redis does not select key format, tenant namespace, transient-state
lifecycle, or deployment topology. OpenTelemetry does not select an exporter, backend,
or vendor. Kubernetes readiness does not select Kubernetes as the deployment platform.

The specification requires effective tenant isolation, not a particular physical
partition: separate schemas, tenant-qualified keys, or an equivalent may satisfy
applicable requirements, subject to enforceable ownership and tenant isolation. The
physical topology, implementation mechanisms, and production deployment profile remain
gated. Any gate below may close only through its stated evidence and decision owner;
until then, the listed downstream technology-dependent work remains blocked.

### Persistence, identity, and recovery gates

#### G-PERSIST-001 — Private persistence topology and enforcement

- **Question / owner:** Which physical and logical placement for each context's private
  state enforces ownership, tenant isolation, migration authority, access attribution,
  and extraction readiness, including the existing AuditRecord evidence capability?
  Accountable owner: Platform Architecture / persistence owner, with each affected
  context data owner responsible for its boundary.
- **Reviewers:** Security, Operations, and affected bounded-context owners.
- **Alternatives:** Owner-isolated schemas or databases on shared PostgreSQL
  infrastructure; separately operated PostgreSQL instances; another topology only if
  permitted by the frozen Constitution and current specification. Child Provisioning
  may reference attributable evidence in the existing owner-controlled AuditRecord
  capability; a separately governed evidence boundary remains an alternative only if
  required by policy. No topology or audit/evidence store is selected here.
- **Constraints:** PostgreSQL and Prisma remain existing stack constraints. Each
  bounded context owns its persistence port, adapters, credentials or equivalent
  identity, migrations, and authoritative state. No foreign repositories, ORM entities,
  schemas, privileged credentials, views, or SQL may become an integration contract.
  Tenant and logical ownership remain enforceable in single- and multi-instance
  operation; co-location grants no authority. Child Provisioning reuses the existing
  immutable, secret-free AuditRecord semantics and does not add a competing audit
  subsystem or select its physical store.
- **Evidence / stopping condition:** A reviewed isolation/threat model, owner-to-boundary
  map, access and migration matrix, tenant enforcement proof, multi-instance and
  extraction assessment, plus architecture/certification tests that reject foreign
  access. For Child Provisioning, verify attributable evidence for accepted requests,
  cross-tenant denials, conflicting idempotency reuse, losing terminal actions, and
  independently evidenced fulfillment, including tenant scope, actor/service,
  authority, correlation/trace, classification, access, and retention. Stop when each
  evidence path and boundary is independently verifiable and accepted by its owner.
- **Blocked work:** Physical provisioning, persistence adapter layout, AuditRecord/
  evidence adapters and queries for Child Provisioning, migrations, runtime identities,
  production topology, and topology-dependent certification.
 - **DECIDED (implementation authorized):** P1 — use one PostgreSQL schema per bounded
   context in a shared cluster, with one database role per context. Each context owns
   and runs its migrations. Cross-context SQL, foreign repositories and cross-schema
   access remain forbidden. Gate closure still requires isolation, migration,
   concurrency and failure evidence.

#### G-PERSIST-002 — Migration lifecycle and ownership

- **Question / owner:** How will owners order, apply, validate, recover, and evolve
  migrations without crossing private-state boundaries? Owner: Each data owner; Platform
  Architecture owns common rules.
- **Reviewers:** Operations, Security, and affected context owners.
- **Alternatives:** Owner-run migrations per private schema/database; coordinated
  owner-controlled migrations on shared infrastructure; compatible staged evolution
  with an explicitly governed cutover.
- **Constraints:** Prisma is an existing ORM constraint but grants no cross-module
  access. Migration identity and authority remain with the owner. Tenant isolation,
  sensitive-copy controls, and extraction compatibility survive upgrades and failures.
- **Evidence / stopping condition:** Versioned migration ownership and ordering are
  documented; integration/recovery tests prove an owner can migrate and recover its
  boundary without reading or changing another owner's state. Stop after reviewers
  accept the failure, compatibility, and rollback/recovery evidence.
- **Blocked work:** Migration directory/layout, deployment ordering, upgrade/rollback
  implementation, and migration certification rules.
 - **DECIDED (implementation authorized):** P1 — migrations are owned and run by each
   bounded context. The tenant, identity and audit migrations remain separate and
   reference no another context's tables or schemas.

#### G-PERSIST-003 — Tenant-keyed transient state

- **Question / owner:** Which transient data categories are needed, who owns each, and
  how are tenant scope, lifetime, invalidation, recovery, and consistency enforced?
  Owner: Platform Runtime / state owner.
- **Reviewers:** Security, IAM, Operations, and tenant-isolation reviewers.
- **Alternatives:** Tenant-qualified Redis keys/namespaces; separately isolated logical
  spaces; no transient copy where not justified; an equivalent design consistent with
  the Constitution. Redis is already mandated for applicable caching/session/rate-limit
  roles; this gate does not select a new cache.
- **Constraints:** Each state definition records authoritative owner; tenant/platform
  scope; allowed data categories and classification; authoritative versus derived
  status; maximum semantic lifetime source (not a universal TTL); invalidation and
  recovery semantics; observability; and consistency expectations. Missing/invalid
  context fails closed. Transient state cannot become a cross-tenant access path or a
  substitute for authoritative state.
- **Evidence / stopping condition:** A reviewed inventory and key/scope/lifecycle
  contract, with collision, cross-tenant, invalid-context, expiration, invalidation,
  recovery, and multi-instance tests. Stop when each applicable state has an owner and
  its isolation and lifecycle are demonstrated.
- **Blocked work:** Cache/session/rate-limit key construction, invalidation, persistence
  and deployment settings, and associated isolation tests.
 - **DEFERRED (valid only for T144):** Owner: Platform Runtime / state owner.
   Evidence: reviewed transient-data inventory plus key/scope/lifecycle contract;
   collision, cross-tenant, invalid-context, expiration, invalidation, recovery and
   multi-instance tests. Stop when a deployment uses Redis or another transient store
   for a governed data category. Blocked: any physical transient-state adapter.

#### G-PERSIST-004 — Idempotency mechanism and retention

- **Question / owner:** Which owner-controlled mechanism provides deterministic exact
  replay, conflict on materially different reuse, concurrency safety, and retention
  through supported asynchronous completion? Accountable owner: Application capability
  owner, with the persistence owner responsible for storage-boundary input.
- **Reviewers:** API-contract reviewers, messaging owner, Security, and Operations.
- **Alternatives:** Private relational idempotency records coordinated with the local
  transaction; owner-controlled Inbox/processed-event records; another durable
  owner-controlled mechanism that proves equivalent atomicity. No mechanism is selected
  here.
- **Policy input:** Maximum legitimate retry window; maximum reconciliation/recovery
  window; supported asynchronous completion lifecycle; and applicable audit,
  classification, privacy, retention, and disposition requirements.
- **Selection condition:** The owner selects a duration or lifecycle rule at least as
  long as both the maximum legitimate retry window and maximum reconciliation/recovery
  window, preserves in-progress protection through completion, and is compatible with
  all listed policy requirements. No universal duration is selected.
- **Constraints:** Scope identity by authorized principal, tenant/platform scope, and
  operation as applicable. Exact replay has no duplicate effect; materially different
  requests conflict deterministically. Natural idempotency does not require an
  Idempotency-Key. Publisher Outbox and consumer Inbox remain owner-specific. At-least-
  once processing is allowed; generic exactly-once effects are not claimed.
- **Evidence / stopping condition:** Record the accountable owner, policy inputs,
  selected duration/lifecycle rule, and methodology for establishing the maximum
  retry and reconciliation/recovery windows. Verify retention against those windows,
  in-progress completion, and audit/classification/privacy/disposition constraints;
  test exact replay, deterministic mismatch conflict, and concurrent terminal safety.
  Stop only when the owner approves the selection and evidence demonstrates the gate
  conditions.
- **Blocked work:** Stateful idempotency and replay implementation (including
  ChildProvisioningRequest), terminal-concurrency implementation, persistence adapters,
  Outbox/Inbox integration, and corresponding implementation/contract tests.
 - **DECIDED (implementation authorized):** P3 — private relational idempotency records
   participate in the same local transaction. Identity scope is principal plus
   tenant/platform scope plus operation plus key plus request fingerprint. Retention is
   the configurable maximum of the deployment's retry and reconciliation windows; no
   production default is selected and in-progress records are never purged.

#### G-PERSIST-005 — Sensitive-data encryption and key management

- **Question / owner:** Which key custody, access, rotation, revocation, recovery, and
  multi-instance mechanism will meet the mandated AES-256-at-rest outcome? Owner:
  Security / key-management authority.
- **Reviewers:** Data owners, Operations, Privacy, and compliance stakeholders where
  applicable.
- **Alternatives:** Storage/database-layer encryption; field/application-layer
  encryption where justified; managed or deployment-managed key custody; layered
  controls. These remain candidates, not selections.
- **Constraints:** Applicable sensitive data and every applicable persisted copy
  preserve AES-256 protection, classification, tenant isolation, access, retention, and
  disposition. Include primary state, projections, migrations, backups, restore
  artifacts, exports, archives, analytics, Outbox/Inbox, and persisted dead-letter
  payloads. Do not prescribe an encryption or key-management product.
- **Evidence / stopping condition:** Security-reviewed data/key-flow and threat model
  identifies every protected representation, authorized key use, rotation, revocation,
  recovery, audit, and failure behavior. Tests or verifiable inspection demonstrate
  coverage of primary and copied data. Stop when reviewers accept the design and recovery
  evidence.
- **Blocked work:** Encryption/key integration, secret references, rotation runbooks,
  protected backup/export implementation, and security/recovery acceptance.
 - **DEFERRED (valid only for T144):** Owner: Security / key-management authority.
   Evidence: security-reviewed data/key-flow and threat model; protected
   representations; authorized key use, rotation, revocation, recovery; audit;
   inspection of primary and copied data. Stop when a deployment selects key custody
   and an encryption mechanism. Blocked: T138 AES-256 evidence; T150 applicable
   AES-256 evidence; US15-10 production evidence.

#### G-PERSIST-006 — Backup, restore, and data recovery

- **Question / owner:** What boundary-aware backup/restore design and evidence meets
  each deployment's own documented recovery objectives? Owner: Deployment Operations
  with each data owner.
- **Reviewers:** Security, affected module owners, and recovery governance.
- **Alternatives:** Owner-scoped backups; shared-infrastructure backup with verifiable
  logical-boundary controls; or a combination selected per deployment.
- **Constraints:** No platform-wide RPO/RTO, topology, retention, approval process, or
  test cadence is invented. Restores preserve tenant isolation, classification,
  authorization, AES-256 where required, retention, event obligations, and
  projection-rebuild/reconciliation behavior.
- **Evidence / stopping condition:** A named production deployment records measurable
  objectives, owner, scope, procedure, test type/date, measured outcome, and accepted
  gaps; a recovery test demonstrates whether its own objectives were met without
  cross-tenant leakage or loss of outstanding delivery obligations. Stop when the
  deployment owner accepts the evidence.
- **Blocked work:** Production backup/restore configuration, recovery procedures,
  restoration sign-off, and deployment-readiness claims.
 - **DEFERRED (valid only for T144):** Owner: Deployment Operations with each data
   owner. Evidence: named deployment, measurable objectives, procedure, test
   type/date, measured outcome, accepted gaps. Stop when a deployment with documented
   recovery objectives is approved. Blocked: T136; T150 backup/restore/export/archive
   and recovery; US15-5.

#### G-IDENTITY-001 — Session revocation and uniqueness implementation

- **Question / owner:** Which current-status and concurrency-safe mechanisms implement
  immediate session/user-deactivation revocation and atomic tenant/email uniqueness?
  Owner: Identity and persistence owners.
- **Reviewers:** Security, IAM, Operations, and API-contract reviewers.
- **Alternatives:** Owner-controlled session status with request-time validation;
  another mechanism with sufficiently current fail-closed checks. For uniqueness,
  PostgreSQL-enforced comparison keys/constraints or an equivalent atomic owner-bound
  mechanism. No normalization, revocation store, or propagation mechanism is selected.
- **Constraints:** Logout invalidates the current session's access and refresh tokens
  immediately for subsequent requests, without invalidating other sessions. Tenant
  Admin deactivation invalidates all of that user's sessions, blocks new authentication,
  and retains the account and audit history. Access fails closed when current status
  cannot be established. Tenant slug is case-insensitively deployment-unique; email is
  case-insensitively unique per tenant, with tenant-qualified sign-in.
- **Evidence / stopping condition:** Concurrency and failure tests prove immediate
  denial, unaffected other sessions, deactivated-account denial, retained records,
  missing/stale status fail-closed behavior, and atomic uniqueness under races. Stop
  when the selected normalization, consistency, failure, recovery, and retention rules
  are documented and pass tests.
- **Blocked work:** Session/revocation adapter, user-deactivation implementation,
  uniqueness enforcement, and associated integration/recovery tests.
 - **DECIDED (implementation authorized):** P2 — slug comparison uses trim plus lowercase
   and a PostgreSQL deployment-wide unique constraint, preserving display value. Email
   comparison uses trim plus Unicode NFC plus lowercase and a unique constraint on
   `(tenant_id, email_comparison_key)`, preserving display value. Session revocation
   uses owner-controlled per-request status with fail-closed behavior; Redis caching is
   deferred. Gate closure still requires real concurrency and failure tests.

#### D-OPERATOR — Platform operator account enrollment

- **Question / owner:** Where are platform operator accounts stored and how are they
  enrolled? Owner: TO_BE_NAMED_BY_OWNER.
- **DECIDED (implementation authorized):** Option 1 — platform operator accounts live
  in their own table in the identity schema, populated by a deployment script. Initial
  enrollment is an out-of-band deployment responsibility
  ([OpenAPI](./contracts/openapi.yaml), `createPlatformSession`).
- **Evidence / stopping condition:** This decision is closed only with evidence.

### Notification gates

#### G-NOTIF-001 — Provider routing and failover

- **Question / owner:** How should Infrastructure route EMAIL and handle provider
  unavailability or ambiguous submission? Owner: Platform Notification / Infrastructure.
- **Reviewers:** Security, Operations, Privacy, and consuming-context owners.
- **Alternatives:** Single deployment-configured route; governed routing/failover;
  defer failover until a demonstrated operational need.
- **Constraints:** EMAIL is the only initial required channel. Providers supply
  transport facts only. Caller cannot select provider, endpoint, credentials, account,
  route, or provider-specific fields. Ambiguous post-submit outcomes remain unknown;
  failover cannot blindly duplicate a possibly accepted delivery. Preserve tenant,
  classification, correlation/trace, and audit boundaries.
- **Evidence / stopping condition:** Compare adapter boundary, credential isolation,
  tenant/config scope, failover behavior, and duplicate risk. Tests reject caller
  provider choice and false success, and prove safe handling of uncertain outcomes.
  Stop when an approved deployment policy and evidence define when routing or failover
  may occur.
- **Blocked work:** Provider-specific adapters/configuration, routing/failover behavior,
  and deployment operations. No provider is selected.
 - **DECIDED (implementation authorized):** Use a single deployment-configured EMAIL
   route. No blind failover is authorized. Uncertain post-submit outcomes remain unknown.

#### G-NOTIF-002 — Template rendering mechanism

- **Question / owner:** Which implementation renders immutable, governed
  NotificationTemplate versions safely? Owner: Platform Notification.
- **Reviewers:** Security, Privacy, localization, and consuming-context owners.
- **Alternatives:** An already approved platform rendering capability; a purpose-built
  constrained renderer; defer engine selection while implementing the provider-neutral
  template contract.
- **Constraints:** Validate required, undeclared, and invalid parameters; prevent
  header/HTML/script/unsafe-URL injection; encode for rendering context; enforce
  classification, tenant/scope, approved channel/locale and safe action destinations;
  suppress secrets and unnecessary sensitive data. No template engine is selected.
- **Evidence / stopping condition:** Security review and positive/negative tests prove
  parameter, encoding, injection, classification, tenant access, and action URL controls.
  Stop when rendering semantics are approved independently of the engine.
- **Blocked work:** Renderer/library selection and engine-specific implementation;
  canonical template semantics and safety tests are not blocked.
 - **DECIDED (implementation authorized):** Defer renderer engine selection. Retain
   the provider-neutral template contract and canonical validation semantics.

#### G-NOTIF-003 — Optional delivery telemetry

- **Question / owner:** Is any optional open-tracking or channel telemetry necessary,
  for what purpose, and under which privacy/lifecycle controls? Owner: Notification and
  Operations.
- **Reviewers:** Privacy, Security, data governance, and consumers.
- **Alternatives:** No tracking; retain an operational-only signal; another explicitly
  governed optional signal.
- **Constraints:** Open tracking is not required. It proves neither identity, tenant,
  receipt, reading, approval, acknowledgment, consent, authorization, nor action. It
  cannot mutate consumer state. If retained, apply minimization, classification, tenant
  isolation, authorized access, correlation/trace, privacy, retention/disposition.
  No tracking technology is selected.
- **Evidence / stopping condition:** Document a demonstrated purpose, necessity,
  access/retention controls, and negative tests for identity/business-authority/state
  inference. Stop by approving tightly scoped telemetry or omitting it.
- **Blocked work:** Tracking technology, telemetry schema/retention, and any
  provider-specific collection. Core Notification delivery is not blocked.
 - **DECIDED (implementation authorized):** No open-tracking or channel telemetry.

#### G-NOTIF-004 — Retry, timeout, and retention policy

- **Question / owner:** What deployment/channel policies make retries bounded,
  observable, attributable, and safe when acceptance is uncertain? Owner: Platform
  Operations / Notification.
- **Reviewers:** Security, Privacy, data owners, and consuming contexts.
- **Alternatives:** Deployment-configured policy; differentiated policy by channel or
  operational class; conservative policy justified by operational evidence.
- **Constraints:** No universal retry count, backoff, timeout, or retention period.
  Exact retries do not create a second obligation; retries do not duplicate consumer
  business actions. Provider timeout/lost response remains unknown absent evidence.
  Terminal failure remains queryable. Persisted copies follow existing classification,
  tenant, AES-256, retention, and disposition governance.
- **Evidence / stopping condition:** Failure/latency and recovery scenarios prove
  bounded policy, exact-replay behavior, safe uncertain-outcome handling, terminal
  failure, and no business-state mutation. Stop when deployment owners approve
  applicable parameters and operational evidence.
- **Blocked work:** Numeric deployment settings, provider-specific timeout/retry
  configuration, and retention implementation. Normative state semantics are not blocked.
 - **DECIDED (implementation authorized):** Use a deployment-configured retry,
   timeout and retention policy with no production default. Preserve bounded
   exponential backoff with a maximum, dead-letter handling and retention at least
   as long as the reconciliation window, consistent with FR-014 invariants.

#### G-NOTIF-005 — Delivery-outcome Integration Event

- **Question / owner:** Does an independently identified consumer require an
  asynchronous delivery-outcome event rather than authorized status access? Owner:
  Notification plus the proposed consuming context.
- **Reviewers:** Event Bus governance, consumer owner, Security, and Operations.
- **Alternatives:** No event; a versioned provider-neutral outcome event for a
  demonstrated consumer requirement.
- **Constraints:** NotificationIntent is not automatically an Integration Event. A
  delivery fact cannot become business authority. If justified, use registered/versioned
  Event Bus governance, tenant/correlation/trace context, at-least-once delivery,
  idempotent consumers, and no provider-specific payload. Do not introduce a competing
  messaging subsystem or placeholder event.
- **Evidence / stopping condition:** Identify a real independent consumer and completed
  delivery-relevant occurrence, then approve the versioned contract and consumer tests;
  otherwise record that no delivery-outcome Integration Event is required for the
  current release. Current specification identifies no independent consumer that
  requires such an event, so no event is planned for this release.
- **Blocked work:** Event contract/publication only if a future consumer need is
  approved; current Notification acceptance and status capabilities are not blocked.
 - **DECIDED (implementation authorized):** No delivery-outcome Integration Event;
   no independent consumer is identified.

### Platform and deployment gates

#### G-GATEWAY-001 — Gateway product, topology, and adapter

- **Question / owner:** Which Gateway product and control/data-plane deployment
  topology satisfy the mandated Gateway capability? Owner: Platform Core Architecture.
- **Reviewers:** Security, Operations/SRE, API/module owners, and governance.
- **Alternatives:** Mature market product candidates; bespoke implementation only if an
  ADR demonstrates that available products cannot meet requirements. No product is
  selected.
- **Constraints:** Sole governed external business entry; preserve module-owned
  contracts and extraction; edge acceptance is not application authorization. Application
  revalidates identity, tenant, policy, and operation, failing closed. On control-plane
  outage, only last-validated routes for available capabilities may continue; route
  changes pause and discrepancies are observable/reconciled.
- **Evidence / stopping condition:** ADR evaluates contract/OpenAPI, declarative
  configuration, deployment fit, auth/traffic controls, observability, availability,
  lifecycle automation, upgrades, data/control planes, and coupling. Route-lifecycle,
  outage, and stale-route denial tests pass. Stop when the owner and reviewers approve
  the ADR.
- **Blocked work:** Product-specific adapter/configuration, route lifecycle code, and
  product-dependent deployment work.
 - **DEFERRED (valid only for T144):** Owner: Platform Core Architecture. Evidence:
   ADR comparing products against contract/OpenAPI, declarative configuration,
   authentication and traffic controls, observability, availability, lifecycle
   automation, upgrades, data/control planes; route lifecycle, outage and stale-route
   denial tests pass. Stop when the ADR is accepted. Blocked: concrete Gateway adapter;
   external route activation in T139 and T151. Kong is a stated preference, not a decision.

#### G-EVENT-001 — Event Bus broker topology

- **Question / owner:** Which RabbitMQ-backed broker topology and adapter configuration
  satisfy the existing Event Bus semantics? Owner: Platform messaging owner.
- **Reviewers:** Event-contract owners, persistence owners, Security, and Operations.
- **Alternatives:** RabbitMQ deployment/topology alternatives; a future alternative only
  after an explicit architecture decision and compatibility assessment. No broker
  product substitution is made here.
- **Constraints:** RabbitMQ is the expected initial broker under the Constitution.
  Platform Event Bus remains the only governed cross-module asynchronous mechanism.
  Outbox, at-least-once delivery, idempotent consumers, tenant context, versioned
  contracts, no historical replay for new subscriptions, delivery-obligation retention,
  authorized replay, and observable dead-letter handling remain mandatory.
- **Evidence / stopping condition:** Integration/failure tests demonstrate durable
  acceptance, retry/replay, duplicate-safe effects, tenant isolation, and recovery without
  requiring subscriber availability at publish time. Stop when the owner approves
  topology and operational procedures.
- **Blocked work:** Production broker topology, subscription provisioning, and
  deployment-specific delivery/replay operations. Event contracts and semantics proceed.
 - **DECIDED (implementation authorized):** E2 — use one topic exchange for Integration
   Events, one durable queue per subscriber bound by event type, a dead-letter exchange
   and dead-letter queue per subscriber, and publish only through the Outbox relay.
   Consumers use manual acknowledgements and preserve Inbox deduplication. Gate closure
   still requires real RabbitMQ failure/recovery evidence.
   **CLOSED (implementation authorized and evidenced):** G-EVENT-001 after real
   RabbitMQ publish, duplicate, tenant, DLQ, connection recovery and restart evidence.

#### G-OBS-001 — Observability integration

- **Question / owner:** How will mandated OpenTelemetry, structured logs, metrics, and
  trace propagation integrate across Gateway, application, adapters, and events? Owner:
  Platform Core observability owner.
- **Reviewers:** Security, Privacy, tenant/module owners, and Operations/SRE.
- **Alternatives:** Deployment-selected collectors, exporters, storage, and alerting
  integrations; no backend or vendor is selected.
- **Constraints:** OpenTelemetry and structured observability are existing mandates.
  Correlation and W3C trace context propagate through applicable request/event flows.
  Tenant attribution cannot grant cross-tenant visibility; credentials, secrets,
  unnecessary message content, and unauthorized tenant data are excluded.
- **Evidence / stopping condition:** End-to-end propagation and access-control tests
  cover Gateway through Application, Infrastructure and events; review confirms
  redaction, tenant controls, and failure behavior. Stop when deployment observability
  policy and evidence are approved.
- **Blocked work:** Backend/exporter-specific instrumentation, dashboards, alert rules,
  and deployment runbooks.
 - **DEFERRED (valid only for T144):** Owner: Platform Core observability owner.
   Evidence: end-to-end propagation and access-control tests across Gateway,
   Application, Infrastructure and events; redaction and tenant controls reviewed;
   deployment observability policy approved. Stop when a deployment selects
   collectors, exporters, storage and alerting. Blocked: backend/exporter-specific
   parts of T133–T136; T142 architecture documentation of the chosen backend.

#### G-DEPLOY-001 — Deployment capacity and service profile

- **Question / owner:** What workload, concurrency, tenant profile, latency/throughput
  objectives, availability, saturation limits, and recovery objectives apply to each
  production deployment? Accountable owner: Deployment/platform operations owner.
- **Reviewers:** Service owner, data owners, Security, and SRE.
- **Alternatives:** Deployment-specific profiles; no platform-wide tenant cap, universal
  throughput target, or recovery objective.
- **Constraints:** Architecture supports capacity changes without business-domain
  redesign where feasible. Preserve tenant isolation, multi-instance consistency, and
  private ownership regardless of profile.
- **Completion condition:** The accountable owner approves the deployment's applicable
  expected workload, tenant count/profile, peak and sustained concurrency, throughput
  objective, latency objective, availability objective, saturation limit, horizontal
  and vertical scaling assumptions, recovery objectives including RTO/RPO where
  applicable, measurement methodology, test environment, and acceptance evidence.
  Targets are deployment-specific; no universal numeric values are invented.
- **Evidence / stopping condition:** Retain the approved profile, owner approval,
  measurement/test method and environment, measured capacity/saturation/recovery
  results, and any accepted gaps. Stop only when measured evidence is compared with
  the approved profile and the accountable owner accepts the result. One deployment
  cannot support universal claims.
- **Blocked work:** Production sizing, scaling settings, implementation or release
  work dependent on capacity assumptions, capacity/performance claims, and
  deployment-specific acceptance thresholds remain blocked until profile approval.
 - **DEFERRED (valid only for T144):** Owner: Deployment / platform operations owner.
   Evidence: approved workload, concurrency, throughput, latency, availability,
   saturation and recovery profile with methodology, environment and measured
   results. Stop when a deployment profile is approved by its owner. Blocked: T136;
   T140 capacity/performance acceptance, including US4-25 and US5-10.

#### G-RESILIENCE-001 — Dependency failure and recovery

- **Question / owner:** Which deployment-specific failure, failover, backup/restore,
  recovery, and escalation procedures meet the approved profile? Owner: SRE/Operations.
- **Reviewers:** Data owners, messaging and Gateway owners, Security, and service owner.
- **Alternatives:** Deployment-appropriate recovery/failover designs; no universal
  RPO/RTO or single mandated failover topology.
- **Constraints:** Failures preserve tenant isolation, authorization, audit, ownership,
  retention, and pending Event Bus/Notification obligations. A provider outage does not
  automatically fail unrelated Core capabilities. Gateway outage behavior follows
  G-GATEWAY-001; uncertain deliveries are not blindly duplicated.
- **Evidence / stopping condition:** Run documented recovery and dependency-failure
  scenarios; verify outcomes against the deployment profile and record discrepancies,
  owners, and remediation. Stop when deployment owners accept test evidence.
- **Blocked work:** Production failover/restore settings, recovery runbooks, and
  readiness sign-off.
 - **DEFERRED (valid only for T144):** Owner: SRE / Operations. Evidence: failure
   and dependency scenarios tested against the approved profile, with discrepancies,
   owners and remediation. Stop when the approved profile from G-DEPLOY-001 exists.
   Blocked: T136; T141 recovery scenarios; T150 recovery work.

#### G-COMPLIANCE-001 — External framework applicability

- **Question / owner:** Is any additional external regulatory or assurance framework
  explicitly brought into scope by a future requirement or deployment obligation?
  Owner: Governance/compliance lead.
- **Reviewers:** Legal/privacy, Security, data owners, Operations, and product owner.
- **Alternatives:** No additional named framework for this v1; a future explicitly
  mandated framework with defined scope and evidence.
- **Constraints:** The current specification explicitly excludes additional named
  frameworks beyond its own and the Constitution's requirements. Technical guidance
  references do not imply certification obligations.
- **Evidence / stopping condition:** Record an approved scope only when an authoritative
  requirement exists; otherwise keep the current v1 exclusion. Stop without inventing
  ISO, SOC 2, PCI DSS, HIPAA, FedRAMP, or another obligation.
- **Blocked work:** Framework-specific certification claims or controls only if a
  future authoritative scope requires them; current Foundation design is not blocked.
 - **DECIDED (v1 exclusion retained):** No additional external framework is in scope.
   G-COMPLIANCE-001 does not block a remaining task.

## Application and channel boundaries

- **Decision**: Start with a modular monolith organized by bounded context. Define
  tenant, identity/access, audit, event, module, configuration, governance and
  documentation capabilities behind application ports. Publish versioned REST/OpenAPI
  contracts first; MCP, CLI, portals and SDK consume the same governed application
  capabilities and are tested against those contracts.
- **Rationale**: Contracts and ports enable extraction without duplicating decisions.
  An in-process adapter can call a port rather than perform loopback HTTP, provided all
  contract controls are preserved.
- **Alternatives considered**: Deploy services immediately (premature operational
  complexity); implement CLI or MCP independently (violates channel governance).

## Governed API Gateway and contract ownership

- **Decision**: Use the governed Platform API Gateway as the sole external entry
  point for published Core and module business APIs. Modules own their canonical,
  versioned machine-readable contracts and application capabilities; Platform Core
  owns publication governance, validation, route lifecycle coordination, edge-policy
  integration, and platform-wide observability. REST is the default external API
  style and uses OpenAPI. An alternative synchronous protocol requires an ADR and an
  equivalent versioned machine-readable contract.
- **Rationale**: The Gateway controls exposure without becoming a second business
  contract or replacing the module application capability. Stable contracts keep
  consumers independent of monolith/service topology.
- **Alternatives considered**: Direct unmanaged module listeners (bypass governance);
  Core-owned generic module business controllers (duplicate bounded-context contracts);
  a bespoke Gateway implementation (requires an ADR demonstrating market products
  cannot satisfy platform requirements).

## Gateway product and control-plane decisions

- **Decision**: Do not select or compare a Gateway product in this plan. Record a
  product-selection ADR as a prerequisite to product-specific adapter work. Evaluate
  the Constitution's OpenAPI, declarative configuration, container/Kubernetes,
  authentication, traffic policy, observability/OpenTelemetry, availability, route
  lifecycle automation, GitOps, upgrade, control/data-plane, and vendor-coupling
  criteria. No Gateway product is selected or prioritized.
- **Control-plane outage**: Continue using the last successfully validated data-plane
  configuration for capabilities that remain available; pause route registration,
  update, and withdrawal until control-plane recovery. Application capabilities
  continue to enforce current authorization and fail closed for disabled or unavailable
  capabilities. Surface and reconcile the control/data-plane discrepancy.
- **Rationale**: This preserves existing validated traffic while retaining application
  authority and avoids coupling business logic to the Gateway control plane.
- **Alternatives considered**: Fail all external traffic during any control-plane
  outage (unnecessary when a validated data plane remains available); apply stale
  routes to unavailable capabilities (violates lifecycle and authorization gates).

## Dependency inversion and adapter boundaries

- **Decision**: Apply DIP uniformly to Platform Core and all modules, regardless of
  ownership, repository, process, or deployment. Application use cases own meaningful
  outbound ports; infrastructure adapters implement them. Keep persistence, broker,
  Gateway, and provider/vendor types outside Domain and authoritative Application
  policy. Add architecture certification for forbidden imports, port ownership,
  unmanaged routes, and contract/route correspondence.
- **Rationale**: In-process deployment does not justify implementation coupling.
  Inward-owned ports allow the modular monolith to evolve without embedding technology
  semantics in business capabilities.
- **Alternatives considered**: Vendor-shaped interfaces defined by Infrastructure
  (reverses dependency direction); interface-per-class abstractions (adds no useful
  boundary); product-specific Gateway or broker types in module business APIs.

## Tenant isolation and authorization

- **Decision**: Resolve authenticated tenant context on every tenant operation; deny
  missing, invalid or mismatched context. Use tenant-aware repository ports, explicit
  tenant predicates and PostgreSQL row-level security as defense in depth; establish and
  clear database session context transactionally for pooled connections. Explicitly
  identify and separately authorize global/platform operations. Revalidate tenant
  context in asynchronous consumers and enforce it on caches and event subscriptions.
  Apply the stakeholder-approved default role grants in the canonical contract,
  deny unspecified access, and limit credentials to their owner's current authority.
- **Provisioning authority**: The Platform Operator is platform-global and creates
  root and child tenants in v1, suspends/reactivates tenants, and bootstraps the
  initial Tenant Admin when none exists; non-admin users do not by themselves prevent
  bootstrap. Organization Administrator is a user-story persona mapped to Platform
  Operator for provisioning, suspension/reactivation, and initial bootstrap, not a
  separate role. A Tenant Admin cannot create a root tenant and may submit a request
  through the current internal `ChildProvisioningRequest` Application capability.
  The request records business intent only and does not create or authorize the child.
  An explicit delegated-authority policy after v1 may separately grant scoped child
  creation. Hierarchy or an existing child-administration grant confers neither that
  permission nor global administration authority.
- **Delegated administration**: Treat the parent-child link as organizational metadata,
  never as an authorization grant. A child tenant authority creates or revokes an
  explicit grant for its direct parent, listing allowed canonical operation permissions.
  Re-check the active grant on each request; intersect grant scope with the actor's
  parent-tenant authority and non-delegable platform rules. Execute with the child as
  the authoritative tenant context, while retaining the parent actor tenant and grant
  identity in audit evidence. Grants are not transitive; hierarchy changes invalidate
  grants that no longer match the direct parent relationship. Do not set an arbitrary
  numeric hierarchy-depth limit without an approved requirement.
- **Rationale**: Shared storage can remain efficient without relying on a single filter
  or mutable process-global context. Explicit, least-privilege delegation follows the
  general pattern in Microsoft's [Granular Delegated Admin Privileges guidance](https://learn.microsoft.com/en-us/partner-center/customers/gdap-introduction),
  where customer access is explicitly granted and scoped rather than implied by association.
- **Alternatives considered**: Tenant roles implicitly acquiring platform provisioning
  authority (violates the clarified role boundary); separate database per tenant (operational overhead);
  application filtering alone (single point of failure); implicit inherited parent
  access (violates the clarified no-implicit-access rule); child-data queries based on
  a parent filter (creates a broad cross-tenant access path).

## Tenant identity, suspension, and session revocation

- **Decision**: Enforce globally case-insensitive tenant-slug uniqueness and
  tenant-qualified, case-insensitive e-mail uniqueness atomically, including concurrent
  creation or updates. Sign-in requires tenant qualification. Select and document
  normalization, persisted uniqueness keys, and collision handling before implementing
  these contracts; do not assume locale-dependent comparisons.
- **Suspension**: Deny suspended tenants' initiated business operations. Allow only
  explicitly authorized background processing and maintenance under the affected tenant
  context, with audit, isolation, and event-delivery controls intact.
- **Sessions**: Bind access and refresh credentials to a session. Logout durably revokes
  only that session's refresh credentials and makes its already-issued access credentials
  invalid immediately for subsequent requests, without revoking other sessions. Each
  applicable authorization check must obtain sufficiently current session status; deny
  access if required session status cannot be established. Select the revocation store,
  failure recovery and safe retention strategy before implementation.
- **Rationale**: These outcomes follow the clarified specification and cannot rely on JWT
  expiry or application-side uniqueness checks alone.
- **Alternatives considered**: JWT expiry alone (does not ensure immediate logout);
  globally unique e-mail (forbids valid cross-tenant accounts); unrestricted background
  workers (bypasses suspension authorization).

## Module data sovereignty and persistence

- **Decision**: Each bounded context owns its authoritative data, private persistence
  ports, credentials or equivalent identities, migrations, Outbox and any consumer-owned
  Inbox. A shared PostgreSQL cluster is permissible only with enforceable logical ownership,
  tenant isolation and independently verifiable boundaries. Choose database-versus-schema
  topology in a separate physical-isolation ADR before provisioning.
- **Integration**: Use a canonical synchronous capability when an immediate authoritative
  result is inherent; otherwise consume governed Integration Events into consumer-owned,
  tenant-aware and idempotent derived projections. Preserve classification, retention and
  access restrictions on persisted copies and protect applicable sensitive data at rest
  with AES-256. Select the concrete encryption mechanism separately.
- **Rationale**: Physical co-location does not confer shared business ownership or authorize
  cross-module access, and projections must never silently become authoritative.
- **Alternatives considered**: Shared authoritative tables and cross-module repositories
  (violate ownership); physical isolation per module as a universal requirement (not
  required by the Constitution).

## Pre-exposure validation and contract semantics

- **Decision**: Gate each new or materially changed capability and each channel that
  actually exposes it on versioned canonical-contract, contract-test, architecture-test,
  applicable security/governance and channel-compatibility evidence. Fail closed for
  failed, missing, expired or stale evidence; revalidate material contract, policy,
  tenant-enforcement, certification or lifecycle changes. Reconcile or withdraw existing
  exposure under the governed lifecycle, without reporting failed gates as available.
  An outage permits only the last validated Gateway configuration for still-available
  capabilities and never new or changed route or version activation.
- **Contracts and tests**: Define applicable operation identity, idempotency, duplicate,
  retry, concurrency, conflict, stale-state and error behavior without forcing an
  idempotency key on naturally idempotent operations. A deployment-defined retention
  policy covers the supported retry and asynchronous completion windows, including
  applicable retries after completion; in-progress asynchronous protection cannot
  expire before completion. No universal duration is specified. MCP contract tests cover semantic
  compatibility, including composition; cross-channel governance tests cover only
  implemented exposures. Do not select storage or concurrency-control technology here.
- **Rationale**: Security and architecture guarantees must be established before exposure,
  not inferred from Gateway publication or a high coverage percentage.
- **Alternatives considered**: Post-publication testing (too late to prevent exposure);
  identical MCP/API endpoint mapping (unnecessarily forbids composition).

## Module lifecycle and isolation

- **Decision**: Use a reviewed-code modular monolith with manifest validation,
  dependency graph and lifecycle states. Disable a failed optional module and all
  transitive dependents while allowing the core and unaffected modules to operate.
  Apply capability, tenant and contract boundaries to module code; do not claim a
  security sandbox for malicious in-process code. Authorized partners submit
  releases through the platform; an operator reviews the exact artifact before
  publication or installation. Shared deployments have tenant-owned enablements,
  and removing one tenant's enablement must not stop other tenants' modules.
- **Review and approval**: Bind both decisions to the platform-computed digest of the
  immutable submitted artifact. Record review and approval as distinct, attributable
  decisions; approval requires a positive review of the same digest. Enforce the
  deployment's versioned separation-of-duties policy at approval time, and record both
  identities and the effective policy version. Publication and installation revalidate
  the active approval against the artifact digest. Approval remains a trust decision,
  not a sandbox or safety guarantee.
- **Submission lifecycle**: An authorized partner creates a new `pending_review`
  submission. A Platform Operator may transition `pending_review` to `approved`
  after positive review and separate positive approval of the exact digest, or to
  `rejected` on a negative review or approval; may transition `pending_review`,
  `approved`, or `published` to `revoked`; and may transition `approved` to
  `published` after manifest validation and active exact-digest approval. `rejected`
  and `revoked` are terminal. All other changes are denied; resubmission or a changed
  approved artifact creates a new submission with fresh decisions. Catalog
  publication does not itself install, activate, certify, or expose a module.
- **Concurrency and audit**: Review, approval, publication and revocation use a
  strong `If-Match` on the current submission version. A missing precondition yields
  428, a stale one 412, and an otherwise invalid transition 409 with the platform
  `lifecycle_conflict` problem code, without mutation. Exact authorized retries
  follow the existing idempotency contract. Creation and accepted transitions emit
  immutable, secret-free evidence for the tenant, submission, actor, time, old/new
  status, digest, reason and evidence reference, correlation, and applicable policy
  version; unauthorized or invalid changes are denied and audited. Revocation
  invalidates applicable approval and availability eligibility and initiates governed
  exposure/lifecycle reconciliation without discarding assigned delivery obligations.
- **Rationale**: Explicitly matches the approved trust boundary and fault-isolation
  requirement without promising process isolation. Separate decisions allow the
  platform to enforce a deployment policy that sometimes requires two operators,
  without imposing that requirement on every deployment. New submissions preserve
  immutable artifact identity and prior terminal decisions; version checks prevent
  concurrent review, publication or revocation from silently overwriting one another.
- **Alternatives considered**: Unreviewed code in process (unsafe); mandatory separate
  containers for every module (not necessary for the stated v1 trust boundary);
  approval by module name/version rather than immutable artifact digest (does not bind
  the decision to the exact code); a single combined decision (cannot enforce or audit
  reviewer/approver separation); reopening a terminal submission (obscures immutable
  review history); treating catalog publication as module or route activation
  (bypasses separate certification and exposure gates).

## Event reliability and retention

- **Decision**: Use RabbitMQ initially behind a messaging port, with transactional
  outbox publication and tenant-scoped durable subscriptions. The subscriber
  deduplicates by subscription, tenant and stable event identity, and atomically records
  successful local effects. Concurrent duplicate deliveries must not apply effects twice.
  Retry transient failures; dead-letter persistent failures with explicit alerting and
  authorized replay, preserving the delivery obligation rather than silently discarding
  it. Preserve pending deliveries through archive and module drain; archive after the
  configured retention period without deleting undelivered obligations. Uninstallation
  remains pending until assigned events are processed, including on persistent failure.
  A newly activated subscription receives no historical events; existing assigned
  delivery obligations remain subject to governed retries and replay.
- **Rationale**: At-least-once transport admits duplicates; local idempotent effects and
  an outbox prevent retries from becoming lost or duplicated business changes. No
  distributed exactly-once effect is claimed for arbitrary external side effects.
- **Alternatives considered**: Kafka initially (allowed but not the spec's primary
  assumption); best-effort delivery (violates the spec); infinite hot retention alone
  (ignores configurable archival).
 - **DECIDED (implementation authorized):** E1 — delivery retry, backoff, dead-letter
   and retention policy is configurable per deployment. Startup fails closed when the
   policy is missing or invalid. Accountable owner: Platform messaging owner.
   Retries remain bounded with finite `maxAttempts >= 1`;
   backoff is exponential with a configured maximum delay; every subscriber has a
   dead-letter destination; dead-letter retention is at least the reconciliation window
   defined by P3. Numeric production values are not selected. Tests use explicit values.
   **CLOSED (implementation authorized and evidenced):** FR-014 delivery policy.

### Outbox claim lease direction (D1)

- **Status:** IMPLEMENTED (design v1.1 + C0) in commit
  `ae8c216e93f2e8871421e6236cd23f6bdf6389a5`; independent review D10 FAIL formal
  reclassified PASS_WITH_FINDINGS by human; `/speckit-converge` pending. Test
  executions are reported by developer on
  `ae8c216e93f2e8871421e6236cd23f6bdf6389a5`, not reproduced by the reviewer.
- **Approved design direction:** Use a persisted claim/lease for the Event Bus
  Outbox. The implementation adds nullable `claim_token`, `claimed_by`,
  `lease_expires_at`, and `terminal_reason` in the Event Bus-owned
  `migrations/event-bus/005-outbox-claim-lease.sql`, after `004`. Do not change
  the event envelope or add a `claimed` status: claim state is derived from
  `pending` plus an active lease.
- **Approved design invariants:** A claim atomically consumes one attempt;
  `publishes <= claims <= maxAttempts`. A pre-publish crash consumes its claim.
  Expired claims are reclaimable while budget remains. An expired lease with
  `attempt_count >= maxAttempts` is atomically promoted to retained terminal
  `failed`, never left pending and ineligible. A NULL `lease_expires_at` is
  also eligible for exhaustion promotion. Terminal failure records exactly
  one of `publish_failure`, `lease_expired_budget_exhausted`, or `invalid_payload`
  in `terminal_reason` and is never deleted. Invalid payload is terminalized
  immediately with a fenced transition. Redrive is an authorized operational
  action outside this design. Delivery remains at least once; no exactly-once
  effect is claimed.
- **Claim ownership and completion:** Each claim carries a fresh random token
  and the relay instance identity. `claimNextPending(policy)` returns the entry
  and token; `markPublished`, `recordFailure`, and
  `markTerminalFailure(entryId, claim_token, reason)` receive the token. Every
  completion or failure transition is conditioned on the entry id, current
  token, and `status = 'pending'`; zero affected rows means the lease was lost
  and causes no state change. The persistence adapter ignores affected-row
  counts for `markPublished` and `markTerminalFailure`, so their callers cannot
  distinguish a lost lease on those operations. `recordFailure` returns `null`
  for a lost lease and the relay currently returns without surfacing that
  outcome. `markTerminalFailure` accepts
  `invalid_payload`; the complete terminal reason set is `publish_failure`,
  `lease_expired_budget_exhausted`, and `invalid_payload`. Lease expiry uses the
  database clock (`now()` in SQL).
- **Lease and confirmation-timeout configuration:** Lease duration and broker
  confirmation timeout are explicit deployment configuration, both without
  production defaults. Startup validates that lease duration exceeds the
  confirmation timeout plus a configured margin. Before commit
  `ae8c216e93f2e8871421e6236cd23f6bdf6389a5`, the adapter awaited
  `waitForConfirms()` without a limit. It is now bounded by
  `confirmationTimeoutMs` in `waitForConfirmation()`; timeout raises
  `InfrastructureError` code `RABBITMQ_CONFIRMATION_TIMEOUT`, and the timer is
  cleared in `finally` (`src/contexts/event-bus/infrastructure/adapters/rabbitmq-event-bus-adapter.ts:198-212`).
  The use case races that bounded publish against shutdown cancellation
  (`src/contexts/event-bus/application/deliver-integration-event.ts:67-80`).
  T051 owns the delivery-policy decision and relationship; T053 owns the
  policy-dependent configuration/implementation in
  `src/contexts/event-bus/infrastructure/adapters/rabbitmq-event-bus-adapter.ts`,
  after the applicable G-EVENT-001 gate. The parser requires
  `leaseDurationMs`, `confirmationTimeoutMs`, and `leaseMarginMs` as positive
  safe-integer milliseconds, checks safe addition, and enforces strict
  `leaseDurationMs > confirmationTimeoutMs + leaseMarginMs`. No timeout value
  or production default is selected here.
- **Ordering and evidence:** Eligible claims order by `created_at`; there is no
  global ordering guarantee unless required by the specification. Future
  deterministic tests must cover overlapping claims, claim-token fencing,
  expiry/reclaim, crash before publish, exhausted-budget promotion, and
  publish-success-before-mark crash. Use a controlled publisher/fake with
  PostgreSQL concurrency; do not make the S2 regression depend on an AMQP
  handshake.
- **Ownership and scope:** P1 remains authoritative: the Event Bus owns and
  runs its migrations. G-PERSIST-001 and G-PERSIST-004 remain `CLOSED`; this
  design does not reopen either gate. `005` is additive and follows `004`; it
  must not renumber or alter prior migrations. The public Integration Event
  envelope remains unchanged.
- **Migration compatibility:** The terminal-reason allow-list constraint accepts
  only the three reasons above. The `failed`-requires-reason CHECK is `NOT VALID`
  and no backfill is performed; legacy `failed` rows can therefore have NULL
  `terminal_reason`. PostgreSQL checks the constraint when such a row is
  updated, so operational updates to a failed row must explicitly set
  `terminal_reason` (for redrive to `pending`, explicitly clear it to NULL).
- **Shutdown and redrive runbook:** Accept the P-SHUTDOWN risk: shutdown that
  interrupts an in-flight publish, or aborts after claim, consumes an attempt
  and leaves the entry unavailable until `leaseDurationMs`. With example
  `maxAttempts=3`, three such interruptions can promote the row to retained
  `failed(lease_expired_budget_exhausted)` without delivery. Alert on retained
  failed rows with this reason. An authorized Event Bus operator must inspect
  the event and evidence, record the operational authorization, and perform any
  redrive outside this feature. Any UPDATE of a failed row must explicitly set
  `terminal_reason`; when returning it to `pending`, explicitly clear the reason
  and lease fields, and apply an attempt-budget value under the separately
  authorized operational procedure. This design selects no reset value. Fenced
  lease release with or without restoring an attempt is a design v1.2 backlog
  item.
- **At-least-once consequences:** A worker may publish and then lose its lease
  after another transaction promotes the row to `failed`; the event can be
  delivered while its row remains failed. A broker confirmation arriving after
  the configured timeout can also be followed by a duplicate publish. Both are
  compatible with at-least-once; no exactly-once behavior is claimed. The
  amqplib late-confirmation behavior was not demonstrated by the reviewer.
- **Validation notes:** `tests/integration/event-bus/outbox-relay.test.ts`
  includes a fixed `2000-01-01` timestamp and shutdown guards of 250 ms and
  500 ms; these timing-sensitive details remain future review items. The new
  lease and confirmation-timeout test files exist, but the reviewer did not run
  them. Any execution result is reported by developer on
  `ae8c216e93f2e8871421e6236cd23f6bdf6389a5`, not reproduced by the reviewer.

## Platform Notification delivery

- **Decision**: Provide Notification as a first-class, provider-neutral Application
  capability. The consuming bounded context owns the notification obligation, business
  meaning, workflow and consequences; Notification owns delivery records, attempts,
  normalized outcomes, retry state and its private persistence boundary. Model channel
  separately from provider; EMAIL is the only initially required channel. The initial
  capability is an Application boundary; any external API or channel exposure remains
  conditional and must use the existing contract, Gateway, authorization and pre-exposure
  governance.
- **Lifecycle evidence**: Keep Platform Notification acceptance, queued, submitted to
  provider, accepted by provider (where distinguishable), delivered (only with
  authoritative channel/provider evidence), retryable failure, terminal failure and
  unknown/indeterminate distinct. Report no stronger fact than evidence supports.
  Submission is not provider acceptance; acceptance is not delivery or human receipt;
  delivery and optional open-tracking telemetry are not reading or business action.
  Timeout or ambiguity is never success. Do not define a human-receipt state or claim
  generic end-to-end exactly-once delivery.
- **Authority and privacy**: Resolve tenant/platform scope from authoritative request
  context; derive recipients from governed logical identity and recipient-resolution
  capabilities, never caller-selected physical addresses. Preserve IAM/RBAC, tenant
  isolation, authoritative classification, least privilege, audit, minimization,
  redaction, encryption, retention and trace/correlation controls. Providers supply
  transport facts only. Templates are governed/versioned; rendering validates parameters,
  encodes by context and prevents injection. Action links are navigation/correlation only
  and require normal authentication and authorization at the destination.
- **Idempotency and reliability**: Match retries against the intent's business- and
  delivery-defining fields, including authoritative scope, logical recipient, purpose,
  channel, template/version, validated parameters, classification, action context and
  correlation. An equivalent retry replays the accepted result without creating another
  obligation; a mismatch fails deterministically. Reuse the governed Event Bus/Outbox
  and dead-letter controls for durable asynchronous delivery where selected; do not
  create a competing messaging or dead-letter subsystem. Delivery may be at least once
  with duplicate attempts, while effects remain idempotent where required. Bound and
  observe retries under deployment policy without choosing universal counts, backoff or
  timeout values. Publish an Integration Event for a delivery outcome only for an actual
  consumer need.
- **Evidence and testing**: Reuse the existing audit, observability, readiness and
  persistence-governance capabilities. Test state truthfulness and unknown outcomes;
  recipient, tenant, provider and classification rejection; exact and mismatched
  idempotent retries; template/action-link safety; private-state ownership; and
  provider-neutral adapters. Positive evidence proves each reported state is supported;
  negative evidence proves transport or open telemetry cannot authenticate, authorize,
  acknowledge, consent, approve or mutate consumer state. These gates are independent
  from percentage coverage.
- **Rationale**: FR-122–157 and Constitution v2.4.0 assign delivery facts to Notification
  while reserving business intent and consequences to consuming contexts. Reusing the
  existing platform boundaries avoids a second provider, broker, audit or lifecycle
  authority.
- **Alternatives considered**: Shared consumer/Notification persistence; caller-supplied
  addresses or provider fields; provider-specific canonical states; delivery/open signals
  as proof of human action; an independent notification queue/dead-letter or audit
  subsystem; mandatory external API or Integration Event; human-receipt state; fixed
  retry/timeout/retention values. Each either violates the stated ownership/evidence
  rules or selects a decision the specification defers.
- **Deferred**: Provider, persistence and broker topology, template engine, token/signing
  mechanism, tracking technology, external exposure contract, and universal retry,
  backoff, timeout or retention values remain unselected.

## Configuration and secrets

- **Decision**: Resolve configuration in the stated source order (environment, file,
  database); within a source choose the most specific applicable scope (module, tenant,
  global). Invalid updates leave the last valid value in force. Non-secret configuration
  changes record before/after values; secret-valued changes record only redacted
  references or versions, never plaintext. Secrets remain in an external secret manager.
  Non-critical changes reload without restart; database URL changes are validated and
  staged until restart, and other critical infrastructure changes may require restart.
- **Rationale**: Defines a deterministic precedence without placing secrets in platform
  data or audit records, while honoring FR-029 through FR-033.
- **Alternatives considered**: Scope overriding source priority (contradicts stated
  source priority); plaintext or encrypted secret snapshots in audit (contradicts the
  selected secret-handling boundary).

## API credentials

- **Decision**: Include tenant-scoped developer self-service API credential management
  in v1, subject to authenticated, authorized canonical API operations and auditing.
  Present a newly generated secret only at issuance and retain only a verifier or
  externally managed secret reference, not the recoverable credential.
- **Rationale**: The planning clarification resolves FR-045's former contradictory
  scope; minimizing recoverable credentials reduces exposure.
- **Alternatives considered**: Defer the capability (rejected by stakeholder);
  store reusable plaintext credential material (incompatible with secret handling).

## Recovery readiness

- **Decision**: Do not set platform-wide numeric recovery point or recovery time
  objectives in v1. Each production deployment documents its own measurable
  data-loss and restoration-time objectives, runs recovery tests against them, and
  records ownership, outcomes and any accepted gaps. The exact record format,
  approval process, test type and cadence remain deployment/operations decisions.
- **Rationale**: The objectives are deployment-specific by clarification; platform
  readiness is evidenced by documented targets and tested recovery, not invented
  global numbers. This is consistent with the contingency-planning purpose of
  [NIST SP 800-34 Rev. 1](https://csrc.nist.gov/pubs/sp/800/34/r1/upd1/final).
- **Alternatives considered**: A universal numeric RPO/RTO (unsupported by the
  clarification); omitting recovery validation (conflicts with SC-036); qualitative
  "fast" or "minimal" targets (not testable).

## Tenant capacity and deployment profiles

- **Decision**: Set no platform-wide active-tenant limit. Each production deployment
  documents and tests its active-tenant capacity and concurrency profile as part of
  its service objectives. The platform remains horizontally scalable without a
  universal tenant-count commitment.
- **Rationale**: The clarification selects deployment-specific capacity rather than
  an unsupported global ceiling. SC-014 remains verifiable against each deployment's
  documented objectives.
- **Alternatives considered**: Inventing a universal tenant maximum (unsupported);
  leaving capacity evidence undocumented (not testable against SC-014).

## Portal accessibility

- **Decision**: Treat WCAG 2.2 Level AA conformance for the in-scope documentation and
  developer portals as a release gate. Use automated checks for regression coverage
  and a human evaluation of full in-scope pages and complete user flows before release.
  Record scope and findings; an automated scan alone is not sufficient conformance
  evidence.
- **Rationale**: WCAG 2.2 is a W3C Recommendation with testable success criteria, and
  WCAG-EM 2.0 provides a structured approach for defining scope, selecting a
  representative sample, evaluating, and reporting findings.
- **Alternatives considered**: WCAG 2.1 AA (the spec selects 2.2); automated-only
  evaluation (does not establish all conformance criteria); AAA as a blanket target
  (not required by the spec).
- **References**: [WCAG 2.2](https://www.w3.org/TR/WCAG22/);
  [WCAG-EM 2.0](https://www.w3.org/TR/wcag-em-2/).

## Validation and release

- **Decision**: Validate via unit, real-adapter integration, OpenAPI and event contract,
  architecture, cross-channel authorization and tenant-isolation, end-to-end, concurrency,
  deployment-specific recovery and performance tests. Apply constitution coverage
  thresholds per layer. Benchmark the exact spec targets in explicitly documented
  environments. Test delegated access with child context, grant revocation and denial
  cases; test conditional reviewer/approver separation; gate portal release on WCAG
  2.2 AA evaluation. Add Gateway route/contract correspondence, route lifecycle,
  control-plane outage and stale-route denial tests; add architecture tests proving
  inward-owned port direction and rejecting product dependencies in Domain/Application.
  CI independently enforces Domain and Application minimum 85% and critical-scope 95%,
  Infrastructure 70%, Presentation 60%, and generated-feature unit-test coverage 85%.
  Security and authorization code inherits 95% only when it is in critical Domain or
  Application scope; mandatory boundary tests pass independently of coverage.
- **Rationale**: The feature's isolation and cross-channel promises cannot be verified
  solely through unit tests.
- **Alternatives considered**: Mock-only tests or a GUI-only verification path (cannot
  establish real isolation or canonical contract conformance).

## Follow-up validation

- Complete the Gateway product-selection ADR before implementing a product-specific
  adapter; this plan does not choose a product or define vendor configuration.
- Keep tenant active-capacity and concurrency objectives deployment-specific and
  record test profiles before interpreting performance results.
- Document operational ownership, escalation and replay procedures for dead-lettered
  deliveries. Unavailability may leave uninstall pending indefinitely; delivery is
  never silently waived.
- Classify other infrastructure settings and document restart behavior before exposing
  their update contracts. Standards grace periods cannot waive constitutional security
  or tenant isolation; after expiry, disable non-compliant modules and their dependents
  without stopping the core or unaffected modules.
- Preserve the clarified separation of platform provisioning authority and
  tenant-scoped administration in implementation and channel validation; do not infer
  child-creation authority from hierarchy, a request, or an administrative grant.
- Deployment-specific recovery objective ownership, approval, test type and cadence
  remain operational decisions; no global values are selected here.
- The parent hierarchy's maximum depth is not specified. Delegation is non-transitive
  and must be checked against the direct parent-child relationship.
