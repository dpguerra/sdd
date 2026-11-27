# Feature Specification: RACI-Driven Authorization Governance

**Feature Branch**: `002-raci-authorization-governance`

**Created**: 2026-11-22

**Status**: Draft

**Input**: RACI responsibility, risk-based authorization, delegation, emergency access, and evidence for the Platform Core Control Plane.

## Platform Core Positioning

RACI Authorization Governance is a first-class Platform Core bounded context and, after deployment, a non-dissociable Platform Core capability. It is not an optional extension module. Governed operations depend on its authoritative authorization capability, and Platform Core startup, readiness, release, upgrade, and recovery MUST preserve that capability and its evidence. Strong lifecycle coupling to Platform Core is intentional.

Lifecycle coupling MUST NOT create circular source dependencies, shared authoritative business tables, uncontrolled shared persistence, direct cross-context database access, repository/ORM/migration/private-service imports, dependence on Infrastructure implementations, vendor-model leakage into Domain or Application, or bypasses of Application ports, canonical contracts, or governed Integration Events. RACI remains a bounded context with sole authority over its private governance state.

RACI capability availability is distinct from whether a specific operation requires human Responsible, Accountable, Consulted or Informed participation. The effective tenant policy resolves those requirements per registered operation; RACI remains available and authoritative when any or all human R/A/C/I steps are `NOT_REQUIRED`.

Foundation IAM/RBAC remains authoritative for authenticated identity, tenant membership and context, platform versus tenant authority, foundational role and permission eligibility, and session validity. RACI is authoritative for governance policy and authorization resolution. A RACI assignment, Gateway decision, or channel-specific check MUST NOT independently grant or replace foundational or RACI authorization.

### Operation-Level Governance Example (Illustrative)

The same module may register operations with different policy-resolved human requirements. For example, one tenant's effective policy might resolve `DNSaaS.dns.record.create` to Responsible initiation `REQUIRED` and Accountable approval `NOT_REQUIRED`, while resolving `DNSaaS.dns.record.update` to Responsible initiation `REQUIRED` and Accountable approval `REQUIRED`. This is illustrative only, not a universal DNS rule; another tenant, scope, risk classification or policy version may resolve different requirements. Registration declares an operation and its ownership; it does not itself require human approval or determine whether the request is authorized.

## Clarifications

### Session 2026-11-23

- Q: If a required consultation is unanswered, should the request remain pending indefinitely, become non-executable at a policy-defined deadline, or fail closed immediately? → A: Use a policy-defined deadline; while it has not been reached, keep the request pending and non-executable; at or after it, fail closed with an explicit expired outcome.

## User Scenarios & Testing *(mandatory)*

Each story is independently testable with the Platform Core Foundation and the stated policy and identity fixtures. Priorities indicate delivery importance, not a relaxation of security prerequisites.

### User Story 1 - Define Responsibility Policy (Priority: P1)

A governance administrator defines versioned responsibility rules for an operation and scope, so ownership and required controls are enforceable rather than just documented.

**Why this priority**: All governed decisions need explicit rules.

**Independent Test**: Publish a policy with role assignments and controls, retrieve its version, and evaluate inheritance with higher-scope fixtures.

**Acceptance Scenarios**:

1. **Given** an authorized administrator and valid scope, **When** they publish a policy specifying Responsible, Accountable, Consulted and Informed roles and their requirements, **Then** the policy becomes available as a versioned, auditable record. (FR-001, FR-005; SC-005)
2. **Given** an organization policy mandates a security consultation, **When** a project administrator tries to remove that requirement, **Then** the change is rejected and the mandatory consultation remains applicable. (FR-002–FR-003; SC-005)
3. **Given** a designated governed operation with no valid policy, **When** execution is requested, **Then** execution is denied and the failed evaluation is auditable. (FR-008, FR-019, FR-037; SC-001–SC-002)
4. **Given** an authorized administrator, **When** they revise a scoped role binding or risk rule, **Then** its new version is available for future evaluations and prior decision evidence remains unchanged. (FR-005, FR-011; SC-003, SC-005)

**Traceability**: FR-001–FR-006, FR-011, FR-032, FR-037; E01, E02; SC-005.

### User Story 2 - Request a Governed Operation (Priority: P1)

A user requests a defined operation on a tenant resource, knowing that identity, access and governance requirements will be checked before execution.

**Why this priority**: Requests establish the protected operation and its security context.

**Independent Test**: Submit eligible and ineligible Responsible initiations, a cross-tenant request and a newly registered operation without valid policy; verify denied cases have evidence, fail closed and produce zero governed side effects.

**Acceptance Scenarios**:

1. **Given** an authenticated principal with permission to request an operation, **When** they submit the target and desired change, **Then** a traceable request is recorded without executing the operation. (FR-007, FR-013; SC-001)
2. **Given** a principal without access to the target tenant, **When** they submit a request, **Then** access is denied and no target operation executes. (FR-008, FR-010; SC-004)
3. **Given** Responsible initiation is required for a registered operation, **When** an authenticated principal has a valid session and tenant context, Foundation IAM/RBAC permission and a current applicable Responsible RoleBinding, **Then** the principal may initiate the request and the initiation is attributable and auditable. (FR-059; SC-018)
4. **Given** Responsible initiation is required, **When** the principal lacks the current Responsible RoleBinding or any other required identity, session, tenant or IAM/RBAC prerequisite, **Then** initiation is denied, evidence is retained and zero governed side effects occur; a RACI assignment alone does not grant IAM/RBAC and IAM/RBAC permission alone does not satisfy the RACI binding. (FR-059; SC-018)
5. **Given** a newly registered operation has no applicable valid policy, **When** it is evaluated, **Then** it fails closed without an implicit authorization fallback or privileged inheritance. (FR-057–FR-058; SC-017)

**Traceability**: FR-007–FR-010, FR-019, FR-031–FR-032, FR-037, FR-057–FR-059; E09, E15, E36–E37; SC-001–SC-004, SC-017–SC-018.

### User Story 3 - Determine Authorization Requirements (Priority: P1)

The Control Plane resolves applicable policy, responsibilities and risk to present a deterministic authorization plan.

**Why this priority**: A decision cannot be governed without knowing which controls apply.

**Independent Test**: Evaluate identical request, time, policy, binding and resource inputs twice, then compare the plans; also evaluate two operations from one module with different effective R/A/C/I requirements.

**Acceptance Scenarios**:

1. **Given** a permitted request and complete applicable inputs, **When** requirements are evaluated, **Then** the plan identifies risk, RACI roles and principals, applicable versions, approvals, consultations, notifications and execution constraints. (FR-013, FR-015; SC-001)
2. **Given** identical complete inputs and versions, **When** the request is evaluated again, **Then** its authorization requirements are identical. (FR-014; SC-005)
3. **Given** no active binding for a required Accountable role, **When** requirements are resolved, **Then** execution remains blocked with an explicit unresolved-responsibility reason. (FR-011–FR-012, FR-019; SC-001–SC-002)
4. **Given** two registered operations in the same module and a tenant policy that resolves different Accountable requirements, **When** each is planned, **Then** each AuthorizationPlan records its own effective R/A/C/I requirements, policy and RoleBinding versions, applicable satisfaction rules, participants, response counts and states; no global RACI toggle determines either result. (FR-058, FR-069; SC-017)
5. **Given** a registered operation whose effective policy sets Accountable approval to `NOT_REQUIRED`, **When** its remaining applicable controls pass, **Then** it may proceed without a human approval while all applicable platform authorization and execution controls remain required. (FR-058, FR-070–FR-071; SC-017, SC-025)
6. **Given** another operation from the same module whose effective policy sets Accountable approval to `REQUIRED`, **When** its approval satisfaction rule is unsatisfied, **Then** it remains non-executable. (FR-058, FR-061, FR-069; SC-017, SC-019)

**Traceability**: FR-003–FR-006, FR-011–FR-015, FR-019, FR-037, FR-057–FR-058, FR-061, FR-069–FR-071; E01–E04, E30–E31, E35–E36; SC-001, SC-005, SC-017, SC-019, SC-025.

### User Story 4 - Approve or Reject a Request (Priority: P1)

An eligible Accountable principal approves or rejects the operation under its plan; the requester can see its resulting status.

**Why this priority**: Decisions must be attributable and enforce configured approval requirements.

**Independent Test**: Exercise explicit eligible approval and rejection, ineligible and view-only actions, and concurrent Accountable responses; verify the policy threshold and terminal outcomes.

**Acceptance Scenarios**:

