# Data Model: RACI Authorization Governance

**Feature**: `002-raci-authorization-governance`
**Status**: Conceptual design
**Sources**: [RACI specification](./spec.md), Platform Core Foundation specification,
plan, and data model, and Constitution v2.3.0.

This model defines RACI-owned governance facts, their relationships, validation,
and lifecycle semantics. It does not prescribe physical database topology,
schemas, tables, ORM layout, identifier format, encryption/key-management
technology, or idempotency storage technology. Each authoritative business fact
has one bounded-context owner; this feature's private governance state belongs
to RACI. Platform Core lifecycle coupling does not transfer that ownership.

## Conventions and ownership

- **Foundation reference** means an opaque reference to an authoritative
  Foundation-owned fact or a result obtained through its canonical capability.
  RACI does not copy or redefine Tenant, User, Role, membership, authentication
  session, permission, audit-record, or event identity.
- **Tenant-scoped** facts carry the applicable Foundation tenant reference.
  Platform-scoped governance is explicitly classified and separately authorized;
  it has no ambient tenant and grants no implicit access to tenant data.
- Scope levels are organization, tenant, project, environment, service/module,
  resource type, and operation. Inheritance follows actual ancestry only; a
  tenant hierarchy does not by itself confer authority.
- A policy, binding, plan, decision, response, delegation, and evidence retain
  the version/references and effective time needed to explain their use. History
  is immutable where it represents an accepted decision or action; a correction
  is a new attributable fact, not an erasure.
- RACI evaluates authorization only after Foundation establishes authenticated
  identity, valid session, tenant context, platform-versus-tenant authority,
  and required IAM/RBAC permission eligibility. RACI assignment alone grants
  none of those permissions. Gateway and channel checks are not substitutes for
  either IAM/RBAC or RACI's authoritative decision.
- Governance-specific evidence is owned by RACI and recorded through the
  Foundation's canonical immutable audit/evidence capability. This is not a
  second platform-wide audit system. Foundation audit actor, tenant, event, and
  correlation identities remain references.

## Conceptual entities

### GovernedOperationRegistration — RACI governance boundary

Declares a canonical operation as subject to RACI before the operation can be
exposed or executed.

| Attribute | Meaning |
|---|---|
| Registration reference | Stable reference to this declaration |
| Operation reference and contract version | Foundation/module-owned canonical operation identity and compatible contract version |
| Scope applicability | Supported scope levels and target/resource context |
| Required RACI capability | The authoritative decision capability required before execution |
| Policy applicability rule | How a valid effective policy is selected; never a permissive fallback |
| Lifecycle status | Draft, validated, active, suspended, withdrawn, or rejected |
| Effective period and version | When this registration version governs |
| Change attribution | Authorized actor, time, reason, correlation, and Foundation audit-evidence reference |

An active registration makes the operation non-executable unless RACI returns a
current valid decision. Registration does not itself grant authority, publish a
route, or imply that an optional channel exists.

### ResponsibilityPolicy and PolicyVersion — scoped governance rules

`ResponsibilityPolicy` identifies a governed operation or operation class and
scope. Each immutable `PolicyVersion` defines the effective rules. A version
includes:

- policy reference, version, scope, operation applicability, effective period,
  lifecycle status, author/publisher references, reason, and audit evidence;
- RACI role requirements for Responsible, Accountable, Consulted, and Informed,
  including whether each is mandatory, overridable, or delegatable;
- allowed role/principal resolution, thresholds for approval-bearing roles,
  permitted role overlap, and separation-of-duties constraints;
- risk classification rules, control requirements, authorization expiry, and
  execution constraints;
- consultation requirements, acceptable outcomes, and a finite deadline rule;
- notification recipients/conditions and whether any notification is a
  pre-execution constraint;
- delegation and break-glass eligibility, bounds, duration, justification, and
  required retrospective review; and
- explicit precedence/override rules for inherited and narrower-scope
  requirements.

A mandatory higher-scope requirement cannot be removed or weakened by a
narrower policy. Every effective requirement records its originating policy
reference/version. Equally applicable conflicting rules without explicit
precedence make evaluation unresolved and non-executable. Risk labels do not
imply a universal approval workflow: the policy supplies the controls for each
classification.

