---
title: FR-121 / SC-073 clause ledger and evidence rules for the defect register
date: 2026-12-01
status: proposed
---

# ADR: FR-121 / SC-073 clause ledger and evidence rules for the defect register

Status: PROPOSED
Marco: R6e (N2), Phase 2. Author: architect.

## Normative clauses (quoted literally)

- FR-121 (`spec.md:796`): "CI MUST verify the Constitution's test-coverage targets separately: Domain and Application each at least 85%, and at least 95% for each critical Domain or Application scope; Infrastructure at least 70%; and Presentation at least 60%. Security and authorization code in critical Domain or Application scope is subject to that scope's 95% target; no blanket 95% target applies to all security or authorization code regardless of layer or classification. Every generated feature MUST include unit tests with at least 85% coverage as required by the Constitution; this unit-test requirement does not establish a separate overall code-coverage percentage. CI reports MUST identify each measured scope and coverage metric and MUST fail when any applicable target is missed. Unit, integration, contract, architecture, and end-to-end tests MUST verify applicable business rules and constitutional boundaries, including critical security and authorization paths; mandatory tests and boundary gates MUST pass independently of aggregate coverage so high aggregate coverage cannot hide untested boundaries. No new percentage is imposed on individual contract, architecture, integration, or end-to-end test types."
- SC-073 (`spec.md:964`): "CI verifies each constitutional target independently: Domain and Application each at least 85%, each critical Domain or Application scope at least 95%, Infrastructure at least 70%, Presentation at least 60%, and unit-test coverage for every generated feature at least 85%. Required unit, integration, contract, architecture, and end-to-end tests and applicable security/authorization boundary gates pass independently; zero failing or untested mandatory boundaries are accepted because aggregate coverage is high (FR-121)."

## Context

- Register rows `defect-register.md:275` (FR-121) and `:306` (SC-073) are OPEN_TASK.
- Their only cited tests are:
  - `tests/governance/coverage-threshold-enforcement-completeness.test.ts:5`, "requires every constitutional threshold independently"
  - `:21`, "does not compensate a failed independent threshold"
- Both tests feed synthetic counts to `evaluateCoverageThreshold` (`src/contexts/governance/application/coverage-enforcement.ts`), not to the real CI scripts.
- Both rows cite stale locators:
  - T137 is cited as `tasks.md:416`; the actual line is 441.
  - T145 is cited as `tasks.md:424 [x]`; the actual line is `:449`, and the box is `[ ]`.
  - `.github/workflows/ci.yml:41` is `cache: npm` inside the `setup-node` step of the governance job; the `test:governance` step is at `:44`. Neither is the coverage enforcement. The correct locator is the `coverage-thresholds` job at `ci.yml:46-57`; the relevant steps are `:56` `npm run test:coverage` and `:57` `npm run check:coverage-thresholds`.
  - `scripts/check-coverage-thresholds.mjs:26` is the end of `criticalMatch`. The scope list is at `:28-36`.
- The clause ledger (`defect-register.md:552-635`, C01–C73) states: "Clause evidence is limited to tests that exercise the production route and assert the clause with a relevant negative case".
- Ledger format, enforced by `tests/governance/defect-register.test.ts:160-198` (`validateClauses`):
  - Each row has exactly 5 cells: `| Clause | Requirement | Quoted clause | Status | Owning slice |`.
  - Requirement must be an existing register row ID (`FR-121` or `SC-073`; sub-IDs such as `FR-121.01` are not row IDs).
  - Quoted clause starts with `"`.
  - Status is `PROVEN-BY \`tests/…\`, "name"; negative: …` or `MISSING: …`.
  - Owning slice matches `^Slice \d+\s+—\s+\S`.
  - A row classified PROVEN requires every one of its clauses to be PROVEN-BY (`:190-192`).