1. **Given** an eligible authenticated Accountable principal follows an approval notification link, **When** current identity, session, tenant, IAM/RBAC, RoleBinding, policy and request state are revalidated and the principal explicitly selects `APPROVE`, **Then** the attributed approval is recorded; opening or viewing the page alone performs no action. (FR-060, FR-067; SC-019, SC-023)
2. **Given** a pending request, **When** an eligible Accountable principal explicitly selects `REJECT` and the effective approval rule is thereby failed, **Then** the request becomes terminally rejected, execution is prohibited, immutable rejection evidence is retained and a requester/requesting-group notification obligation is created. (FR-061, FR-068; SC-019)
3. **Given** a previously recorded approval, **When** the same submission is repeated, **Then** it is not counted twice and the existing outcome is returned. (FR-018; SC-003)
4. **Given** multiple eligible Accountable principals, **When** a request is planned, **Then** the effective policy's `ANY`, `ALL` or `QUORUM`/`REQUIRED_COUNT` rule is explicit and the plan records eligible participants, responses, remaining requirement and satisfaction or terminal rejection state; a rejected request is not silently reused for another attempt. (FR-061, FR-069; SC-019)
5. **Given** an eligible Accountable principal views the decision context without explicitly submitting `APPROVE` or `REJECT`, **When** the page is opened or refreshed, **Then** no approval, rejection or authorization state change occurs. (FR-060, FR-067; SC-023)

**Traceability**: FR-016–FR-020, FR-029, FR-032, FR-060–FR-061, FR-067–FR-069; E02, E03, E10–E11, E22, E24–E25, E27–E32, E38; SC-002–SC-003, SC-019, SC-023.

### User Story 5 - Record Required Consultation (Priority: P1)

A consulted party records an outcome so configured consultation requirements are satisfied before authorization.

**Why this priority**: Mandatory consultation must not be bypassed by an approval.

**Independent Test**: Submit eligible acknowledgments under different satisfaction rules, attempt execution before and at the policy deadline, and submit a late acknowledgment after expiry.

**Acceptance Scenarios**:

1. **Given** a plan requiring Consulted acknowledgment, **When** an eligible authenticated Consulted principal receives the consultation notification, follows its secure action link and explicitly selects `ACKNOWLEDGE`, **Then** the attributed acknowledgment is recorded and evaluated under the policy's resolved satisfaction rule; acknowledgment is not authorization. (FR-062, FR-067, FR-069; SC-020, SC-023)
2. **Given** a required consulted party is unavailable or has not responded, **When** authorization is evaluated, **Then** the request remains pending and non-executable while `now <` its policy-defined deadline; at `now >=` the deadline, it expires and fails closed. Silence is not acknowledgment. (FR-017, FR-062; SC-002, SC-021)
3. **Given** an AuthorizationRequest has expired, **When** a late Consulted acknowledgment is submitted, **Then** the result is `late_evidence_only`, authorization remains `expired`, `executable = false`, immutable historical evidence is retained, and no plan, decision or reevaluation is implicitly created. (FR-063; SC-021)
4. **Given** a principal has only the Consulted role, **When** they interact with the consultation page or submit a response, **Then** the available RACI action is `ACKNOWLEDGE` only; they cannot `APPROVE` or `REJECT`, and viewing the page does not acknowledge. (FR-062, FR-067; SC-020, SC-023)
5. **Given** multiple eligible Consulted participants, **When** the plan is resolved, **Then** its `ANY`, `ALL` or `QUORUM`/`REQUIRED_COUNT` rule, participants, acknowledgments, remaining count, deadline and satisfied/unsatisfied state are explicit. (FR-062, FR-069; SC-020–SC-021)

**Traceability**: FR-016–FR-019, FR-032, FR-062–FR-063, FR-067, FR-069; E04, E23–E29, E33, E38; SC-002–SC-003, SC-020–SC-021, SC-023.

### User Story 6 - Revalidate Before Execution (Priority: P1)

An approved operation is checked against its current authorization inputs immediately before it executes.

**Why this priority**: An approval for an old state must not authorize a changed operation.

**Independent Test**: Authorize a request, change one material input, and attempt execution; repeat with unchanged inputs.

**Acceptance Scenarios**:

1. **Given** an authorized operation, **When** its policy, binding, delegation, tenant, risk, target state, desired state or execution plan materially changes, **Then** execution is blocked, the request becomes authorization-stale, and reevaluation is required. (FR-022–FR-023; SC-002, SC-006)
2. **Given** a current authorization whose controls remain satisfied, **When** execution is claimed, **Then** revalidation and the decision to begin execution protect against intervening changes and execution begins at most once. (FR-022–FR-024; SC-002)
3. **Given** authorization has expired or been revoked, **When** execution is attempted, **Then** execution is denied with an explicit reason. (FR-019, FR-022–FR-023; SC-002, SC-006)

**Traceability**: FR-019–FR-024, FR-029, FR-032; E05–E09, E11–E12; SC-002, SC-006.

### User Story 7 - Delegate Low-Risk Authority (Priority: P2)

A service owner grants bounded authority to an eligible delegate, reducing repeated approval for operations allowed by policy.

**Why this priority**: Controlled delegation enables practical governance without weakening authority boundaries.

**Independent Test**: Grant a bounded delegation and evaluate an in-scope request, then test an out-of-scope, expired and revoked delegation.

**Acceptance Scenarios**:

1. **Given** a policy permitting delegation and an authorized delegator, **When** a bounded delegation is created, **Then** an eligible in-scope operation can be authorized without manual approval only if policy permits. (FR-013, FR-015, FR-021; SC-006)
2. **Given** authority beyond the delegator's permitted scope, **When** that authority is delegated, **Then** the delegation is rejected. (FR-021; SC-006)
3. **Given** a pending request relying on a delegation, **When** the delegation expires or is revoked before execution, **Then** execution is blocked and reevaluation is required. (FR-021–FR-023; SC-006)

**Traceability**: FR-006, FR-013, FR-021–FR-023, FR-032; E05; SC-006.

### User Story 8 - Inform Stakeholders (Priority: P2)

Informed stakeholders receive the decision and operation outcome required by policy, including any delivery failure.

**Why this priority**: Governance requires visibility after decisions and execution.

**Independent Test**: Evaluate required and non-required Informed notification with successful, failed and unavailable delivery; verify retry visibility, non-blocking behavior and that message/link views do not perform RACI actions.

**Acceptance Scenarios**:

1. **Given** an effective policy requires Informed notification, **When** the applicable RACI event occurs, **Then** RACI creates a notification obligation for logical recipients and the Platform Core Notification Capability owns delivery and its observable outcome; an Informed recipient need not acknowledge for execution to proceed. (FR-064–FR-066, FR-068; SC-022, SC-024)
2. **Given** an Informed notification fails to deliver or its recipient does not respond, **When** otherwise-required authorization controls are satisfied, **Then** delivery remains visible and retryable but does not independently block execution, reject authorization or alter RACI state. (FR-064, FR-066, FR-068; SC-022, SC-024)
3. **Given** an email is sent, delivered, opened, or its secure action link is opened, **When** no eligible authenticated Accountable or Consulted principal explicitly submits the role-appropriate action, **Then** no approval, rejection, acknowledgment or authorization state change occurs. (FR-066–FR-067; SC-023)
4. **Given** the Platform Core Notification Capability or an email provider is unavailable while another authorized product interaction is available, **When** an Accountable or Consulted response is required, **Then** the response may use that authorized interaction; the applicable policy deadline continues and delivery failure is not approval, rejection or acknowledgment. (FR-068; SC-024)

**Traceability**: FR-025–FR-026, FR-032, FR-064–FR-068; E13, E34, E39–E40; SC-003, SC-008, SC-022–SC-024.

### User Story 9 - Reconstruct a Decision (Priority: P1)

An authorized auditor reconstructs why an operation was or was not authorized and who acted.

**Why this priority**: A decision without evidence is not accountable.

**Independent Test**: Retrieve a completed request's evidence and reconstruct every policy input, decision, action and execution outcome from the recorded history.

**Acceptance Scenarios**:

1. **Given** a governed operation, **When** an authorized auditor inspects its evidence, **Then** they can reconstruct the request, versions, resolved roles and principals, risk, responses, decision and outcome. (FR-030–FR-032; SC-003)
2. **Given** evidence belonging to a different tenant, **When** an auditor without explicitly modeled platform authority requests it, **Then** access is denied. (FR-010, FR-030; SC-004)

**Traceability**: FR-010, FR-030–FR-032, FR-037; E09; SC-003–SC-004.

