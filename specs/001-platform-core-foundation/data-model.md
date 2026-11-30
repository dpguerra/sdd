# Data Model: Platform Core Foundation

**Feature**: `001-platform-core-foundation`
**Status**: Draft
**Sources**: [spec.md](./spec.md), [research.md](./research.md), and
[constitution.md](../../.specify/memory/constitution.md)

This is a conceptual model for v1, not a physical schema or API contract. It
defines consistency, logical ownership, and security boundaries. Physical
persistence topology remains deferred; tenant context enforcement follows the
existing decisions in [research.md](./research.md). PostgreSQL, Prisma, and
Redis are existing Constitution/specification stack constraints, not new
selections made by this model; they do not determine physical persistence
topology or authorize cross-context access. This model does not select a
Gateway product, physical topology, session, normalization, encryption,
concurrency, or idempotency mechanism, capacity target, or recovery objective.

## Conventions and classifications

- **Global** records are shared platform control-plane/catalog data. A global
  record is not implicitly accessible to tenant callers; platform operations
  require separate authorization.
- **Tenant-scoped** records have a mandatory `tenant_id`. Every read, write,
  cache key, subscription, and asynchronous operation is bound to the
  authenticated current tenant.
- **Module-scoped** records identify a module and may additionally be global or
  tenant-scoped. A module identifier never substitutes for tenant authorization.
- IDs are opaque stable identifiers. Timestamps are UTC instants. Versioned
  contracts and immutable evidence are retained as versions rather than
  overwritten in place where history is required.
- Platform-wide operations with no tenant are explicit control-plane operations;
  they do not inherit an ambient tenant and must not be used to bypass tenant
  authorization.

## Entities

### DeploymentCapacityProfile — deployment-specific operational control

The deployment owner records the active-tenant capacity and concurrency
profile, service-objective reference, validation conditions, and test evidence
for each production deployment. This is operational governance metadata, not
a platform-wide tenant limit. Recovery objectives and their validation remain
deployment-specific. No numeric capacity, RPO, or RTO is selected here.

### Tenant — global identity / tenant boundary root

| Field | Meaning |
|---|---|
| `id` | Stable tenant identifier |
| `name` | Display name |
| `slug` | Human-readable key, unique across the deployment ignoring case |
| `status` | `active` or `suspended` |
| `parent_tenant_id` | Optional direct parent tenant identifier; organizational metadata only |
| `isolation_root` | Opaque logical isolation-boundary reference; it does not specify physical topology |
| `created_at`, `updated_at` | Lifecycle timestamps |

Tenant owns its users, role assignments, credentials, configuration overrides,
tenant audit records, event deliveries, and tenant-specific operational data.
Suspension is soft: it denies normal tenant operations while preserving records
for applicable compliance and retention periods. Explicitly authorized
background processing and maintenance may continue only within the suspended
tenant's context and applicable authorization, isolation, audit, and delivery
controls. No hard-delete behavior is specified.

In v1, the platform-global Platform Operator creates root and child tenants,
suspends/reactivates tenants, and bootstraps the initial Tenant Admin when none
exists. Existing non-admin users do not by themselves prevent bootstrap. A Tenant
Admin cannot create a root tenant. `ChildProvisioningRequest` is a current, internal
Foundation Application capability for recording business intent; it neither creates
nor authorizes a child and is not externally exposed. An explicit delegated-authority
policy after v1 may separately grant scoped child creation.

`parent_tenant_id` may be null and does not grant authority. When present, it
identifies one direct parent for organizational purposes. Hierarchy depth and
transitive parent relationships are not assigned platform-wide limits or
inferred authorization rules; neither the relationship nor an existing child-admin
grant authorizes provisioning.

### ChildProvisioningRequest — tenant-admin request, not tenant creation

This is the canonical record for a current, internal Foundation Application
capability, not a tenant-creation permission or external endpoint. Submission
requires an authenticated principal, valid session, authoritative tenant context,
Foundation IAM/RBAC, and applicable Tenant Admin authority. Requester and parent
tenant derive from authenticated authority, not caller input. Caller-controlled
fields are business intent only: the current contract accepts a proposed child name,
proposed slug, optional rationale, and stable idempotency identity. A proposed slug
does not reserve a slug or namespace. A parent relationship or grant to administer
an existing child does not expand authority. Submission never invokes `createTenant`;
no request creates, authorizes, reserves, or allocates a tenant or infrastructure.

| Field | Meaning |
|---|---|
| `request_id` | Stable request identity |
| `parent_tenant_id`, `requester_user_id` | Authoritative tenant scope and attributable Tenant Admin requester, derived from authenticated context rather than caller input |
| `proposed_name`, `proposed_slug` | Proposed values only; not a Tenant record, reservation, or accepted unique slug |
| `request_reason` | Optional requester-supplied rationale, subject to audit/data minimization rules |
| `idempotency_identity` | Reference to the canonical IdempotencyRecord scoped to requester, tenant, and request operation |
| `status`, `creation_authorized` | `received` (`RECEIVED`) while open, then `closed` (`CLOSED`); `creation_authorized` permanently remains `false` |
| `closure_outcome` | Exactly one outcome on closure: `not_approved`, `fulfilled`, or `withdrawn`; `fulfilled` records only successful completion of the independent Platform Operator `createTenant` operation |
| `submitted_at`, `closed_at`, `closed_by` | Request creation time and attributable terminal time/actor or service |
| `created_tenant_id`, `creation_operation`, `creation_authority`, `creation_evidence_reference` | Present only for `fulfilled`, identifying the separately created Tenant, canonical `createTenant` operation, Platform Operator authority, and independent authoritative evidence |
| `governing_authority_reference` | Applicable policy or authority evidence for acceptance or terminal action; a reference is not itself authority |
| `correlation_id`, `trace_id`, `audit_reference` | Correlation/trace and reference to attributable immutable evidence in the existing audit capability |
| `version` | Logical concurrency token for revalidating state transitions; no physical concurrency mechanism is selected |
| `classification` | Policy-derived classification for the request and its evidence, not caller-controlled input |

The lifecycle is exactly `RECEIVED` → `CLOSED`; `CLOSED` is terminal and has
exactly one terminal outcome. An open request has no outcome. Withdrawal requires
an explicit request, current requester authority, applicable policy permission,
attributable actor, and evidence, and has zero tenant-creation or reservation effect.
`NOT_APPROVED` means only that the applicable governed process determined the request
will not lead to child provisioning; it is not a RACI `AuthorizationDecision` or a
shared rejection primitive. A terminal request cannot be withdrawn or reopened.
Submission and closure are recorded through the existing immutable, secret-free
AuditRecord capability with actor/service, tenant, request, time, authority,
correlation, trace, classification, and applicable reason/result attribution.

At most one terminal outcome may become authoritative. Each terminal action
revalidates current request state, actor/service authority, authoritative
tenant/platform context, and applicable policy; a losing concurrent action creates
zero conflicting governed effects. Exact idempotency compares stable identity,
authenticated requester, authoritative parent tenant, and every accepted
business-intent attribute using effective omitted/defaulted values and only explicit
attribute-specific normalization. Correlation, trace, and transport metadata are
excluded. Exact replay returns the same effective request without a duplicate
obligation or provisioning effect; conflicting reuse fails deterministically and
creates no additional request or provisioning effect.

A `FULFILLED` result is recorded only after a separately authorized Platform
Operator completes canonical `createTenant`, the resulting Tenant is identified,
and authoritative correlated creation evidence exists. Fulfillment is an observed
outcome; the request neither invokes nor retrospectively authorizes tenant creation.
This model defines no external route, exposure channel, RACI workflow, or required
Notification dependency.

The existing audit/evidence capability also retains attributable evidence for
cross-tenant denials, conflicting idempotency reuse, and terminal actions that lose
a concurrency race. A denial before acceptance creates no accepted request effect;
conflict or losing-action evidence does not create another request or conflicting
governed effect.

### TenantDelegatedAdministrationGrant — child-owned, tenant-scoped

| Field | Meaning |
|---|---|
| `id` | Stable grant identifier |
| `child_tenant_id` | Child tenant that owns and may create/revoke the grant |
| `parent_tenant_id` | Direct parent tenant named as the delegated actor tenant |
| `allowed_operations` | Explicit canonical operation scopes granted to the parent |
| `status` | `active` or `revoked` |
| `created_by`, `created_at` | Child-authorized grant creator and creation timestamp |
| `revoked_by`, `revoked_at`, `revocation_reason` | Revocation attribution and reason, when revoked |

A grant is required for parent-to-child administration and is never implied by
the parent reference. It grants no operations outside
`allowed_operations`; scopes are canonical permissions/operations, not broad
tenant, role, module, or data categories. Each request revalidates the active
grant, direct parent relationship, actor membership and authority in the parent
tenant, and all non-delegable platform rules. The result is a deny-by-default
decision: missing, mismatched, revoked, suspended, or otherwise invalid grant
context is denied.

On an allowed delegated operation, the effective tenant context is the child
tenant; the parent tenant actor and grant are retained only as attribution in
audit/evidence. The operation may not broaden the parent's authority, access
child data outside the grant, or access a grandchild or unrelated tenant. There
is no transitive access: child-owned grants are required independently for
each direct parent-child relationship, and hierarchy changes invalidate grants
that no longer match that relationship.

### ModulePersistenceBoundary and DataOwnershipDeclaration — logical ownership

These are conceptual ownership/governance records, not physical database
objects. A module or bounded context owns its private authoritative state,
including its persistence model and invariants, inward-owned persistence port,
adapter, schema evolution, migrations, local transaction boundary, and lifecycle.
The owner and boundary are identifiable and independently verifiable. Enforceable
logical ownership preserves distinct migration authority, least-privilege module
identity/access, tenant isolation, prevention of unauthorized cross-boundary
reads and writes, and persistence-access attribution. Physical co-location does
not confer access or shared authority. Whether boundaries use separate databases,
schemas, clusters, servers, or another topology remains deferred.

Each authoritative business datum has one declared owner. A non-owning module
that needs eventual information maintains its own explicitly derived projection;
it does not read or mutate the owner's private persistence.

### User — tenant-scoped