- Gaps (BRIEF-R6e):
  - G4: metric. Lines is provisional, ADR-001 §5 / R2.
  - G12: zero denominator, decided fail-closed in ADR-001 rule 4. This applies to C86.

## Options

- O1: keep FR-121/SC-073 as whole-row classifications only. Rejected: it cannot show partial progress, and it invites a PROVEN claim based on aggregate tests.
- O2: add clause-level ledger rows (C74–C98), one per BRIEF-R6e clause, with PROVEN only by a named test. Recommended.

## Decision

### Evidence rule for these clauses

The "production route" of a coverage clause is the real enforcement path:

- `scripts/check-coverage-thresholds.mjs` / `scripts/write-real-coverage-report.mjs`
- reading `scripts/coverage-scopes.manifest.json` (ADR-001)
- invoked by `.github/workflows/ci.yml`

A clause is **PROVEN-BY** only when all of the following hold:

- (a) a test with an exact name executes the real script or the manifest;
- (b) the test asserts the clause;
- (c) the test contains a negative case where the target is missed or the prohibited gate exists, and CI fails or the gate is absent;
- (d) a real run of the test has passed and is recorded.

Synthetic tests of the `src/` helper count as nothing more than PROOF_ONLY.

**Remote run.** PROVEN-BY never requires a remote run for clauses about **script behaviour**, i.e. what the script computes, reports or exits with. A recorded local execution of the named test, with the developer's command and output, satisfies (d).

Clauses whose quoted text has **CI** as subject (C86 "CI reports MUST fail", C88 and C97 about CI blocking, and C90 "CI verifies") additionally require both:

- (e1) a named test asserting that `ci.yml` wires the step as blocking (`ci.yml:46-57`; for C88/C97, the suite jobs);
- (e2) one recorded remote CI run of the pushed commit, with a link or run ID, showing the job executed.

Until (e2) exists, these rows stay `MISSING: … blocked by remote run (R4)`. R4 of this ADR is the same as R2 of ADR-003. That status is **blocked, not failed**: it does not prevent other clauses from becoming PROVEN-BY.

**Coexistence with ADR-001 tests (N5).** The tests required by ADR-001 (manifest guard, `appliedCriticalBaseline`, rule 4 unmapped/zero-denominator, the per-context unit tests for configuration/notification) and the C7x/C8x/C9x tests of this ADR coexist. They may share files and fixtures. Only a test whose name starts with the clause prefix (`"C74 …"` … `"C98 …"`) and is cited in the ledger Status counts as **PROVEN-BY** for that clause. ADR-001 tests without that prefix are supporting evidence (PROOF_ONLY) and never change a ledger status.

**Dependency on ADR-001.** C77, C78, C81, C82 and C86 assert behaviour over the critical-scope manifest of ADR-001 (`scripts/coverage-scopes.manifest.json`: per-context critical scopes, zero-denominator fail-closed, `appliedCriticalBaseline`). Their tests can only be written after ADR-001 is ACCEPTED and its manifest is implemented. Until then, these rows stay `MISSING: depends on ADR-001 manifest`.

- C77/C78 can be proven with the **firm baseline** (the seven contexts already gated). Their proof does not depend on R1 (governance/module-catalog).
- C77/C78 use **synthetic fixture summaries** generated in a temporary directory. Expected values are derived from the fixture inside the test, never real repository numbers (91.87%, 96.19%, etc.), so the tests do not break when real coverage changes.

### Ledger conversion rule (6-column draft table → 5-column ledger)

The table below is the design view. The developer writes each row into the ledger as:

`| C7x | FR-121 or SC-073 | "<quoted clause>" (FR-121.NN) | <Status> | Slice 7 — release proof (T137 coverage enforcement) |`

