# RACI Authorization Governance contracts

`openapi.yaml` is the canonical synchronous REST contract for the RACI
Authorization Governance bounded context. It uses OpenAPI 3.1.0 and API version
`v1`. It covers scoped responsibility policy and role-binding administration,
risk and governed-operation registration, authorization requests and decisions,
approval and consultation, delegation and break-glass, notifications, and
authorized evidence access.

## Authority and publication

Foundation IAM/RBAC remains authoritative for authenticated identity, session
validity, tenant membership and context, platform-versus-tenant authority, and
foundational role/permission eligibility. RACI consumes and revalidates that
context; RACI bindings and decisions do not grant Foundation permissions.
RACI's Application capability is authoritative for governance policy,
authorization planning and decisions, lifecycle transitions, and execution
authorization. A Gateway, MCP server, or other channel is not an authorization
authority or fallback. Externally consumable APIs are module-owned contracts
and are externally published only through the governed Platform API Gateway.

Tenant identity is resolved from verified Foundation authentication and
membership, not selected by a caller-provided identifier. Every tenant-scoped
operation applies the resolved context and denies missing, invalid, or
mismatched context. Platform-wide scope requires separately authenticated
platform authority. RACI uses the Foundation's immutable audit/evidence
capability rather than defining a replacement platform-wide audit system.

## State and retry semantics

Versioned resources return strong `ETag` values. Mutations of an existing
versioned resource require `If-Match`; creation with a client-selected resource
identifier requires `If-None-Match: *`. Missing preconditions return `428
precondition_required`; stale preconditions return `412 precondition_failed`.
Concurrent state transitions are resolved by the Application capability against
the current request state and precondition; a losing or invalid transition
returns `409 lifecycle_conflict` and has no effect.

`Idempotency-Key` is required only on non-naturally-idempotent operations whose
logical operation identity is needed for safe retry (request/evaluation
creation, response submission, cancellation, execution authorization and
outcome reporting, delegation grant/revocation, break-glass authorization,
retrospective-review completion, and notification retry). It is scoped to the
authenticated principal, effective tenant when applicable, and operation.
Concurrent duplicates have one effect; an exact
retry returns the original outcome; reuse with a different canonical request
returns `409 idempotency_key_reused`. Keys remain valid for the deployment's
documented supported retry and asynchronous completion windows; no storage
technology or universal retention period is selected. Naturally idempotent
conditional `PUT` operations do not require a key.

Every request is reauthenticated and reauthorized against current Foundation
context before any idempotent replay result is returned. After those checks,
an exact replay is resolved before evaluating its original `If-Match` value;
thus a replay may return its recorded result even though the original ETag is
now stale, without applying a second transition.

For approval, consultation, cancellation, and execution-claim races, the
request's strong ETag is the concurrency precondition. A response is counted
at most once and a rejection prevents execution. Cancellation before
successful claim consumption prevents execution; cancellation racing
consumption has one authoritative ordering, and cancellation after successful
consumption does not claim to undo or prevent execution.

### Execution-claim and side-effect-boundary semantics

The existing `authorizeExecution` operation and operationId remain the
canonical execution-authorization contract; no separate execution endpoint is
introduced. It binds an immutable ExecutionClaim to the request, decision and
decision version, tenant or explicit platform scope, governed operation and
contract version, registered Operation Owner, target/resource and applicable
version/precondition, execution plan/version, policy and applicable binding
versions, issuance/expiry, execution identity, correlation/trace context, and
evidence. The claim is not perpetual permission and possession of a previously
issued claim cannot authorize a side effect.

The registered Operation Owner MUST invoke the authoritative RACI Application
capability immediately before the first irreversible governed side effect.
The capability revalidates current identity, tenant, IAM/RBAC, owner,
operation, request, decision/version, target/resource, execution plan,
policy/binding/delegation, risk, approvals, consultations, expiry,
cancellation/revocation, consumption and required fencing/precondition state,
then atomically acquires/consumes the claim for that execution identity.
Success is the only result that permits the Operation Owner to cross the
side-effect boundary. A failed predicate, failed acquisition, or unavailable
required authority is non-executable, is recorded as immutable evidence, and
requires zero governed side effects. RACI does not own the target business
transaction; the Operation Owner owns target state, invariants, side effect,
recovery/compensation, and outcome, and MUST NOT independently reinterpret
RACI policy.