| Field | Meaning |
|---|---|
| `id`, `tenant_id` | Identity and mandatory owning tenant |
| `email` | Login/contact email |
| `password_hash` | bcrypt or equivalent one-way password hash; never plaintext |
| `display_name` | User-facing name |
| `status`, `deactivated_at` | Active/deactivated account state and applicable deactivation time |
| `created_at`, `updated_at`, `last_login_at` | Lifecycle/authentication timestamps |

A user belongs to exactly one tenant. Tenant identity in a token or request must
be validated against this membership; it is not trusted solely because it was
provided by a client. Email uniqueness is tenant-qualified and case-insensitive:
the same address may identify one account in different tenants, but not duplicate
accounts in one tenant. The comparison/normalization and persistence mechanism
are not selected here. Sign-in resolves an explicit valid tenant before account
selection and is denied without one. A Tenant Admin may deactivate a user in
that Tenant Admin's tenant. Deactivation is soft: the user account and audit
history are retained under applicable retention governance. Deactivation
revokes all of the user's active `AuthenticationSession` records, immediately
invalidating their access and refresh tokens and denying subsequent requests
and refreshes; the propagation and enforcement mechanism is not prescribed.

### PlatformOperatorAccount — platform-scoped, documentary draft

The operator account uses its own table in the identity schema, populated by a
deployment script ([research decision D-OPERATOR](./research.md)). The fields below
are drawn from the existing sources; their operator-specific constraints remain
subject to the open questions below.

| Field | Meaning and source |
|---|---|
| `id` | Account identity; `identity.users` DDL, [001-identity-boundary.sql](../../migrations/identity/001-identity-boundary.sql):4; User entity above |
| `email` | Login email; `PlatformLoginRequest`, [openapi.yaml](./contracts/openapi.yaml):3323–3326; `identity.users` DDL, [001-identity-boundary.sql](../../migrations/identity/001-identity-boundary.sql):6 |
| `password_hash` | One-way password hash, never plaintext; User entity above; `identity.users` DDL, [001-identity-boundary.sql](../../migrations/identity/001-identity-boundary.sql):8. The login request accepts a write-only `password`, [openapi.yaml](./contracts/openapi.yaml):3327–3330 |
| `status` | Account status; User entity above; `identity.users` DDL, [001-identity-boundary.sql](../../migrations/identity/001-identity-boundary.sql):10 |

OPEN QUESTION (owner decision): Operator-specific email comparison and uniqueness,
identifier allocation, account status values and lifecycle, and whether additional
account fields are needed are not specified by these sources. No additional fields
are selected here.

Platform Operator authority is platform-global and separate from tenant roles
([spec.md](./spec.md):620, 629); this account does not derive that authority from
tenant membership.

### Role and UserRole — tenant assignment, with explicitly marked global roles

**Role** fields: `id`, `name`, `permissions`, `scope` (`tenant` or
`platform`), and `tenant_id` (required for tenant roles, absent for global roles).
The v1 tenant role names are Tenant Admin, User, Billing Manager, Developer, and
Governance Officer. Platform Operator is a separately authorized platform-global
role. Organization Administrator is a persona mapped to Platform Operator for
tenant provisioning, suspension/reactivation, and initial Tenant Admin bootstrap,
not a separate role. Permissions are governed by platform policy, not arbitrary
client-supplied values.

**UserRole** fields: `user_id`, `role_id`, `tenant_id`, `assigned_at`,
`assigned_by`. Assignment is tenant-scoped and must refer to a user and tenant
role in that same tenant. A platform role is separately granted
and authorized; it does not imply access to tenant data.

### AuthenticationSession and authentication tokens — tenant or platform scope

An **AuthenticationSession** is the conceptual identity and current status for
one authenticated session: `session_id`, principal identity, scope, status
(`active`, `revoked`, or `expired`), and lifecycle timestamps. A tenant session
also has its required `user_id` and `tenant_id`; an explicitly platform-scoped
operator session has no ambient tenant and grants no implicit tenant access.
Access and refresh tokens are logically bound to that session; token claims and
the session-status storage/validation mechanism are not prescribed.

JWT access tokens carry subject, tenant, roles, issue time, and expiry (15
minutes); refresh tokens carry subject, tenant, token type, issue time, and
expiry (7 days) and are delivered in an httpOnly cookie. Tokens are validated
for signature, expiry, current tenant membership, and applicable session
status. Concrete token/session persistence and revocation mechanisms are not
prescribed here.

Logout revokes refresh-token use for the current session only and makes every
already-issued access token for that session invalid immediately for subsequent
requests; other sessions remain usable. Each applicable authorization check
must establish sufficiently current session status and deny access if that
status cannot be checked. The persistence, propagation, and recovery mechanism
for session status is deferred. User deactivation immediately invalidates that
user's access and refresh tokens across all of the user's sessions; subsequent
requests and refreshes are denied.

### Audit records — tenant-scoped or explicit platform scope

**AuditRecord** fields: `id`, `tenant_id` (nullable only for explicitly
platform-scoped events), `actor_type`, `actor_id`, `action`, `target_type`,
`target_id`, `occurred_at`, `reason` when supplied, `correlation_id`, and
redacted structured details. Delegated-administration evidence additionally
records `effective_tenant_id` (the child context), `parent_tenant_id`,
`parent_actor_id`, and `delegation_grant_id` when the actor is operating under
a grant. It records login, logout, refresh, failed
authentication, tenant/user/module/standards/configuration/credential changes,
and attempted isolation violations. Audit records are immutable and retained
for seven years. Secret values are never included in details.

### ModuleSubmission, ModuleDefinition, ApprovedCode, ModuleInstallation, and dependency

**ModuleSubmission** is tenant-scoped: `id`, `tenant_id`, `submitted_by`,
`submitted_at`, versioned manifest, immutable artifact reference, `artifact_digest`
of the submitted artifact for integrity and evidence, and `status`, whose complete
enum is `pending_review`, `approved`, `rejected`,
`published`, or `revoked`. An authorized partner creates a new submission in
`pending_review` without core-repository access; submission does not execute code.
Only a Platform Operator, authorized through the applicable governed capability,
may perform these status changes:

| From | To | Condition |
|---|---|---|
| `pending_review` | `approved` | Positive review and separate positive approval of the exact immutable artifact digest, under the applicable separation-of-duties policy |
| `pending_review` | `rejected` | Negative review or approval decision |
| `pending_review` | `revoked` | Withdrawal or revocation |
| `approved` | `published` | Authorized catalog publication after successful manifest validation and active positive review and approval of the exact digest |
| `approved` | `revoked` | Withdrawal or revocation |
| `published` | `revoked` | Withdrawal or revocation |

A positive review records a review decision while the submission remains
`pending_review`; it is not itself a status transition.
`rejected` and `revoked` are terminal, and rejected submissions cannot become
active. Any other status change, including a return to `pending_review`, or an
unauthorized change is denied without mutation and audited. An exact retry
follows applicable idempotency rules and does not create another transition.
Resubmission after rejection or revocation creates a new submission in
`pending_review`, with fresh review and approval; prior decisions and status
remain immutable and are not inherited. A changed approved artifact likewise
requires a new submission and fresh review and approval.

Review, approval, publication, and revocation use the submission version as
their optimistic-concurrency target. Each accepted review and status transition
advances that version, including a positive review that leaves the status
`pending_review`. For HTTP, a strong `If-Match` is required;
a stale precondition returns 412 and a missing precondition returns 428, without
mutation. An invalid transition returns HTTP 409 with Problem code
`lifecycle_conflict`, without mutation. Other channels preserve equivalent
concurrency, authorization, idempotency, and audit semantics. No storage or
concurrency-control mechanism is prescribed.

Creation and each accepted status transition produce immutable, attributable,
secret-free audit evidence containing submission and tenant IDs, actor, time,
previous and new status (no previous status for creation), artifact digest,
reason and decision or supporting-evidence reference, correlation context, and
applicable policy version.

Submission status is distinct from certification, installation/lifecycle,
publication eligibility and publication status, and channel-exposure status.
Publication and installation require active positive review and approval of the
exact digest and applicable standards validation. Approval does not bypass
certification, and certification does not bypass mandatory applicable
pre-exposure gates. Catalog publication does not install or activate a module or
expose a route; Gateway exposure remains subject to applicable contract,
architecture, security, authorization, tenant, and channel gates. Revocation
invalidates applicable approval and availability eligibility; affected exposure
is disabled, withdrawn, or reconciled under its governed lifecycle without
discarding pending delivery obligations, and is not reported available while
eligibility is invalid. Route or installation withdrawal is a separate lifecycle
outcome and does not itself change submission status.

**ModuleDefinition** is global catalog data representing a module and its manifest:

| Field | Meaning |
|---|---|
| `id` | Stable module identity / manifest name |
| `description` | Catalog description |
| `current_version` | Catalogued version (not a side-by-side installation guarantee) |
| `manifest_reference` | Immutable reference to the versioned manifest that was validated |
| `created_at`, `updated_at` | Catalog timestamps |

Each versioned manifest declares `name`, `version`, dependencies, permissions,
event and query contracts, Integration Event and provider contracts where
applicable, and the platform standards version it targets. For every externally
consumable synchronous capability, it additionally declares the module-owned
canonical API contract and supported versions, externally publishable operations,
route-publication metadata, compatibility rules, authentication requirements,
authorization requirements, tenant requirements, and observability requirements.
A manifest may declare an operational endpoint; it may also declare outbound
capability/provider requirements. Those lists may be empty when the module does
not expose or require the corresponding capability. Manifest fields express
governed capabilities and contracts, never substitute an implementation,
Infrastructure technology, or provider product for a contract. `name` is globally
unique; module names are the namespace for event types.

**ApprovedCode** is derived trust evidence linking `module_id`, `version`,
`artifact_digest`, and an active approval. Installation is permitted only for
the exact platform-computed immutable artifact digest that has positive review
and approval evidence; approval of a name or version alone does not approve
changed code. Unreviewed code is not an allowed v1 installation. Operator
review and approval are trust boundaries, not claims that in-process code is
sandboxed or safe against malicious behavior.

**ModuleReviewDecision** and **ModuleApprovalDecision** are distinct append-only
decision records. A review or approval may only be recorded for the exact
platform-computed `artifact_digest` of the immutable submission; it binds the
decision to the submission and module version. The review decision records
`reviewer_identity`, `reviewed_at`, `result`, review evidence/reference, and
immutable audit attribution. The approval decision additionally records
`effective_policy_version`, `approver_identity`, `approved_at`, `result`,
approval evidence/reference, and immutable audit attribution. Publication and
installation revalidate the active positive approval against the exact digest.

