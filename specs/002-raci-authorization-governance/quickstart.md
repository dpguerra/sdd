# RACI Authorization Governance — Future Validation Guide

> **Not a runnable quickstart for the current repository.** RACI has no running
> implementation here: the examples below are future integration-test scenarios
> derived from the OpenAPI contract, not claims that these commands, routes, or
> services currently exist or work. Run them only against a future compatible
> test deployment after the contract and implementation gates have passed.

## Prerequisites

- A deployed, compatible Platform Core Foundation and RACI implementation, with
  the RACI API published through the governed Platform API Gateway.
- Test-only Foundation identities, tenant memberships, active sessions, IAM/RBAC
  permissions, and existing Foundation role references for a requester,
  accountable approver, consulted reviewer, operation owner, auditor, delegator,
  delegate, and emergency operator as needed.
- A tenant-scoped test fixture with a governed operation, target resource,
  effective policy, role bindings, and any required risk rules. RACI consumes
  Foundation identity, tenant, platform-authority, and IAM/RBAC results; a RACI
  assignment is not an IAM/RBAC permission grant.
- A test clock or equivalent fixture to exercise consultation deadlines,
  authorization expiry, and emergency validity without waiting in real time.
- A non-secret test bearer token supplied by the deployment's test harness.
  Never paste credentials, secret desired-state values, or production data into
  examples or evidence. The sample host and IDs below are placeholders.

The canonical contract uses `/v1` and verified Foundation context. Do not select
tenant authority with a caller-provided header, path, or body field. A `scope.id`
in a policy or binding is not proof of tenant membership. Use the correctly
scoped test identity for each request.

## Contract examples

These illustrative HTTP exchanges use the exact paths, headers, and request-body
schemas from `contracts/openapi.yaml`. Replace the host, test token placeholder,
fixture identifiers, and opaque ETags with values issued by a future test
deployment. They are specifications for future validation, not commands to run
in this repository.

### 1. Register an operation and configure policy

Create the governed operation and a policy for the authenticated test tenant.
The policy's consulted assignment has a finite deadline; its absolute deadline
must later appear in the generated plan. Create corresponding role bindings
using existing Foundation role and principal references; the binding does not
grant their Foundation permissions.

```http
PUT /v1/governance/operations/deploy.release HTTP/1.1
Host: raci.example.test
Authorization: Bearer <TEST_TENANT_TOKEN>
If-None-Match: *
Content-Type: application/json

{
  "operationType": "deploy.release",
  "scope": {"level": "tenant", "id": "tenant-test-a"},
  "requiredCapability": "raci-authorization",
  "active": true,
  "policySelectors": ["policy-release-test-a"],
  "description": "Test-only governed release"
}
```

```http
PUT /v1/governance/policies/policy-release-test-a HTTP/1.1
Host: raci.example.test
Authorization: Bearer <TEST_TENANT_TOKEN>
If-None-Match: *
Content-Type: application/json

{
  "name": "Test release governance",
  "scope": {"level": "tenant", "id": "tenant-test-a"},
  "operationTypes": ["deploy.release"],
  "assignments": {
    "responsible": [{"roleId": "foundation-release-operator"}],
    "accountable": [{"roleId": "foundation-release-approver"}],
    "consulted": [{
      "roleId": "foundation-security-reviewer",
      "required": true,
      "responseRequired": true,
      "deadline": {"kind": "relativeToRequest", "durationSeconds": 3600}
    }],
    "informed": [{"roleId": "foundation-release-auditor"}]
  },
  "requirements": [],
  "approvalRequirements": [{
    "roleId": "foundation-release-approver",
    "threshold": 1,
    "separationOfDuties": ["requester"]
  }],
  "allowAutomaticAuthorization": false,
  "allowDelegation": true,
  "allowBreakGlass": true,
  "classification": "confidential",
  "effectivePeriod": {"startsAt": "2026-01-01T00:00:00Z"},
  "status": "active"
}
```