At most one competing executor can successfully acquire/consume the same
single-execution claim. The loser receives a deterministic non-executable
result and performs zero governed side effects. This is not a distributed
exactly-once guarantee. Where fencing is required, the Operation Owner MUST
reject stale fencing/precondition state at the side-effect boundary, so an
older claim/reference cannot authorize a commit. The concrete
concurrency/fencing mechanism remains deferred to the existing T100 decision
gate; this contract selects no storage, lock, lease, or fencing technology.

After issuance, expiry/revocation, cancellation, material policy or
RoleBinding change, delegation expiry/revocation, target/resource or plan
version change, tenant invalidation/suspension, unavailable required
authoritative state, or another executor's consumption makes the claim
non-executable as applicable. Current authority must be reevaluated under
existing RACI rules; an invalid claim cannot be revived. Before consumption,
cancellation makes acquisition fail with zero side effects. A cancellation
race has one recorded winner: if cancellation wins, acquisition fails; if
consumption wins, cancellation cannot claim that execution was prevented.
Business compensation after execution begins remains the Operation Owner's
responsibility.

Successful acquisition and outcome reporting are independently idempotent.
An equivalent acquisition retry returns the prior acquisition result and
claim identity with replay indication, without creating, renewing, or
restoring execution authority; the replay repeats acquisitionResult,
sets `replayed: true` and `executable: false`, and never permits a new side
effect. Same-key material payload changes return the existing
`409 idempotency_key_reused` Problem. An equivalent outcome retry returns the
recorded result without repeating the business side effect, while a
conflicting duplicate outcome fails deterministically. Reports bind execution
and claim identity to request, decision/version, tenant, operation, target,
execution-plan version, Operation Owner, correlation, trace, and evidence.
They support success, failure, and unknown outcomes; outcome reporting does
not retroactively change the authorization decision.

If the Operation Owner cannot establish whether the business effect occurred
after successful consumption, it reports an unknown outcome and performs
recovery/reconciliation instead of blindly obtaining fresh execution
authority. If the side effect succeeded but reporting failed, retry only the
outcome report. Stale target/resource preconditions use existing `412
precondition_failed`; wrong Operation Owner uses `403 authorization_denied`;
wrong tenant uses `403 tenant_context_mismatch`; an already consumed,
expired, stale, or cancelled claim has a deterministic non-executable
acquisition result; and inability to establish current authority uses
existing `503 dependency_unavailable`. No HTTP status or Problem code is
added. The Operation Owner may call the same RACI Application capability
in-process; HTTP loopback is not required, and authentication, tenant,
IAM/RBAC, RACI, request, claim, idempotency, concurrency, precondition,
evidence, correlation, trace, and error semantics remain identical.

Each required consultation has a policy-derived absolute deadline recorded
with its plan. Before that deadline, an unanswered consultation leaves the
request `pending` and non-executable. Silence is never consent. At or after the
deadline, authorization is non-executable regardless of any cached status;
status resolution reports an explicit `expired` outcome and evaluation records
the expiry.

### Consultation-response outcomes

`submitConsultationResponse` returns `201` with `result: accepted` when a new
response is recorded before expiration. If the authorization request is already
expired, a currently authenticated and authorized response returns `201` with
`result: late_evidence_only`, `authorizationStatus: expired`, and
`executable: false`. The response is retained as immutable historical evidence
per `ConsultationLateEvidence`; it does not satisfy the consultation, change
the request or historical decision, create an AuthorizationPlan or
AuthorizationDecision, trigger execution, or overwrite the original
expiration evidence. The evidence includes a reference to the original
expiration evidence and preserves request/consultation/tenant identity,
consulted role and resolved principal, effective policy version and deadline,
expiration and submission times, response payload, actor, idempotency-key
reference, correlation and trace context, evidence time, and an explicit late
indicator.