### User Story 10 - Use Governed Emergency Authorization (Priority: P2)

An emergency operator acts under explicit, bounded emergency policy while preserving accountability.

**Why this priority**: Exceptional urgent operations need a controlled path, not an unrestricted bypass.

**Independent Test**: Submit emergency requests with and without required authority and justification, and inspect expiry, notification and review evidence.

**Acceptance Scenarios**:

1. **Given** an authenticated operator eligible under an active emergency policy, **When** they provide justification for an in-scope request, **Then** time-bounded authorization is recorded and required stakeholders are notified. (FR-027–FR-028; SC-007)
2. **Given** missing justification, expired emergency authority or no applicable emergency policy, **When** emergency access is requested, **Then** it is denied and no operation executes. (FR-027, FR-032; SC-002, SC-007)
3. **Given** policy requires retrospective review, **When** emergency authorization is used, **Then** a review obligation is recorded and remains visible until completed. (FR-028, FR-032; SC-007)

**Traceability**: FR-027–FR-028, FR-031–FR-032; E13–E14; SC-007.

### User Story 11 - AI Agent Explains Requirements (Priority: P2)

An AI agent obtains and explains a Control Plane plan without independently determining authority.

**Why this priority**: Agents need useful explanations without becoming an authorization authority.

**Independent Test**: Compare an agent's retrieved plan with the canonical decision and attempt an unauthorized direct execution.

**Acceptance Scenarios**:

1. **Given** an agent authorized to inspect a plan, **When** it requests requirements, **Then** it receives the Control Plane's resolved requirements and can explain them without changing the decision. (FR-033–FR-036; SC-009)
2. **Given** an agent or MCP request lacking required authorization, **When** it attempts execution or a provider bypass, **Then** the operation is denied and the attempt is auditable. (FR-034–FR-036; SC-002, SC-009)

**Traceability**: FR-033–FR-036, FR-031–FR-032; E15; SC-009.

### User Story 12 - Operate RACI as a Non-Dissociable Platform Core Capability (Priority: P1)

The Platform Operator and service owners operate RACI as a first-class Platform Core bounded context. Platform Core may strongly couple RACI to product and release lifecycle, startup/readiness, upgrade/recovery, identity/tenant context, IAM/RBAC, audit, policy, correlation, tracing and pre-exposure governance, while each context retains independent source-code and authoritative-data ownership.

**Why this priority**: Governed operations cannot safely execute without the RACI authority and evidence on which they depend.

**Independent Test**: Exercise an available, unavailable and incompatible RACI capability; verify governed operation denial/readiness, version-safe recovery, isolated persistence, canonical cross-context access and equivalent controls for every exposed channel.

**Acceptance Scenarios**:

1. **Given** Platform Core and RACI are compatible and ready, **When** a governed operation is requested, **Then** the authoritative RACI Application capability evaluates it using the current identity, tenant, IAM/RBAC and policy context before execution. (FR-038–FR-041, FR-045; SC-010, SC-016)
2. **Given** an operation requires RACI authorization, **When** RACI is unavailable or cannot establish required current state, **Then** the operation is not executable and Platform Core readiness reports the required capability as unavailable. (FR-039, FR-051; SC-010)
3. **Given** Foundation and RACI versions are incompatible or a required migration fails, **When** startup, upgrade or activation is attempted, **Then** Platform Core safe-stops or rolls back without exposing governed operations. (FR-040, FR-054; SC-015)
4. **Given** RACI and another Platform Core bounded context share physical PostgreSQL infrastructure, **When** either accesses private state, **Then** scoped identities, independent migration authority, tenant enforcement and auditable access prevent unauthorized cross-context reads and writes. (FR-042–FR-043, FR-056; SC-012)
5. **Given** RACI is restored after failure, **When** recovery validation completes, **Then** policy versions, authorization state, tenant controls and immutable evidence are consistent before governed operations resume. (FR-040, FR-053–FR-054; SC-003, SC-015)
6. **Given** Platform Core invokes RACI in-process, **When** authorization is evaluated, **Then** it may call the Application port without loopback HTTP while preserving authentication, tenant, IAM/RBAC, policy, validation, audit, idempotency, concurrency, error, correlation and trace semantics. (FR-041, FR-045, FR-052–FR-053; SC-010, SC-016)
7. **Given** a Gateway-authenticated request, MCP composition or other channel invocation lacks an authoritative RACI decision or attempts private-persistence access, **When** it requests a governed operation, **Then** the request is denied, audited and unable to bypass canonical capabilities or channel gates. (FR-042, FR-046–FR-047, FR-056; SC-012, SC-016)

**Traceability**: FR-038–FR-056; E16–E21; SC-010–SC-016.

### Edge Cases

