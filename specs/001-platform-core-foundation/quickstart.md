# Feature 001 — Quickstart and Validation Scenarios

**Status:** Validation guidance, not release evidence. Implementation status is
recorded in the feature design documents; this guide does not assert test
outcomes. HTTP paths and payloads are examples only where they match the
canonical OpenAPI contract.

**Narrow implementation checkpoint:** `POST /v1/tenants` is wired for a signed
Platform Operator token and an active session. Startup requires `DATABASE_URL`,
`PLATFORM_JWT_SIGNING_KEY` (at least 32 characters), and
`EVENT_DELIVERY_POLICY` from the environment. Tenant creation and its audit
record commit transactionally. This endpoint is not production-ready: the
platform login flow remains unfinished. Event Bus Outbox lease and relay code is
committed; release status remains pending `/speckit-converge`.

**Event Bus lease configuration:** `EVENT_DELIVERY_POLICY` must be supplied by
the environment and include `leaseDurationMs`, `confirmationTimeoutMs`, and
`leaseMarginMs` as positive safe-integer millisecond values. Startup requires
`leaseDurationMs > confirmationTimeoutMs + leaseMarginMs`. The JSON in
`.env.example` is an EXAMPLE only; its values are not production defaults.
Current example values are `leaseDurationMs=60000`,
`confirmationTimeoutMs=5000`, and `leaseMarginMs=5000`.

> **Tenant authority:** Organization Administrator is a persona mapped to the
> platform-global Platform Operator for provisioning, suspension/reactivation, and
> initial Tenant Admin bootstrap. In v1, the operator creates root and child tenants,
> suspends/reactivates tenants, and bootstraps the initial Tenant Admin when none
> exists; non-admin users do not by themselves prevent bootstrap. A Tenant Admin may
> submit a current internal `ChildProvisioningRequest`, but the request neither
> creates nor authorizes a tenant. Hierarchy and child-administration grants confer
> no creation or global administration authority; scoped delegation after v1
> requires an explicit policy.

## Future setup

The following describes future validation context; it is not a current setup procedure.
The Constitution-mandated stack is an existing constraint, not a new selection made by
this guide: Node.js 22+, TypeScript 5+ strict mode, NestJS with Fastify, PostgreSQL,
Prisma, Redis, RabbitMQ behind platform messaging contracts, OpenTelemetry, structured
logging, correlation/trace IDs, Docker, and Kubernetes readiness. These constraints do
not select a physical topology, deployment platform, provider, or implementation
mechanism; applicable topology and operations remain gated.

- Validate the implementation against the mandated stack and externally managed
  secrets after it exists; preserve logical ownership and isolation independently of
  any shared physical infrastructure.
- Use TLS and configure platform-operator bootstrap out of band.
- Define an isolated test tenant pair (`tenant-a` and `tenant-b`) and a platform
  operator with no tenant role.
- Keep the test environments, sample secret references, and artifact digests under
  test fixtures. Never place real passwords or secret values in examples or logs.
- Run contract, integration, cross-channel, concurrency, recovery, security, and
  end-to-end tests only after the implementation exists.

The first platform operator is not created by an API. Use the future deployment's
out-of-band bootstrap mechanism, then authenticate at
`POST /v1/platform/auth/sessions`.

```http
POST /v1/platform/auth/sessions
Content-Type: application/json
X-Correlation-Id: quickstart-platform-login
Idempotency-Key: quickstart-platform-login

{"email":"operator@example.test","password":"<test-password>"}
```

The response is a 15-minute access token. Store it only in the test client's memory;
the refresh cookie is automatically supplied by the future HTTPS client. Never put
credentials or tokens in URLs or logs.

## End-to-end tenant and identity scenario

1. **Provision:** platform operator creates a root tenant.

```http
POST /v1/tenants
Authorization: Bearer <platform-access-token>
Content-Type: application/json
X-Correlation-Id: quickstart-create-tenant
Idempotency-Key: quickstart-create-tenant

{"name":"Example Organization","slug":"example-org"}
```

2. **Bootstrap the first administrator:** only a platform operator may do this,
   once, for a tenant with no existing Tenant Admin. Other users may already exist.

```http
POST /v1/platform/tenants/<tenant-a-id>/bootstrap-administrator
Authorization: Bearer <platform-access-token>
Content-Type: application/json
X-Correlation-Id: quickstart-bootstrap-admin
Idempotency-Key: quickstart-bootstrap-admin

{
  "email":"admin@example.test",
  "displayName":"Test Tenant Admin",
  "password":"<test-password>"
}
```

3. **Authenticate the tenant administrator:** tenant login validates membership and
   sets a 7-day Secure, HttpOnly refresh cookie. Reuse of the refresh cookie does
   not require an access token.

```http
POST /v1/auth/sessions
Content-Type: application/json
X-Correlation-Id: quickstart-admin-login
Idempotency-Key: quickstart-admin-login

{
  "tenantId":"<tenant-a-id>",
  "email":"admin@example.test",
  "password":"<test-password>"
}
```

4. **Create and list users:** use `/v1/tenants/{tenantId}/users` with the tenant
   administrator token. Verify that member and role data are visible only to
   `tenant-a`, and that a `user` role cannot perform tenant-administrator actions.
   Future validation must also prove global, case-insensitive tenant-slug
   uniqueness and tenant-qualified, case-insensitive email uniqueness/concurrency.
   Create slugs that differ only by case (including simultaneous requests) and
   require exactly one accepted result; attempts using the losing slug must be
   denied without mutating tenant state. Across a pair of tenants, prove that
   the same email may identify separate accounts with tenant-qualified sign-in,
   while concurrent attempts to create a second account with the same email in
   one tenant converge to exactly one account. Record the selected normalization
   and collision behavior only as test evidence; the guide does not prescribe
   a persistence mechanism.

5. **Tenant isolation:** repeat reads, writes, configuration access, event
   subscriptions, caches, and database queries from `tenant-b` context. Use an
   independently authorized tenant identity for tenant business operations; a developer
   API credential is limited to developer/extension tooling and must never invoke a
   tenant business capability. A mismatched
   path identifier or payload tenant must produce `403`, and no other tenant's
   metadata or data may appear. Tenant suspension must deny normal operations while
   retaining records.

Provisioning and suspension validation (future test guidance):

- Create a child using Platform Operator authority and the direct parent identifier.
  Attempt root and child creation with a Tenant Admin, including with a child
  administration grant; both attempts must be denied under the current policy.
- Verify the current internal Child Provisioning Application capability accepts
  an authorized Tenant Admin request without creating a tenant or granting
  creation authority. This remains future validation guidance, not runtime evidence.
- Verify that only a Platform Operator can bootstrap the initial Tenant Admin and
  that a tenant-scoped actor cannot do so. Test both a tenant with no users and a
  tenant with non-admin users but no Tenant Admin; both permit otherwise valid
  bootstrap. An existing Tenant Admin blocks initial bootstrap. Verify concurrent
  attempts produce only one initial Tenant Admin, and subsequent attempts remain denied.