The deployment-configured separation-of-duties policy is evaluated at approval
time. If that policy requires distinct identities, an approver who is also the
reviewer is denied approval; otherwise one identity may satisfy both roles.
The deployment policy, effective policy version, reviewer identity, approver
identity, and audit evidence remain recorded even for the permitted
configuration. The platform does not infer separation or impose a single
deployment-wide rule.

**ModuleInstallation** fields: `id`, `module_id`, `version`,
`approved_artifact_digest`, `status`, `installed_at`, `updated_at`,
`failure_reason` (non-secret diagnostic), and optional `standards_grace_id`.
The registry/installation control plane is global in this conceptual model;
module operations on tenant data still require a separately resolved tenant
context and authorization.

**TenantModuleEnablement** is tenant-scoped: `tenant_id`, `module_installation_id`,
`status`, `version`, and timestamps. Tenant installation creates this relation to
the shared approved deployment. Tenant lifecycle operations cannot mutate another
tenant's enablement. Shared code cannot be stopped or unregistered while another
tenant remains enabled; platform-wide failures affect the shared deployment and
its dependents.

Installation lifecycle: `registered → validating → validated → starting →
running → stopping → stopped → unregistering → unregistered`. Validation or
startup may instead transition to `failed`; a failed optional module remains
unavailable. The core and unaffected modules continue operating. Any transitive
dependent of a failed or unavailable dependency is also unavailable until its
dependency chain is valid and running. Dependency edges identify
`module_id`, `dependency_module_id`, and declared version constraint; circular
dependencies are rejected. Uninstall/drain transitions are detailed under
event delivery below.

### CanonicalApiDeclaration and PublishableOperation — module-owned

**CanonicalApiDeclaration** is a global, versioned module-owned contract record:
`id`, `module_id`, `contract_name`, `contract_version`, `machine_readable_contract`,
`compatibility_rule`, `request_semantics`, `response_semantics`,
`business_error_semantics`, `authentication_requirement`,
`authorization_requirement`, `tenant_requirement`, and
`observability_requirement`. Its manifest declaration is linked to the exact
version. REST declarations identify a valid OpenAPI contract. The declaration is
owned by the module bounded context and remains the source of business API
semantics; Platform Core does not redefine it with a generic controller or use
Gateway configuration as its sole source.

**PublishableOperation** is a module-owned declaration of one externally
publishable operation: `id`, `canonical_api_declaration_id`, `operation_name`,
`availability_scope`, `compatibility_rule`, `authentication_requirement`,
`authorization_requirement`, `tenant_requirement`, and
`observability_requirement`. It does not name internal hosts or deployment
topology and it may be empty for a module with no external synchronous capability.
An inbound application adapter exposes the corresponding authoritative
application capability. Channel adapters, MCP tools, CLI/GUI/SDK/automation
consumers invoke that capability; they do not create a second business contract
or use Gateway administration to bypass it.

**OperationalEndpointDeclaration** is optional manifest data for a health,
readiness, or liveness endpoint. It declares the governed endpoint purpose and
exposure exception, but no business operation or tenant data semantics. Direct
reachability is allowed only under the narrow governed deployment exception and
must not mutate state, grant authority, expose unauthorized tenant data, or
bypass application controls.

### RoutePublicationMetadata and GatewayRoutePublication — product-neutral lifecycle

**RoutePublicationMetadata** is module/operation metadata associated with a
published canonical declaration. It records the externally supported
contract/version, publication intent, edge-authentication requirement,
applicable traffic/quotas, request-size constraints, abusive-traffic protection,
applicable CORS/observability requirements, and compatibility metadata. It is
conceptual publication declaration rather than a chosen Gateway product,
vendor configuration, or route convention. Conflicting or undeclared metadata
is rejected and identified; external exposure remains absent.

**GatewayRoutePublication** is a global Platform Core-owned control-plane
record: `id`, `module_id`, `module_installation_id`, `canonical_api_declaration_id`,
`publishable_operation_id`, `supported_contract_version`,
`route_publication_metadata_id`, `status`, `validation_evidence`,
`last_validated_configuration`, `last_validated_at`, `data_plane_status`,
`control_plane_status`, `discrepancy_reason`, `correlation_id`, and
timestamps/outcomes. It coordinates, but does not implement, module business
capabilities. It records the last successfully validated data-plane
configuration separately from the desired/recently requested configuration.

Allowed lifecycle: `draft → validating → rejected` or
`draft → validating → activating → active`; `active → updating → active`,
`active → disabling → disabled`, `active → withdrawing → withdrawn`, or
`active → suspending → suspended`. An activation/update/withdrawal may also
remain `incomplete` and must not be reported as successful or complete.
`rejected`, `disabled`, `suspended`, `withdrawn`, and unavailable capabilities
are not governed as externally active. Disablement, suspension, withdrawal,
uninstall, expiry, loss of support, non-compliance, failed revalidation,
missing identity/tenant/authorization context, or capability failure withdraw or
disable the publication and are observable.

While the Gateway control plane is unavailable, route registration, update,
withdrawal, and activation pause. Active data-plane routes may continue routing
only with their last successfully validated configuration for capabilities that
remain available. The application capability remains authoritative and fails
closed for disabled or unavailable capabilities or missing/invalid required
identity, tenant, authorization, or policy context. Gateway acceptance never
constitutes application authorization. The control/data-plane discrepancy,
continued last-known-good routing, recovery, and reconciliation outcome remain
observable.

**ChannelExposureGateEvidence** conceptually associates a capability and
canonical contract version with each channel that actually exposes it. It
identifies applicable gate categories, outcomes, evidence references, assessment
time, and eligibility/invalidation status. New publication or activation
requires current positive evidence for all mandatory applicable contract,
architecture, security, authorization, tenant, policy, governance, and
channel-compatibility gates. Missing, failed, expired, or stale evidence blocks
exposure. Material contract, policy, tenant-enforcement, certification,
architecture, security, or lifecycle changes invalidate affected eligibility;
new exposure is denied and existing exposure is disabled, withdrawn, or
reconciled under the governed channel lifecycle. Outcomes and invalidation are
observable. This model does not prescribe a gate runner, evidence store, or
channel-specific implementation.

### OutboundCapabilityRequirement and CapabilityPort

**OutboundCapabilityRequirement** is manifest and module metadata:
`id`, `module_id`, `required_capability`, `provider-neutral contract`,
`required_provider_kind`, `authentication_requirement`, `tenant_requirement`,
`observability_requirement`, and status. It describes a capability such as
provider-dependent DNS or storage behavior, not a concrete vendor SDK or API.
It may be empty; vendor-specific models and APIs remain inside infrastructure
adapters.

**CapabilityPort** is an inward-owned application or domain capability contract:
`id`, `owner_inner_layer`, `owner_bounded_context_id`, `capability_semantics`,
`operation_contract`, and `error_contract`. Application code owns outbound
ports it needs (for example persistence, messaging, Gateway management, and
provider capabilities); the inner abstraction expresses platform/domain
capability semantics rather than transport or vendor behavior. Infrastructure
implements the port through an infrastructure adapter. Domain and canonical
Application contracts must not leak vendor, broker, ORM, persistence, Gateway,
or provider-specific types.

Gateway management is represented by a Platform Core-owned application
`CapabilityPort` implemented by a Gateway infrastructure adapter. It is not a
module-owned business API, and Domain/Application code must not depend on
Gateway-product SDKs, plugins, CRDs, administrative APIs, or persistence models.
Messaging, persistence, and provider integrations follow the same inward-port,
outward-adapter direction. A pure domain collaborator with no meaningful
external technology boundary does not require an artificial port.

### DomainEvent, EventContract, Subscription, and EventDelivery — tenant-scoped events, global contracts

**DomainEvent** is immutable and tenant-scoped: `event_id` (UUID),
`aggregate_id`, `tenant_id`, `timestamp`, `event_type`, `data`, `metadata`,
`schema_version`, `source_module_id`, and `correlation_id`. An event or
asynchronous message contains only fields required by at least one documented
authorized consumer, required canonical envelope metadata, and fields permitted by
applicable classification, privacy, and tenant policy. Every non-envelope field
must have a documented consumer or governance requirement; exclude fields without
one. Use references instead of full entities when they meet the documented need.
Tenant-scoped publishing requires a valid current tenant; global/platform events,
if any, are explicitly classified and separately authorized. This rule does not
require an event for Child Provisioning without a current authorized consumer need.

**EventContract** is a global versioned registry record: `event_type`,
`schema_version`, `source_module_id`, schema/documentation reference, and
compatibility metadata. `event_type` is globally unique by module namespace
(for example `module.EventName`); contract versions are independently
versioned from internal domain models.

**EventSubscription** fields: `id`, `subscriber_module_id`, `event_type`,
`handler_id`, `status`, and tenant assignment/filter where applicable.
Subscriptions are tenant-scoped for tenant events. A subscriber cannot widen
its tenant access through a filter or platform-wide subscription. A new
subscription receives no events accepted before its activation; previously
assigned delivery obligations remain subject to governed retries and replay.

**DerivedProjection** is owned by the consuming module and remains explicitly
non-authoritative for source facts. Where applicable it identifies the source
module, source contract/event type and version, tenant, source aggregate/resource,
event identity, last-applied version/event/checkpoint, and correlation/trace
context. It is populated from governed Integration Events, not another
module's persistence. Projection freshness, replay, reconciliation, rebuild,
incompatible-version, and unavailable-source behavior are defined by the
owning module without a platform-wide numeric staleness target.

**EventDelivery** tracks the accepted event-to-subscriber obligation:
`id`, `event_id`, `subscription_id`, `subscriber_module_id`, `tenant_id` (for tenant events),
`status`, `attempt_count`, `next_attempt_at`, `last_error` (redacted),
`assigned_at`, and `processed_at`. At-least-once delivery permits duplicate
attempts. Transient errors are retried; persistent errors are dead-lettered,
alerted, and retained for authorized replay. A dead-lettered delivery is still
an outstanding obligation, not successful processing.