- **E01 Missing Accountable binding**: Keep the request blocked with an unresolved-responsibility reason; no implicit fallback. (FR-011, FR-019; US3)
- **E02 Multiple principals for one role**: Record the eligible set and apply the configured approval threshold; without an explicit valid threshold, fail closed. (FR-012, FR-016; US3–US4)
- **E03 Responsible and Accountable are the same principal**: Permit only when the effective policy permits it; an explicit separation-of-duties rule takes precedence. (FR-012, FR-016; US4)
- **E04 Required Consulted party unavailable**: Keep consultation unsatisfied and the request pending and non-executable before its policy-defined deadline; at or after the deadline, mark it explicitly expired and fail closed. Do not convert silence into consent or silently revive an expired authorization with a late response. (FR-017, FR-019–FR-020; US5)
- **E05 Delegation expires or is revoked while pending**: Mark the dependent authorization stale or expired as applicable and block execution. (FR-021–FR-023; US6–US7)
- **E06 Policy changes after approval**: A material change makes the prior authorization stale and requires reevaluation. (FR-022–FR-023; US6)
- **E07 Role binding changes after approval**: Revalidate eligibility; a material change makes the authorization stale. (FR-022–FR-023; US6)
- **E08 Resource version, desired state, risk or execution plan changes**: Block execution as stale and reevaluate the changed operation. (FR-022–FR-023; US6)
- **E09 Tenant context changes**: Reject cross-tenant reuse and require a new evaluation under the target tenant's context. (FR-010, FR-022–FR-023; US2, US6, US9)
- **E10 Duplicate approval**: Return the prior result without counting another approval or creating another effective decision. (FR-018; US4)
- **E11 Concurrent approval and cancellation**: Establish one consistent order; cancellation before execution prevents execution, and a late approval cannot revive the request. Once execution begins, cancellation MUST NOT claim it was prevented. (FR-020, FR-024, FR-029; US4, US6)
- **E12 Authorization expires before execution**: Deny execution and record expiry; a new evaluation is needed. (FR-019, FR-022–FR-023; US6)
- **E13 Notification delivery fails**: Preserve an auditable failed-delivery status and retry; do not claim delivery succeeded or undo an already recorded operation. (FR-025–FR-026; US8, US10)
- **E14 Emergency request lacks justification**: Deny it and record the attempted emergency action. (FR-027, FR-032; US10)
- **E15 AI/MCP bypass attempt**: Deny any ungoverned execution and record the attempt; agent explanations have no decision authority. (FR-033–FR-036; US2, US11)
- **E16 Required RACI capability unavailable**: Keep governed operations non-executable and report the required capability as unavailable in Platform Core readiness; do not fall back to a channel or Gateway decision. (FR-039, FR-046–FR-047, FR-051; US12)
- **E17 Foundation/RACI version incompatibility**: Prevent startup or activation of governed operations until compatible versions and required policy state are validated. (FR-040, FR-054; US12)
- **E18 Migration, upgrade or restore failure**: Safe-stop or roll back; do not resume governed operations until authorization state, policy versions and immutable evidence pass recovery validation. (FR-040, FR-053–FR-054; US12)
- **E19 Duplicate or out-of-order Integration Event**: Preserve tenant/event identity, apply consumer-owned idempotency and declared ordering behavior, and make retry/replay/dead-letter outcomes observable without duplicate business effects. (FR-048–FR-050; US12)
- **E20 Missing tenant, stale projection or unavailable authoritative source**: Fail closed when tenant context or current authoritative state is required; never use stale derived state as authority. (FR-043–FR-044, FR-050–FR-051; US12)
- **E21 Gateway, MCP or cross-context persistence bypass**: Deny a Gateway-authenticated but RACI-unauthorized action, an MCP/channel attempt to determine authority, or direct access to private RACI state; retain an auditable outcome. (FR-042, FR-046–FR-047, FR-053, FR-056; US12)
- **E22 Approval link opened by another principal**: The link confers no authority; authenticate the actor and evaluate current Accountable eligibility. Deny an ineligible actor without changing the request. (FR-060, FR-067; US4)
- **E23 Consultation link opened by another principal**: The link confers no authority; authenticate the actor and evaluate current Consulted eligibility. Deny an ineligible actor without creating an acknowledgment. (FR-062, FR-067; US5)
- **E24 RoleBinding changes after notification**: Re-evaluate the acting principal's current role eligibility; a stale recipient or notification cannot preserve a revoked binding. (FR-060, FR-062, FR-067; US4–US5)
- **E25 Expired or replayed action link**: Treat the URL only as navigation/correlation context; reject stale or expired action context and require current request, policy and role checks before accepting an explicit action. (FR-067; US4–US5)
- **E26 Tenant mismatch on an action link**: Require a valid current tenant/platform context matching the governed request; deny mismatches without exposing cross-tenant information or changing state. (FR-010, FR-067; US4–US5)
- **E27 Policy changes after notification**: Evaluate the current applicable policy and request state when a response is submitted; stale plans cannot satisfy changed requirements without governed reevaluation. (FR-022–FR-023, FR-060–FR-062; US4–US5)
- **E28 Accountable rejects while Consulted acknowledgment is pending**: Make rejection terminal when it fails the approval rule; pending consultation cannot delay or reverse that terminal outcome. (FR-061; US4–US5)
- **E29 Consulted acknowledgment after terminal rejection**: Retain the response only as evidence; it cannot revive the rejected request or make it executable. (FR-061–FR-063; US4–US5)
- **E30 Concurrent Accountable decisions**: Serialize or otherwise resolve competing responses under the current policy rule so each response is attributed once and no rejected or unsatisfied request becomes executable. (FR-061, FR-069; US3–US4)
- **E31 Concurrent quorum satisfaction**: Apply the configured Accountable satisfaction rule once under concurrency; duplicate/racing responses cannot over-count the required threshold or create competing effective decisions. (FR-061, FR-069; US3–US4)
- **E32 Duplicate Accountable submission**: Apply existing idempotency semantics; an equivalent retry replays the prior result without another effective response, while conflicting key reuse fails deterministically. (FR-018, FR-029, FR-052; US4)
- **E33 Duplicate Consulted acknowledgment**: Apply existing idempotency semantics without counting the participant more than once or changing an already terminal request. (FR-018, FR-029, FR-063; US5)
- **E34 Informed delivery failure**: Keep delivery failure visible and retryable; it is not an acknowledgment, rejection or independent execution blocker. (FR-064, FR-066, FR-068; US8)
- **E35 Policy changes a role from NOT_REQUIRED to REQUIRED while a request is active**: Treat the prior plan as stale and apply the current policy before execution; do not silently retain the earlier exemption. (FR-022–FR-023, FR-058, FR-069–FR-070; US3, US6)
- **E36 Newly registered operation has no applicable valid policy**: Fail closed and do not infer a privileged default or human-approval requirement from registration alone. (FR-057–FR-058; US2–US3)
- **E37 Responsible binding is revoked after request creation**: Revalidate current Responsible eligibility at the governed initiation/execution boundary; block any action whose required authority is no longer valid. (FR-022, FR-059; US2, US6)
- **E38 Action page opened without explicit submission**: Viewing, refreshing or leaving the page creates no approval, rejection, acknowledgment or authorization evidence of consent. (FR-060, FR-062, FR-067; US4–US5)
- **E39 Platform Core Notification Capability unavailable**: Preserve RACI's notification obligation and authorization state; do not fabricate delivery or let transport availability grant or deny authorization. Apply the relevant policy deadline to still-pending A/C requirements. (FR-065–FR-068; US8)
- **E40 Email provider unavailable with an alternate authorized interaction**: Keep delivery outcome observable and retryable; an eligible A/C actor may use the separately authorized interaction, and normal authorization policy/deadlines continue. (FR-066–FR-068; US4–US5, US8)

## Requirements *(mandatory)*

### Functional Requirements

#### Responsibility and Policy

- **FR-001**: The Control Plane MUST maintain responsibility policies as versioned, auditable functional data, including scope, applicable operations, RACI assignments, requirements, classification and effective period. (US1, US3)
- **FR-002**: Policies MUST support organization → tenant → project → environment → service/module → resource type → operation scope, inheritance, and controlled overrides. A narrower scope MUST NOT weaken a mandatory higher-scope requirement. (US1)
- **FR-003**: Policy requirements MUST be classified as mandatory, overridable or delegatable; effective policy MUST identify the source and version of each applied requirement and reject unauthorized overrides. Equally applicable conflicting rules MUST be resolved by explicit policy precedence or fail closed. (US1, US3)
- **FR-004**: RACI MUST distinguish Responsible (perform/co-ordinate), Accountable (own/authorize), Consulted (provide required input) and Informed (receive notice). Assignments SHOULD reference organizational or platform roles rather than hardcoded individuals. (US1, US3)
- **FR-005**: An authorized administrator MUST be able to create, revise, activate and inspect responsibility policies and their history; existing decisions MUST retain the policy versions used. (US1, US9)
- **FR-006**: The platform MUST support configurable, versioned LOW, MEDIUM, HIGH and CRITICAL risk classifications and corresponding authorization controls, without assigning universal approval rules to a risk label. (US1, US3, US7)

#### Identity, Request and Tenant Boundaries

- **FR-007**: A request MUST identify the requesting principal, tenant, target resource and version, operation, desired state, execution plan and request identity before governance evaluation; non-applicable fields MUST be explicitly identified. (US2, US3)
- **FR-008**: The Control Plane MUST resolve identity, authenticate the requester and evaluate existing IAM/RBAC and applicable policy before RACI and risk resolution. Denied or unresolved checks MUST block execution. (US2, US3)
- **FR-009**: RACI governance MUST complement, not replace, foundation IAM/RBAC; assignment to a RACI role alone MUST NOT grant permission. (US2, US3)
- **FR-010**: Policies, bindings, delegations, requests, responses, decisions and evidence MUST be tenant-isolated where applicable. Cross-tenant access MUST fail closed unless explicit platform-level authority is modeled and verified; it MUST still resolve and enforce the target tenant context and MUST NOT expose unrelated tenant data. (US2, US9)

#### Resolution, Planning and Decision

- **FR-011**: Authorized administrators MUST be able to manage and inspect scoped, versioned role bindings. The Control Plane MUST use them to resolve RACI roles to eligible active principals; a missing required role or principal MUST block authorization with an explicit reason. (US1, US3)
- **FR-012**: The effective policy MUST specify eligible principals, approval thresholds for approval-bearing roles and any separation-of-duties constraints; missing or invalid decision rules MUST fail closed. Multiple bindings and overlapping roles MUST be handled according to those rules. (US3, US4)
- **FR-013**: Before execution, the Control Plane MUST produce a durable authorization plan identifying request and tenant, target and operation, risk, resolved RACI roles and principals, policy and binding versions, required approvals, consultations, notifications, applicable delegations, execution constraints and status. (US3, US7)
- **FR-014**: Given identical complete inputs, including effective time, resource state, relevant policy versions and role bindings, evaluation MUST yield identical authorization requirements. Plans MUST record enough inputs and versions to reproduce the result. (US3, US9)
- **FR-015**: Policy MUST determine whether an in-scope operation can be automatically authorized, requires approvals or consultations, or has other constraints; risk labels alone MUST NOT hardcode a global approval workflow. (US3, US7)
- **FR-016**: Only principals eligible under current IAM/RBAC, bindings and effective policy MAY approve or reject; an eligible rejection MUST prevent execution under the request. Required approvals MUST meet the configured threshold. (US4)
- **FR-017**: Required consultation MUST be recorded by eligible consulted principals and evaluated according to policy. Each required consultation MUST have a policy-defined deadline; while unanswered before that deadline, the request MUST remain pending and non-executable. At or after the deadline, the consultation MUST have an explicit expired outcome and authorization MUST fail closed. Silence MUST NOT count as consent, and a late response MUST NOT silently revive expired authorization. (US5)
- **FR-018**: Repeated submission of the same approval, rejection or consultation MUST NOT create duplicate effective responses or count more than once. (US4, US5)
- **FR-019**: An authorization decision MUST be more than a boolean: it MUST record status, reasons, actor, time, expiry and the plan and evidence it relied on. No operation may execute unless all applicable requirements are satisfied and the authorization remains valid. (US2–US6, US9)

#### Lifecycle, Delegation and Execution