### RoleBinding — scoped RACI responsibility assignment

Resolves a RACI responsibility role in a scope to candidate principals. It
contains a binding reference/version, tenant and scope references where
applicable, RACI role, Foundation Role reference and/or explicitly selected
Foundation principal references, effective period, status, and change
attribution/audit reference. At evaluation, RACI resolves only active,
eligible principals using current Foundation identity, session, membership,
and IAM/RBAC results. A binding is not a permission grant. Missing or
ineligible required principals leave the plan unresolved and block execution.

### RiskClassification — versioned risk inputs

Defines a versioned classification rule for an operation and relevant
attributes, its LOW, MEDIUM, HIGH, or CRITICAL result, effective period, and
the policy-selected controls associated with that result. A classification
result records the rule/version, evaluated inputs or their safe references,
effective time, and reason. Missing or stale required risk inputs prevent
authorization; a risk result alone is not approval.

### AuthorizationRequest — proposed operation, not execution

| Attribute | Meaning |
|---|---|
| Request reference | Stable identity of the governance request |
| Requesting principal and session | Foundation identity/session references and validated eligibility context |
| Tenant or explicit platform scope | Target tenant reference where applicable; platform scope is never inferred |
| Registration and operation | Active governed-operation registration and canonical operation references |
| Target and target version | Resource reference and observed version/precondition |
| Desired state and execution plan | Requested change and the proposed steps/constraints; explicitly mark non-applicable data |
| Request identity | Caller operation/request reference and duplicate/retry context |
| Classification | Applicable data classification/reference, without secrets |
| Correlation and trace references | Foundation-provided context |
| Status and timestamps | Current lifecycle state and accepted transition times |
| Current plan/decision references | Current revision only; prior revisions remain available as evidence |

Request creation records intent and never executes the operation. Secret values
are excluded. Missing tenant, target, operation, desired state, execution plan,
or other required context is an explicit validation failure, not a default.

### AuthorizationPlan — deterministic, versioned evaluation snapshot

An immutable plan revision references its request and effective evaluation time,
operation registration, policy versions and precedence, binding versions,
risk-rule/version/result, target and desired-state versions, and all relevant
Foundation identity, tenant, session, and IAM/RBAC results. It records:

- resolved RACI roles and eligible principals, including unresolved roles;
- required approvals, each threshold, separation constraints, and pending or
  satisfied state;
- required consultations, consulted principals, acceptable outcomes, and
  explicit deadlines;
- applicable delegations or break-glass authority and their bounds;
- notification obligations, recipients, and any pre-execution constraint;
- authorization expiry, execution/verification constraints, and status; and
- reasons and immutable evidence references sufficient to reproduce the
  requirements, including unavailable or inapplicable inputs.

With identical complete inputs, versions, and effective time, requirements are
identical. A new evaluation after material change creates a new plan revision;
it does not rewrite the prior plan.

### Approval and Consultation — distinct attributable responses

Each response references one request, plan revision, specific policy
requirement, and eligible Foundation principal; records the response type,
outcome, time, reason/evidence reference, and audit attribution; and cannot be
counted outside that plan or requirement.

- **Approval** outcomes (for example approve or reject) are interpreted under
  the policy's configured threshold and separation-of-duties rules. An eligible
  rejection prevents execution under that request. Duplicate submissions from
  the same actor for the same requirement do not create an additional effective
  response or count.
- **Consultation** outcomes are those explicitly accepted by policy; silence
  never means consent. Each required consultation has a finite policy-defined
  deadline fixed into the plan as an absolute instant. While `now < deadline`
  and no valid response has arrived, the request remains `pending` and
  non-executable. At `now >= deadline`, an unanswered consultation becomes
  explicitly `expired`; the request fails closed as expired and cannot execute.
  A response received at or after the deadline is retained as a late response
  for evidence but does not satisfy the expired requirement or revive the
  request. A new evaluation, if policy permits, creates a new plan and deadline.

### AuthorizationDecision — authoritative, time-bounded result