Event lifecycle: accepted event is persisted with its operation and outbox
entry; delivery is assigned, attempted/retried, then processed or dead-lettered.
Event archival and retention duration or lifecycle are governed by the applicable
event-delivery policy decision under T051 and remain configurable per tenant under
that policy. A retention/lifecycle rule must be selected through that existing
decision before policy-dependent T053 archival behavior proceeds; no value is
selected here. The policy must account for
applicable replay requirements, recovery windows, classification, privacy,
audit/evidence, disposition, and operational recovery requirements. Archival must
preserve pending, in-flight, retrying, and dead-lettered obligations and the data
needed for authorized replay; it does not silently discard or mark an unprocessed
event successful.

### Outbox, inbox/idempotency, and request idempotency

**OutboxEntry** is persisted in the same database transaction as the
corresponding domain change and event: `id`, `event_id`, `tenant_id` when
applicable, `created_at`, `status` (`pending`, `published`, `failed`),
`attempt_count`, `published_at`, redacted error metadata, nullable `claim_token`,
`claimed_by`, `lease_expires_at`, and `terminal_reason`. `claimed_by` identifies
the relay instance (`HOSTNAME`, falling back to `outbox-relay`); each claim has
a fresh random `claim_token`. The claimed state is derived from a pending entry
with an active lease; it is not a new `status`.
The current Application port returns the token separately in `OutboxClaim`; its
`OutboxEntry` interface does not expose `claim_token`, `claimed_by`,
`lease_expires_at`, or `terminal_reason` as entry properties.

The publisher consumes one attempt atomically when it claims an entry. Each
entry's claims and publishes are bounded by `maxAttempts`; a crash before
publishing still consumes that claim. Expired leases may be reclaimed while the
attempt budget remains. An expired lease at or beyond the limit is atomically
promoted to terminal `failed`, never left pending but ineligible. A NULL lease
is treated as expired for this budget-exhaustion promotion. A publish
failure consumes the already-counted claim; it returns to `pending` only when
the budget remains, otherwise it becomes terminal `failed`. Terminal failure is
retained with `terminal_reason` identifying exactly one of `publish_failure`,
`lease_expired_budget_exhausted`, or `invalid_payload`; it is never silently
deleted. Invalid payload is terminalized immediately through a fenced failure
transition. Redrive is an authorized operational action outside this feature.

`claimNextPending(policy)` returns an `OutboxClaim` containing the entry and its
token. Every completion and failure operation uses that token and updates only
the matching entry whose token is current and status is `pending`. Success uses
`markPublished`; retryable/terminal publish failure uses `recordFailure`; terminal
validation failure uses `markTerminalFailure(entryId, claim_token, reason)`.
That terminal operation accepts the approved reason `invalid_payload`. Every
transition is conditioned on `(id, claim_token, status='pending')`; a zero-row
update means the lease was lost and causes no state change. Lease timestamps use
the database clock. Lease duration and broker confirmation timeout are both
explicit deployment configuration, each without a production default. Startup
validates that lease duration exceeds the confirmation timeout plus a configured
margin. `EVENT_DELIVERY_POLICY` requires positive safe-integer millisecond values
for the three timing fields, checks safe addition, and enforces strict
`leaseDurationMs > confirmationTimeoutMs + leaseMarginMs`. The committed adapter
bounds confirmation wait with `RABBITMQ_CONFIRMATION_TIMEOUT` as an
`InfrastructureError`; earlier code had no bounded confirmation wait. Among
eligible entries, claims order by
`created_at`; no global ordering is guaranteed unless the specification requires it.

Migration `005` adds `terminal_reason` with the approved allow-list. Its
`failed`-requires-reason check is `NOT VALID` and performs no backfill, so legacy
failed rows may retain NULL reason. Updates to those rows are checked; an
operational redrive update must explicitly set `terminal_reason` (NULL when
returning the row to `pending`).

**Implementation status:** IMPLEMENTED (design v1.1 + C0) in commit
`ae8c216e93f2e8871421e6236cd23f6bdf6389a5`; independent review D10 FAIL formal
reclassified PASS_WITH_FINDINGS by human; `/speckit-converge` pending. Test results are reported by the developer on commit `ae8c216e93f2e8871421e6236cd23f6bdf6389a5` and were not reproduced by the reviewer.

Broker publication is not treated as an atomic exactly-once effect. Delivery
remains at least once, and consumers must keep local effects idempotent.

**EventInbox/ProcessedEvent** records successful local subscriber effects:
`subscription_id`, `subscriber_module_id`, `event_id`, `tenant_id` when applicable,
`processed_at`, and effect/result reference. Its unique identity is
`(subscription_id, tenant_id, event_id)` for tenant-scoped events.
The consumer owns this state. Deduplication and the local business effect commit
atomically. Arbitrary external side effects are not guaranteed exactly once.

Publisher-owned Outbox state and consumer-owned Inbox/idempotency state remain
inside their respective private persistence boundaries. A shared supporting
infrastructure does not transfer ownership or prescribe a physical topology.

**IdempotencyRecord** supports canonical API commands across channels:
`tenant_id` (or explicit platform scope), `principal_id`, `operation`, `idempotency_key`,
`request_fingerprint`, `status`, stored outcome/reference, and timestamps.
Uniqueness is scoped to the authorized principal, tenant or platform scope, and
operation. Concurrent reuses with a different request fingerprint must not be
interpreted as the same command. G-PERSIST-004 requires an accountable owner to
select a duration or lifecycle rule at least as long as the maximum legitimate
retry window and maximum reconciliation/recovery window, preserve in-progress
protection through completion, and satisfy audit, classification, privacy, and
disposition requirements. The owner records policy input, selected rule, evidence
methodology, and stopping condition before stateful idempotency implementation.
No universal duration is specified. The exact conflict response remains a contract
decision.

Module drain/uninstall remains pending until every event already assigned to
that module's subscriptions has been successfully processed. Subscription closure and assignment are coordinated so an event
accepted for an active subscription cannot fall between them. The module stops
accepting new assignments as part of drain; assigned events continue to be
retried/replayed, including persistent failures. Only after that tenant's obligations are processed may its handlers unregister
and its enablement reach `unregistered`. Shared deployment code remains registered
while any other tenant is enabled.
The precise mechanism for pausing new assignment while preserving accepted
delivery is an implementation detail.

### Sensitive persisted data and classification

Applicable data-classification and privacy requirements follow sensitive data
across authoritative private persistence, consumer-owned projections, backups,
restore artifacts, exports, archives, analytical copies, and persisted
dead-letter payloads and any other applicable persisted copies. Applicable
sensitive persisted Platform Core and module-owned data, including personally
identifiable information where present, is protected at rest using AES-256.
Each copy preserves its applicable classification, tenant isolation, retention,
and access controls. Classification taxonomy, encryption design, key management,
and implementation mechanism are not selected by this conceptual model.

### ConfigurationValue and ConfigurationChange — global, tenant, or module scope

**ConfigurationValue** fields: `id`, `key`, `source` (`environment`,
`file`, `database`), `scope_type` (`global`, `tenant`, `module`),
`tenant_id`/`module_id` as required by scope, `environment`, `version`,
`value` for non-secrets or `secret_reference` for secrets, `secret` flag,
`valid_from`, and `updated_at`. Secret material lives only in the external
secret manager; neither plaintext nor recoverable secret snapshots are stored
in platform data.

Resolution order is source priority (environment, then file, then database);
within the winning source, the most specific applicable scope is selected
(module, tenant, global). Invalid updates do not replace the last valid value.
Non-critical changes may hot-reload; critical infrastructure changes may need
restart. A database URL update is validated and staged as a candidate, with
the active connection setting unchanged until restart applies it.

**ConfigurationChange** is an audit/change-history record: `id`, configuration
key and scope, `tenant_id`/`module_id` where applicable, actor, reason,
timestamp, validation result, and version. Non-secret changes retain before
and after values. Secret changes retain only redacted references or versions,
never secret values. Staged changes distinguish candidate from active version.

### StandardsVersion, StandardsGrace, and ComplianceReport — global governance

**StandardsVersion** fields: `version`, `release_date`, `breaking_changes`,
`migration_guide`, and enforcement metadata for new installations.

**StandardsGrace** fields: `id`, `standards_version`, `started_at`,
`expires_at`, and the set of already-installed module installations covered.
Grace applies only to modules already installed when the grace period applies.
An installation created during that period must meet the standards enforced
for new installations and is rejected if it does not. After expiry,
non-compliant modules and their dependents are disabled; the core and unaffected
modules remain available.

Grace affects standards conformance only. It never relaxes authentication,
authorization, tenant isolation, secret handling, reviewed-code approval, or
other security controls; every operation must still enforce the strict current
tenant context.

**ComplianceReport** fields: `id`, `module_installation_id`,
`standards_version`, `assessed_at`, `violations` (including remediation
guidance), and `status`, the report's assessed compliance status. This status is
not an authorization or RACI decision, module or certification approval, or
deployment permission. **ComplianceTransition** history records module, standards
version, prior/new status, and timestamp. Standards releases, reports, and history
are global governance records; access to them is still authorized.

### ApiCredential — tenant-scoped developer API credential

Fields: `id`, `tenant_id`, `owner_user_id`, `label`, `status` (`active`, `revoked`, or
`expired`), `created_at`, `expires_at`, `last_used_at`, `revoked_at`, and either a
one-way `secret_verifier` or an external secret-manager reference. A newly
generated secret is shown only at issuance; it is never recoverable from the
platform database and never appears in audit details or logs. Credential
creation, use-sensitive changes, and revocation are audited.

Credential operations use canonical authorized application capabilities.
Developer API credentials are limited to developer/extension tooling and cannot
invoke tenant business capabilities. Such capabilities require a separately
authorized tenant identity with applicable IAM/RBAC authority. A credential
cannot select another tenant or grant itself roles/permissions. Authentication
and authorization are revalidated on every request. Credential format, optional
expiry, and rotation policy are not specified.

### NotificationIntent — consumer-owned business obligation and provider-neutral request

The consuming bounded context owns the authoritative business reason,
notification obligation, workflow state, recipient rules, and interpretation
of any delivery consequence. Its **NotificationIntent** expresses a request to
the Platform Notification capability; it is not itself a delivery record or
business-state transition. The intent's canonical facts are:

| Fact | Meaning |
|---|---|
| `intent_id`, `idempotency_identity` | Stable identity of the requested notification and exact-retry key |
| `source_context`, `source_module`, `source_capability` | Authoritative requesting bounded context and capability |
| `requesting_principal_ref` | Authenticated principal or service identity attributable to the request |
| `scope_type`, `tenant_id` | Explicit tenant scope, or separately authorized platform scope; tenant scope requires `tenant_id` |
| `logical_recipient_ref` | Governed principal or group reference, distinct from any resolved physical destination |
| `purpose`, `notification_type` | Consumer-defined reason and semantic category |
| `requested_channel` or `channel_preference` | Provider-neutral channel request; channel is distinct from provider |
| `template_id`, `template_version` | Governed template identity and version |
| `locale`, `validated_parameters` | Applicable locale and parameters validated against the governed template |
| `classification` | Authoritative information/data classification, constrained by applicable source, consumer, template, scope, channel, and security policy; caller input cannot lower it |
| `action_context` | Optional governed navigation/correlation context, never authorization |
| `correlation_id`, `trace_context`, `created_at` | Attribution, observability, and creation time |
| `importance`, `semantic_category` | Delivery importance and notification semantics without transferring business authority |

The consumer retains its authoritative obligation and workflow state in its own
private persistence. Platform Notification may retain the accepted,
provider-neutral request facts and idempotency outcome needed to process,
attribute, and replay an exact request; this does not make Notification the
owner of the consumer's obligation. Intent facts exclude provider credentials,
provider-specific models, arbitrary physical-address authority, and business
workflow state. Resolve conflicting classification constraints to the most
restrictive applicable result; fail closed when no deterministic safe result
exists, and retain evidence of denied downgrade attempts.

### NotificationChannel — provider-independent delivery channel

**NotificationChannel** is a provider-independent channel identity, separate
from transport providers, endpoints, credentials, or routing. `EMAIL` is the
only channel initially required; the model permits future channel identities
without requiring their implementation or changing consuming business
semantics.

### NotificationDelivery — Platform Notification-owned delivery record

Platform Notification owns each **NotificationDelivery** and its authoritative
delivery lifecycle, outcome, retry state, persistence boundary, and evidence
references. A delivery is created from an accepted intent and remains within
that intent's authoritative tenant or explicitly authorized platform scope.
Applicable facts include:

| Fact | Meaning |
|---|---|
| `delivery_id`, `intent_id` | Stable delivery identity and accepted-intent reference |
| `scope_type`, `tenant_id` | Explicit delivery scope; tenant-scoped deliveries require the authoritative `tenant_id` |
| `logical_recipient_ref` | Governed recipient reference; not a physical address or proof of identity |
| `resolved_channel`, `destination_ref` | Channel and provider-neutral reference to the resolved physical destination; it is not the logical recipient, and secrets or unnecessary address data are excluded |
| `template_id`, `template_version`, `classification` | Governed content version and applicable classification |
| `status`, `latest_outcome`, `attempt_count` | Current normalized delivery fact and attempt summary |
| `created_at`, `accepted_at`, `queued_at`, `submitted_at`, `provider_accepted_at`, `delivered_at`, `latest_outcome_at` | Applicable lifecycle timestamps; absent when the corresponding fact is not established |
| `correlation_id`, `trace_context`, `evidence_ref` | Attribution and governed evidence references |

The provider-neutral status distinguishes `accepted_by_platform_notification`,
`queued`, `submitted_to_provider`, `accepted_by_provider`, `delivered`,
`retryable_failure`, `terminal_failure`, and `unknown`/indeterminate as
applicable. These are distinct facts, not interchangeable synonyms; a provider
need not expose every state. The record reports only the strongest fact
supported by authoritative evidence. `human_received` is not a canonical
delivery status. Optional open-tracking telemetry, if retained, is separate
non-authoritative telemetry and cannot establish identity or business action.
Logical recipient identity remains authoritative and distinct from the resolved
physical destination. Resolve destinations through governed identity/recipient
capabilities; consuming modules do not supply arbitrary addresses or establish
an independent directory. Retain or propagate only destination data necessary
for delivery, under the same applicable classification, access, tenant,
retention, and sensitive-copy controls as other Notification state. Provider
credentials remain outside canonical records and are available only to
authorized Infrastructure adapters through existing secret governance.

### NotificationDeliveryAttempt — Platform Notification-owned attempt and outcome

Each **NotificationDeliveryAttempt** is owned by Platform Notification and
belongs to exactly one delivery. It records the attempt identity and retry
number, applicable channel, normalized attempt status/outcome and error
classification, retry eligibility/decision, attempt and completion timestamps,
correlation and trace context, and audit/evidence reference. It contains no
provider credentials or provider-specific raw diagnostics in the canonical
record; separately authorized operational diagnostics remain behind
Infrastructure/operations boundaries. The attempt records delivery facts, not
the consumer's business obligation or the business consequence of an outcome.

### NotificationTemplate — governed, versioned content definition

A **NotificationTemplate** identifies a governed content definition and
immutable version: `template_id`, `version`, `scope_type` and applicable
`tenant_id`, supported channel, locale, expected parameter schema,
classification constraints, lifecycle/status, and approved rendering/safety
behavior. It is owned by the Platform Notification/template governance
boundary; an explicitly tenant-scoped template remains tenant-owned in scope,
and a platform-scoped template requires explicit platform authority. Access is
authorized independently of caller-supplied scope. Versions that change
content or behavior compatibility are distinct and immutable for intents and
deliveries that reference them. Template rendering validates required and
declared parameters, applies context-appropriate output safety, and enforces
classification and approved action-destination rules. This model selects no
template engine or rendering technology.

## Relationships and ownership summary

- One `Tenant` owns many `User`, `UserRole`, API credential, tenant configuration,
  module submissions and enablements, audit, event subscription/delivery, and
  idempotency records.
- An optional direct-parent `Tenant` relationship is organizational metadata;
  it owns no implicit access. A child tenant owns zero or more
  `TenantDelegatedAdministrationGrant` records for explicit administration by
  its direct parent.
- A `ChildProvisioningRequest` is scoped to the requesting Tenant Admin's own
  tenant and a proposed direct child. Its `received`/`closed` lifecycle and
  `not_approved`/`fulfilled`/`withdrawn` closure outcomes record request
  handling only; it creates no `Tenant`, reserves no slug, and grants no
  creation authority. `fulfilled` records a separately completed, authorized
  Platform Operator `createTenant` operation.
- One `User` belongs to exactly one `Tenant`; `UserRole` links that user only
  to roles valid in the same tenant.
- `ModuleDefinition` has versioned manifests and approved code artifacts;
  `ModuleInstallation` references exactly one approved artifact and may depend
  on other module definitions. Each `TenantModuleEnablement` references one
  shared installation; submission ownership does not confer operator authority.
- Each `ModuleDefinition` owns its versioned manifest declarations,
  `CanonicalApiDeclaration`, `PublishableOperation`, optional
  `OperationalEndpointDeclaration`, and `OutboundCapabilityRequirement`
  records. Module names and versions namespace contracts and have no authority
  to create an unmanaged external listener or route.
- Each module or bounded context owns one or more explicitly declared logical
  private-persistence boundaries for its authoritative state; physical database
  topology is not implied. Consumer-owned projections remain derived and
  reference their authoritative source and applicable event/checkpoint metadata.
- `GatewayRoutePublication` references the module-owned canonical declaration,
  publishable operation, supported contract version, and publication metadata.
  It is not a source of module business semantics and cannot outlive governed
  capability availability.
- `ChannelExposureGateEvidence` binds current gate outcomes and evidence to the
  relevant capability version and applicable exposure channel; material changes
  invalidate eligibility until revalidation.
- `CapabilityPort` is owned by the inner Application or Domain boundary that
  requires it. Infrastructure adapters implement ports for persistence,
  messaging, Gateway management, and providers. Outer/adaptation code may invoke
  authoritative application capabilities, but a port has no vendor-shaped
  contract owned by Infrastructure.
- `ModuleReviewDecision` and `ModuleApprovalDecision` are separate append-only
  records for the exact immutable artifact digest. Each active approval has
  evidence of a positive review and the effective deployment policy version.
- `EventContract` belongs to one source module namespace; events reference the
  contract version and create outbox entries and subscriber delivery
  obligations.
- `EventInbox/ProcessedEvent` is owned by its consumer and uniquely links a
  subscriber to an event to prevent repeated local business effects; the
  publishing module owns its Outbox state.
- `AuthenticationSession` provides the conceptual session identity/status bound
  to access and refresh tokens; its persistence and validation mechanism is
  deferred.
- `StandardsGrace` covers only pre-existing module installations;
  `ComplianceReport` and transition history reference a module installation and
  standards version.
- Configuration history references the same key and scope as the changed
  configuration, while audit records identify the actor and action without
  embedding secrets.
- A consuming bounded context owns its `NotificationIntent` obligation and
  workflow state; Platform Notification accepts provider-neutral intent facts
  and owns the resulting `NotificationDelivery`, its
  `NotificationDeliveryAttempt` records, normalized outcomes, retry state, and
  delivery evidence. Notification does not mutate consumer-owned business state.
- One accepted intent has one or more Platform Notification-owned delivery
  records as applicable to its authorized channel resolution; each delivery
  belongs to exactly one intent and has zero or more attributable attempts.
  Delivery and attempt scope, tenant, logical recipient, template/version,
  classification, correlation, and evidence references remain consistent with
  the accepted intent and authoritative context.
- `NotificationTemplate` versions are governed records in either explicit
  platform scope or explicit tenant scope. An intent and its deliveries
  reference an authorized immutable template version; template scope never
  grants cross-tenant access or platform authority.
- `NotificationIntent` requests a `NotificationChannel`; each resulting
  `NotificationDelivery` records the resolved channel and provider-neutral
  destination reference. A logical recipient is never replaced by, or inferred
  from, a physical destination.

## Invariants, uniqueness, and referential integrity

1. A tenant-scoped record always has a non-null `tenant_id`; references between
   tenant-scoped records must have matching tenant IDs. Persistence access
   enforces authenticated tenant context at the owning boundary and fails
   closed when that context is missing or invalid. The enforcement mechanism,
   session-context handling, and physical database/schema topology are not
   selected here.