- **FR-020**: The authorization lifecycle MUST define and audit allowed transitions: requested → policy validated → RACI resolved → risk classified → planned → pending or authorized → executing → verifying → completed or failed. Before execution, a request MAY become rejected, expired, authorization-stale or cancelled when the corresponding event occurs; these states are non-executable. Invalid transitions MUST fail closed; stale requests require reevaluation into a new plan before authorization. (US3–US6)
- **FR-021**: Authorized delegators MUST be able to grant and revoke delegations identifying grantor, recipient, permitted resource scopes, operations, environment, effective time, expiry, reason and evidence. A delegation MUST NOT exceed the delegator's permitted delegatable authority or override mandatory controls. (US7)
- **FR-022**: Immediately before execution, the Control Plane MUST revalidate the request, current identity and tenant, IAM/RBAC, policy and RACI versions, bindings, delegation status, risk, resource version, desired state, execution plan, approvals and consultations. Expired or revoked authority MUST fail closed. (US6–US7)
- **FR-023**: Material changes to authorization inputs MUST set an explicit authorization-stale state, block the prior authorization, and require policy-defined reevaluation; tenant changes require evaluation under the target tenant context. The decision to begin execution MUST prevent a change between revalidation and execution from silently authorizing a different operation. (US6)
- **FR-024**: Execution MUST be claimed at most once per authorized request; concurrent approval, cancellation and execution MUST have a consistent outcome. Cancellation before execution prevents it; cancellation after execution begins MUST NOT be reported as preventing execution. Execution and verification outcomes MUST be recorded. (US6)

#### Notification, Emergency and Evidence

- **FR-025**: Policy MUST determine which Informed roles receive decision and execution outcome notifications. The Control Plane MUST record recipient resolution and delivery status without treating delivery failure as success. (US8)
- **FR-026**: Failed required notifications MUST remain visible and retryable; a failure MUST NOT erase or falsify an already recorded decision or execution outcome. (US8)
- **FR-027**: Break-glass MUST require authentication, explicit applicable emergency policy and authority, in-scope operation, justification and a bounded validity period; missing or expired requirements MUST deny execution. It MUST NOT grant permanent unrestricted authority or disable governance. (US10)
- **FR-028**: Emergency use MUST identify the operator, notify policy-required stakeholders, and create a mandatory retrospective review obligation when configured; review completion MUST be recorded. (US10)
- **FR-029**: Lifecycle changes, duplicate submissions and conflicting concurrent actions MUST have deterministic, auditable outcomes and MUST NOT authorize an invalid transition or duplicate execution. (US4, US6)
- **FR-030**: Authorized auditors MUST be able to retrieve evidence sufficient to reconstruct each decision: request and operation identities, principal, tenant, target and version, desired state and execution plan, RACI roles and principals, risk, relevant policy and binding versions, delegation, approvals, consultations, decision, timestamps, expiry, correlation identifier and, where execution occurred, its execution/verification outcome. Evidence MUST explicitly indicate unavailable or inapplicable inputs. (US9)
- **FR-031**: Governance actions MUST use the foundation's immutable audit capability, tenant controls, event contracts and correlation/trace propagation throughout the lifecycle. (US2, US9–US11)
- **FR-032**: Evidence MUST record requests, policy evaluation, RACI and risk resolution, delegation grants/use/revocation, consultations, approvals, rejections, expiration, staleness, emergency use, execution authorization and outcomes, notifications and applicable version identifiers. (US1–US10)

#### Channel and Agent Governance

