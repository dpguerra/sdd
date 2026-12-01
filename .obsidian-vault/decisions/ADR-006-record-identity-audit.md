---
title: record-identity-audit – option A (keep unwired, record as defect) vs option B (wire into production)
date: 2026-12-01
status: proposed
---

# ADR: record-identity-audit – option A (keep unwired, record as defect) vs option B (wire into production)

Status: PROPOSED
Marco: R6e (N2), Phase 2. Author: architect. This ADR decides between A and B; it does **not** implement B.

## Normative clauses (quoted literally)

- T035 (`tasks.md:110`): "Expose the contracted identity operations through authorized handlers and record authentication, role, logout, and deactivation outcomes using `data-model.md` fields `AuditRecord.tenant_id`, `AuditRecord.actor_type`, `AuditRecord.actor_id`, `AuditRecord.action`, `AuditRecord.target_type`, `AuditRecord.target_id`, and `AuditRecord.correlation_id` in `src/contexts/identity-access/presentation/identity-handlers.ts` and `src/contexts/audit/application/record-identity-audit.ts` (dod-eval 2026-11-28: item 5 fails: C31, C32, C34, C38)"
- SC-015 (`spec.md:891`): "All critical and sensitive operations emit immutable audit logs, including tenant/user creation, module installation, standards changes, and applicable authentication and configuration events; audit retention is seven years."
- FR-121 (`spec.md:796`), relevant fragment: "at least 95% for each critical Domain or Application scope" (audit/application is critical under ADR-001).

## Context (repository facts)

- `src/contexts/audit/application/record-identity-audit.ts` exports `recordIdentityAudit(writer, evidence)`. It:
  - validates tenant/platform scope,
  - applies defaults,
  - appends a frozen audit record through the writer port.
- The function has **no production caller**. Its only importer is `tests/unit/audit/record-identity-audit.application.test.ts`. Coverage is 38/38 lines and 10/13 branches, all from that unit test.
- **The whole of audit/application is unwired (F1).** The scope is 177 lines: `tenant-audit.ts` 139 + `record-identity-audit.ts` 38 (`coverage/coverage-summary.json`). A grep over `src/**` and `packages/**` for `tenant-audit`, `record-identity-audit` and `audit/application` returns **no match**, so no production module imports either file.
  - audit/application's 100% (177/177) therefore measures only unit tests of code with no production caller.
  - Production audit goes directly through `PostgresAuditWriter` (audit infrastructure).
- Production identity audit is composed directly in `src/main.ts` with `PostgresAuditWriter`, bypassing the use case:
  - authentication audit: `authenticationAudit`, `src/main.ts:95-112` (reviewer cited 96-111; same block);
  - role audit: `roleAudit`, `src/main.ts:115-131` (reviewer cited 116-130).
  - Deactivation is **not** composed in `main.ts`. It goes through `src/channels/rest/tenant-user-routes.ts:460-526`, which validates `status: 'deactivated'` and calls `dependencies.lifecycle.deactivate`, and then through `src/contexts/identity-access/application/commands/manage-tenant-users.ts:195-219` (`deactivateTenantUser`: cross-tenant denial `:203`, `saveUser` `:209`).
  - Logout outcomes are part of the authentication audit (`authentication.${action}.${outcome}`).
- Register:
  - FR-011 is DEFECT_NOT_WIRED.
  - The file is cited in bucket B6 (`defect-register.md:914-916`).
  - T035 is `[ ]`, with failing clauses C31, C32, C34 and C38.
- audit/application is 177/177 (100%). That figure includes `record-identity-audit.ts` **and** `tenant-audit.ts`, so a critical scope that passes consists entirely of unwired files.
- The labels "A" and "B" are not defined anywhere in the repository. They are defined below.

## Options

- **A – Keep as-is, recorded as unwired.**
  - No `src/**` change.
  - The file stays where it is and stays inside the audit/application coverage denominator. It is not excluded; exclusion would be a relaxation (N3).
  - The ADR and register state explicitly that its unit coverage does **not** evidence SC-015 / FR-011 / T035 for production, because nothing in production calls it.
  - T035 stays open.
  - No fulfilment claim is made from its 100% line coverage.