An immutable decision references exactly one request and plan revision and
records outcome/status, reasons, actor or applicable policy-controlled
automation, decision time, expiry, satisfied and unsatisfied requirements,
evidence references, and the versions relied on. It is not a boolean and does
not override Foundation IAM/RBAC. It authorizes only the exact tenant,
operation, target/version, desired state, and execution plan that were
evaluated, and only while current and valid.

### ExecutionClaim — bounded, single-consumption execution authority

An immutable RACI-owned ExecutionClaim binds one authorization request and
decision to the exact governed operation and authoritative versions for which
authorization was evaluated. Its conceptual identity includes:

- claim, request, decision, and decision-version identities;
- tenant context or explicit platform scope;
- governed operation identity and operation-contract version;
- registered Operation Owner identity;
- target/resource identity and its version or authoritative precondition;
- execution-plan identity/version, policy identity/version, and applicable
  binding identity/version;
- issuance and validity/expiry timestamps;
- current, consumed, expired, stale, or cancelled consumption status, including
  consumption time where consumed;
- operation/execution identity, correlation identity, trace context, and
  immutable evidence reference; and
- an abstract fencing/precondition value where required, without prescribing
  its representation or storage.

The claim is issued only after all applicable authorization requirements are
satisfied. An issued/current claim is not perpetual permission and cannot by
itself authorize a business side effect. Immediately before its first
irreversible governed side effect, the Operation Owner MUST invoke the
authoritative RACI execution-authorization capability to validate and
atomically acquire/consume current authority for that execution. The existing
`authorizeExecution` contract expresses this capability; its successful
acquisition records claim issuance and consumption as one authoritative
operation, not a reusable credential. The Operation Owner may invoke the same
Application capability in-process without HTTP loopback. Only after successful
acquisition/consumption may the Operation Owner cross the side-effect
boundary. The capability does not execute the target operation, and the
Operation Owner remains authoritative for its business state, transaction,
invariants, side effect, recovery, and outcome. The RACI Application
capability is authoritative for claim validity and acquisition/consumption.
The Operation Owner MUST accept only a successful result bound to its current
execution and operation context, and MUST enforce its own target-side
precondition/fencing at the side-effect boundary; it MUST NOT independently
reevaluate or reinterpret RACI policy.

At that boundary, RACI and the Operation Owner MUST establish that the claim
exists and is authentic and structurally valid; matches the effective tenant
or explicit platform scope, registered Operation Owner, request, decision and
decision version, governed operation and contract version, target/resource
and applicable version/precondition, and execution plan and version; remains
within its validity period; has not already been consumed, cancelled, or
invalidated; and is supported by current identity, IAM/RBAC, authorization,
policy, binding, delegation, risk, approval, consultation, tenant, and other
material authoritative inputs. Required current fencing/precondition state
must also hold. A required unavailable authority cannot be assumed current.
Failure of any required predicate or of atomic acquisition/consumption yields
a deterministic non-executable result, immutable rejection evidence, and
zero governed side effects.

For a single-execution claim, competing acquisition attempts have one
authoritative result: at most one actor may successfully acquire/consume it;
every losing attempt is non-executable and performs zero governed side
effects. This is a single-consumption guarantee, not a distributed
exactly-once guarantee for the business effect. Where fencing is required, an
executor with stale authority MUST be unable to commit the side effect using
an older claim/reference; the Operation Owner validates the current
fencing/precondition at its side-effect boundary, and stale execution fails
closed.

Material authorization or operation changes after issuance and before the
side effect—including expiry or revocation, cancellation, material policy or
RoleBinding change, delegation expiry/revocation, target/resource or plan
version change, tenant invalidation/suspension, unavailable required
authoritative state, claim expiry, or consumption by another executor—make
the claim non-executable as applicable. Such authority must be reevaluated
under existing RACI rules; an invalid claim cannot be revived or used, and
rejection/invalidation is retained as immutable evidence. A consumed claim
never becomes current again.

Cancellation and consumption are ordered authoritatively. Cancellation that
precedes successful consumption makes the claim non-executable, so subsequent
acquisition fails and produces no side effect. If cancellation races
consumption, exactly one ordering is recorded; cancellation cannot succeed
before consumption while leaving the cancelled claim able to authorize a new
side effect. Cancellation after successful consumption does not retroactively
undo execution or claim that the side effect was prevented. Business
compensation remains the Operation Owner's responsibility.