For each Foundation role used above, create or revise a scoped binding with
`PUT /v1/governance/role-bindings/{bindingId}` and the `RoleBindingInput`
schema. For example:

```http
PUT /v1/governance/role-bindings/binding-release-approver-test-a HTTP/1.1
Host: raci.example.test
Authorization: Bearer <TEST_TENANT_TOKEN>
If-None-Match: *
Content-Type: application/json

{
  "scope": {"level": "tenant", "id": "tenant-test-a"},
  "roleId": "foundation-release-approver",
  "principalIds": ["test-approver-a"],
  "effectivePeriod": {"startsAt": "2026-01-01T00:00:00Z"},
  "status": "active",
  "reason": "Future integration fixture"
}
```

Creation with a client-selected ID requires `If-None-Match: *`; replacement of
an existing policy, operation, binding, or RiskRule requires its current
`If-Match` ETag, including `PUT /v1/governance/risk-rules/{riskRuleId}`.
These conditional `PUT`s do not require an idempotency key. A deployment needing
risk classification should also configure it via
`PUT /v1/governance/risk-rules/{riskRuleId}` (`RiskRuleInput`); do not infer a
universal approval workflow from a risk label.

### 2. Submit a request and inspect its plan

Request creation records intent only; it does not execute the release. The
principal and effective tenant are resolved from verified Foundation context,
not the body.

```http
POST /v1/authorization-requests HTTP/1.1
Host: raci.example.test
Authorization: Bearer <TEST_TENANT_TOKEN>
Idempotency-Key: test-release-request-001
Content-Type: application/json

{
  "operationType": "deploy.release",
  "target": {
    "resourceType": "service",
    "resourceId": "service-test-a",
    "resourceVersion": "release-17",
    "scope": {"level": "tenant", "id": "tenant-test-a"}
  },
  "desiredState": {"release": "candidate-18"},
  "executionPlan": {"steps": ["validate", "promote", "verify"]},
  "resourceVersion": "release-17",
  "applicableInputs": {"changeWindow": "test-window"},
  "inapplicableInputs": ["productionCredentials"]
}
```

Use the returned `requestId` and ETag in the following calls:

```http
POST /v1/authorization-requests/{requestId}/evaluate HTTP/1.1
Host: raci.example.test
Authorization: Bearer <TEST_TENANT_TOKEN>
If-Match: "<CURRENT_REQUEST_ETAG>"
Idempotency-Key: test-release-evaluate-001
```

Evaluation has no request body. Inspect the returned request, plan, and decision,
or retrieve the plan with
`GET /v1/authorization-requests/{requestId}/plan`. Verify that the plan records
the effective policy and binding versions, resolved roles, risk inputs,
approval threshold, consultation requirement and absolute deadline, execution
constraints, and any unavailable or inapplicable inputs.

### 3. Consultation remains pending, then expires

Before the policy deadline, an unanswered required consultation must leave the
request `pending` and non-executable; silence is not consent. The plan's
consultation entry is the source of the absolute deadline. An eligible
consulted principal may respond using the `ConsultationInput` schema:

```http
POST /v1/authorization-requests/{requestId}/consultations HTTP/1.1
Host: raci.example.test
Authorization: Bearer <TEST_CONSULTED_TOKEN>
If-Match: "<CURRENT_REQUEST_ETAG>"
Idempotency-Key: test-release-consult-001
Content-Type: application/json

{
  "consultationId": "consultation-from-plan",
  "outcome": "support",
  "comments": "Reviewed in the test fixture"
}
```

To test non-response, advance the test clock to or beyond the plan deadline,
then call `GET /v1/authorization-requests/{requestId}` and evaluate again using
the current request ETag and a new evaluation key. Expect an explicit `expired`
outcome (`consultation_expired`/`authorization_expired` as applicable), never
authorization. A response submitted at or after the deadline is retained only
as late evidence; it cannot satisfy the expired consultation or revive that
request. Any permitted reevaluation uses a new authorization request and plan.

### 4. Approval, duplicates, races, and pre-execution revalidation