- **B – Wire into production.**
  - Route identity audit through `recordIdentityAudit`, so tenant/platform scope validation and defaults apply in the real path:
    - authentication and logout outcomes: `authenticationAudit`, `src/main.ts:95-112`;
    - role outcomes: `roleAudit`, `src/main.ts:115-131`;
    - deactivation outcomes: `tenant-user-routes.ts:460-526` → `deactivateTenantUser`, `manage-tenant-users.ts:195-219`. Neither `manage-tenant-users.ts` nor the deactivation block of `tenant-user-routes.ts` calls an audit port. A grep for "audit" in those two files matches only role replacement (`tenant-user-routes.ts:312-324`). Whether `lifecycle.deactivate` or `repository.saveUser` records audit elsewhere was **not verified**; B must locate that path first.
  - B would require:
    - (i) a `src/**` change to `src/main.ts`, `manage-tenant-users.ts` and/or `tenant-user-routes.ts`, and possibly to `identity-handlers.ts`. This is prohibited in R6e.
    - (ii) a new N2 marco with RED→GREEN: an e2e/integration test through the real REST entry, asserting the persisted `AuditRecord` fields of T035, plus negative cases:
      - cross-tenant scope is rejected and no record is written;
      - **anonymous/unknown identity**: today `main.ts:102` writes `actorId: event.principalId ?? 'anonymous'`, `:104` writes `targetId: event.sessionId ?? 'unknown'`, and `:122` writes `actorId: event.actorId ?? 'anonymous'`. B must state and test whether `recordIdentityAudit` accepts those placeholder values or rejects/normalizes them, for example a failed login without a session. A silent change would alter what is recorded for "failed attempts" (FR-011, C30).
    - (iii) re-evaluation of C31, C32, C34 and C38;
    - (iv) a migration or retention check only if the record shape changes (not expected).
  - Wiring `record-identity-audit.ts` would not wire `tenant-audit.ts`. That file would stay unwired under both A and B, and needs its own decision (R2).
- **C – Delete the file** (mentioned for completeness). Rejected: T035 names the file, and deletion contradicts the task text.

## Decision

**A** for R6e.

- B is the correct target state, because T035 names this file as the place where outcomes are recorded. But B is a `src/**` change, outside the R6e authority, and needs its own marco and e2e proof.
- A keeps the code and denominators unchanged, does not lower any threshold, and makes the gap explicit instead of letting the 100% audit/application coverage imply wiring.

Recommendation: open B as a proposal in `project-log/proposals/` for the next N2 marco. The human decides whether and when.

## Consequences

- audit/application keeps passing 95% (ADR-001) **entirely** thanks to unwired files (`tenant-audit.ts` and `record-identity-audit.ts`). ADR-001's per-scope report must not be cited as evidence for SC-015 or T035.
- The register keeps FR-011 DEFECT_NOT_WIRED.
- No register edit is made in R6e: only FR-121/SC-073 rows are permitted.
- Under B, the existing unit test stays, and a production-route test is added. If B changes call paths in `main.ts`, the coverage of `src/main.ts` (unmapped, ADR-001 R5) moves.

## Reversibility

- A: trivially reversible, since nothing changes.
- B: reversible by commit revert. It changes runtime behaviour (scope validation could reject audit writes that currently succeed), so it needs the e2e negative case.

## Impact on tasks and gates

- T035 stays `[ ]`.
- No gate changes.
- No effect on T137, apart from the note that audit/application coverage includes an unwired file.

## Required tests

- A: none new. Existing `tests/unit/audit/record-identity-audit.application.test.ts` remains, as PROOF_ONLY for production.
- B (future marco):
  - e2e: "T035 records authentication outcome through recordIdentityAudit with tenant_id, actor_type, actor_id, action, target_type, target_id, correlation_id"
  - negative: "T035 rejects an identity audit record whose tenant scope differs from the request tenant and writes nothing"
  - negative: "T035 records a failed login without session or principal with the documented actor/target placeholders (or rejects them, per the B decision)", covering `main.ts:102`, `:104` and `:122`
  - e2e: "T035 records the deactivation outcome through recordIdentityAudit" (route `tenant-user-routes.ts:460-526`)

## REQUER_HUMANO

- R1: authorize a future N2 marco for B (a `src/main.ts` / deactivation-path change).
- R2: decide the fate of `tenant-audit.ts` (139 lines, no production caller). It is outside the T035 scope and is not decided here.