- Suspend and reactivate a tenant through Platform Operator authority; deny both
  operations to tenant-scoped roles.
- Attempt tenant-initiated business operations with a tenant JWT. Verify a developer
  API credential is independently denied for business operations because it is
  tooling-only. Tenant subscriptions, cache access, and event consumers must also
  fail closed when tenant business access is suspended and produce no business effect.
- Configure an explicitly authorized maintenance or background fixture for that
  suspended tenant. It may continue only the authorized controlled work; it must
  preserve tenant context, isolation, audit/correlation, replay/deduplication,
  and event-delivery controls. Normal user-triggered work must remain denied.

### Child Provisioning internal Application validation

This is future validation guidance for a current internal capability, not runtime
evidence. Validate the internal contract against
[`contracts/child-provisioning-request.schema.json`](contracts/child-provisioning-request.schema.json).
Do not add an external REST operation; the intentional absence of Child Provisioning
submission, query, withdrawal, outcome, and fulfillment routes from `openapi.yaml`
must remain.

1. Submit an authorized request with an authenticated Tenant Admin, valid session,
   authoritative parent-tenant context, Foundation IAM/RBAC, and applicable policy.
2. Verify every accepted request has `creationAuthorized: false`.
3. Verify submission creates zero tenants.
4. Verify submission reserves no tenant identity, slug, or namespace.
5. Verify submission allocates no capacity or infrastructure.
6. Verify requester identity is derived from authenticated authority, never caller input.
7. Verify parent tenant is derived from authoritative tenant/platform context, never
   caller input.
8. Deny cross-tenant submission without explicit Platform authority; verify zero
   accepted-request, tenant-creation, and reservation effects and retain attributable
   denial evidence.
9. Replay an exact request using the same stable idempotency identity, requester,
   parent tenant, and all effective business-intent values; verify the same effective
   result with no duplicate obligation or provisioning effect. Vary correlation,
   trace, and transport metadata and verify they do not change equivalence.
10. Reuse an idempotency identity with any materially different compared value;
    verify deterministic conflict, no additional request or provisioning effect,
    and attributable conflict evidence.
11. Withdraw an open request only after current requester authority, tenant context,
    and policy are revalidated; verify `CLOSED / WITHDRAWN`, audit evidence, zero
    tenant-creation/reservation effect, and denial of a second withdrawal.
12. Record `CLOSED / NOT_APPROVED` only as the governed determination that the
    request will not lead to child provisioning; verify no RACI `AuthorizationDecision`
    or tenant-creation effect is introduced.
13. Record `CLOSED / FULFILLED` only after independently authorized Platform Operator
    `createTenant` succeeds, the created Tenant is identified, and authoritative
    correlated creation evidence is available.
14. Race terminal actions and verify at most one outcome becomes authoritative; each
    action revalidates current state and authority, and losing actions produce zero
    conflicting governed effects.
15. Verify attributable audit/evidence for request identity, parent, requester,
    accepted intent, idempotency, timestamps, state/outcome, terminal actor/service,
    governing authority, correlation, trace, classification, and (when fulfilled)
    the Tenant and independent `createTenant` evidence. Preserve isolation, access,
    retention, privacy, and minimization controls.
16. Verify there are zero Child Provisioning routes in the public OpenAPI contract
    and no implied exposure through Gateway, MCP, CLI, GUI, SDK, or automation.
17. Verify no RACI approval/rejection workflow or `AuthorizationRequest` /
    `AuthorizationDecision` is introduced; future RACI approval is not tenant creation.
18. Verify Notification remains optional and its acceptance, failure, retry, or
    delivery cannot mutate request state or tenant-creation authority.

Future multiple-session logout validation:

- Log in the same account to create a current session and at least one other
  usable session.
- From the current session, log out. Every access token already issued for that
  session must be rejected immediately on subsequent requests, while its refresh
  credential is revoked. The other session's access and refresh credentials must
  remain usable.
- Repeat applicable authorization checks while session-status persistence is
  unavailable or cannot establish current revocation status. Access must fail
  closed: no status-dependent operation may proceed. Restoring sufficiently
  current status must restore only the authorization/effect that the session
  and channel are otherwise allowed to perform.

Future tenant-user deactivation validation:

- As the authorized Tenant Admin, deactivate a tenant user with an active session
  and tokens issued in multiple sessions. Deactivation is a retained account-status
  change, not account deletion: preserve the account and audit history.
- Immediately reject every refresh token and already-issued access token for that
  user across all sessions on subsequent requests. Deny new authentication and
  refresh after deactivation; re-authentication must not revive the account.
- Verify those denials fail closed if sufficiently current account/session status
  cannot be established. Reactivation, if separately authorized, does not restore
  revoked sessions; a fresh sign-in is required.

## Child-owned delegated tenant administration

Use a future fixture with parent tenant `tenant-parent`, direct child
`tenant-child`, an unrelated tenant `tenant-unrelated`, and a parent actor who is
a Tenant Admin in `tenant-parent`. The child may create a grant only for its direct
parent and only with operation IDs from the canonical `x-delegated-tenant-access`
applicable operation list.

```http
POST /v1/tenants/<tenant-child-id>/delegated-admin-grants
Authorization: Bearer <child-tenant-admin-access-token>
Content-Type: application/json
X-Correlation-Id: quickstart-create-delegated-grant
Idempotency-Key: quickstart-create-delegated-grant
If-None-Match: "*"

{
  "parentTenantId":"<tenant-parent-id>",
  "permissions":["listTenantUsers","getTenantUser","replaceTenantUserRoles"]
}
```

Keep the returned grant ID as `<child-grant-id>`. Exercise each request from the
parent actor using the parent JWT and the grant header:

```http
GET /v1/tenants/<tenant-child-id>/users
Authorization: Bearer <parent-tenant-admin-access-token>
X-Delegated-Tenant-Grant: <child-grant-id>
X-Correlation-Id: quickstart-delegated-child-list
```

The server must execute this request in child context and audit the parent actor
and grant identity. Repeat with the applicable update operations. Then verify the
following focused matrix; each denial must be `403` (or another explicit canonical
`Problem` code), must expose no child or unrelated data, and must create attributable
authorization/audit evidence:

| Future test | Request context | Expected outcome |
|---|---|---|
| Direct child, active grant, granted operation | Parent JWT + `<child-grant-id>` + `listTenantUsers` | Allowed only for `tenant-child`; effective context is child |
| Denied cross-child | Parent JWT + child A grant + tenant B child path | Denied; grant and path child mismatch |
| Unrelated parent or tenant | Parent JWT with no direct relationship + grant owned by child, or unrelated tenant path | Denied; no implicit hierarchy or relationship access |
| Ungranted operation | Parent JWT + grant that lists `listTenantUsers` only + `replaceTenantUserRoles` or another omitted operation ID | Denied; grant scope is intersection-only |
| Revoked grant | Child calls `DELETE /v1/tenants/<tenant-child-id>/delegated-admin-grants/<child-grant-id>` with the grant's current `If-Match` ETag and an `Idempotency-Key`, then parent retries an otherwise allowed child operation | Revocation takes effect on the subsequent check; denied |

