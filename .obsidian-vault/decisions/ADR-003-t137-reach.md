---
title: Reach of T137 – what the task requires to be verified and delivered
date: 2026-12-01
status: proposed
---

# ADR: Reach of T137 – what the task requires to be verified and delivered

Status: PROPOSED
Marco: R6e (N2), Phase 2. Author: architect. Addresses BRIEF-R6e gaps G10, G12, G13 and G14, and the T137/T005/T145 boundary.

## Normative clauses (quoted literally)

- T137 (`tasks.md:441`): "Enforce each Constitution v2.4.1 coverage threshold independently with its own denominator, machine-readable report, pass/fail result, and CI block: Domain >=85%, critical Domain >=95%, Application >=85%, critical Application >=95%, Infrastructure >=70%, Presentation >=60%, and each generated feature's unit tests >=85%. Prohibit cross-layer averaging and blanket thresholds; any missing/failed threshold blocks CI independently of all other percentages in `.github/workflows/ci.yml` (FR-121, SC-073)"
- T005 (`tasks.md:50`): "Establish independently blocking unit, contract, architecture, integration, E2E, security, authorization, tenant-isolation, lifecycle/recovery, migration, Notification, and applicable module-certification suites; each suite reports its own outcome and coverage cannot compensate for any failed suite in `tests/support/test-environment.ts` and `.github/workflows/ci.yml` (FR-121, SC-073)"
- T145 (`tasks.md:449`): "Mechanically audit the completeness of T137's enforcement rather than duplicating coverage enforcement: verify every required threshold has a denominator and machine-readable report; missing report is FAIL; no cross-layer averaging or omitted threshold is permitted; [...]"
- FR-121 and SC-073: full text in BRIEF-R6e:24 and :27. The relevant fragments are quoted in ADR-001 and ADR-005.
- Constitution version: `constitution.md:3` "Version: 2.4.1". This matches T137's reference, so G13 is resolved.

## Context

What exists today:

- `scripts/check-coverage-thresholds.mjs` evaluates 7 aggregated scopes from `coverage/coverage-summary.json` and exits 1 if any scope fails.
- `scripts/write-real-coverage-report.mjs` writes `evidence/reports/coverage-report.json`.
- CI job `coverage-thresholds` (`ci.yml:46-57`) runs `npm run test:coverage`, which excludes `tests/integration` and provides no Postgres or RabbitMQ.
- The official measurement is `scripts/run-coverage-tests.ps1`, which runs all suites. The CI measurement and the official one therefore differ.

The existing tests (`tests/governance/coverage-threshold-enforcement.test.ts`, `coverage-threshold-enforcement-completeness.test.ts`) feed synthetic numbers to `evaluateCoverageThreshold` in `src/contexts/governance/application/coverage-enforcement.ts`. They do not execute the real scripts or the manifest. The register rows already state this (`defect-register.md:275`, `:306`).

## Options

- **O1 – Narrow:** T137 = coverage-threshold enforcement only (thresholds, denominators, report, CI block, no averaging, no blanket thresholds). Suites and boundary gates stay with T005. Completeness audit stays with T145.
- **O2 – Broad:** T137 = all of FR-121/SC-073, including FR-121.14/.15 and SC-073.08/.09.

## Decision

O1. The task text lists only coverage thresholds. Suites and boundary gates are explicitly T005 ("each suite reports its own outcome and coverage cannot compensate for any failed suite"). T145 is the meta-verification ("meta-verification of T137/T005").

### T137 requires (each item is a checkable deliverable)

| # | Deliverable | Source fragment | Delivery in R6e? |
|---|---|---|---|
| T137-a | Domain ≥85% as its own scope, own denominator | "Domain >=85%" | yes (already present; kept by the manifest) |
| T137-b | Each critical Domain scope ≥95%, each with its own denominator (ADR-001) | "critical Domain >=95%", "its own denominator" | **conditional on ADR-001 acceptance.** Firm baseline: the applied critical pairs only. governance and module-catalog stay pending ADR-001 R1. |
| T137-c | Application ≥85% | "Application >=85%" | yes |
| T137-d | Each critical Application scope ≥95%, own denominator | "critical Application >=95%" | **conditional on ADR-001 acceptance**, for the firm baseline. Requires the 11 lines for configuration and notification. governance and module-catalog pending R1. |
| T137-e | Infrastructure ≥70% | "Infrastructure >=70%" | yes |
| T137-f | Presentation ≥60% | "Presentation >=60%" | yes |
| T137-g | Each generated feature's **unit tests** ≥85% | "each generated feature's unit tests >=85%" | **no.** Needs ADR-002 R1/R2 (R3 below) and a unit-only coverage run (`package.json`/`ci.yml`, prohibited) |
| T137-h | Machine-readable report: per scope `id`, `classification`, `gating`, `files`, `covered`, `total`, metric, `threshold`, `passed`. This field set is a **reversible design decision** of ADR-001, not a normative text requirement. The normative minimum is FR-121 "identify each measured scope and coverage metric" plus T137 "machine-readable report, pass/fail result". | as stated | conditional on ADR-001 acceptance (`evidence/reports/coverage-report.json`, regenerated only by `run-coverage-tests.ps1`) |
| T137-i | No cross-layer averaging (T137 "Prohibit cross-layer averaging") **and no cross-scope averaging**. The latter is derived from FR-121 "at least 95% for each critical Domain or Application scope" and SC-073 "each critical Domain or Application scope at least 95%". | as stated | conditional on ADR-001 acceptance (removes the aggregated critical bucket) |
| T137-j | No blanket thresholds: no single 95% over all security code (FR-121.09), no overall generated-feature percentage (FR-121.11), no percentage per test type (FR-121.16) | "Prohibit [...] blanket thresholds" | yes (negative tests) |
| T137-k | Missing threshold, missing report or missing/zero-denominator scope ⇒ FAIL | "any missing/failed threshold blocks CI" (G12 resolved as fail-closed, ADR-001 rule 2) | conditional on ADR-001 acceptance |
| T137-l | The CI block runs in `.github/workflows/ci.yml` on the **same** measurement that the report certifies | "CI block", "in `.github/workflows/ci.yml`" | **no.** `ci.yml` is prohibited in R6e. The CI-vs-official mismatch (`npm run test:coverage` without integration suites vs `run-coverage-tests.ps1`) remains. |
| T137-m | Evidence of a real CI run (remote) | "CI block" | **no.** Needs a human push. |