Before successful acquisition/consumption, failure guarantees zero governed
side effects. If failure follows consumption and the Operation Owner cannot
establish whether the business effect occurred, it reports an unknown outcome
and requires recovery/reconciliation; fresh execution authority MUST NOT be
issued blindly. If the side effect succeeded but outcome reporting failed,
retrying the report must not repeat the side effect. Equivalent acquisition
or outcome retries are idempotent and do not create another valid execution
authority; materially different payload reuse or conflicting outcome reports
fail deterministically.

### Delegation — bounded transfer of delegatable RACI authority

Records grantor and recipient Foundation principal references, scope, permitted
operations/resources/environments, effective period, expiry, reason, policy
and binding context, status, and immutable grant/revocation attribution. A
delegation cannot exceed the grantor's own current authority, extend beyond its
scope or validity, waive mandatory controls, or confer IAM/RBAC permissions.
Subdelegation is not implicit; it is valid only if an applicable policy
explicitly permits it and the resulting authority remains within the original
bounds. Plans relying on a delegation retain its reference/version. Expiry,
revocation, or material scope change before execution invalidates that
authorization and requires reevaluation.

### BreakGlassAuthorization and RetrospectiveReviewObligation

Break-glass authority references an active emergency policy and eligible,
authenticated operator; identifies the in-scope request/operation, target and
tenant, justification, bounded validity period, required controls/notices,
granting decision, and evidence. It is denied without valid identity, explicit
policy and authority, scope, justification, or current bounded validity. It
does not disable governance or provide permanent or unrestricted authority.

When emergency policy requires review, a separate obligation records its
reviewer/eligibility requirements, due/effective period if configured,
completion status, outcome, attribution, and evidence. The obligation remains
open and visible until an eligible review is completed; emergency execution
does not silently satisfy it.

### Notification — stakeholder obligation and delivery result

Records the triggering decision or execution outcome, policy version,
resolved Informed-role recipients, intended message category, creation time,
delivery status, attempt times/results, and redacted failure details. Status
distinguishes pending, in progress, delivered, and failed/retryable (and any
terminally suppressed outcome explicitly allowed by policy). Failed delivery
remains observable and retryable; it neither becomes success nor erases or
reverses a decision. A notification blocks execution only if the applicable
policy explicitly makes successful delivery a precondition.

### AuthorizationEvidence — immutable governance history

RACI evidence links the request, plan revisions, registration/policy/binding/
risk versions, identity and tenant references, target and operation, role
resolution, responses, delegation/emergency use, decisions, expirations,
staleness/revocations, claim issuance and validity, acquisition/consumption
attempts and outcomes, successful consumer and losing concurrent attempts
where evidentially required, cancellation, side-effect-boundary authorization,
execution/verification outcomes, and correlation/trace context. It records
actor and time for each governance action and identifies unavailable or
inapplicable inputs. Prior decision and claim evidence is immutable and is
never overwritten. Evidence contains no secret values and is tenant-isolated
except for explicitly authorized platform scope. RACI owns the governance
facts and invokes Foundation's canonical immutable audit/evidence capability
for platform audit retention and immutability; references to Foundation audit
records do not duplicate or redefine that owner.

### GovernanceCapabilityReadiness — lifecycle and availability

Represents whether required RACI authority is safe to use, with the compatible
Foundation/RACI contract and policy versions, initialization and migration
validation, authoritative-state availability, recovery/evidence validation,
and explicit blockers/reasons and observation time. Readiness is distinct from
an individual request's authorization. If RACI cannot establish current valid
state, each dependent governed operation is unavailable/non-executable; no
Gateway, channel, cache, or projection can act as fallback authority.

Startup, activation, upgrade, rollback, backup, restore, and recovery preserve
RACI policy, authorization state, tenant controls, and immutable evidence.
Compatibility or migration failure safe-stops or rolls back before dependent
operations are exposed. Governed operations resume only after compatibility,
authoritative-state, and evidence validation succeed. RACI participates in
Platform Core's product/release/readiness lifecycle but is not independently
removed or disabled while dependent governed operations remain available.