Hierarchy metadata must not create a grant. A parent grant is never transitive:
the grandchild or a grant owned by one child must not authorize access to another
child. Revoke or remove the direct relationship and retry the operation; the server
must invalidate it as well. API credentials and platform JWTs cannot supply this
tenant-delegated path.

## Cross-channel authorization and tenant test matrix

The future REST, MCP, CLI, portal, SDK, and automation adapters must share the same
authoritative application policy. A test may call a channel's supported adapter, but
must assert identical outcomes and audit evidence; loopback HTTP is not required.

| Future test | Tenant JWT | API credential | Platform JWT | Expected outcome |
|---|---|---|---|---|
| List tenant-a users as tenant-b | tenant-b | none | none | `403`; no tenant-a disclosure |
| Read tenant-b configuration as tenant-a | tenant-a | none | none | `403` |
| Create tenant-a user as user role | tenant-a user | none | none | `403` |
| Issue/manage developer API credential | tenant-a developer | none | none | allowed only within permitted tooling scope |
| Issue developer API credential as ordinary user | tenant-a user | none | none | `403` |
| Provision tenant as tenant admin | tenant-a admin | none | none | `403` |
| Provision tenant as platform operator | none | none | platform_operator | allowed |
| Create child with hierarchy or an existing child-admin grant | tenant-a admin | none | none | `403` under current policy |
| Suspend or reactivate tenant as tenant admin | tenant-a admin | none | none | `403` |
| Bootstrap initial Tenant Admin as tenant admin | tenant-a admin | none | none | `403` |
| Approve module as tenant admin | tenant-a admin | none | none | `403` |
| Approve module as platform operator | none | none | platform_operator | allowed |

Attempt to grant platform-global authority to the Tenant Admin itself and to another
tenant role. Each attempt must be denied without changing effective authority.

Developer API credentials are separate from tenant-user authentication. Verify they
can access only authorized developer/extension tooling (such as documentation,
scaffolding, and partner submissions) and cannot invoke tenant business capabilities,
including user, configuration, event-publishing/subscription, or Notification business
operations. Such operations require a separately authorized tenant identity and
applicable RBAC. Verify credentials cannot be used as a substitute for tenant JWTs
in the tenant-user/event scenarios below; reject unauthorized scope, cross-tenant use,
and revoked credentials.

For each denied action, verify authentication/authorization audit output, safe
`Problem` response, correlation/trace propagation, and no cross-tenant data in logs,
metrics, traces, or errors. Repeat while pooled database connections are reused and
during concurrent requests.

For every implemented channel, retain the channel conformance matrix as a
cross-channel test: REST, MCP, CLI, portal, SDK, automation, and other external
integrations must invoke the same application capability and preserve identical
authentication, tenant scope, IAM/RBAC, policy, validation, canonical Application
semantics, audit/evidence, idempotency, concurrency/preconditions, correlation/trace,
error behavior, and lifecycle outcomes. An operation is not required to gain an
idempotency key merely because it is naturally idempotent or because a channel
is absent. MCP compositions, and MCP tools that compose multiple operations,
must apply the same preconditions and atomicity/effect expectations as their
underlying operations; they must not create a bypass or imply partial success.
Do not claim equivalence for a channel that is not implemented or for a contract
fixture that was not run.

## Events: duplicate, retry, replay, and drain

Before publishing, register or discover the event contract. The contract is the JSON
Schema envelope in `contracts/integration-events-v1.yaml`, not a business-module
payload. The following future example uses the canonical
`POST /v1/tenants/<tenant-a-id>/events` operation with a separately authorized tenant
JWT. A developer API credential is not valid for this tenant business operation.

```http
POST /v1/tenants/<tenant-a-id>/events
Authorization: Bearer <tenant-access-token>
Content-Type: application/json
X-Correlation-Id: quickstart-event
Idempotency-Key: quickstart-event-publish

{
  "event_id":"38ad7f3e-8342-4c54-9e8d-22ce532d2112",
  "aggregate_id":"tenant_01HXYZ",
  "tenant_id":"<tenant-a-id>",
  "timestamp":"2026-11-22T18:00:00Z",
  "event_type":"platform.TenantCreated",
  "schema_version":"1.0.0",
  "source_module":"platform.tenant",
  "data":{"tenant_id":"<tenant-a-id>","name":"Example Organization"},
  "metadata":{"correlation_id":"quickstart-event","traceparent":"<test-traceparent>"}
}
```

Future contract tests must verify:

- a mismatched `tenant_id` is denied and never published;
- the event and its outbox entry commit atomically;
- crash recovery retries pending outbox publication;
- repeated delivery with the same `event_id` has no repeated local business effect;
- concurrent duplicate deliveries deduplicate on
  `(subscription_id, tenant_id, event_id)` and commit the inbox record with the effect;
- transient subscriber failure retries with backoff;
- persistent failure becomes dead-lettered but remains an outstanding obligation;
- authorized replay retains the stable `event_id` and creates no duplicate effect;
- a newly activated subscription receives zero events accepted before activation;
  existing assigned delivery obligations remain and continue through governed
  retry/replay handling;
- the Platform Event Bus makes no global event-ordering guarantee; where a contract
  declares ordering requirements, validate out-of-order behavior against that
  contract, and reject duplicate active registrations for the same module, tenant
  scope, and event contract version;
- hot retention does not expire or discard pending, retrying, in-flight, or
  dead-lettered work;
- tenant-b cannot subscribe to tenant-a events and tenant context is revalidated in
  the broker consumer.

### Uninstall drain

Create a tenant subscription with a supported OpenAPI payload:

```http
POST /v1/tenants/<tenant-a-id>/event-subscriptions
Authorization: Bearer <tenant-access-token>
Content-Type: application/json
X-Correlation-Id: quickstart-subscription
Idempotency-Key: quickstart-subscription

{
  "subscriberModuleId":"<approved-module-id>",
  "eventTypes":["platform.TenantCreated"],
  "aggregateIds":[]
}
```

For future validation, if the policy selected through T051 permits a
subscription retention override, verify it is applied only after T051 closes
and satisfies the approved retention/lifecycle constraints, including applicable
classification, privacy, audit/evidence, disposition, replay, and recovery
requirements. Verify the absence of an approved override does not silently
create a numerical default, and policy-dependent T053 behavior is not treated
as ready before T051 passes. Record results as future validation evidence.

Future uninstall test:

1. Assign one or more deliveries to the module subscription.
2. Call `POST /v1/tenants/<tenant-a-id>/modules/<module-id>/uninstallation` with
   `If-Match`, `Idempotency-Key`, correlation, and tenant administrator authority.
3. Confirm the module and subscription stop accepting new assignments and enter
   draining/pending state.
4. Deliver the assigned events repeatedly; verify successful processing removes the
   obligation and duplicate deliveries remain harmless.