An eligible approver submits the exact `ApprovalInput` schema. Rejection blocks
execution under this request.

```http
POST /v1/authorization-requests/{requestId}/approvals HTTP/1.1
Host: raci.example.test
Authorization: Bearer <TEST_APPROVER_TOKEN>
If-Match: "<CURRENT_REQUEST_ETAG>"
Idempotency-Key: test-release-approval-001
Content-Type: application/json

{
  "requirementId": "approval-requirement-from-plan",
  "outcome": "approve",
  "reason": "Approved in the test fixture"
}
```

For duplicate tests, repeat the same canonical submission with the same key:
expect the original result, with no second response/count/effect. Reusing the
key with changed content must return `409 idempotency_key_reused`. Reauthentication
and reauthorization precede replay resolution; an authorized exact replay is
resolved before the original `If-Match` is checked. Concurrent transitions use
the request ETag: missing preconditions return `428`, stale ones `412`, and a
losing/invalid lifecycle transition may return `409`. Run approval-vs-cancellation
and execution-vs-cancellation concurrently; only one consistent transition may
win. Cancellation before the execution claim prevents it; cancellation after
execution begins must not claim to reverse it.

Immediately before the operation owner executes, call
`POST /v1/authorization-requests/{requestId}/execution-authorization` with
current state fingerprints. This is a revalidation/claim, not an execution API:

```http
POST /v1/authorization-requests/{requestId}/execution-authorization HTTP/1.1
Host: raci.example.test
Authorization: Bearer <TEST_OPERATION_OWNER_TOKEN>
If-Match: "<CURRENT_REQUEST_ETAG>"
Idempotency-Key: test-release-execution-claim-001
Content-Type: application/json

{
  "resourceVersion": "release-17",
  "desiredStateDigest": "test-desired-state-v18",
  "executionPlanDigest": "test-plan-validate-promote-verify",
  "executorPrincipalId": "test-operation-owner-a"
}
```

Expect a successful, at-most-once claim only if current identity/session,
tenant, IAM/RBAC, registration, policy, bindings, delegation, risk, target
version, desired state, execution plan, approvals, consultations, and validity
still match. Change a material input (for example target version, policy,
binding, or delegation) before claiming and verify an explicit
`authorization_stale`/blocked result; the old authorization cannot execute and
requires reevaluation. An exact keyed retry must not create another claim.
After a successful claim, the operation owner—not RACI—reports progress or
outcome through
`POST /v1/authorization-requests/{requestId}/execution-outcome` with the
`ExecutionOutcomeInput` schema, for example
`{"status":"completed","resultReference":"test-result-18","verificationStatus":"passed"}`,
plus current `If-Match` and a unique `Idempotency-Key`.

### 5. Delegation and break-glass

Test only with explicitly eligible identities and policy fixtures. Grant a
bounded delegation using `POST /v1/governance/delegations` and the
`DelegationInput` schema:

```http
POST /v1/governance/delegations HTTP/1.1
Host: raci.example.test
Authorization: Bearer <TEST_DELEGATOR_TOKEN>
Idempotency-Key: test-delegation-001
Content-Type: application/json

{
  "recipientPrincipalId": "test-delegate-a",
  "resourceScopes": [{"level": "tenant", "id": "tenant-test-a"}],
  "operationTypes": ["deploy.release"],
  "environmentIds": ["environment-test-a"],
  "effectivePeriod": {
    "startsAt": "2026-01-01T00:00:00Z",
    "endsAt": "2026-12-01T00:00:00Z"
  },
  "reason": "Bounded test coverage",
  "evidenceReference": "test-evidence-delegation-001"
}
```

Verify scope/operation/expiry boundaries, grantor authority, no implicit
subdelegation, and no waiver of mandatory controls. Revoke with
`POST /v1/governance/delegations/{delegationId}/revocation`, current `If-Match`,
an idempotency key, and `{"reason":"Test revocation"}`; a request relying on a
revoked delegation must not execute without reevaluation.