### IntegrationEvent, OutboxEntry, InboxRecord, and optional DerivedProjection

An RACI Domain Event is an immutable internal occurrence. Only a useful
completed occurrence explicitly intended for another bounded context is mapped
to a versioned Integration Event through the Platform Event Bus. The event
preserves stable event identity, type/schema version, RACI source identity,
tenant where applicable, request/resource reference, timestamp, and
correlation/trace context; it contains minimal facts and no secrets.

- **OutboxEntry** is RACI-owned publication intent/outcome associated with one
  Integration Event, including status, attempt/retry information, publication
  time, and redacted error reference. When a RACI state change publishes an
  event, the change and pending Outbox obligation are committed atomically
  within RACI's local consistency boundary. Delivery is at least once, not
  exactly once; publisher retries and observable dead-letter/replay handling
  must not discard the obligation.
- **InboxRecord** is owned by the consuming bounded context, not RACI merely
  because RACI originated an event. It identifies consumer/subscription,
  tenant where applicable, event, processing outcome/time, and effect
  reference. Successful local effect and Inbox deduplication outcome are
  committed atomically by that consumer so duplicates do not repeat business
  effects. External side effects are not promised exactly once.
- **DerivedProjection** is optional RACI-owned state populated only from a
  governed Integration Event when eventual information is sufficient. It
  remains non-authoritative for source facts and preserves source context,
  contract/event version, tenant, source resource/aggregate, event and
  checkpoint/version, and correlation/trace references. Its owner defines
  freshness, stale/unavailable behavior, replay, reconciliation, rebuild, and
  incompatible-version handling. If current authoritative state is needed,
  RACI uses the source's canonical synchronous capability and never authorizes
  from stale or unavailable projection data.

## Relationships

- A `GovernedOperationRegistration` selects applicable `ResponsibilityPolicy`
  versions; a request must refer to an active registration and the effective
  policy version(s) for its scope and operation.
- A policy version uses scoped `RoleBinding` versions to resolve the RACI roles
  to Foundation Role/principal references, and uses `RiskClassification`
  versions to determine operation risk and policy-selected controls.
- One `AuthorizationRequest` has an ordered history of `AuthorizationPlan`
  revisions. Each plan has zero or more requirement-specific Approval and
  Consultation responses, one or more decision/evidence references, and may
  rely on bounded Delegation or BreakGlassAuthorization.
- A decision applies only to its referenced plan; it may create Notification
  obligations and, where configured, a RetrospectiveReviewObligation.
  Execution and verification outcomes are linked to the request and decision.
- RACI governance evidence references Foundation Tenant, User/Role/session,
  IAM/RBAC result, audit, event, correlation, and trace identities; it does not
  own those Foundation entities.
- A RACI-owned OutboxEntry refers to an Integration Event resulting from a
  RACI-owned state change. A consumer owns its InboxRecord and any projection
  derived from that event.
- `GovernanceCapabilityReadiness` gates all registrations dependent on the
  RACI capability; a request-level decision never makes an unavailable RACI
  capability ready.

## Invariants and validation rules

1. **Deny by default.** Missing/invalid identity, active session, tenant,
   Foundation IAM/RBAC eligibility, operation registration, policy,
   responsibility binding, decision rule, required approval/consultation,
   current authorization, RACI capability, or required authoritative source
   makes the operation non-executable. There is no implicit fallback.
2. **Authority split.** Foundation owns authenticated identity, tenant
   membership/context, platform-versus-tenant authority, foundational roles
   and permissions, session validity, and canonical immutable audit/event
   identity. RACI owns governance policies, bindings, risk resolution,
   requests/plans/decisions/responses, delegation, break-glass, governance
   notifications/evidence, and governance lifecycle state. Neither RACI
   assignment nor a Gateway/channel decision grants or replaces the other's
   authority.
3. **Single ownership and isolation.** Only RACI may authoritatively mutate
   RACI state; RACI does not directly access another context's private
   persistence. Tenant-scoped facts and references must agree on tenant.
   Missing, mismatched, suspended, or invalid tenant context is denied.
   Platform access is separately modeled and authorized, and still enforces
   the target tenant context when acting on tenant-scoped resources.