- **Requirement** is `FR-121` for C74–C89 and `SC-073` for C90–C98. The sub-ID (`FR-121.NN`/`SC-073.NN`) goes after the closing quote in the Quoted clause cell, like the existing `(tenant creation only)` suffix at C17.
- **Status** at creation: `MISSING: <reason>; required: \`<test file>\`, "<test name>"`. On proof: `PROVEN-BY \`<test file>\`, "<test name>"; negative: <negative case>`.
- **Owning slice**: `Slice 7 — release proof (T137 coverage enforcement)`.
  - The validator requires a numeric slice. "Slice 7 — release proof" is the existing label for release-level evidence (C18, C57).
  - The owning task (T137/T005/T145) is recorded in the parenthesis. For T005-owned rows, use `(T005 boundary gates)`.
  - This label is a reversible design decision.
- The "Owner" column of the table below is documentary. Ownership is not computed from the ledger: the generator reads only the register owner cells at `:275`/`:306`.

### Acceptance-criteria mapping (BRIEF-R6e §5)

| AC | Clauses |
|---|---|
| AC-1 | C74, C90 |
| AC-2 | C75–C80, C91–C95 |
| AC-3 | C81 |
| AC-4 | C82 |
| AC-5 | C83, C84, C96 (blocked, R3) |
| AC-6 | C85 |
| AC-7 | C86 |
| AC-8 | C87, C88, C97 |
| AC-9 | C89 |
| AC-10 | C98 |
| AC-11 | no clause row; satisfied by the ADR-001 (G1, G3, G4 provisional, G12), ADR-002 (G2) and ADR-003 decisions being ACCEPTED before T137 implementation |

### New ledger rows

The developer adds these after C73 (`defect-register.md:635`), using the existing ledger format. Status at creation: **MISSING** for all rows; no current test qualifies.