For emergency coverage, use
`POST /v1/break-glass-authorizations` with `BreakGlassInput`, a current
authenticated emergency identity, applicable active policy, a non-secret
justification, and bounded duration:

```http
POST /v1/break-glass-authorizations HTTP/1.1
Host: raci.example.test
Authorization: Bearer <TEST_EMERGENCY_OPERATOR_TOKEN>
Idempotency-Key: test-break-glass-001
Content-Type: application/json

{
  "operationType": "deploy.release",
  "target": {
    "resourceType": "service",
    "resourceId": "service-test-a",
    "resourceVersion": "release-17",
    "scope": {"level": "tenant", "id": "tenant-test-a"}
  },
  "desiredState": {"release": "emergency-candidate-18"},
  "executionPlan": {"steps": ["validate", "promote", "verify"]},
  "justification": "Test-only simulated incident",
  "requestedValiditySeconds": 900,
  "applicableInputs": {"incidentReference": "test-incident-001"}
}
```

Verify the response records the server-resolved operator, policy version,
bounded expiry, required notifications, and retrospective review obligation.
Missing justification, ineligible identity, absent policy, out-of-scope use, or
excessive duration must fail closed. Emergency authorization is not an
unrestricted bypass and does not itself execute the governed operation.
Complete a configured review only through
`POST /v1/break-glass-authorizations/{authorizationId}/review` with
`ReviewInput`, current `If-Match`, and an idempotency key.

### 6. Tenant isolation and evidence

With tenant-A and tenant-B test identities, attempt to read or mutate each
other's policy, binding, request, delegation, break-glass authorization, and
evidence. Missing, mismatched, or unauthorized context must deny access without
revealing another tenant's resource existence; a caller-supplied scope ID,
RACI binding, or Gateway authentication must not create authority.

An authorized tenant auditor retrieves evidence using
`GET /v1/authorization-requests/{requestId}/evidence`. Verify request/tenant,
operation and target versions, policy/binding versions, role and risk
resolution, responses, decisions, delegation/emergency use, expiration or
staleness, execution claim/outcome, notification/review state, and correlation
context are reconstructible without secrets. Cross-tenant inspection requires
separately verified platform authority and still enforces the target tenant.
Evidence uses Foundation's canonical immutable audit/evidence capability; it
does not create a replacement platform-wide audit system.

### 7. Optional event propagation

**No RACI-specific Integration Event type is mandatory unless one is
explicitly registered/published as a versioned contract.** Internal RACI state
changes alone do not require event publication. If a tested completed occurrence
is registered for cross-context propagation, verify that its RACI-owned
authoritative change and pending Outbox obligation commit atomically, and that
publication uses the Platform Event Bus with the governed envelope and
at-least-once delivery. Retry, duplicate delivery, replay, and dead-letter
handling must be observable. The consuming context owns its Inbox/deduplication
state and must prevent duplicate business effects. Preserve event/schema
version, source, tenant, request/resource identity, timestamp, correlation, and
trace context; do not claim generic exactly-once delivery or invent an event
type just for this guide.

### 8. Unavailable/incompatible lifecycle and recovery

These are future deployment/lifecycle validations, not REST routes in the
current RACI OpenAPI contract. Do not invent a health or recovery endpoint for
them. Simulate unavailable authoritative RACI state, incompatible Foundation /
RACI contract versions, failed migration, interrupted upgrade, and failed
evidence validation through the deployment's lifecycle test harness. In every
case, readiness must reflect the required capability as unavailable and every
dependent governed operation must be non-executable; Gateway, MCP, channel,
cache, or projection results must not serve as fallback authorization.

For recovery, restore a test snapshot and verify compatibility, migrations,
policy and authorization state, tenant controls, and immutable evidence before
readiness returns and governed operations resume. Failed or partial transitions
must safe-stop or roll back. Preserve independently owned RACI state and
Foundation evidence; do not assume a universal RPO/RTO. If a registered event
is involved, additionally reconcile the publisher-owned Outbox and
consumer-owned Inbox/replay outcomes before relying on propagated state.