An exact retry with the same operation identity, `Idempotency-Key`, and
equivalent payload returns `200` with the original result and evidence
reference; it creates no duplicate evidence or business effect. Reusing the
key with a materially different payload returns the existing `409
idempotency_key_reused` Problem. Reauthentication, tenant and request
authorization, and consulted-principal eligibility checks apply to late
responses and exact retries just as they do to on-time responses. Cross-tenant
evidence remains inaccessible without explicitly governed authority.

A new submission with a stale `If-Match` returns the existing `412
precondition_failed` Problem and records no evidence. An exact authorized
replay is resolved before its original `If-Match` is evaluated. At the
deadline, response-versus-expiration processing has one authoritative
outcome: at or after the deadline, expiration is terminal and a competing
response cannot make the authorization executable. The concurrency mechanism
remains deferred to its existing decision gate. Authentication, authorization,
validation, and lifecycle errors use the existing `401`, `403`, `400`/`422`,
and `409` Problem conventions; no new HTTP status is introduced.

Retaining late evidence does not reevaluate the request. Any later evaluation
uses a new AuthorizationRequest or another explicitly governed lifecycle
permitted by the authoritative specification. The late-response operation
never initiates reevaluation or implicitly creates a new plan or decision.

## Integration Events

The RACI specification does not make any concrete RACI integration-event types
mandatory. This contract therefore defines no event type merely to fill a
schema. If a later published completed occurrence needs asynchronous
cross-context propagation, it requires a separately versioned Integration
Event contract, published through the Platform Event Bus using the
Foundation-governed envelope. Delivery is at least once with consumer-owned
idempotency; RACI Domain/Application code does not depend directly on a broker
or broker-specific model. Internal state changes alone do not require event
publication.

## Contract boundaries

This contract defines externally meaningful request, response, error, and
concurrency semantics only. It does not choose persistence or idempotency
storage, physical database topology, Gateway product/model, broker, internal
service layout, or vendor models. MCP, CLI, GUI, SDK, and automation, if
provided, MUST NOT independently issue or validate execution authority; they
consume the same authoritative Application capabilities and preserve these
semantics. The Operation Owner may call the RACI Application capability
in-process without HTTP loopback.

## Platform Core lifecycle and recovery ownership

Platform Core Foundation owns platform lifecycle orchestration, startup
coordination, aggregate readiness, compatible-version activation, upgrade and
recovery orchestration, the final resume decision after validation, and
platform-level rollback/safe-stop coordination. RACI owns only its own
governance-state validity and returns a bounded readiness/recovery-validation
result: persistence migration outcome, policy/RoleBinding/schema compatibility,
authorization-state consistency, evidence integrity, tenant isolation, version
compatibility and required authoritative-state availability. Foundation must
not declare RACI state valid without that result; RACI must not resume the
complete Platform Core.

The finalized Foundation contracts do not define a suitable internal lifecycle
or recovery contribution port. Public `GET /health/ready` (`getReadiness`) is a
health operation, and module lifecycle operations do not establish
platform-level RACI coordination.
The Foundation lifecycle owner must approve the integration contract in T106
before the T004 RACI contribution port or T091/T068 adapters are implemented.
Do not invent a competing RACI lifecycle API.

The handshake is: Foundation coordinates an action; RACI performs its bounded
validation/work and returns its result; Foundation evaluates aggregate platform
state and alone authorizes resume or continues rollback/safe-stop. During
backup, restore, migration or repair, RACI validates policy and RoleBinding
consistency, authorization lifecycle state, evidence integrity, tenant
isolation, version compatibility and required persistence state before
Foundation makes the resume decision. No RACI-governed operation resumes until
both required Foundation and RACI validation gates pass.

RACI initialization or migration failure, incompatible versions, partial
upgrade, restore-validation failure, evidence inconsistency, tenant-isolation
failure or unavailable required authoritative state leaves governed operations
unavailable and fails Platform Core readiness. There is no degraded
authorization mode or bypass. RACI returns its own failure result and retains
immutable evidence where applicable; Foundation owns rollback or safe-stop.
Every lifecycle call crosses the approved Foundation contract and the
RACI-owned Application port; no controller, Gateway or persistence adapter may
bypass that boundary.