5. Make the subscriber permanently fail. Confirm the dead-lettered delivery keeps
   uninstall pending; use the future authorized replay endpoint
   `/v1/tenants/<tenant-a-id>/event-subscriptions/<subscription-id>/failures/<event-id>/replay`
   only after recovery.
6. Complete uninstall only after every assigned obligation is processed. Do not
   silently archive or waive a pending obligation.

## Module failure and standards grace

Future partner-publication test:

1. Submit an artifact and manifest through
   `POST /v1/tenants/<tenant-id>/module-submissions`; verify a new
   `pending_review` submission and capture its strong ETag.
2. As a Platform Operator, inspect
   `GET /v1/platform/modules/submissions/<submission-id>` for the current
   submission status and strong ETag, and download the exact submitted bytes through
   `GET /v1/platform/modules/submissions/<submission-id>/artifact`.
3. Record the platform-computed SHA-256 artifact digest and verify that review
   and approval both refer to that same immutable digest.
4. Record a positive review with
   `POST /v1/platform/modules/submissions/<submission-id>/review`, then separately
   record approval with `POST /v1/platform/modules/approvals`. Supply the required
   `Idempotency-Key` and the current submission `If-Match` precondition for each
   decision. Re-read the operator submission resource after each decision to obtain
   the current ETag; positive review does not itself approve the submission.
5. Publish through
   `POST /v1/platform/modules/submissions/<submission-id>/publication` with a
   fresh submission ETag and idempotency key. Verify `approved → published` by
   re-reading the submission; publication does not install, activate, certify,
   or expose the module.

The positive approval request identifies the submission, its positive `reviewId`,
the same artifact digest, and `decision: approved`; send the required idempotency
and concurrency preconditions from the contract. The review request binds the digest
to the submission identified in its path.

Use a single submission/digest fixture and a second changed-artifact fixture.
Verify review and approval are distinct, attributable decisions; approval requires
a positive review of the same submission and digest; mismatched or changed digests
are rejected; and neither publication nor installation is possible before an active
approval.

At approval time, the server—not the request—must enforce the deployment-configured
reviewer/approver separation policy and effective policy version. Exercise both
policy modes, where the test deployment configuration is made visible only to the
test runner:

| Deployment policy | Reviewer identity | Approver identity | Expected outcome |
|---|---|---|---|
| Separate identities required | Operator A | Operator A | Rejected; reviewer may not approve |
| Separate identities required | Operator A | Operator B | Approved; review and approval identities plus policy version recorded |
| Same identity permitted | Operator A | Operator A | Approved if the positive review binds the same digest and policy permits self-approval |

The server must record reviewer and approver identities and the effective policy
version in the immutable approval result. Publication and installation must
revalidate the active approval against the exact digest. Changed/unapproved
artifacts, reusing a name or version alone, and developer self-approval are denied.
No core repository access is required for partner submission.

Exercise the submission lifecycle on separate fixtures:

- Verify `pending_review → approved` requires positive review and separate positive
  approval, while a negative review or approval yields terminal `rejected`.
- From `pending_review`, `approved`, and `published`, use the governed operator
  revocation capability and verify each becomes terminal `revoked`. Revocation
  invalidates applicable approval and availability eligibility; affected exposure
  is disabled, withdrawn, or reconciled without discarding assigned deliveries.
- Resubmit after rejection or revocation and submit a changed approved artifact;
  verify each creates a new `pending_review` submission and does not inherit
  previous decisions. Reject all other status changes without mutation; exact
  authorized retries follow the existing idempotency contract.
- For each new review, approval, publication, or revocation, check the current
  submission ETag. Verify missing `If-Match` returns 428, stale `If-Match` returns
  412, and a current-version invalid transition returns 409 with
  `lifecycle_conflict`. Concurrent transitions cannot both succeed on the same
  version; an exact retry reuses the original request, key and ETag, returning its
  recorded outcome without a second transition even if that ETag is now stale.
- Confirm each creation and accepted transition records immutable, secret-free
  tenant/submission IDs, actor, time, previous/new status, digest, reason and
  decision or evidence reference, correlation, and applicable policy version.
  Denied changes are also audited. Verify separate certification and applicable
  contract, architecture, security, authorization, tenant, and channel gates before
  availability or exposure.

For a fixture with the matching test digest, the operator revocation request is:

```http
POST /v1/platform/modules/submissions/<submission-id>/revocation
Authorization: Bearer <platform-access-token>
Content-Type: application/json
If-Match: "<current-submission-etag>"
Idempotency-Key: quickstart-revoke-submission
X-Correlation-Id: quickstart-revoke-submission

{"artifactDigest":"sha256:0000000000000000000000000000000000000000000000000000000000000000","reason":"Test withdrawal"}
```

Future test an optional module whose manifest or startup fails:

- register and validate a reviewed artifact, then induce validation or startup failure;
- verify the core and unaffected modules remain available;
- verify the failed module and transitive dependents are unavailable or disabled;
- verify dependency cycles and unapproved artifact digests are rejected;
- verify an exact approved digest is required; approval of a name or version alone
  is insufficient;
- verify one tenant's uninstall does not stop shared code still enabled for another.

Standards test:

1. Publish a future standards version through
   `POST /v1/platform/standards` with platform authority.
2. Give only already-installed modules a grace deadline.
3. Assess existing modules and report violations with `enforcement: grace_period`
   rather than weakening tenant or security controls.
4. Before grace expiry, attempt a new install that does not meet the currently
   enforced standards. It must be rejected.
5. After expiry, verify non-compliant modules and their dependents are disabled
   while the core and unaffected modules remain available.

Record measurable versioned criteria and evidence for each standards assessment,
including the applicable module/artifact and policy versions, findings, grace
deadline, and enforcement result. Exercise a metadata-compatible standards change
through governed metadata, versioned contracts, and certification without edits to
existing Core Domain or Application source. This does not exempt behavior-changing
or incompatible changes from their normal implementation and release gates.

Standards history portal consultation:

- Publish and consult standards version history through the developer portal.
- Verify that a changed standards version is shown with release date, breaking
  changes and migration guidance.
- Verify that the portal uses canonical standards history and exposes no tenant-
  private or secret evidence.

Scaffolding is future-only. `POST /v1/scaffolds/modules` with a supported
`ScaffoldModuleRequest` may only generate templates; it must not register, approve,
or install executable code.

### Future scaffold validation (SC-003)

After implementation exists, prepare a clean supported generation workspace with
the authoritative Foundation templates, a version-controlled representative module
fixture, and no existing artifacts for that module. Invoke the canonical scaffold
workflow with only its declared required inputs. Mechanically compare the result
against the fixture's applicable contract-derived inventory: module structure and
Domain/Application/Infrastructure/Presentation boundaries; manifest and governed
metadata; canonical contracts and declarations; configuration/bootstrap integration
points; tests; required README/documentation; and certification architecture and
dependency-rule configuration. Do not invent artifacts for undeclared capabilities.