| Clause | Req. | Quoted clause | Status now | Named test required (file, "test name") | Owner / slice |
|---|---|---|---|---|---|
| C74 | FR-121.01 | "CI MUST verify the Constitution's test-coverage targets separately" | MISSING | to create: `tests/governance/coverage-threshold-independence.test.ts`, "C74 fails only the scope below target while all other scopes pass" | T137 |
| C75 | FR-121.02 | "Domain [...] at least 85%" | MISSING | to create: same file, "C75 fails Domain at 84.99% and passes at 85%" | T137 |
| C76 | FR-121.03 | "Application [...] at least 85%" | MISSING | to create: same file, "C76 fails Application at 84.99% and passes at 85%" | T137 |
| C77 | FR-121.04 | "at least 95% for each critical Domain [...] scope" | MISSING: depends on ADR-001 manifest | to create: same file, "C77 fails one critical Domain scope below 95% while the combined critical Domain is ≥95%" (synthetic fixture; expected values derived in the test) | T137 (ADR-001) |
| C78 | FR-121.05 | "at least 95% for each critical [...] Application scope" | MISSING: depends on ADR-001 manifest | to create: same file, "C78 fails one critical Application scope below 95% even when the combined critical Application is above 95%" (synthetic fixture; no real figures) | T137 (ADR-001) |
| C79 | FR-121.06 | "Infrastructure at least 70%" | MISSING | to create: same file, "C79 fails Infrastructure at 69.99%" | T137 |
| C80 | FR-121.07 | "Presentation at least 60%" | MISSING | to create: same file, "C80 fails Presentation at 59.99%" | T137 |
| C81 | FR-121.08 | "Security and authorization code in critical Domain or Application scope is subject to that scope's 95% target" | MISSING: depends on ADR-001 manifest | to create: `tests/governance/coverage-scope-manifest.test.ts`, "C81 includes identity-access security files in the identity-access critical denominators" | T137 (ADR-001) |
| C82 | FR-121.09 | "no blanket 95% target applies to all security or authorization code regardless of layer or classification" | MISSING: depends on ADR-001 manifest | to create: `tests/governance/coverage-no-blanket-threshold.test.ts`, "C82 defines no 95% scope matching security paths outside critical scopes" (negative clause). Definition: a "95% scope" is a manifest entry with `gating: true` and threshold 95. Entries with `pending-human` / `gating: false` and `sharedScopes` entries do not count, either as violations or as compliance. | T137 |
| C83 | FR-121.10 | "Every generated feature MUST include unit tests with at least 85% coverage" | MISSING, **blocked** (ADR-002 REQUER_HUMANO; unit-only run outside R6e) | to create: `tests/governance/coverage-generated-feature.test.ts`, "C83 fails one generated feature whose unit-only coverage is below 85%" | T137 |
| C84 | FR-121.11 | "this unit-test requirement does not establish a separate overall code-coverage percentage" | MISSING | to create: same file, "C84 defines no overall generated-feature percentage gate" | T137 |
| C85 | FR-121.12 | "CI reports MUST identify each measured scope and coverage metric" | MISSING | to create: `tests/governance/coverage-report-shape.test.ts`, "C85 reports id, files, covered, total, metric, threshold and passed for every scope" | T137 |
| C86 | FR-121.13 | "[CI reports] MUST fail when any applicable target is missed" | MISSING: depends on ADR-001 manifest; blocked by remote run (R4) | to create: `tests/governance/coverage-scope-manifest.test.ts`, "C86 exits non-zero for a missing scope, a zero-denominator critical scope and a missing summary file" (G12 fail-closed); plus (e1) wiring test of `ci.yml:46-57` and (e2) remote run | T137 / T145 |
| C87 | FR-121.14 | "Unit, integration, contract, architecture, and end-to-end tests MUST verify applicable business rules and constitutional boundaries, including critical security and authorization paths" | MISSING, **derived**: cannot be proven by one test. It holds only when the applicable boundary rows are themselves PROVEN. Boundary enumeration is G6/G7: REQUER_HUMANO. | none possible as a single test. Proposed: `tests/governance/mandatory-boundary-inventory.test.ts`, "C87 maps every enumerated mandatory boundary to at least one named test" (after enumeration) | T005 |
| C88 | FR-121.15 | "mandatory tests and boundary gates MUST pass independently of aggregate coverage so high aggregate coverage cannot hide untested boundaries" | MISSING: blocked by remote run (R4) | to create: `tests/governance/ci-suite-independence.test.ts`, "C88 makes each mandatory suite a separate blocking CI step that coverage does not gate or replace" (parses `ci.yml`; negative: `continue-on-error` or a suite only inside the coverage job fails) | T005 / T145 |
| C89 | FR-121.16 | "No new percentage is imposed on individual contract, architecture, integration, or end-to-end test types." | MISSING | to create: `tests/governance/coverage-no-blanket-threshold.test.ts`, "C89 defines no threshold keyed by test type" | T137 |
| C90 | SC-073.01 | "CI verifies each constitutional target independently" | MISSING: blocked by remote run (R4) | same as C74 (reuse) plus (e1) wiring test and (e2) remote run | T137 |
| C91 | SC-073.02 | "Domain [...] each at least 85%" | MISSING | same as C75 | T137 |
| C92 | SC-073.03 | "Application each at least 85%" | MISSING | same as C76 | T137 |
| C93 | SC-073.04 | "each critical Domain or Application scope at least 95%" | MISSING | same as C77 + C78 | T137 |
| C94 | SC-073.05 | "Infrastructure at least 70%" | MISSING | same as C79 | T137 |
| C95 | SC-073.06 | "Presentation at least 60%" | MISSING | same as C80 | T137 |
| C96 | SC-073.07 | "unit-test coverage for every generated feature at least 85%" | MISSING, **blocked** (as C83) | same as C83 | T137 |
| C97 | SC-073.08 | "Required unit, integration, contract, architecture, and end-to-end tests and applicable security/authorization boundary gates pass independently" | MISSING: blocked by remote run (R4) | same as C88 | T005 |
| C98 | SC-073.09 | "zero failing or untested mandatory boundaries are accepted because aggregate coverage is high" | MISSING, partly **derived** ("untested" needs the G6 enumeration) | to create: `tests/governance/ci-suite-independence.test.ts`, "C98 blocks CI on a failed mandatory suite with all coverage above target"; the untested-boundary part depends on C87 | T005 |