- **FR-033**: Governance capabilities MUST be available through canonical, versioned, authenticated, authorized, tenant-aware, documented and observable API contracts before release through other channels, consistent with Constitution v2.3.0. (US11)
- **FR-034**: Agent-relevant capabilities SHOULD be exposed through MCP. MCP exposure, when provided, MUST follow the canonical contract and MAY compose operations, but MUST NOT decide authority, bypass IAM, policy, RACI or audit, or directly authorize provider operations outside the Control Plane. (US11)
- **FR-035**: CLI, GUI, SDK and automation exposure, when provided, MUST preserve the same authorization, tenancy, validation, audit and state semantics; no channel MAY provide an ungoverned privileged path. (US2, US11)
- **FR-036**: An AI agent MAY inspect or explain plans, prepare requests, initiate authorized workflows and monitor status or evidence; it MUST NOT infer authority or substitute generated judgment for the deterministic Control Plane decision. (US11)
- **FR-037**: Authorized governance administrators MUST be able to designate operation types as governed. A designated operation MUST NOT execute when its applicable policy is missing or invalid, and designation changes MUST be auditable. (US1–US3, US9)
- **FR-038**: RACI Authorization Governance MUST be a first-class, non-dissociable Platform Core bounded context after deployment, not an optional extension module. It MUST participate in Platform Core product, release, startup, readiness, upgrade and recovery lifecycles; governed operations MUST depend on its authoritative capability. Strong lifecycle coupling MUST NOT authorize circular source dependencies, shared authoritative state or implementation-layer coupling. (US12; SC-010, SC-015)
- **FR-039**: Platform Core MUST report a governed operation as non-executable whenever its required RACI capability is unavailable or cannot establish a valid authorization result. Readiness MUST reflect unavailable required RACI capabilities, and no channel or Gateway result may serve as fallback authority. (US12; SC-010)
- **FR-040**: Startup, upgrade, migration, rollback, backup, restore and recovery MUST preserve compatible Foundation/RACI policy and schema state and immutable evidence. RACI MUST NOT be independently disabled, removed or upgraded incompatibly while dependent governed operations remain available; failed or partial transitions MUST safe-stop or roll back before exposing those operations. (US12; SC-015)
- **FR-041**: Foundation IAM/RBAC MUST remain authoritative for identity, tenant membership/context, platform-versus-tenant authority, foundational role/permission eligibility and session validity. RACI MUST remain authoritative for ResponsibilityPolicy, RACI RoleBinding resolution, RiskClassification, AuthorizationRequest/Plan/Decision, Approval, Consultation, Delegation, BreakGlassAuthorization, retrospective-review obligations, governance Notification, AuthorizationEvidence and governance lifecycle state. A RACI assignment MUST NOT grant IAM/RBAC permission, and a Gateway or channel decision MUST NOT replace RACI. (US12; SC-010, SC-016)
- **FR-042**: RACI MUST own its authoritative private governance state, and only its bounded context MAY mutate that state authoritatively. Other bounded contexts MUST NOT directly read or write RACI tables, schemas, views, repositories, ORM entities, migrations, credentials or private services; RACI MUST NOT directly access another bounded context's corresponding private implementation. (US12; SC-012)
- **FR-043**: RACI MUST own its persistence ports/adapters, schema evolution, migrations, private invariants, transaction boundaries, Outbox state, consumed-event Inbox/idempotency state and governance lifecycle/retention. Shared physical PostgreSQL MAY be used only when logical ownership, scoped identities, independent migration authority, tenant enforcement, unauthorized-access prevention, attributable access and future extraction readiness are verifiable. This specification MUST NOT prescribe physical database topology. (US12; SC-012)
- **FR-044**: Cross-context interaction MUST use a canonical synchronous capability when an immediate authoritative result is inherently required; otherwise completed occurrences MUST propagate asynchronously through versioned Integration Events on the Platform Event Bus. Direct cross-context persistence, private services, repositories, ORM entities, migrations or provider implementations MUST NOT substitute for these paths. (US12; SC-011–SC-012)
- **FR-045**: Every externally or cross-context consumable RACI capability MUST follow Contract-First Delivery: capability/resource model, canonical machine-readable contract, Application port/use case, inbound adapter, contract tests, architecture tests, security/tenant/governance tests, pre-exposure gate, then channel exposure. Platform Core MAY invoke the Application port in-process without loopback HTTP only when authentication, tenant, IAM/RBAC, policy, validation, audit, idempotency, concurrency, error, correlation and trace semantics are preserved. No channel may be the sole implementation of authorization. (US12; SC-016)
- **FR-046**: Externally exposed RACI APIs MUST be published through the governed Platform API Gateway. The Gateway MAY perform edge authentication and technical traffic controls, but MUST NOT make the authoritative RACI decision or become the sole authorization boundary; the Application capability MUST revalidate applicable identity, tenant, policy and permission context. Gateway product APIs, SDKs, CRDs and configuration models MUST remain Infrastructure concerns. (US12; SC-016)
- **FR-047**: MCP, when provided for agent-relevant RACI capabilities, MUST consume the authoritative Application capability and MAY compose operations, but MUST NOT determine authority or bypass IAM/RBAC, RACI policy, tenant isolation, audit or exposure gates. CLI, GUI, SDK, automation and other provided channels MUST preserve canonical behavior and MUST NOT implement independent authorization or privileged bypass paths; absent channels are not required. (US11–US12; SC-016)
- **FR-048**: When RACI publishes a completed governance occurrence for another bounded context, it MUST use a versioned Integration Event through the Platform Event Bus. Applicable events MUST preserve event identity/type/schema version, source bounded context, tenant, resource/request identity, timestamp, correlation and trace context. Domain Events MUST remain internal unless explicitly mapped, and internal state changes alone MUST NOT require Integration Event publication. RACI Domain/Application MUST NOT depend directly on broker SDKs. (US12; SC-011, SC-013)
- **FR-049**: When an authoritative RACI transaction must publish an Integration Event, its state change and pending RACI-owned Outbox record MUST commit atomically; delivery MUST be at least once and MUST NOT claim exactly-once delivery. RACI consumers MUST own their Inbox/idempotency state, preserve tenant/event identity, prevent duplicate business effects, and expose retry, replay and dead-letter outcomes. (US12; SC-013)
- **FR-050**: Any RACI-owned derived projection MUST remain non-authoritative for its source fact, identify its authoritative source, preserve applicable tenant, contract/event version, resource, event, checkpoint, correlation and trace context, and define stale, incompatible-version, replay/rebuild and unavailable-source behavior. When current authoritative state is required, RACI MUST use a canonical synchronous capability and MUST NOT authorize from stale projection data. (US12; SC-010–SC-011)
- **FR-051**: RACI authorization MUST fail closed when required identity, session status, tenant context, IAM/RBAC result, policy, RoleBinding, approval, consultation, delegation, authorization validity, current source state or RACI capability is missing, invalid, stale or unavailable. No implicit fallback authorization is permitted. (US12; SC-010)
- **FR-052**: Applicable state-changing RACI contracts MUST define operation identity, idempotency, duplicate and safe/unsafe retry behavior, optimistic preconditions where applicable, stale/conflict outcomes, deterministic errors, correlation and audit. Naturally idempotent operations MUST NOT be forced to require an idempotency key. This specification MUST NOT select an idempotency storage technology. (US12; SC-016)
- **FR-053**: RACI MUST use the Foundation's canonical immutable audit/evidence capability, not create an unrelated platform-wide audit system. Governance evidence MUST support reconstruction of identity, tenant, request/resource/operation, desired state, source/resource and policy/binding versions, RACI/risk resolution, approvals, consultations, delegations, emergency use, execution authorization/outcome, staleness/expiry/revocation, notification result, correlation, trace and timestamps, while preserving tenant and explicit platform-authority controls. (US12; SC-003)
- **FR-054**: RACI lifecycle policy MUST define backup, restore, retention, archive, export, privacy/classification preservation, upgrade, partial-failure rollback/safe-stop and recovery validation. Recovery MUST verify policy versions, authorization state and immutable evidence before governed operations resume. Deployment-specific RPO/RTO MUST be documented and tested by each deployment; this specification MUST NOT impose universal numeric targets. (US12; SC-015)
- **FR-055**: RACI runtime identities MUST have least-privilege access only to RACI-owned persistence; migration/admin identities MUST be separately governed and unavailable to ordinary runtime paths. Applicable sensitive persisted RACI data and copies MUST preserve AES-256 at-rest protection, classification, tenant isolation, retention and access controls. This specification MUST NOT select a concrete encryption or key-management implementation. (US12; SC-014)
- **FR-056**: Certification and architecture validation MUST reject RACI Domain dependencies on Infrastructure/vendors, prohibited direct persistence or private-service access across bounded contexts, undeclared synchronous/asynchronous paths, wrong Outbox/Inbox ownership, projections without authoritative-source declarations, private models in public contracts, Gateway authorization bypasses and independent MCP/channel authority. They MUST accept conforming Application capabilities, canonical synchronous contracts, governed Integration Events, derived projections and logically isolated shared physical persistence. All externally exposed or agent-accessible RACI capabilities MUST pass applicable contract, architecture, security, tenant, governance and channel gates before activation. (US12; SC-012, SC-016)
- **FR-057**: Every RACI-governable module operation MUST be declared through the canonical GovernedOperationRegistration mechanism with stable operation identity, contract/version, owning module and Operation Owner, applicable scope characteristics and governance-relevant characteristics. Registration changes MUST be attributable; registration declares the operation but MUST NOT decide whether its RACI requirements are satisfied or itself grant authorization. (US1–US3; SC-017)
- **FR-058**: Effective tenant policy MUST independently resolve Responsible initiation, Accountable approval, Consulted acknowledgment and Informed notification as `REQUIRED` or `NOT_REQUIRED` when permitted, per tenant, registered operation, applicable scope, policy/version, risk classification and other authoritative policy inputs. RACI MUST NOT use a global enable/disable flag as the authoritative model. Registration MUST NOT silently grant privilege or automatically require human approval; when an operation requires RACI policy and no applicable valid policy can be resolved, evaluation MUST fail closed without an implicit authorization fallback. (US1–US3; SC-017)
- **FR-059**: When Responsible initiation is `REQUIRED`, initiation MUST require an authenticated principal, valid session, valid tenant/platform context, applicable Foundation IAM/RBAC permission, current applicable Responsible RoleBinding, registered operation and current applicable policy. Failure of any prerequisite MUST deny initiation, retain evidence and produce zero governed side effects. Responsible status MUST NOT grant Foundation IAM/RBAC permission, and IAM/RBAC permission alone MUST NOT satisfy a required Responsible RoleBinding. (US2; SC-018)
- **FR-060**: When Accountable approval is `REQUIRED`, only an eligible authenticated and tenant-authorized Accountable principal evaluated against current RoleBinding, policy and request state MAY explicitly `APPROVE` or `REJECT`. The actor and action MUST be attributable. Viewing or opening an approval interaction MUST NOT constitute either action. An eligible Accountable decision view MUST show applicable requester/requesting group, tenant, governed operation, target/resource, requested change, risk classification, policy/version and relevant change/execution-plan summary. (US4; SC-019, SC-023)
- **FR-061**: Effective policy MUST explicitly resolve Accountable satisfaction for multiple eligible principals using `ANY`, `ALL` or `QUORUM`/`REQUIRED_COUNT`; AuthorizationPlan MUST record the resolved rule, count, participants, responses, remaining requirement and satisfaction state. A valid rejection that makes the applicable approval rule fail MUST terminally reject the AuthorizationRequest, prohibit execution, retain immutable rejection evidence and create a requester/requesting-group notification obligation according to policy. Remaining approval, consultation or notification activity MUST NOT revive or alter the terminal rejection; another attempt requires a new AuthorizationRequest unless another explicitly governed lifecycle applies. (US3–US4; SC-019)
- **FR-062**: Consulted is not an Accountable approval authority. A principal acting solely through Consulted MUST have only the `ACKNOWLEDGE` action and MUST NOT `APPROVE` or `REJECT`; acknowledgment records receipt and review according to policy, is not authorization, and gives no veto solely through the Consulted role. An eligible Consulted action view MUST provide the governed change and context needed for policy-required review. Effective policy MAY require acknowledgment before execution and MUST explicitly resolve participant satisfaction using `ANY`, `ALL` or `QUORUM`/`REQUIRED_COUNT`; the plan MUST identify eligible participants, responses, remaining requirement, policy-defined deadline and satisfied/unsatisfied state. Preserve the existing consultation deadline rule: before the deadline, a required unsatisfied consultation remains pending and non-executable; at or after the deadline, it expires and fails closed. Silence is not acknowledgment. (US3, US5; SC-020–SC-021)
- **FR-063**: A Consulted acknowledgment received after its AuthorizationRequest has expired MUST return `late_evidence_only`, keep authorization `expired` and `executable = false`, retain immutable late evidence without overwriting original expiration evidence, and MUST NOT satisfy the expired requirement, create authorization, revive authorization, implicitly create a request, plan or decision, or trigger reevaluation. Equivalent retries MUST replay without duplicate evidence; different-payload reuse of an idempotency key MUST fail with the existing deterministic conflict. Authentication, tenant, IAM/RBAC and consulted-principal eligibility checks continue to apply. (US5; SC-021)
- **FR-064**: When Informed notification is `REQUIRED`, RACI MUST create applicable logical-recipient notification obligations and make delivery outcome observable and retryable. Informed is notification-only: an Informed recipient does not approve, reject, authorize, need to acknowledge for execution or receive veto authority solely through the Informed role; Informed nonresponse or delivery failure MUST NOT independently block an otherwise authorized transition unless another explicit policy requirement independently does so. The product MAY provide separately authorized status/detail viewing to an Informed recipient, but viewing MUST NOT become approval, acknowledgment or evidence of consent. (US8; SC-022, SC-024)
- **FR-065**: RACI MUST own notification business intent and obligations, including applicable reason/type, AuthorizationRequest identity, tenant, logical recipient/principal/group resolved through governed principal/group/RoleBinding semantics where possible, R/A/C/I purpose, action context, required timing relative to the RACI lifecycle event, correlation, trace, information classification and relationship to RACI workflow state. When the Platform Core Notification Capability is approved and available, it owns provider-neutral channel delivery and delivery status; email MAY be one delivery channel. This specification depends conceptually on that future Foundation capability, which requires downstream reconciliation when its canonical contract is approved, and MUST NOT invent its concrete contract, API, Application port, entity or provider adapter. Provider-specific transport, models and credentials remain outside RACI Domain/Application authority and behind Platform Core/Infrastructure boundaries; RACI MUST NOT depend directly on SMTP, Microsoft Graph, Exchange-specific APIs, Amazon SES, SendGrid, provider SDKs, provider-specific message models or provider credentials. (US4–US5, US8; SC-024)
- **FR-066**: Notification delivery results MUST NOT independently change RACI authorization state. Email sent, email delivered, email opened and secure-link opened MUST NOT constitute Accountable approval; email sent, email delivered and secure-link opened MUST NOT constitute Consulted acknowledgment; an email address MUST NOT establish authenticated principal identity. Notification delivery failure MUST NOT constitute Accountable rejection, Consulted rejection or Consulted acknowledgment. No notification transport event may independently grant or deny RACI authorization. Delivery failure remains visible and independently retryable. (US4–US5, US8; SC-022–SC-024)
- **FR-067**: An Accountable or Consulted notification MAY contain a secure action link through the Platform Core Notification Capability, but its URL MUST be navigation/correlation context only and possession MUST confer no authority. Following a link MUST NOT authenticate, establish tenant context, grant IAM/RBAC or RoleBinding, approve, reject, acknowledge or make a request executable. An email address MUST NOT be the canonical source of authorization eligibility. Before showing or accepting an action, the product MUST revalidate authenticated identity, valid session, current tenant/platform context, Foundation IAM/RBAC, current applicable RoleBinding and policy, current request state, role eligibility and stale/expiry conditions. Viewing a page MUST NOT submit an action. Action context MUST identify the approved route and intended workflow without permanent authorization credentials or unnecessary sensitive data in the URL; token technology, signing, provider and expiry-token storage remain unspecified. (US4–US5, US8; SC-023)
- **FR-068**: An Accountable rejection MUST create the policy-applicable notification obligation for the requesting principal and/or requesting group. Failure or unavailability of notification delivery MUST remain auditable and retryable without reviving rejection, changing it to pending, permitting execution or becoming rejection/acknowledgment itself. Accountable or Consulted email unavailability MUST NOT make email the sole authorization channel; another authorized product interaction MAY be used, while the applicable policy and deadline continue to govern. (US4–US5, US8; SC-019, SC-022, SC-024)
- **FR-069**: AuthorizationPlan MUST record resolved operation-level requirements for each of R, A, C and I as `REQUIRED` or `NOT_REQUIRED`. Where applicable it MUST include Responsible eligibility; Accountable satisfaction rule, required count, eligible participants, approvals/rejections and satisfied/terminal state; Consulted satisfaction rule, required count, eligible participants, acknowledgments, remaining requirement, policy-defined deadline and satisfied/expiry state; and Informed logical recipients, notification obligations and non-blocking semantics. The plan MUST also retain tenant/scope, governed operation, policy identity/version, RoleBinding versions, risk classification, target/resource and execution/change context without prescribing physical persistence. (US3–US5, US8; SC-017, SC-019–SC-022)
- **FR-070**: A role requirement resolved as `NOT_REQUIRED` MUST NOT disable applicable authentication, session validity, tenant isolation, Foundation IAM/RBAC, GovernedOperationRegistration, effective policy evaluation, input validation, idempotency, concurrency/preconditions, audit/evidence, correlation, trace, pre-exposure controls or ExecutionClaim semantics. This applies independently when any of R, A, C or I is `NOT_REQUIRED`. (US2–US6, US8; SC-025)
- **FR-071**: After every applicable R/A/C/I requirement is satisfied or legitimately `NOT_REQUIRED`, AuthorizationDecision MUST pass through an ExecutionClaim, which is not perpetual execution permission. At the first irreversible side-effect boundary, the Operation Owner MUST validate current authority, atomically acquire/consume execution authority and validate applicable target-side fencing/preconditions before execution. At most one competing executor may succeed; a losing executor performs zero governed side effects. Stale, expired, cancelled, revoked or consumed claims fail closed, and equivalent acquisition replay MUST NOT create fresh authority. Cancellation and consumption MUST have one authoritative ordering. Failed validation/acquisition MUST cause zero governed side effects. Outcome reporting MUST be bound to the consumed claim; retries MUST NOT repeat the business effect, and an indeterminate outcome requires reconciliation rather than blind reexecution. R/A/C/I satisfaction MUST NOT bypass this boundary. The concrete concurrency/fencing mechanism remains deferred. (US6; SC-002, SC-025)