Measure from invocation after preparation to successful generation with the inventory
present: expect under five seconds. Enter normal validation/certification without
manual file creation or editing, registration or dependency-wiring edits, hidden
allowlist edits, or existing Core Domain/Application source changes. Declared business
implementation afterwards is not scaffold configuration. Record inventory comparison,
elapsed time, and change evidence; these are expected future results, not current proof.
The authoritative criterion is [SC-003](./spec.md#success-criteria).

## Module data sovereignty and persisted representations

Future certification fixtures must prove that each bounded context owns its
authoritative data, private persistence boundary, migrations, and applicable
Outbox or consumer-owned Inbox. Run positive and negative fixtures with
shared PostgreSQL infrastructure and independent module deployments; reject
direct cross-module database/repository access, cross-module ORM-model or private
service imports, shared authoritative business tables, and shared privileged
normal-runtime credentials. Module-owned migrations and private persistence
must be discoverable and migratable only by their owning module.

Each projection fixture must identify its owning module and authoritative
source. Exercise duplicate, out-of-order, incompatible, missing-tenant,
unavailable-source, stale, replay, reconciliation, and rebuild outcomes. A
projection is explicitly derived state, never an undeclared substitute for
authoritative state, and remains attributable to its owner and tenant/operation
context where applicable.

Verify the Outbox record is committed atomically with the owning module's local
transaction, then published reliably; test crash recovery, stable event identity,
at-least-once retry, and consumer-owned Inbox deduplication. Cross-module effects must not
require global ACID transactions or distributed two-phase commit by default.

Validate every applicable sensitive persisted representation, including
Platform Core and module primary/private persistence, projections, migration
state, backups/restores, exports, archives, analytics/archival copies,
dead-letter payloads, and other derived copies. They must preserve classification,
tenant isolation, retention, and access controls and be protected at rest using
AES-256 without prescribing or requiring a particular implementation mechanism.
Missing or invalid tenant context must fail closed for applicable private,
projection, and derived persistence access.

## Module API declarations and governed publication

The current canonical synchronous REST API contract is
[`contracts/openapi.yaml`](contracts/openapi.yaml); validate examples and operations
against it rather than inferring routes from this guide. Module-owned business APIs
remain defined by their own versioned contracts. Any external exposure, including
module routes or a channel adapter, is blocked until the applicable canonical contract,
contract tests, architecture, security/governance, authorization, tenant, and
channel-compatibility gates have complete, passing, current evidence for the exact
artifact, declaration, and policy versions. Missing, stale, failed, or mismatched
evidence fails closed; publication or Gateway acceptance alone is not authorization
or evidence that exposure is eligible.

Use a reviewed module fixture containing its own versioned OpenAPI document and
the optional `apis` declaration from
[`contracts/module-api-declarations.schema.json`](contracts/module-api-declarations.schema.json).
The module contract remains authoritative for operation IDs, request/response
schemas, and business errors; the declaration describes which contract operations
may be published. `contracts/README.md` documents this boundary. Do not create a
Core-owned replacement business contract or a product-specific Gateway manifest.

For future module registration and certification, verify that an approved module
with externally consumable synchronous APIs declares and validates each owned
versioned contract and every operation it may publish. Also register/certify a
module with no external synchronous API and no `apis` declaration; it must pass
without an artificial public API. In either case, certification and publication are
distinct lifecycle outcomes: registration, approval, or catalog publication alone
does not install, activate, certify, or expose a module.

Validate this declaration against
`contracts/module-api-declarations.schema.json`, then run the contract validator
against the referenced OpenAPI document and the declaration together. Use a
fixture with this shape (replace the operation ID with one actually defined in
the module's OpenAPI document):

```json
{
  "apis": [
    {
      "contract": {
        "reference": "./contracts/openapi.yaml",
        "version": "1.0.0"
      },
      "operations": ["getExample"],
      "compatibility": {
        "policy": "backward-compatible",
        "supportedVersions": ["1.0.0"]
      },
      "authentication": {
        "required": true,
        "mechanisms": ["Bearer JWT"]
      },
      "authorization": {
        "required": true,
        "requirements": ["example.read"]
      },
      "tenant": {
        "scope": "tenant",
        "contextRequirement": "validated tenant membership"
      },
      "observability": {
        "correlationId": true,
        "traceContext": true
      },
      "publication": {
        "exposure": "tenant-scoped",
        "versionExposure": ["1.0.0"]
      }
    }
  ]
}
```

For the positive fixture, verify schema validity, a resolvable canonical contract
reference, exact contract-version agreement, and that every declared publishable
operation exists in the contract. Also validate any declared operational endpoint
and outbound capability requirements against their applicable contracts. For
negative fixtures, independently remove each required field, add an undeclared
property, duplicate an operation/version, use an unsupported operation ID or
contract version, and omit required authentication/authorization details. Each
invalid declaration or contract must fail validation with an observable reason
and must not become publishable. A module with no external synchronous API must
still pass certification with no `apis` declaration.

For an approved, active module fixture, exercise the Platform Core publication
capability with the module declaration and an operator-authorized publication
decision. Assert that activation is rejected until the contract, version,
compatibility, security/context, observability, module status, and certification
checks pass. After activation, call the published contract through its external
entry point and verify its module-owned response and error semantics. Attempt to
publish an undeclared operation and an unsupported version; neither may be exposed.
Do not infer a Gateway product, administrative endpoint, physical route format,
or internal module address from this scenario.

Before any implemented channel or capability is exposed, run its applicable
canonical-contract, contract-test, architecture-test, security/governance, and
channel-compatibility gates. MCP tool/composition exposure and cross-channel
MCP compositions require the same evidence, plus tests that each composition
preserves tenant, authorization, validation, audit, correlation/trace,
idempotency/concurrency, and lifecycle semantics and cannot bypass the canonical
application capability. Gate evidence must be complete, passing, unexpired, and
matching the exact artifact/declaration/policy versions. Missing, failed,
expired, stale, or mismatched evidence fails closed. Material contract, policy,
tenant-enforcement, lifecycle, module, artifact, or channel changes invalidate
existing eligibility and require revalidation before exposure. Ineligible,
invalidated, disabled, suspended, withdrawn, or stale exposure must be reconciled
or withdrawn.

Update an active publication to a supported compatible version, then withdraw it.
Observe each requested, validated, active, rejected, incomplete, and withdrawn
outcome through the governed publication lifecycle. Verify that only supported
versions become externally available, a failed or partial update/withdrawal is
not reported complete, and a disabled, suspended, uninstalled, expired, or
non-compliant capability is no longer treated as active. The module-owned
contract remains the source of business semantics throughout.

## Topology-independent consumers and control-plane outage

Use the same external consumer and canonical contract before and after changing
the module test deployment from in-process to an independently hosted service.
The consumer must use only the published external contract and must continue to
work without changes to its configured external entry point or knowledge of
internal hosts, ports, service-discovery names, process boundaries, or deployment
topology. Do not require independent deployment for initial module publication.

For the outage test, first activate a route and record the fingerprint/version
of its last successfully validated configuration. Keep the corresponding
capability available, then make the Gateway control plane unavailable while
leaving its data plane running:

1. Call the previously published external operation. It may continue only with
   the recorded last validated configuration and only while the application
   capability remains available.
2. Request a route update, new registration, activation, and withdrawal. Each
   route change must pause; no request may be reported as successfully applied
   while the control plane is unavailable. The outage permits no new exposure
   and no changed exposure: only the last validated configuration for
   capabilities that remain available may continue.
3. Disable the capability through its authoritative module/application lifecycle
   while preserving the outage. Send a request that passes any edge checks but
   targets that capability. The application must deny it, produce no business
   effect, and not treat Gateway acceptance as authorization. Missing or invalid
   operation authorization or tenant context must also fail closed.
4. Inspect the observable control/data-plane discrepancy, last-known-good
   configuration, paused changes, and application denial. No credential, secret
   value, unredacted secret reference, or unauthorized cross-tenant data may
   appear in the evidence.
5. Restore the control plane and reconcile the paused desired state. Verify that
   updates/withdrawals reach an observable terminal result, unavailable
   capabilities remain denied, and recovery/reconciliation is traceable.

## Dependency inversion and certification boundaries

Run the same architecture certification suite against Platform Core, an
in-repository module, an operator-developed module, and a standalone
partner-developed extension. Include in-process and independently hosted
fixtures. The passing fixtures must show Domain/Application depending on
inward-owned capability ports, infrastructure adapters implementing those
ports, and inbound controllers, MCP adapters, and event consumers entering
authoritative application capabilities. Include persistence, Event Bus,
Gateway-management, and provider ports where those boundaries apply. A pure
domain collaborator without an external technology boundary must not require
an artificial interface.

SDK startup:

- Start the platform with multiple standalone extension fixtures.
- Verify every fixture loads successfully and communicates only through
  platform contracts.

For each applicable architecture boundary, run a negative fixture and verify
that certification fails with the offending dependency and boundary identified:

- Domain imports of NestJS/Fastify, Prisma or another ORM, PostgreSQL clients,
  RabbitMQ/Kafka clients, Gateway SDKs, or provider/vendor SDKs;
- Application business logic imports of concrete repositories, broker clients
  or adapters, Gateway administration APIs/adapters, or provider adapters where
  an inward-owned port is required;
- a vendor-shaped port owned by Infrastructure, infrastructure-specific types
  leaking into Domain or canonical Application contracts, or cross-module
  imports of another module's repository, schema, internal domain, private
  service, or infrastructure adapter.

Verify that the positive Core and module/extension fixtures pass the same rules
regardless of code ownership or topology, and that a module with no public API
does not acquire an artificial one to pass certification.

## Trace and context propagation

Send a test request to a published external operation with a known
`X-Correlation-Id` and valid W3C `traceparent`. Verify the response returns the
correlation identifier and that the same correlation/trace context is observable
across the Gateway, inbound adapter, application capability, domain operation,
infrastructure interaction, and any resulting Integration Event and consumer
processing. Repeat with a generated correlation identifier and verify it is
propagated; do not replace supplied valid context without a governed reason.

Repeat with denied authorization, invalid/missing tenant context, a disabled
capability, and a failed downstream operation. Each result must remain
correlatable and observable without weakening fail-closed behavior. Inspect
responses, audit records, access logs, metrics, traces, and error details:
credentials, access tokens, secret values, unredacted secret references, and
unauthorized cross-tenant data must not be disclosed. For event propagation,
retain applicable event identity, schema version, tenant, correlation/trace
identifiers, delivery attempt, and outcome while preserving the same
sensitive-data exclusions.

### Future automatic module telemetry validation (SC-016)

Use a representative compliant module through its canonical Application capability,
governed API/channel, and Foundation observability abstractions. Its code must contain
no operation-specific telemetry calls, provider SDK calls, tracing/metrics boilerplate,
or vendor-specific observability code beyond the canonical integration contract.
Execute one successful and one failed operation. Capture automatic logs, traces, and
metrics and verify applicable operation/capability and request identity, safe tenant/
scope, correlation ID, trace context, outcome, duration, and normalized failure
classification. Verify success and failure emission, correlation/trace linkage, and
redaction of sensitive or secret data; verify the module does not require vendor
instrumentation and remains independent of the observability backend. Record the
fixture and observations as future evidence against [SC-016](./spec.md#success-criteria);
no vendor or backend is selected.

## Credential issuance and secret redaction

Issue a developer API credential only through the authorized developer tooling flow
and within the issuer's permitted tenant scope:

```http
POST /v1/tenants/<tenant-a-id>/api-credentials
Authorization: Bearer <tenant-access-token>
Content-Type: application/json
X-Correlation-Id: quickstart-credential
Idempotency-Key: quickstart-credential

{
  "name":"quickstart-ci",
  "permissions":["scaffolds:read","scaffolds:write"]
}
```

Future assertions:

- the initial successful `201` response is the only response that contains `secret`;
- replay with the same key returns `200` metadata only and never repeats disclosure;
- list/get responses contain prefix and metadata only;
- revoked credentials fail authentication and no secret is recoverable;
- a developer can manage only their own credentials; requested scopes cannot
  exceed the issuer's current tenant authority and are revalidated on use; the
  credential is limited to developer/extension tooling and never authorizes tenant
  business capabilities;
- mismatched tenant, ordinary `user` role, and cross-tenant credential use are denied;
- credential use and revocation are audited.

Test secret-valued configuration with an external secret reference, not plaintext:

```http
PUT /v1/tenants/<tenant-a-id>/configurations/api.token
Authorization: Bearer <tenant-access-token>
Content-Type: application/json
X-Correlation-Id: quickstart-secret-config
Idempotency-Key: quickstart-secret-config
If-Match: "<expected-etag>"

{
  "scope":"tenant",
  "source":"database",
  "secretReference":"secret://test/api-token:v2",
  "reason":"Rotate test credential reference",
  "schema":{"type":"string"}
}
```

Verify responses, audit, logs, traces, errors, and event data contain neither
`secretReference` secret material nor any submitted secret value. Secret audit
changes must identify a redacted reference/version only.

## Database URL staged/restart scenario

Future `PUT /v1/tenants/<tenant-a-id>/configurations/database.url` test:

```http
PUT /v1/tenants/<tenant-a-id>/configurations/database.url
Authorization: Bearer <tenant-access-token>
Content-Type: application/json
X-Correlation-Id: quickstart-database-url
Idempotency-Key: quickstart-database-url
If-Match: "<expected-etag>"

{
  "scope":"tenant",
  "source":"database",
  "secretReference":"secret://test/database-url:v2",
  "reason":"Stage test database URL for restart",
  "schema":{"type":"string","format":"uri"}
}
```

Future assertions:

- the update is validated and the candidate is marked `staged_for_restart`;
- the active connection setting remains unchanged;
- tenant operations continue using the active connection until restart;
- the staged candidate survives the restart input and becomes active only after
  restart validation/switch;
- restart applies no invalid candidate and leaves the last valid setting active;
- audit records are redacted and never expose the database URL or credentials;
- this staged behavior is verified by a restart test, not inferred from an immediate
  `PUT` response.

For a non-secret hot-reload setting, verify a valid update applies immediately,
an invalid update leaves the last valid value, and audit retains before/after values.
Database URLs are the explicitly staged exception described by the contract.

For [SC-008](./spec.md#success-criteria), also exercise ordinary business, tenant,
feature, and RBAC/policy values declared runtime-reloadable: after authorized
validation and activation, each becomes effective without restart. Inspect the
governed schema/policy for each item's activation mode. Stage another item only if
its documented Infrastructure or process bootstrap dependency cannot safely be
replaced in place; the classification is item-specific, not automatic for a class.
Verify a valid staged candidate preserves the old effective value until restart and
an invalid candidate never becomes effective. Inspect captured input, output, logs,
traces, and evidence for secret redaction. These are future assertions, not passed tests.

## Future documentation-search and type-safety validation

For [SC-010](./spec.md#success-criteria), prepare a version-controlled corpus and
query-to-expected-document/section mapping. Cover scaffolding with
`module-scaffolding/quickstart` and `module-scaffolding/template-contract`; API-first
capabilities with `api-first/application-capability`; IAM/RBAC with
`identity-access/rbac`; tenant context with `multi-tenancy/tenant-context`; Event Bus
with `event-bus/publish-and-consume`; and module contracts/certification with
`module-governance/contracts-and-certification`. Run each query through the developer
portal and measure search response time: expect at least one mapped identifier in
the normal user-visible result window in under one second. Test another tenant's
private content is absent and an unknown topic produces the documented no-match
result without fabrication. Record fixture revision, per-query results, and timings;
do not select a search engine or ranking technology.

For [SC-012](./spec.md#success-criteria), run the existing type-check/build toolchain
on positive canonical Domain/Application, generated-module, and applicable extension/
SDK contract fixtures; all must compile. Run separate negative fixtures for
incompatible request/response shapes, invalid and missing required field types,
prohibited cross-layer typed dependencies where statically checked, and incompatible
contract versions where statically detectable; each must fail static validation
without reaching runtime. Record the individual compile outcomes. This proves only
statically representable type-contract violations, not runtime business, authorization,
network, persistence, schema, or external-data failures.

## Portal accessibility gate

Before a release, evaluate the complete in-scope documentation and developer portal
surface against WCAG 2.2 Level AA. Define the scope, representative page sample,
complete flows, assistive technologies, browser/viewports, and exclusions in the
test evidence. Automated regression checks must cover the same release candidate,
and a human evaluation must include keyboard operation, focus, zoom/reflow,
target size, reading order, forms, errors, notifications, dialogs, code examples,
navigation, and all other applicable success criteria. An automated scan alone is
not conformance evidence.

Record scope, tool/version, human evaluator, date, findings, remediation/exception
status, and release decision. A release is blocked until the in-scope pages and
flows meet the WCAG 2.2 AA gate.

## Deployment-specific recovery objective evidence

Do not select or test a platform-wide RPO or RTO. For every production deployment,
record the deployment's own measurable data-loss objective and restoration-time
objective, the owner, scope, test date/type, evidence, and accepted gaps. Run a
recovery test that demonstrates restoration against those deployment-specific
targets, for example:

- document the target values and their units for a named environment;
- take a recoverable baseline and perform or simulate the documented failure;
- restore the system, database, outbox and durable broker state, and access controls;
- measure elapsed restoration time and measured data-loss interval;
- verify tenant isolation, authentication, active configuration, replay/deduplication
  and outstanding event obligations after restoration;
- retain dated evidence and compare the measured results with the declared targets;
- document accepted gaps and ownership without inventing a platform-wide target,
  universal approval process, or mandatory test cadence.

This is a deployment release/operations gate. The exact format, approval/ownership
workflow, test mechanism, and cadence remain deployment decisions; recovery evidence
must be sufficient to show whether the named deployment met its own objectives.

For each deployment, also document and test its own active-tenant capacity,
concurrency, workload mix, service objectives, availability and saturation profile.
Record the environment, measurement method, observed limits, and accepted gaps.
There is no platform-wide tenant cap, universal capacity target, or common numeric
recovery objective; do not infer production capacity from a test scale figure alone.

## Future Notification capability validation scenario

This is future internal Application-contract guidance, not a runnable procedure
or a proposal for an external route. Validate against
[`contracts/notification-application.schema.json`](contracts/notification-application.schema.json)
and the applicable Notification requirements. Its operations describe
`submitNotificationIntent` and `getNotificationDeliveryState`; they do not define
HTTP endpoints. From a consuming context's authenticated, authorized business
action, invoke the canonical Application capability with a provider-neutral
`NotificationIntent`. Submission returns only an immediate acceptance or rejection:
acceptance confirms the intent was accepted by Platform Notification and does not
wait for or imply queueing, provider submission, delivery, receipt, or reading.
Validate the schema's required `source`, `scope`, logical `recipient`, `purpose`,
`notificationType`, `channel`, `template`, `locale`, `parameters`,
`classification`, `semanticCategory`, `correlationId`, and `idempotencyKey`;
applicable `importance`, action context, and trace context remain governed and
provider-neutral.

For accepted intent fixtures, verify the authenticated Application context—not
caller assertions—establishes tenant/platform scope, caller authority, and logical
recipient authorization. Cover a tenant-scoped caller attempting another tenant's
recipient or delivery state and an unprivileged caller asserting platform scope;
deny both without revealing cross-tenant resource existence. Reject physical email
addresses or arbitrary principal/group substitution, caller-selected provider or
transport fields, unauthorized/disabled recipients, unauthorized templates or versions,
inactive templates, unsupported template channel/locale, missing/undeclared/invalid
template parameters, header injection, HTML/script injection, unsafe URLs, and
sensitive-data or secret leakage. Reject classification downgrade/conflict and retain
denial evidence. Action context may resolve only to an approved
host/route through governed destination/navigation policy; test no open redirects, no
permanent authentication/authorization/session/tenant/business credentials, minimized
sensitive path/query data, correlation-only context, and compatibility with downstream
login. It does not bypass downstream authentication, tenant, IAM/RBAC, business
authorization, policy, or stale-state checks.

For rejected submissions, verify the schema's Problem fields (`type`, `title`,
`status`, `code`, `correlationId`, and optional `detail`, `instance`, and `errors`)
and safe correlation. Errors must not expose secrets, provider diagnostics, or
cross-tenant resource existence; each `errors` entry follows the canonical
field-error schema. Verify distinct normalized codes for invalid intent, unauthorized
caller or scope, unauthorized/disabled recipient, unauthorized template, invalid
parameters, classification conflict, prohibited channel, unsafe action context,
idempotency conflict, capability/channel unavailability, and unavailable or
indeterminate delivery state. Do not define stale-precondition or retry-not-eligible
errors for operations that expose neither preconditions nor caller-operated retry.

For EMAIL, verify provider-neutral, evidence-supported delivery lifecycle facts only:
`accepted_by_platform_notification`, `queued`, `submitted_to_provider`,
`accepted_by_provider`, `delivered`, `retryable_failure`, `terminal_failure`, or
`unknown` as applicable. Submission is not provider acceptance; provider acceptance
is not delivery or human receipt; delivery is not proof of reading or action, and a
delivery failure is not a business rejection. A
provider timeout or ambiguous result after submission remains `unknown` unless
authoritative evidence establishes a different state. Test exact intent retry using
the same idempotency identity and all defining fields: it returns the recorded
acceptance/result without creating another business notification obligation.
Conflicting reuse with changed defining fields is rejected. Internal delivery retry
is governed, bounded, observable, attributable, and safe against duplicate effects
or consumer business actions; do not specify a universal retry count, backoff,
timeout, or retention duration and do not claim exactly-once delivery. Terminal
failure is not success; any replay is separately authorized and governed.

Exercise `getNotificationDeliveryState` only through the authorized Application
capability after resolving caller, tenant/platform scope, recipient access, and
delivery ownership. A tenant caller cannot retrieve another tenant's state; explicit
platform authority must authorize the exact operation. Status is provider-neutral
and does not require the consumer to call a provider. No Notification
delivery-outcome Integration Event is required for the current release absent an
independent consumer need; immediate acceptance uses the synchronous capability.
Do not introduce a competing Event Bus, audit, persistence, retry, or dead-letter
subsystem.

Verify applicable audit, correlation, trace, classification, privacy, and redaction
evidence without exposing credentials, provider diagnostics, physical addresses, or
unnecessary message content. Verify provider-adapter TLS 1.2+ and certificate
validation, Infrastructure-only credential access, rotation, and least privilege.
Apply required access, classification, tenant isolation, retention, disposition, and
secret suppression to each applicable persisted copy. Provider/channel delivery
telemetry never authenticates or authorizes a user and never changes the consuming
context's business state. Optional open tracking remains optional, non-authoritative
telemetry; it is not identity, tenant proof, receipt, approval, acknowledgment, consent,
authorization, or a business action. Only the consuming context's authenticated and
authorized business capability can change that context's state.

Exercise readiness through existing Platform Core lifecycle governance: Notification
contributes observable capability/channel health; EMAIL/provider unavailability is
distinguishable and does not automatically make all Platform Core unavailable.
Degraded delivery must not bypass authentication, authorization, tenant isolation,
policy, required human action, or audit/evidence. Verify readiness failure or
dependency uncertainty cannot produce a false delivery-success state. If an
external Notification exposure is later required, it must use the governed Gateway,
declared canonical contract, and all applicable pre-exposure gates; no external route
is specified here. See [data-model.md](data-model.md) and the [Platform Notification
capability contract](contracts/README.md#platform-notification-capability-contract).

## Future validation gates

Before releasing a future implementation, the automated suite must cover:

- semantic OpenAPI 3.1 and JSON Schema Draft 2020-12 validation, local-reference
  resolution, fixture validation, and version compatibility; canonical machine-readable
  contracts pass before any externally exposed controller/adapter is enabled;
- HTTP and channel-conformance contract tests;
- 15-minute JWT and 7-day refresh behavior, credential expiry/revocation, and
  one-time-first-tenant-administrator bootstrap; concurrent global
  case-insensitive slug uniqueness and tenant-qualified, case-insensitive email
  uniqueness/sign-in; multiple-session logout with immediate access-token rejection
  for the current session only, continued usability of other sessions, and
  fail-closed missing/stale session status;
- Platform Operator-only root/child creation in v1, suspension/reactivation, and
  initial Tenant Admin bootstrap; the current internal ChildProvisioningRequest
  cannot create a tenant or grant authority;
- cross-tenant read/write/configuration/event/cache/database and pooled-session tests;
- suspended-tenant tenant-initiated denial and only explicitly authorized
  controlled background/maintenance work;
- retry/concurrency behavior where required: `Idempotency-Key` only for operations
  that need an operation identity for retry safety, plus `If-Match`,
  `If-None-Match`, stale precondition, and payload-key conflict behavior; do not
  require keys for naturally idempotent operations or channels that do not implement
  the operation. Verify the deployment-defined retention policy protects retries
  throughout the supported retry and asynchronous completion windows, including
  applicable retries after completion, and never expires in-progress protection;
- module approval, lifecycle, dependency, failure, standards, uninstall drain, and
  replay/recovery cases;
- module-owned persistence, migrations and projections; publisher-owned Outbox
  atomically paired with its local business transaction and consumer-owned Inbox
  atomically paired with its local effect; deduplication/replay and classification/
  tenant controls;
  100% of applicable sensitive primary/private persistence, projections, migrations,
  backups/restores, exports, archives, analytics/archival copies, and dead-letter
  payloads protected at rest using AES-256 without prescribing a mechanism;
- mandatory pre-exposure contract, architecture, security/governance, and
  channel-compatibility evidence for every implemented channel; MCP tools and
  MCP compositions and cross-channel flows must pass the same gates and cannot
  bypass application controls;
- module API declaration JSON Schema validation, module-owned OpenAPI validation,
  operation/version correspondence, and rejection of undeclared or unsupported
  publication;
- governed route activation, update, withdrawal, topology-independent consumers,
  control-plane outage with last-validated routes only for available capabilities,
  no new or changed exposure during outage, application-level fail-closed behavior,
  invalidation/revalidation of eligibility, and observable recovery;
- uniform DIP architecture certification for Platform Core, modules, and extensions,
  including permitted inward-owned ports and rejected infrastructure/vendor leakage;
- Gateway-to-application and event trace/context propagation with credential, secret,
  and cross-tenant-data exclusion from responses, audit, logs, metrics, traces, and
  errors;
- redaction in credentials, configuration, audit, logs, traces, metrics, and errors;
- staged database restart and last-valid-value preservation;
- immutable seven-year audit retention;
- after T051 selects the event-retention/lifecycle rule, verify its consistent
  application, applicable replay and recovery windows, classification, privacy,
  audit/evidence, and disposition requirements while preserving undelivered
  obligations. Verify policy-dependent T053 behavior is not treated as ready
  before T051 passes; record the results as future validation evidence;
- independent constitutional coverage gates: Domain 85% minimum and at least 95%
  for every critical Domain scope; Application 85% minimum and at least 95% for
  every critical Application scope; Infrastructure 70%; Presentation 60%; and
  unit tests for every generated feature 85%; required unit, contract, architecture,
  integration, end-to-end, security, authorization, tenant-isolation, lifecycle/
  recovery, migration, Notification, and applicable module-certification suites
  must pass independently, with zero untested or failing mandatory boundaries
  masked by aggregate coverage;
- all applicable feature success criteria and deployment-specific performance
  targets in documented environments only; benchmark conditions are not current
  performance claims.