4. **Policy determinism.** Policy, binding, risk, scope-precedence,
   overlapping-role, approval-threshold, acceptable-consultation-outcome,
   separation-of-duties, expiry, and notification behavior is explicit and
   versioned. Mandatory higher-scope controls cannot be weakened below.
   Ambiguous precedence or missing/invalid decision thresholds fail closed.
   Same complete inputs, versions, and effective time yield the same plan.
5. **Current principal eligibility.** A RACI binding nominates responsibility
   participants but is not a permission. Every response and execution rechecks
   the actor's current Foundation identity/session, tenant, IAM/RBAC
   eligibility, and applicable binding/policy state.
6. **Consultation deadline.** Every required consultation has a finite
   policy-defined deadline fixed in the plan. Before the deadline an unanswered
   requirement remains pending and blocks execution. At or after the deadline
   it is explicitly expired, the request fails closed as expired, and silence
   is never consent. Late input is evidence only and cannot satisfy or revive
   that plan; reevaluation requires a new plan and deadline if policy allows.
7. **Approval and response uniqueness.** A response is attributable to one
   actor, requirement, request, and plan. Replays do not count twice. An
   eligible rejection prevents execution under that request. Policy-defined
   thresholds and separation rules must be met.
8. **Exact operation binding.** A decision and its ExecutionClaim are valid
   only for the precise tenant/scope, operation and contract version, registered
   Operation Owner, target version, desired state, execution plan/version,
   policy/binding/delegation versions, approvals, consultations, execution
   identity, and validity period evaluated. An issued claim alone is not
   permission to execute; no claim can be successfully consumed more than
   once.
9. **Immediate pre-effect validation, staleness, and expiry.** Immediately
   before the first irreversible side effect, the Operation Owner invokes the
   authoritative RACI capability to revalidate current identity, tenant,
   IAM/RBAC, registration, policy and binding versions, risk, target/resource
   identity and version, desired state, plan/version, all responses,
   delegation, break-glass authority, claim validity and consumption state,
   and required fencing/precondition state. A material change, revocation, or
   expiry makes the claim stale/expired and non-executable; fresh evaluation
   creates a new plan. No intervening change may silently authorize a different
   operation. Failed validation or acquisition produces immutable evidence
   and zero governed side effects; required unavailable authority fails
   closed. RACI owns authorization and claim evidence, not the target business
   transaction. The Operation Owner reports the outcome and owns
   domain-specific recovery.
10. **Delegation bounds.** Delegation is explicit, in-scope, time-bounded,
    revocable, attributable, and cannot exceed grantor authority or waive
    mandatory controls. Revoked/expired delegation cannot support execution.
    No transitive or subdelegated authority is inferred.
11. **Emergency bounds.** Break-glass requires an active explicit policy,
    eligible authenticated operator, target scope, justification, and bounded
    current validity. Required notices and retrospective reviews remain
    separate obligations; an emergency path never bypasses audit or governance.
12. **Notifications are not decisions.** Recipient resolution and each
    delivery result are recorded. Failure stays visible and retryable, does
    not become success, and does not undo a decision. Only an explicit
    pre-execution policy condition can make delivery a gate.
13. **Immutable evidence.** Every accepted policy/binding/registration change,
    request evaluation, response, decision, delegation/emergency action,
    expiry, cancellation, stale transition, execution/verification outcome,
    notification result, and lifecycle/recovery gate is attributable and
    reconstructible through the canonical Foundation audit/evidence
    capability. Evidence is tenant-protected, redacted, and not overwritten.
14. **Reliable event boundaries.** Cross-context immediate authoritative
    answers use canonical synchronous capabilities. Asynchronous completed
    occurrences use versioned Integration Events through the Platform Event
    Bus. Outbox and state change are atomic in the RACI local boundary;
    delivery is at least once. Consumers own Inbox/idempotency state and
    prevent duplicate local effects. No global transaction or exactly-once
    claim is implied.