### Key Entities

- **Tenant, User and Role**: Existing foundation identities and permission groupings; this feature reuses rather than redefines them.
- **ResponsibilityPolicy**: Scoped, effective and versioned RACI, risk and control requirements, including inheritance and override classification.
- **RoleBinding**: Scoped relationship resolving an existing role to eligible principals and its validity; it does not independently grant IAM permission.
- **Delegation**: Bounded, time-limited, revocable transfer of permitted authority, including grantor, recipient, scope, reason and evidence.
- **RiskClassification**: Versioned classification and policy-selected controls for an operation.
- **AuthorizationRequest**: Principal, tenant, target, operation, desired state and execution context requiring a decision.
- **AuthorizationPlan**: Deterministic snapshot of applicable versions, operation-level R/A/C/I requirements, resolved participants and satisfaction rules, responses, risk, notification obligations and execution constraints for a request.
- **AuthorizationDecision**: Attributable, time-bounded outcome and reasons referencing the plan and evidence.
- **Approval and Consultation**: Attributed Accountable `APPROVE`/`REJECT` decisions and Consulted `ACKNOWLEDGE` responses, with distinct eligibility and policy satisfaction rules.
- **Notification Obligation and Delivery Outcome**: RACI-owned business intent for a logical recipient and workflow purpose, distinct from provider-neutral delivery status owned by the future Platform Core Notification Capability.
- **BreakGlassAuthorization**: Emergency-policy-bound, justified and time-limited authorization with notification and review obligations.
- **AuthorizationEvidence**: Immutable, tenant-scoped history sufficient to reconstruct decisions, execution and verification.
- **GovernedOperationRegistration**: Platform Core declaration of stable operation identity, contract/version, module/Operation Owner, scope and governance-relevant characteristics; it does not determine policy satisfaction or independently require human approval.
- **Governance Integration Event**: A versioned, tenant-aware event explicitly mapped from a RACI Domain Event when another bounded context needs the completed occurrence.
- **RACI Outbox and Inbox**: RACI-owned publication and consumed-event/idempotency state, respectively, kept within the RACI persistence boundary.
- **DerivedProjection**: RACI-owned, tenant-isolated, non-authoritative state derived from a governed source contract or Integration Event, with source/version/checkpoint and recovery metadata.
- **RACI Lifecycle and Readiness State**: Compatibility, initialization, availability, migration and recovery status used to prevent governed operations from being reported executable when required RACI authority is unavailable.

## Success Criteria *(mandatory)*

### Measurable Outcomes

The following are acceptance targets for a defined test set covering every supported governed operation type and applicable channel; they are not claims about an implemented system.