Row PROVEN rule: FR-121 and SC-073 move to PROVEN only when every clause row C74–C89 or C90–C98 is PROVEN-BY. Until then they stay OPEN_TASK.

### Edits to rows `:275` and `:306` (permitted: FR-121/SC-073 lines)

- Replace `tasks.md:416` with `tasks.md:441`.
- Replace `T145 [x], tasks.md:424` with `T145 [ ], tasks.md:449`.
- In cell 3, replace `.github/workflows/ci.yml:41` with `.github/workflows/ci.yml:46-57`, and `scripts/check-coverage-thresholds.mjs:26` with `scripts/check-coverage-thresholds.mjs:28-36`.
- Add T005 `[ ]`, `tasks.md:50` to the owner cell (cell 6), as it is already a text owner.
  - The owner cell feeds `reference` in `task-row-ownership.json`, so the JSON must be regenerated with the ADR-004 helper.
- Add "clause ledger C74–C89" (FR-121) / "C90–C98" (SC-073).
- Classification stays OPEN_TASK. The summary counts at `defect-register.md:14-24` do not change.

## Consequences

- No clause can be PROVEN in R6e before the tests exist and have run.
- C83, C96 (generated feature) and the derived parts of C87 and C98 cannot be PROVEN in R6e at all.
- The existing synthetic tests remain valid as PROOF_ONLY. They are not deleted.
- Adding ledger rows is covered by `STATE.md:26-27` ("evidence/reports/defect-register.md SÓ as linhas e cláusulas de FR-121/SC-073"). "cláusulas" explicitly includes clause-ledger rows whose Requirement is FR-121 or SC-073, so R1 from Phase 2 is resolved and removed.
- C77, C78, C81, C82 and C86 cannot be written before ADR-001 is ACCEPTED and implemented.
- C86, C88, C90 and C97 remain blocked (not failed) until a human push produces a remote run.

## Reversibility

High (documentary rows). Downgrading a PROVEN-BY row requires citing the failed or invalid test.

## Impact on tasks and gates

- T137 owns C74–C86, C89–C96. T005 owns C87, C88, C97, C98. T145 audits C86 and C88.
- All stay `[ ]`. `validateCompletedTaskOwners` prevents marking T137, T005 or T145 while FR-121/SC-073 are not PROVEN, because these tasks cite FR-121/SC-073 in their text (textCited ⇒ PROVEN required).

## Required tests

The full list is in the table. New files:

- `tests/governance/coverage-threshold-independence.test.ts`
- `tests/governance/coverage-scope-manifest.test.ts`
- `tests/governance/coverage-no-blanket-threshold.test.ts`
- `tests/governance/coverage-report-shape.test.ts`
- `tests/governance/coverage-generated-feature.test.ts`
- `tests/governance/ci-suite-independence.test.ts`
- `tests/governance/mandatory-boundary-inventory.test.ts` (after the G6 enumeration)

Each test executes the real scripts against fixture summaries in a temporary directory, and each has a negative case.

## REQUER_HUMANO

- R1: resolved by `STATE.md:26-27` (see Consequences).
- R2: enumerate the "mandatory boundaries" and "security/authorization boundary gates" (G6/G7) needed for C87 and C98.
- R3: as in ADR-002/ADR-003, decide the generated-feature definition and the unit-only run for C83 and C96.
- R4: push and remote CI run (ADR-003 R2) for (e2) of C86, C88, C90 and C97.
- R5: metric (G4). ADR-001 §5 keeps Lines as provisional (ADR-001 R2). If the human adds branches/functions/statements, C75–C80 and C85 must add one negative case per added metric.
