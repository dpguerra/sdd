---
title: Definition of "generated feature" for the ≥85% unit-test coverage target
date: 2026-12-01
status: proposed
---

# ADR: Definition of "generated feature" for the ≥85% unit-test coverage target

Status: PROPOSED
Marco: R6e (N2), Phase 2. Author: architect. Addresses BRIEF-R6e gaps G2, G11 and G14.

## Normative clauses (quoted literally)

- FR-121 (`spec.md:796`): "Every generated feature MUST include unit tests with at least 85% coverage as required by the Constitution; this unit-test requirement does not establish a separate overall code-coverage percentage."
- SC-073 (`spec.md:964`): "[...] and unit-test coverage for every generated feature at least 85%."
- T137 (`tasks.md:441`): "[...] and each generated feature's unit tests >=85%."
- Constitution v2.4.1, Code Generation Standards (`constitution.md:1945-1959`): "**Every generated feature SHALL include:** 1. Domain models (entities, aggregates, value objects) 2. Immutable Domain Events [...] 3. Application use cases (commands/queries, handlers) [...] 7. Transactional Outbox publication and idempotent at-least-once consumers [...] 8. Unit tests (minimum 85% coverage)". The section sits under "AI Agent Governance".
- US7 Scenario 10 (`spec.md:295`): "**Given** a generated feature has CI coverage results and required test results, **When** its quality gate runs, **Then** it rejects any constitutional coverage threshold or required contract, architecture, integration, or end-to-end test that fails, even when aggregate coverage is high."

## Context

The current "generated feature" scope (`check-coverage-thresholds.mjs:35`, `write-real-coverage-report.mjs:35`) matches any path containing `/packages/extension-sdk/` or `fixture`. Problems with it:

- It has no textual anchor.
- It mixes SDK library code with test fixtures.
- It is measured from **all** suites, not unit tests only.
- It aggregates everything into one scope instead of "each generated feature".

It currently reports 92.56% PASS (`evidence/reports/coverage-report.json`). That number is not evidence of FR-121.10 or SC-073.07.

What the text does fix:

- (a) The unit is a *feature*, and the target applies to *each* one.
- (b) Only **unit tests** count.
- (c) The threshold is ≥85%.
- (d) The target is not an overall percentage. "Whole repository" is therefore excluded as the meaning of a feature.
- (e) The Constitution's list (domain models, domain events, use cases, ports, infrastructure, contracts, Outbox, tests) describes a vertical slice of one bounded context. It does not describe a test fixture.

What the text does not fix:

- Which unit is "a feature".
- What makes it "generated": AI-agent generated, CLI scaffold generated, or every feature delivered under the agent-governed process.
- Against which code the 85% is measured (G11).

Infrastructure constraint: no unit-only coverage run exists. `npm run test:coverage` (`package.json:25`) and `scripts/run-coverage-tests.ps1` include non-unit suites. Creating a unit-only run requires changing `package.json`, `scripts/run-coverage-tests.ps1` or `.github/workflows/ci.yml`. In R6e, `package.json` and `ci.yml` are prohibited. `run-coverage-tests.ps1` is not in the R6e write list; it may only be executed.

## Options

| Option | Meaning | Anchor | Problem |
|---|---|---|---|
| O2a | Feature = bounded context `src/contexts/<ctx>/**` (all layers), measured with unit tests only | Constitution list items 1-7 describe a bounded-context slice; "Every generated feature" applied to code generated under AI Agent Governance | Treats every context as "generated". Whether hand-written contexts count is not stated. |
| O2b | Feature = spec-kit feature `specs/NNN-*/` | spec-kit terminology | The single feature 001 equals the whole platform. That is the overall percentage FR-121 explicitly excludes. **Rejected.** |
| O2c | Feature = module produced by the scaffolder (`module-catalog/application/scaffold-module.ts`, `packages/extension-sdk/src/scaffold/**`, `packages/cli/src/commands/module-scaffold.ts`), measured on the generated output | The literal sense of "generated" (FR-110 scaffolding) | The output lives outside this repo (product certification of third-party modules). There is nothing in this repo to measure except templates. This would be a certification rule (FR-051 family), not a CI gate on this repo. |
| O2d | Status quo: extension-sdk + fixtures | none | No anchor; mixes fixtures. **Rejected as evidence.** |

## Decision