- **SC-001**: 100% of tested governed operation requests receive identity, IAM/RBAC, policy, RACI and risk evaluation before execution. (US2–US3; FR-007–FR-015)
- **SC-002**: Zero tested executions occur with missing, rejected, expired, revoked or stale authorization, unsatisfied consultation, or invalid lifecycle transition. (US4–US6; FR-016–FR-024)
- **SC-003**: For 100% of tested decisions, an authorized auditor can reconstruct the available inputs, approvals, consultations, delegation, decision and any execution outcome from immutable evidence, with unavailable or inapplicable inputs identified. (US8–US9; FR-025–FR-026, FR-030–FR-032)
- **SC-004**: 100% of tested unauthorized cross-tenant requests and evidence reads are denied without exposing another tenant's data. (US2, US9; FR-010)
- **SC-005**: 100% of repeated evaluations with identical complete inputs produce identical requirements; all tested mandatory higher-scope controls remain effective under attempted lower-scope overrides. (US1, US3; FR-001–FR-006, FR-011–FR-014)
- **SC-006**: 100% of tested delegations outside grantor authority, scope or validity are rejected or blocked; permitted automatic decisions remain within configured controls. (US6–US7; FR-021–FR-023)
- **SC-007**: 100% of tested emergency authorizations require valid authority, justification and a bounded period, with required notices and configured review obligations recorded. (US10; FR-027–FR-028)
- **SC-008**: 100% of tested required notification failures remain visible and retryable, and are not reported as delivered. (US8; FR-025–FR-026)
- **SC-009**: For 100% of tested equivalent operations across each exposed channel, including MCP, CLI and GUI when present, decisions and governance protections agree; zero tested unauthorized channel or agent bypass attempts execute. (US11; FR-033–FR-036)
- **SC-010**: Zero tested governed operations execute when required RACI authorization is unavailable, invalid, stale or unable to establish required current state; all such cases are reflected as unavailable/non-executable in the applicable readiness result. (US12; FR-039, FR-050–FR-051)
- **SC-011**: 100% of tested governed cross-context interactions use canonical synchronous capabilities when an immediate authoritative result is required and versioned Integration Events through the Platform Event Bus for asynchronous completed occurrences. (US12; FR-044, FR-048)
- **SC-012**: Zero tested unauthorized cross-context reads or writes of RACI private persistence succeed, and 100% of tested shared-physical-infrastructure cases enforce distinct ownership, scoped identities, tenant isolation and independent migration authority. (US12; FR-042–FR-043, FR-056)
- **SC-013**: 100% of tested RACI event consumers produce no duplicate business effects under repeated delivery, and all tested publication paths preserve atomic Outbox acceptance and observable retry/replay/dead-letter outcomes. (US12; FR-048–FR-049)
- **SC-014**: 100% of tested applicable RACI sensitive-data representations and persisted copies preserve required AES-256 protection, classification, tenant isolation, retention and access controls. (US12; FR-055)
- **SC-015**: 100% of tested incompatible startup/upgrade, migration, rollback, restore and recovery transitions fail safely or recover consistently before governed operations resume; no universal RPO/RTO value is required. (US12; FR-040, FR-054)
- **SC-016**: 100% of tested externally exposed or agent-accessible RACI capabilities pass applicable canonical contract, architecture, security, tenant, authorization, governance and cross-channel gates before activation; zero Gateway, MCP, CLI, GUI, SDK or automation bypasses execute. (US11–US12; FR-045–FR-047, FR-056)
- **SC-017**: 100% of tested pairs of operations in the same module resolve independently under tenant policy, including one operation with Accountable approval `NOT_REQUIRED` and another with it `REQUIRED`; zero unregistered or policy-unresolved operations receive implicit privileged authorization or an approval requirement inferred solely from registration. (US2–US3; FR-057–FR-058, FR-069)
- **SC-018**: Zero tested initiations succeed when a required Responsible RoleBinding or any other required identity, session, tenant or Foundation IAM/RBAC prerequisite is invalid or absent; zero RACI assignments grant IAM/RBAC permission and zero IAM/RBAC-only permissions satisfy a required Responsible binding. (US2; FR-059)
- **SC-019**: Zero tested operations execute before the effective Accountable satisfaction rule is met; 100% of applicable Accountable rejections are terminal, prohibit execution, retain immutable evidence and create an auditable requester/requesting-group notification obligation. (US3–US4; FR-060–FR-061, FR-068–FR-069)
- **SC-020**: Zero tested Consulted-only principals approve or reject solely through the Consulted role; 100% of required Consulted responses use explicit acknowledgment and are evaluated by the resolved satisfaction rule without conferring authorization or veto authority. (US3, US5; FR-062, FR-069)
- **SC-021**: In 100% of tested cases where required Consulted acknowledgment remains unsatisfied, the request stays pending and non-executable while `now <` its policy-defined deadline and expires fail-closed at `now >=` the deadline; zero such requests execute. 100% of late acknowledgments remain `late_evidence_only`, preserve `expired` and `executable = false`, and do not revive authorization. (US5; FR-017, FR-062–FR-063)
- **SC-022**: Zero tested Informed-only recipients block execution solely by failing to acknowledge; 100% of tested required delivery failures are visible and retryable and do not independently change RACI authorization state. (US8; FR-064, FR-066, FR-068)
- **SC-023**: Zero tested email/link deliveries, openings, page views or link possession cause approval, rejection or acknowledgment without an explicit authenticated, eligible action; 100% of accepted actions revalidate current identity, session, tenant, IAM/RBAC, RoleBinding, policy and request state. (US4–US5, US8; FR-060, FR-062, FR-066–FR-067)
- **SC-024**: 100% of tested RACI notification obligations retain their applicable request, tenant, logical-recipient, role-purpose, action-context, timing, classification, correlation/trace and workflow relationship; delivery outcomes remain separately observable, and zero delivery outcomes alone change authoritative RACI authorization state. (US8; FR-064–FR-068)
- **SC-025**: Zero tested operations bypass applicable authentication, session, tenant, Foundation IAM/RBAC, registration, policy, validation, idempotency, concurrency/precondition, audit/evidence, correlation/trace, pre-exposure or ExecutionClaim controls because any R/A/C/I requirement is `NOT_REQUIRED`; zero failed claim validations/acquisitions cause governed side effects. (US2–US6, US8; FR-070–FR-071)

## Assumptions

- Platform Core Foundation is governed by Constitution v2.3.0 and the finalized Foundation specification. It supplies tenant and identity context, users, roles, IAM/RBAC, session validity, canonical immutable audit/evidence, observability, module contracts, Integration Events and shared platform lifecycle capabilities; RACI consumes these through governed capabilities rather than reimplementing them.
- A governed operation is one explicitly registered as subject to this feature's policies. No matching valid policy, binding, required decision rule or emergency policy fails closed.
- Effective tenant policy independently resolves whether R, A, C and I are `REQUIRED` or `NOT_REQUIRED` for each registered operation and applicable scope, policy/version, risk and other authoritative inputs. A policy explicitly defines applicable Accountable and Consulted `ANY`, `ALL` or `QUORUM`/`REQUIRED_COUNT` satisfaction rules, role overlap and separation-of-duties requirements; no universal quorum or mandatory human approval is inferred from risk labels or operation registration.
- Scope inheritance applies only to actual ancestor relationships. Platform-level authority is explicitly modeled and authorized; tenant-scoped operations retain their target tenant context.
- RACI owns notification obligations and business meaning; the future provider-neutral Platform Core Notification Capability owns delivery and delivery status. Its concrete contract is not yet authoritative and is intentionally left for Foundation and downstream reconciliation. Notification failure remains observable and retryable; notification alone is not approval, acknowledgment, rejection or authorization. Informed nonresponse and delivery failure are non-blocking unless a separate explicit policy requirement says otherwise.
- Email may be a channel of the future Platform Core Notification Capability, but RACI does not depend on a particular transport, provider, provider model or credential. Secure links are navigation/correlation context, not credentials or authorization.
- RACI remains a bounded context with independent source and authoritative-data ownership while participating in the inseparable Platform Core product, release, startup/readiness, upgrade and recovery lifecycle. Strong lifecycle coupling does not grant source or persistence coupling.
- Shared physical PostgreSQL infrastructure is permitted when logical ownership, scoped credentials or equivalent identities, independent migration authority, tenant enforcement, access prevention, auditability and extraction readiness remain enforceable; the physical topology is a deployment decision.
- Cross-context access uses a canonical synchronous capability only when an immediate authoritative result is inherently required; otherwise it uses a RACI-owned projection populated by governed versioned Integration Events. Only events representing useful completed occurrences are published.
- Supported channel parity is tested only for channels actually exposed. No nonexistent channel, particular endpoint path, workflow engine, physical database topology, Gateway product, broker vendor beyond constitutional guidance, idempotency store, encryption/key-management technology, universal RPO/RTO or capacity target is selected here. General BPM products, HR management, IAM replacement, AI-based authorization decisions, implementation tasks and constitution amendments are out of scope.