2. Resolve and validate authenticated tenant context on every tenant operation.
   Missing, invalid, or mismatched context is denied. A suspended tenant cannot
   initiate business operations; explicitly authorized background processing
   and maintenance may continue only under that tenant's context and applicable
   authorization, isolation, audit, and delivery controls. Async consumers
   revalidate tenant context and applicable authorization; caches and
   subscriptions are tenant-keyed and tenant-authorized. Never trust a client
   header, token claim, module, or channel adapter as the sole tenant check.
   Parent-to-child operations revalidate the active child-owned grant and direct
   relationship on every request. They execute under the child tenant context
   and intersect the actor's parent authority with the grant's explicit operation
   scopes and non-delegable rules; they do not grant implicit or transitive access.
3. Global/platform access is a separate, explicit authorization path. No
   nullable-tenant record creates implicit cross-tenant access. Root and child
   provisioning, suspension/reactivation, and initial Tenant Admin bootstrap
   require Platform Operator authority in v1; a tenant-scoped role,
   `ChildProvisioningRequest`, hierarchy, or existing child-administration
   grant does not confer that authority. A request is limited to a proposed
   direct child of the authenticated requesting tenant, is audited, and has no
   tenant-creation effect. Actual child creation is separately authorized and
   performed by a Platform Operator through canonical `createTenant`.
4. `Tenant.slug` is unique deployment-wide ignoring case; user email is unique
   within a tenant ignoring case, while the same email may exist in separate
   tenants. Creation and modification enforce these uniqueness rules atomically,
   including concurrent attempts. Tenant role name is unique within that tenant;
   a platform role name is unique within platform scope. No normalization,
   uniqueness-key, or persistence mechanism is prescribed.
5. Module name, module/version, exact approved artifact digest, and namespaced
   event type/schema version are unique in their respective global catalogs.
   Dependency graphs must be acyclic.
6. Event IDs are stable and unique. Outbox records refer to one event.
   `(subscription_id, tenant_id, event_id)` is unique for successful tenant-event processing;
   tenant identity is included in storage/query policy and cannot be bypassed
   by deduplication.
7. An event and its outbox entry are committed atomically with the originating
   operation. A subscriber's local effect and successful inbox record are
   committed atomically. Delivery is at least once; exactly-once transport or
   arbitrary external effects are not promised.
8. A module cannot start/install without validated manifest, operator approval
   for the exact code artifact, resolved acyclic dependencies, and applicable
   enforced standards. A failed module and transitive dependents stay
   unavailable; unaffected modules and core remain available.
9. Uninstall cannot complete while any assigned delivery remains unprocessed,
   including dead-lettered obligations. Archive cannot erase outstanding
   delivery obligations.
10. Configuration source priority and scope precedence are deterministic.
    Invalid candidates leave the active valid value unchanged. Secret values
    are external and redacted in audit, event, and diagnostic data. A database
    URL candidate is staged until restart.
11. Standards grace is limited to already-installed modules and standards
    enforcement. New installations meet current enforced standards; security
    and strict current-tenant controls apply without grace.
12. Audit records are append-only/immutable and retained seven years. Event
    archival and retention follow the applicable governed policy and preserve all
    undelivered obligations; policy-dependent archival waits for that decision.
13. Module review and approval are independent append-only decisions bound to
    the exact computed artifact digest and effective policy version. A
    deployment policy may require distinct identities; otherwise separate
    decision records and identities are still required. Sandbox or malicious-code
    safety must not be inferred from reviewed or approved code.
14. A module exposing a synchronous external capability must have a valid
    machine-readable canonical declaration and publishable operation metadata
    before route activation. Modules with no externally consumable synchronous
    capability need no public API. Public route declaration and capability
    lifecycle are validated together; unmanaged routes and route-only business
    semantics are rejected.
15. A route's last successfully validated data-plane configuration may remain
    active only during control-plane outage and only for an available capability.
    It may not authorize business effects, and route registration/update/
    withdrawal pause until control-plane recovery. Reconciliation restores
    desired state or leaves the publication observable as incomplete.
16. Dependency and architecture certification applies inward-owned ports uniformly
    to Platform Core and all module/extension/topology types. Domain cannot import
    frameworks or vendor infrastructure. Application cannot depend on concrete
    persistence, messaging, Gateway, or provider implementations where an inward
    port is required. Vendor-shaped ports and infrastructure-specific types in
    canonical contracts are rejected.
17. Each authoritative business datum has exactly one owner. Module-owned
    logical persistence boundaries preserve independently verifiable ownership,
    migration authority, access control, tenant isolation, and attribution;
    co-location never authorizes cross-module access. A consumer-owned
    projection is explicitly derived and cannot mutate or replace its source's
    authoritative state.
18. Applicable sensitive persisted Platform Core and module-owned data,
    including applicable persisted copies such as projections, backups,
    exports, archives, analytical copies, restore artifacts, and dead-letter
    payloads, is protected at rest using AES-256 and retains applicable
    classification, tenant isolation, retention, and access controls. The
    encryption mechanism is not selected here.
19. Access and refresh tokens are bound to a logical session. Logout invalidates
    only the current session's refresh credentials and already-issued access
    tokens immediately for subsequent requests. Every applicable request checks
    current session status and fails closed if that status cannot be established;
    other sessions remain usable.
20. A channel exposure is eligible only with current positive evidence for all
    mandatory applicable gates. Missing, failed, expired, or stale evidence
    blocks new exposure; material contract, authorization/policy, tenant,
    certification, architecture, security, or lifecycle changes invalidate
    affected eligibility. Existing exposure is disabled, withdrawn, or
    reconciled under its governed lifecycle and is not reported available while
    mandatory evidence is invalid.
21. Every notification intent, delivery, attempt, recipient resolution, template
    access, status access, retry, and evidence reference preserves authoritative
    scope. A tenant-scoped record requires its `tenant_id`; payload-supplied
    tenant/scope cannot override authenticated or explicitly authorized context.
    Platform-global operations require exact platform authority. Cross-tenant
    access and unauthorized recipient, template, or destination selection fail
    closed and remain auditable.
22. The consuming bounded context is the sole authority for its notification
    obligation, workflow state, and business consequence. Platform Notification
    owns delivery records, attempts, provider-neutral outcomes, persistence,
    retry state, and delivery evidence only; it cannot mutate consumer business
    state. Acceptance, queueing, submission, provider acceptance, delivery,
    opening telemetry, failure, retry, and unknown outcomes do not mean human
    receipt or reading, approval, authorization, acknowledgment, rejection,
    consent, or workflow transition. `human_received` is not a canonical state.
23. Delivery facts remain distinct: `submitted_to_provider` does not establish
    `accepted_by_provider`; provider acceptance does not establish delivery;
    delivery does not establish human receipt. A delivered status requires
    authoritative channel/provider delivery evidence. Ambiguous, timeout, or
    unknown outcomes remain unknown/indeterminate unless stronger evidence
    establishes a fact; neither those outcomes nor terminal failure are success.
    Positive evidence supports only the reported fact, and negative evidence
    rejects each prohibited conflation.
24. A stable intent/idempotency identity is scoped to its authorized source,
    capability, tenant/platform scope, logical recipient, purpose/type, channel
    request, template/version, locale, validated parameters, classification,
    action context, importance/semantic category, and correlation ID. An exact
    retry replays the accepted result without creating a duplicate notification
    obligation; mismatch in any delivery-defining fact or correlation fails
    deterministically. Per-attempt timestamps and trace context may differ but
    remain attributable. At-least-once processing may create multiple attempts;
    generic end-to-end exactly-once delivery is not promised.
25. Each attempt belongs to one delivery and is attributable through its stable
    identity, retry number, normalized outcome/error classification, applicable
    timestamps, retry decision, correlation/trace, and evidence reference.
    Provider-specific diagnostics remain outside canonical business records
    and behind authorized Infrastructure/operations boundaries.
26. A template reference resolves to an authorized, immutable template version
    in the same applicable tenant or explicitly authorized platform scope.
    Required/undeclared or invalid parameters, unsafe output or action
    destinations, unauthorized sensitive data, and classification violations
    are rejected under applicable policy. Template identity, destination
    addresses, and open-tracking telemetry are not identity or authorization.
27. Open tracking is optional telemetry only, never a canonical delivery state,
    authenticated identity, tenant proof, or business action. It cannot mutate
    consumer-owned state or establish reading, approval, acknowledgment,
    consent, or authorization. Persisted telemetry remains subject to applicable
    classification, privacy, tenant-isolation, access, and retention controls.
28. Notification persistence and copies, including attempts, retry/dead-letter
    data and evidence references, preserve applicable classification, tenant
    isolation, access, retention, and sensitive-data at-rest controls. No
    universal retention duration, retry count, backoff, timeout, provider,
    broker, persistence topology, or template technology is established here.
29. Tenant Admin user deactivation is tenant-scoped and soft: it retains the
    user account and audit history, revokes all of that user's active
    `AuthenticationSession` records, and immediately invalidates access and
    refresh tokens across all sessions. Developer API credentials authorize
    developer/extension tooling only, not tenant business capabilities; those
    require a separately authorized tenant identity and IAM/RBAC checks.
30. The current internal `ChildProvisioningRequest` capability is invoked only
    by an authorized Tenant Admin for a proposed direct child of that actor's
    tenant. Its `received`/`closed` lifecycle and
    `not_approved`/`fulfilled`/`withdrawn` closure outcomes record request
    handling only. It does not create or reserve a tenant or grant authority;
    `fulfilled` records successful completion of the separate Platform Operator
    `createTenant` capability. No endpoint or RACI workflow is implied.
31. Transient state has an identifiable authoritative owner, tenant or explicit
    platform scope, permitted data/classification, authoritative or derived
    status, semantic lifetime source, invalidation/recovery behavior, and
    applicable consistency/observability expectations. Missing or invalid
    mandatory context fails closed. These are conceptual requirements only;
    no storage, cache, key format, TTL, or invalidation technology is selected.

## Lifecycle transition summary