### Not in T137

- FR-121.14 / FR-121.15 and SC-073.08 / SC-073.09 (suites and boundary gates) belong to T005.
- The completeness audit belongs to T145.
- T137 alone can therefore never move FR-121 or SC-073 to PROVEN. ADR-005 lists the clause-level tests.

## Consequences

- **The R6e result for T137 is partial.**
  - At most: "implementation correspondence: a, c, e, f, j present; b, d, h, i, k present only if ADR-001 is accepted; g, l, m pending".
  - It cannot be closed: g, l and m depend on files outside the marco or on human action, and checkboxes are N3.
  - "Partial" does **not** mean that CI already blocks per scope in the measurement CI uses. The existing `coverage-thresholds` job (`ci.yml:56-57`) will run the updated script, but on the reduced measurement. Equivalence with the official measurement (T137-l) stays pending, and no claim of a full CI block may be made.
- The register rows `defect-register.md:275` and `:306` cite the stale locator `tasks.md:416` for T137 (the real line is 441), and `tasks.md:424` for T145 marked `[x]` (the real line is 449, and the box is `[ ]`). They also cite `.github/workflows/ci.yml:41` (the coverage job is at `:46-57`).
  - The developer corrects these in those two rows only.
  - This edit **is authorized** by marco R6e: STATE.md permits "evidence/reports/defect-register.md SÓ as linhas e cláusulas de FR-121/SC-073" (`STATE.md:26-27`).
- Since `ci.yml` cannot be touched, the per-scope gate in CI runs on the reduced measurement (`npm run test:coverage`). Per-scope critical numbers in CI may fall below 95% even when the official report passes. This is a real risk of red CI after the ADR-001 switch, and must be reported, not masked.
- **Decision boundary.** Everything marked conditional or "no" above (ADR-001 acceptance and R1–R6; ADR-002 R1–R3; R1–R3 below) is escalated to the coordinator, who routes it to the human. The developer does not pick an option.

## Reversibility

High (documentary scope decision). Moving T137 to O2 would duplicate T005/T145 and is not recommended.

## Impact on tasks and gates

- T137 `[ ]` stays open (N3).
- T005 `[ ]` keeps FR-121.14/.15 and SC-073.08/.09.
- T145 `[ ]` must audit T137-a…k against the manifest.
- Gate: `coverage-thresholds` job (`ci.yml:46-57`), unchanged in R6e.
- Proposal to file (developer or next marco): align the CI coverage measurement with `run-coverage-tests.ps1` (services plus integration suites) and add a unit-only run.

## Required tests (new under `tests/governance/**`; they execute the real scripts against fixture summaries, not the `src/` helper)

- `tests/governance/coverage-threshold-independence.test.ts` (T137-a…f, i). Lower one scope at a time below its target and assert that the script exits ≠0 naming only that scope (BRIEF AC-2). Include the averaging negative from ADR-001.
- `tests/governance/coverage-report-shape.test.ts` (T137-h): every report entry has `id`, `files`, `covered`, `total`, `metric`, `threshold`, `passed`.
- `tests/governance/coverage-scope-manifest.test.ts` (T137-k; ADR-001): missing scope, zero denominator, missing summary file ⇒ FAIL.
- `tests/governance/coverage-no-blanket-threshold.test.ts` (T137-j): no 95% scope matches security paths outside critical scopes; no overall generated-feature gate; no threshold keyed by test type.

## REQUER_HUMANO

- R1: authorize changing `.github/workflows/ci.yml` (and `package.json`/`run-coverage-tests.ps1`) in a later marco, so CI measures the same suites as the official report and runs unit-only coverage (T137-g, T137-l).
- R2: push and remote CI run (T137-m).
- R3: choose O2a / O2c / both for "generated feature" (ADR-002 R1) and its denominator (ADR-002 R2). T137-g cannot be specified without it.