1. **Recommended definition: O2a, provisional until R1/R2.**
   - Provisionally, a "generated feature" is a bounded context under `src/contexts/<ctx>/` (9 contexts today; see ADR-001).
   - The ≥85% target would be evaluated **per context**, using **unit tests only** (`tests/unit/**`), against the context's Domain + Application code.
   - Two elements depend on the human: `suite: unit` follows from the literal "unit tests" but its operational meaning (which directories count as unit) depends on R1; the Domain+Application denominator depends on R2.
   - Infrastructure and Presentation are excluded from the proposed denominator, because the Constitution's unit-test item targets domain models and use cases (items 1, 3; `constitution.md:1949`, `:1952`). Infrastructure is covered by item 9 (integration and contract tests).
   - **Dependency on ADR-001:** the entries live in the ADR-001 manifest (`scripts/coverage-scopes.manifest.json`) under a `generatedFeatures` section: one entry per context, threshold 85, `metric: lines (provisional, ADR-001 R2)`, `suite: unit`, `status: provisional – REQUER_HUMANO R1/R2`, `gating: false`. The section can exist only once that manifest exists. It does not gate until R1/R2 are answered and a unit-only run exists (R3).
2. **REQUER_HUMANO (R1, R2).** Choosing O2a vs O2c changes the meaning of FR-121.10 and SC-073.07. The architect cannot ratify it. Two sub-choices go to the human:
   - (i) O2a, O2c, or both (O2c as a module-certification rule);
   - (ii) whether the denominator is Domain+Application or all layers of the context.
3. **Status-quo scope (O2d).**
   - It is defined at `scripts/check-coverage-thresholds.mjs:35` and `scripts/write-real-coverage-report.mjs:35`.
   - It is kept in the scripts only as a provisional entry, so that removing a gate does not relax CI (N3).
   - It is renamed in the report to `generated feature (provisional, ADR-002 PROPOSED, not evidence)`.
   - It is not accepted as evidence for FR-121.10, FR-121.11 or SC-073.07.
   - It must not be presented as "each generated feature".
4. **Measurement change deferred.** The unit-only coverage run is not implementable in R6e. It needs a change to `package.json:25` (`test:coverage` runs unit plus 10 other suite directories), to `ci.yml:56`, or to `scripts/run-coverage-tests.ps1`. It goes to the next marco or a human proposal (R3).
   - **Only if this ADR is accepted**, the developer may produce an **informational** unit-only figure per context in R6e, by running Vitest from the command line without changing versioned files. That figure is attached to the report and is never used as gate or register evidence. While the ADR remains PROPOSED, no such run is required.

## Consequences

- FR-121.10, FR-121.11 and SC-073.07 remain **not PROVEN** in R6e regardless of the R1 answer.
- This ADR cannot be implemented before ADR-001's manifest exists. If ADR-001 is rejected, the `generatedFeatures` section needs another home, to be decided then.
- Under O2a, contexts with low unit-only coverage will appear. That coverage is unknown today: the official figures include e2e and integration suites. Expect new unit tests in addition to the 177 lines in ADR-001.
- No overall-percentage gate is created. FR-121.11 is respected by construction: per-context entries only, no aggregate.

## Reversibility

- High while PROPOSED. The definition is data in the manifest.
- Removing the provisional status-quo gate counts as a relaxation (N3).

## Impact on tasks and gates

- T137 (`tasks.md:441`): the "each generated feature's unit tests >=85%" part cannot be met in R6e. It is blocked by the unit-only measurement and the human choice.
- T145 (`tasks.md:449`): must verify one entry per generated feature and no overall gate.
- Gate: `coverage-thresholds` in `ci.yml`, which needs a unit-only coverage step (outside R6e).

## Required tests

These assume O2a. **If R1 chooses O2c** (or both), they change: entries become scaffolder-output modules, certified from generated artifacts (`packages/extension-sdk/src/scaffold/**`, `src/contexts/module-catalog/application/scaffold-module.ts`, FR-110 `spec.md:782`), and the tests move to module certification instead of the repository CI manifest.

- `tests/governance/coverage-generated-feature.test.ts`
  - "declares one generatedFeatures entry per src/contexts context with suite=unit and threshold 85"
  - negative: "fails one generated feature below 85% while all others pass"
  - negative (FR-121.11): "does not define an aggregate or overall generated-feature percentage gate"
  - "rejects a generated-feature measurement taken from non-unit suites"
  - These can be written against the manifest and a synthetic per-suite summary. Proof against real CI requires the unit-only run (R3).

## REQUER_HUMANO

- R1: unit of "generated feature" (O2a / O2c / both).
- R2: denominator (Domain+Application vs all layers of the context).
- R3: authorize a unit-only coverage run (`package.json` / `ci.yml` / `run-coverage-tests.ps1`) in a later marco.