| Record | Allowed lifecycle |
|---|---|
| Tenant | `active ↔ suspended`; suspension preserves retained data |
| User | `active → deactivated` by an authorized Tenant Admin in the same tenant; account and audit history are retained and all sessions' access/refresh tokens are immediately invalidated |
| Authentication session | `active → revoked` or `active → expired`; revocation immediately invalidates that session's access and refresh credentials |
| Module submission | Created in `pending_review`; Platform Operator transitions: `pending_review → approved/rejected/revoked`, `approved → published/revoked`, `published → revoked`; `rejected` and `revoked` are terminal, as detailed above |
| Module installation | `registered → validating → validated → starting → running → stopping → stopped → unregistering → unregistered`; validation/startup may fail, and dependency failure keeps transitive dependents unavailable |
| Event outbox | `pending → published` (retry pending publication on failure) |
| Event delivery | `assigned → attempting/retrying → processed` or `dead-lettered → authorized replay → attempting/retrying`; dead-lettered remains outstanding |
| Module uninstall | drain/pending while assigned events remain; unregister only after all assigned events process |
| Configuration | `candidate → validated → active`; invalid candidate leaves active value; database URL remains staged until restart |
| API credential | `active → revoked` or `active → expired`; secret material is presented once at issuance |
| Standards compliance | assessed against a version; existing installations may be report-only during grace, then non-compliant modules and their dependents are disabled; new installations are checked against current enforced standards |
| Canonical API declaration | `declared → validating → validated`; validation failure is retained as a rejected declaration |
| Publishable operation | `declared → validating → publishable` or `rejected`; withdrawal removes publishability |
| Channel exposure eligibility | `pending → eligible` only with applicable passing evidence; material changes or failed, missing, expired, or stale evidence invalidate eligibility pending revalidation |
| Gateway route publication | `draft → validating → activating → active` or `draft → validating → rejected`; activation, update, or withdrawal may remain `incomplete`; active publications may update to `active`, disable to `disabled`, suspend to `suspended`, or withdraw to `withdrawn` |
| Notification intent | Consumer-owned obligation/request is created and submitted; an exact idempotent retry replays its accepted result, while conflicting identity reuse is rejected; no Notification outcome changes the consumer's business lifecycle |
| Child provisioning request | `RECEIVED` (`received`) → `CLOSED` (`closed`), terminal; exactly one of `NOT_APPROVED` (`not_approved`), `WITHDRAWN` (`withdrawn`), or `FULFILLED` (`fulfilled`). Fulfillment requires separate Platform Operator `createTenant` success and authoritative evidence; no request state grants creation authority |
| Notification delivery | `accepted_by_platform_notification → queued → submitted_to_provider → accepted_by_provider → delivered` only as each fact is independently established; applicable failures transition to `retryable_failure` or `terminal_failure`; ambiguous/timeout outcomes remain `unknown`/indeterminate until evidence supports a stronger fact; retries create attributable attempts, not duplicate business obligations |
| Notification delivery attempt | An attempt is recorded with its normalized stage/outcome and timestamps; retryable failure may be followed by another attempt under governed policy; terminal failure closes delivery processing unless an authorized governed replay applies; attempt outcomes remain distinct from consumer workflow state |
| Notification template | Governed versions move through applicable draft/approval/active/withdrawn lifecycle; referenced versions remain immutable and available under applicable retention and authorization rules; exact lifecycle labels are governance decisions |

## Assumptions and unresolved physical decisions

- The module catalog and shared deployments are global control-plane records;
  per-tenant enablement is separately tenant-owned and authorized.
- A `Tenant` has one stable `isolation_root` referencing its logical isolation
  boundary. Neither that reference nor the module persistence boundary selects
  a physical database, schema, cluster, or server. Enforceable logical
  ownership and tenant isolation remain mandatory; tenant-aware repositories,
  explicit predicates, and row-level security remain as described in research.
- Recovery objectives are deployment-specific operational evidence, not platform
  application entities or selected platform-wide RPO/RTO values. A production
  deployment documents its measurable data-loss/restoration objectives, tests
  recovery against them, and retains test scope, date, outcome, and accepted
  gaps as operational evidence. Approval, evidence format, and ownership remain
  deployment decisions.
- Existing installations are identified at the start of the applicable
  standards grace period. Grace duration and credential expiry policy require
  operational configuration; session-status persistence/validation and API
  idempotency mechanisms remain implementation decisions. Under G-PERSIST-004,
  an accountable deployment/policy owner selects a duration or lifecycle rule
  that is at least the maximum legitimate retry and reconciliation/recovery
  windows, preserves in-progress protection through completion, and is compatible
  with audit, classification, privacy, and disposition requirements. The owner
  documents policy input, selected rule, evidence methodology, and stopping
  condition; no fixed platform-wide duration is set.
- Secret references are opaque identifiers only. Secret-manager product,
  credential format, and rotation workflow remain infrastructure decisions.
- Tenant slug and email comparisons are case-insensitive, but normalization,
  uniqueness-key, and collision-handling mechanisms are not selected here.
- Sensitive persisted data protection follows the AES-256 outcome and applicable
  classification requirements above; encryption/key-management mechanisms,
  concurrency controls, and idempotency mechanisms remain deferred.
- Notification contracts and records are provider-neutral. The consuming
  bounded context owns notification obligations and business consequences;
  Platform Notification owns delivery records, attempts, normalized outcomes,
  retry state, and delivery persistence only. Recipient resolution and template
  use follow existing identity, tenant, classification, access, and evidence
  governance. Provider, broker, persistence topology, template engine, tracking
  technology, token/signing mechanism, retry/backoff/timeout values, and
  retention duration remain deferred; no external API or new RACI workflow is
  defined by this conceptual model.
- No Gateway product or deployment capacity target is selected in this model.
- Platform/operator identities are represented as audit actor references;
  their identity-provider schema is outside this feature's stated v1 scope.

## Canonical Model Registry

MCF/MCT IDs are stable model-audit identifiers and MUST NOT be renumbered solely
because document ordering or line positions change.

RCF/RCT IDs are stable candidate-audit identifiers and MUST NOT be renumbered
solely because line positions change.

SU IDs are stable source-audit identifiers and MUST NOT be renumbered solely
because line positions change.

### Registry Source Classification Rules

- **FIELD**: An exact machine-stable identifier declared locally under a
  canonical entity. A material constraint may be stated locally or elsewhere
  in this model.
- **INVARIANT**: A material canonical constraint with no honest machine-stable
  field identifier.
- **TRANSITION**: An explicitly defined lifecycle, state, or outcome transition
  or transition invariant.
- **DESCRIPTIVE**: Explanatory text that does not independently define a
  constrained field, invariant, or transition.
- **COMPOSITE_RULE**: One existing rule that constrains multiple canonical
  fields, invariants, or transitions and must be represented once, not
  duplicated per token.

Tasks and contracts cannot create model semantics. A field token appearing
outside its canonical entity does not make it a canonical field. A status
field or a timestamp does not imply a lifecycle transition; ordinary verbs do
not imply source or destination states. A field-less invariant must not be
converted into a field merely for traceability. Ambiguous source text must be
explicitly classified before it may enter MCF/MCT. Registry creation may not
infer missing semantics.

### Canonical Entity Index

| Entity | Canonical source |
|---|---|
| DeploymentCapacityProfile | Entities: DeploymentCapacityProfile section |
| Tenant | Entities: Tenant section |
| ChildProvisioningRequest | Entities: ChildProvisioningRequest section |
| TenantDelegatedAdministrationGrant | Entities: TenantDelegatedAdministrationGrant section |
| ModulePersistenceBoundary | Entities: ModulePersistenceBoundary and DataOwnershipDeclaration section |
| DataOwnershipDeclaration | Entities: ModulePersistenceBoundary and DataOwnershipDeclaration section |
| User | Entities: User section |
| Role | Entities: Role and UserRole section, Role declaration |
| UserRole | Entities: Role and UserRole section, UserRole declaration |
| AuthenticationSession | Entities: AuthenticationSession and authentication tokens section |
| AuditRecord | Entities: Audit records section, AuditRecord declaration |
| ModuleSubmission | Entities: ModuleSubmission, ModuleDefinition, ApprovedCode, ModuleInstallation, and dependency section, ModuleSubmission declaration |
| ModuleDefinition | Entities: ModuleSubmission, ModuleDefinition, ApprovedCode, ModuleInstallation, and dependency section, ModuleDefinition declaration |
| ApprovedCode | Entities: ModuleSubmission, ModuleDefinition, ApprovedCode, ModuleInstallation, and dependency section, ApprovedCode declaration |
| ModuleReviewDecision | Entities: ModuleSubmission, ModuleDefinition, ApprovedCode, ModuleInstallation, and dependency section, decision-record declaration |
| ModuleApprovalDecision | Entities: ModuleSubmission, ModuleDefinition, ApprovedCode, ModuleInstallation, and dependency section, decision-record declaration |
| ModuleInstallation | Entities: ModuleSubmission, ModuleDefinition, ApprovedCode, ModuleInstallation, and dependency section, ModuleInstallation declaration |
| TenantModuleEnablement | Entities: ModuleSubmission, ModuleDefinition, ApprovedCode, ModuleInstallation, and dependency section, TenantModuleEnablement declaration |
| CanonicalApiDeclaration | Entities: CanonicalApiDeclaration and PublishableOperation section, CanonicalApiDeclaration declaration |
| PublishableOperation | Entities: CanonicalApiDeclaration and PublishableOperation section, PublishableOperation declaration |
| OperationalEndpointDeclaration | Entities: CanonicalApiDeclaration and PublishableOperation section, OperationalEndpointDeclaration declaration |
| RoutePublicationMetadata | Entities: RoutePublicationMetadata and GatewayRoutePublication section, RoutePublicationMetadata declaration |
| GatewayRoutePublication | Entities: RoutePublicationMetadata and GatewayRoutePublication section, GatewayRoutePublication declaration |
| ChannelExposureGateEvidence | Entities: RoutePublicationMetadata and GatewayRoutePublication section, ChannelExposureGateEvidence declaration |
| OutboundCapabilityRequirement | Entities: OutboundCapabilityRequirement and CapabilityPort section, OutboundCapabilityRequirement declaration |
| CapabilityPort | Entities: OutboundCapabilityRequirement and CapabilityPort section, CapabilityPort declaration |
| DomainEvent | Entities: DomainEvent, EventContract, Subscription, and EventDelivery section, DomainEvent declaration |
| EventContract | Entities: DomainEvent, EventContract, Subscription, and EventDelivery section, EventContract declaration |
| EventSubscription | Entities: DomainEvent, EventContract, Subscription, and EventDelivery section, EventSubscription declaration |
| DerivedProjection | Entities: DomainEvent, EventContract, Subscription, and EventDelivery section, DerivedProjection declaration |
| EventDelivery | Entities: DomainEvent, EventContract, Subscription, and EventDelivery section, EventDelivery declaration |
| OutboxEntry | Entities: Outbox, inbox/idempotency, and request idempotency section, OutboxEntry declaration |
| EventInbox/ProcessedEvent | Entities: Outbox, inbox/idempotency, and request idempotency section, EventInbox/ProcessedEvent declaration |
| IdempotencyRecord | Entities: Outbox, inbox/idempotency, and request idempotency section, IdempotencyRecord declaration |
| ConfigurationValue | Entities: ConfigurationValue and ConfigurationChange section, ConfigurationValue declaration |
| ConfigurationChange | Entities: ConfigurationValue and ConfigurationChange section, ConfigurationChange declaration |
| StandardsVersion | Entities: StandardsVersion, StandardsGrace, and ComplianceReport section, StandardsVersion declaration |
| StandardsGrace | Entities: StandardsVersion, StandardsGrace, and ComplianceReport section, StandardsGrace declaration |
| ComplianceReport | Entities: StandardsVersion, StandardsGrace, and ComplianceReport section, ComplianceReport declaration |
| ComplianceTransition | Entities: StandardsVersion, StandardsGrace, and ComplianceReport section, ComplianceTransition declaration |
| ApiCredential | Entities: ApiCredential section |
| NotificationIntent | Entities: NotificationIntent section |
| NotificationChannel | Entities: NotificationChannel section |
| NotificationDelivery | Entities: NotificationDelivery section |
| NotificationDeliveryAttempt | Entities: NotificationDeliveryAttempt section |
| NotificationTemplate | Entities: NotificationTemplate section |