15. **Projection limits.** A projection has an explicit authoritative source
    and remains derived, tenant-aware, and rebuildable. Stale, unavailable, or
    incompatible projection data cannot authorize when current authority is
    required.
16. **Readiness and recovery.** No dependent operation is exposed or reported
    executable unless RACI is compatible and ready with validated current
    policies/state and immutable evidence. Startup, upgrade, migration, restore,
    and recovery failures safe-stop or roll back. Resumption requires recovery
    validation; a channel or projection cannot mask unavailable RACI.
17. **Technology neutrality.** The model does not select identifier,
    persistence, physical topology, encryption/key management, or idempotency
    storage technology. Applicable sensitive persisted data preserves the
    Foundation's classification, tenant-isolation, access, retention, and
    AES-256-at-rest requirements without prescribing the mechanism.

## Lifecycle transition summary

| Concept | Allowed transition summary |
|---|---|
| Governed operation registration | `draft → validating → active`; validation may reject; active may be suspended or withdrawn; material changes require validation before activation |
| Responsibility policy version | `draft → validated → scheduled/active → superseded or withdrawn`; published versions are immutable; a revision is a new version |
| Role binding | `draft → active → revoked` or `expired`; revisions create a new version; only active, currently eligible bindings resolve |
| Authorization request | `requested → policy_validated → raci_resolved → risk_classified → planned → pending` or `authorized`; pre-execution outcomes may be `rejected`, `expired`, `authorization_stale`, or `cancelled`; only valid authorization may proceed to `executing → verifying → completed` or `failed` |
| Plan/reevaluation | Each evaluation produces a distinct immutable plan revision; a stale plan is non-executable; reevaluation may produce a new pending/authorized plan but cannot revive a prior decision |
| Consultation | `pending → responded` before its deadline, or `pending → expired` at/after deadline; late response is retained as ineffective evidence; expiry fails the request closed |
| Approval | `pending → approved` or `rejected`; responses are attributable and not duplicated; rejection prevents execution |
| Authorization decision | `pending → authorized` only when every required control is satisfied; otherwise remains pending or resolves rejected/expired/stale/cancelled; authorized decisions become expired or revoked/stale when validity or material inputs fail |
| Delegation | `draft → active → revoked` or `expired`; it cannot be used outside its effective interval or bounds |
| Break-glass authorization | `requested → denied` or `authorized → expired/revoked`; authorization is bounded and linked to its emergency request |
| Retrospective review | `open → in_review → completed`; findings and attribution are retained; overdue/open status remains visible |
| Notification | `pending → attempting → delivered` or `failed/retryable → attempting`; only confirmed delivery is `delivered` |
| Execution claim | `current/issued → consumed`, `expired`, `stale`, or `cancelled`; only one successful consumption is possible; terminal claim states cannot become current again |
| Execution and verification | Successful claim consumption permits the Operation Owner to cross the side-effect boundary: `authorized → executing → verifying → completed/failed` or `unknown`; cancellation before consumption prevents execution; after consumption it is not reported as prevention |
| Governance readiness | `initializing/validating → ready`; incompatibility, unavailable authority, failed migration/recovery, or invalid evidence leads to `unavailable`; validated recovery is required before `ready` |
| Outbox | `pending → published`; transient failure remains retryable; persistent failure/dead-letter remains an outstanding obligation until authorized replay or resolution |
| Inbox processing | `unprocessed → processed` on successful local effect; failure remains retryable/observable; deduplication prevents repeated business effects |
| Derived projection | `initializing → current`; events may advance it; gaps, stale state, or incompatible versions mark it stale/unavailable until replay, reconciliation, or rebuild |

State transitions are serialized conceptually per request so concurrent approval,
cancellation, expiry, and execution yield one deterministic outcome. Invalid
transitions are denied and audited. Cancellation before execution prevents a
claim; if cancellation wins a race with claim consumption, acquisition fails
with zero side effects. Once consumption succeeds, cancellation cannot claim
to have prevented execution or reverse the Operation Owner's business
transaction. The concrete concurrency/fencing mechanism remains deferred to
the existing T100 decision gate.
Foundation AuditRecord and event identities are referenced, not duplicated in
this lifecycle model.