### Resolved Registry Source Ambiguities

This register is partial: the candidate denominator and source-ambiguity
closure are not yet established. MCF/MCT generation remains blocked until
source ambiguity is closed.

| Ambiguity ID | Candidate | Source classification | Canonical resolution | Source |
|---|---|---|---|---|
| RSA-001 | Tenant-scoped `tenant_id` where no entity-local field is named | COMPOSITE_RULE | Preserve the tenant-scope requirement once; do not infer an entity-local field. | Conventions and classifications, tenant-scoped records |
| RSA-002 | AuthenticationSession principal identity, scope, status, and lifecycle timestamps | INVARIANT | Preserve the described session facts and scope without inventing field identifiers for the prose labels. | Entities: AuthenticationSession and authentication tokens, session definition |
| RSA-003 | AuditRecord.details | INVARIANT | Preserve redacted structured details and secret suppression as a field-less AuditRecord constraint; no `details` field is declared. | Entities: Audit records, AuditRecord fields and secret exclusion |
| RSA-004 | ModuleSubmission.version | INVARIANT | Preserve submission-version concurrency and advancement without declaring a `version` field. | Entities: ModuleSubmission, ModuleDefinition, ApprovedCode, ModuleInstallation, and dependency, submission concurrency paragraph |
| RSA-005 | ModuleSubmission manifest and artifact reference | INVARIANT | Preserve the versioned manifest and immutable artifact reference without inventing field names. | Entities: ModuleSubmission, ModuleDefinition, ApprovedCode, ModuleInstallation, and dependency, ModuleSubmission declaration |
| RSA-006 | ModuleDefinition.name and ModuleDefinition.version from manifest contents | INVARIANT | Preserve manifest name/version and their existing constraints without treating manifest tokens as ModuleDefinition fields. | Entities: ModuleSubmission, ModuleDefinition, ApprovedCode, ModuleInstallation, and dependency, versioned manifest paragraph |
| RSA-007 | ModuleReviewDecision.artifact_digest and ModuleApprovalDecision.artifact_digest | FIELD | Both decision records explicitly bind to the declared exact artifact digest. | Entities: ModuleSubmission, ModuleDefinition, ApprovedCode, ModuleInstallation, and dependency, decision-record declaration |
| RSA-008 | OutboundCapabilityRequirement.provider-neutral contract | INVARIANT | Preserve the provider-neutral contract constraint without converting the prose phrase into a machine field. | Entities: OutboundCapabilityRequirement and CapabilityPort, OutboundCapabilityRequirement declaration |
| RSA-009 | EventInbox/ProcessedEvent effect/result reference | INVARIANT | Preserve the recorded effect/result reference without assigning it a field name. | Entities: Outbox, inbox/idempotency, and request idempotency, EventInbox/ProcessedEvent declaration |
| RSA-010 | IdempotencyRecord stored outcome/reference and timestamps | INVARIANT | Preserve the recorded outcome/reference and timestamp facts without inventing field identifiers. | Entities: Outbox, inbox/idempotency, and request idempotency, IdempotencyRecord declaration |
| RSA-011 | ConfigurationChange prose-only key, scope, actor, reason, timestamp, validation result, and version | INVARIANT | Preserve the history facts and secret/non-secret treatment without inventing field names for prose labels. | Entities: ConfigurationValue and ConfigurationChange, ConfigurationChange declaration |
| RSA-012 | ComplianceTransition module, standards version, prior/new status, and timestamp | INVARIANT | Preserve the history facts without inventing transition-record field names or status values. | Entities: StandardsVersion, StandardsGrace, and ComplianceReport, ComplianceTransition declaration |
| RSA-013 | NotificationIntent purpose, notification_type, locale, importance, and semantic_category | FIELD | These entity-local identifiers participate in the existing composite idempotency identity. | Entities: NotificationIntent, canonical facts; Invariants, uniqueness, and referential integrity, item 24 |
| RSA-014 | NotificationDeliveryAttempt prose-only attempt facts | INVARIANT | Preserve attempt attribution, outcome, retry, and evidence constraints without assigning field identifiers. | Entities: NotificationDeliveryAttempt, attempt definition |
| RSA-015 | NotificationTemplate prose-only supported channel, locale, parameter schema, classification, lifecycle, and rendering facts | INVARIANT | Preserve the template constraints without assigning field names to prose labels. | Entities: NotificationTemplate, template definition |
| RSA-016 | ID convention applied to multiple entities | COMPOSITE_RULE | Preserve opaque stable IDs without inventing identifier scope. | Conventions and classifications, ID convention |
| RSA-017 | Timestamp convention applied to multiple entities | COMPOSITE_RULE | Preserve UTC instants without inventing timestamp representation. | Conventions and classifications, timestamp convention |
| RSA-018 | PublishableOperation: publishable → withdrawn | DESCRIPTIVE | Exclude the proposed named edge; the existing text says withdrawal removes publishability, not that it enters a `withdrawn` state. | Lifecycle transition summary, Publishable operation |
| RSA-019 | TenantDelegatedAdministrationGrant: create in active or active → revoked | COMPOSITE_RULE | Preserve child-owned creation/revocation and the stated statuses without inferring an initial state or source-to-destination edge. | Entities: TenantDelegatedAdministrationGrant, grant fields and authorization paragraphs |
| RSA-020 | TenantModuleEnablement: unspecified state → unregistered | COMPOSITE_RULE | Preserve the drain condition and shared-deployment restriction without inventing the enablement source state. | Entities: Outbox, inbox/idempotency, and request idempotency, module drain/uninstall paragraph |
| RSA-021 | ChannelExposureGateEvidence: eligible → pending | COMPOSITE_RULE | Preserve eligibility invalidation and revalidation without inventing a destination state. | Lifecycle transition summary, Channel exposure eligibility |
| RSA-022 | NotificationTemplate: draft → approval → active → withdrawn | DESCRIPTIVE | Exclude the proposed edges; the lifecycle labels are governance decisions and no ordered edges are specified. | Lifecycle transition summary, Notification template |
| RSA-023 | NotificationDeliveryAttempt retryable failure and terminal replay | TRANSITION | Preserve the explicitly governed retry/replay behavior as a transition invariant, not an invented status edge. | Lifecycle transition summary, Notification delivery attempt |
| RSA-024 | NotificationDelivery unknown → named stronger status | TRANSITION | Preserve evidence-dependent resolution as a transition invariant without inventing a specific destination. | Lifecycle transition summary, Notification delivery |
| RSA-025 | NotificationIntent exact-retry identity | COMPOSITE_RULE | Preserve the existing identity and its inclusion of correlation once. | Invariants, uniqueness, and referential integrity, item 24 |
| RSA-026 | ChildProvisioningRequest exact-retry identity | COMPOSITE_RULE | Preserve the existing identity and its exclusion of correlation, trace, and transport metadata once. | Entities: ChildProvisioningRequest, exact idempotency paragraph |
| RSA-027 | Gateway validation rejection and incomplete operations | COMPOSITE_RULE | The detailed route lifecycle defines validation rejection as a STATE and permits activation, update, or withdrawal to remain incomplete as an OUTCOME; the summary follows that wording without adding edges. | Entities: RoutePublicationMetadata and GatewayRoutePublication, allowed lifecycle; Lifecycle transition summary, Gateway route publication |
| RSA-028 | Gateway published or unpublished status | DESCRIPTIVE | Publication is an ACTION; a published declaration is descriptive, not a Gateway route STATE. `published` is a ModuleSubmission STATE; no `unpublished` Gateway state is defined. | Entities: RoutePublicationMetadata and GatewayRoutePublication, publication metadata and allowed lifecycle; Entities: ModuleSubmission, ModuleDefinition, ApprovedCode, ModuleInstallation, and dependency, submission lifecycle |
| RSA-029 | Publishable operation and exposure eligibility | COMPOSITE_RULE | `publishable` is a PublishableOperation STATE; `pending` and `eligible` describe ELIGIBILITY. Invalid eligibility is a condition, not an `ineligible` Gateway route state. | Lifecycle transition summary, Publishable operation and Channel exposure eligibility; Entities: ChannelExposureGateEvidence declaration |
| RSA-030 | Gateway active, withdrawn, and withdrawal | COMPOSITE_RULE | `active` and `withdrawn` are GatewayRoutePublication STATEs; withdrawal is an ACTION governed by the explicit route lifecycle. | Entities: RoutePublicationMetadata and GatewayRoutePublication, allowed lifecycle |
| RSA-031 | Gateway registered and unregistered | DESCRIPTIVE | `registered` and `unregistered` are ModuleInstallation STATEs, not declared GatewayRoutePublication states; route registration wording does not create those states. | Entities: ModuleSubmission, ModuleDefinition, ApprovedCode, ModuleInstallation, and dependency, installation lifecycle; Entities: RoutePublicationMetadata and GatewayRoutePublication, allowed lifecycle |
