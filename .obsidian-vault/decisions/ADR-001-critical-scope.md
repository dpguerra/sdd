---
title: Critical scope definition and per-context × per-layer coverage-scope manifest
date: 2026-12-01
status: proposed
---

# ADR: Critical scope definition and per-context × per-layer coverage-scope manifest

Status: PROPOSED
Marco: R6e (N2), Phase 2. Author: architect. Revision: Phase 3 round 1, after the reviewer's ADR-001 FAIL (B1 BLOCKING; N1–N4).

Addresses BRIEF-R6e gaps G3, G8 and G12 and, provisionally, G4 and G9. It does **not** resolve G1. Classifying a scope without a literal anchor stays REQUER_HUMANO (R1, R3, R4).

## Normative clauses (quoted literally)

- FR-121 (`spec.md:796`): "CI MUST verify the Constitution's test-coverage targets separately: Domain and Application each at least 85%, and at least 95% for each critical Domain or Application scope; Infrastructure at least 70%; and Presentation at least 60%. Security and authorization code in critical Domain or Application scope is subject to that scope's 95% target; no blanket 95% target applies to all security or authorization code regardless of layer or classification. [...] CI reports MUST identify each measured scope and coverage metric and MUST fail when any applicable target is missed. Unit, integration, contract, architecture, and end-to-end tests MUST verify applicable business rules and constitutional boundaries, including critical security and authorization paths; [...]"
- SC-073 (`spec.md:964`): "CI verifies each constitutional target independently: Domain and Application each at least 85%, each critical Domain or Application scope at least 95%, Infrastructure at least 70%, Presentation at least 60%, and unit-test coverage for every generated feature at least 85%. [...]"
- T137 (`tasks.md:441`): "Enforce each Constitution v2.4.1 coverage threshold independently with its own denominator, machine-readable report, pass/fail result, and CI block: Domain >=85%, critical Domain >=95%, Application >=85%, critical Application >=95%, Infrastructure >=70%, Presentation >=60%, and each generated feature's unit tests >=85%. Prohibit cross-layer averaging and blanket thresholds; any missing/failed threshold blocks CI independently of all other percentages in `.github/workflows/ci.yml` (FR-121, SC-073)"
- Constitution v2.4.1 (`.specify/memory/constitution.md:3` "Version: 2.4.1"), Coverage Targets (`constitution.md:1612-1619`):
  `| Domain | 85% | 95% |`, `| Application | 85% | 95% |`, `| Infrastructure | 70% | - |`, `| Presentation | 60% | - |` (columns `| Layer | Minimum | Critical |`). The term "Critical" is not defined there.
- Textual anchors for "critical":
  - `spec.md:115`: "IAM is critical for security and operational governance. Without user management and RBAC, the platform cannot enforce multi-tenancy boundaries or authorization."
  - SC-015 (`spec.md:891`): "All critical and sensitive operations emit immutable audit logs, including tenant/user creation, module installation, standards changes, and applicable authentication and configuration events; audit retention is seven years."
  - FR-121 (above): "critical security and authorization paths".
  - `spec.md:678` (FR-032 "critical infrastructure settings") and `spec.md:260` concern configuration values, not coverage scopes. They are **not** used as anchors.

## Context

- Neither FR-121, SC-073 nor the Constitution defines "critical scope" (G1), the unit of a "scope" (G3), the metric (G4) or the denominator (G8).
- Both `scripts/check-coverage-thresholds.mjs:4-12` and `scripts/write-real-coverage-report.mjs:11-19` hardcode `criticalContexts = [identity-access, tenant, audit, event-bus, api-publication, notification, configuration]`.
- Both scripts merge all critical contexts into one `critical Domain` and one `critical Application` scope (`check-coverage-thresholds.mjs:28-36`, `aggregate`). This averages across scopes: notification/application at 91.87% and configuration/application at 93.49% are hidden inside a combined "critical Application" of 96.19%. That contradicts "at least 95% for each critical Domain or Application scope".
- `write-real-coverage-report.mjs:94` sets `criticalSubsetAuthority: 'scope decision, owner-approved'`. No approval record exists (R6d-3; label introduced in commits 71df0be/9b76d0e).
- governance and module-catalog are outside the list, with no recorded justification (R6d-3).
- A zero denominator currently evaluates as 0% (FAIL). audit has no `domain/` files.
- Several measured files match none of the layer patterns in `check-coverage-thresholds.mjs:28-36`:
  - `src/main.ts` (256 lines)
  - `packages/cli/**` (65 lines; `module-scaffold.ts` 0/22)
  - `src/contexts/identity-access/contracts/session-status.ts` (1 line)
  - `src/shared/observability/**` (131 lines)
  - `scripts/*.mjs` (684 lines, 0%)
  - `packages/extension-sdk/**`: only in the provisional "generated feature" scope (ADR-002)
- `src/shared/{domain,application}` count toward the general layers (`/domain/`, `/application/`) but belong to no context.

### Measurement baseline (verified per file, Phase 3)

Source: `coverage/coverage-summary.json`, the file that `check-coverage-thresholds.mjs` reads (`:14-15`). Each figure below was re-added per file from that summary. Metric: lines.

Comparison with `evidence/reports/coverage-report.json`:

- The per-file sums of the seven current critical contexts give critical Application 2374/2468 = 96.19% and critical Domain 100%.
- These equal the `critical Application` and `critical Domain` layer values in the report.
- No other field was compared, and no hash comparison was made. Identity of the two files is **not** asserted.
- **HEAD advance (attribution corrected, N-A).** The source is the coordinator/developer report from the integrity check, not the reviewer. That report says `git diff f9ef7dd..HEAD` outside the vault shows only `.github/agents/*.agent.md` and `.github/copilot-instructions.md`, in commits `e80a53e` and `9cb36df`, both human commits.
  - None of those paths is a coverage input (`src/`, `tests/`, `scripts/`, `coverage/`), so the figures above are unaffected **if** the report is accurate.
  - The architect has no shell and has not reproduced the diff. The developer must record the summary/report hashes before any regeneration.

| Context | Domain covered/total (%) | Application covered/total (%) | Application margin vs 95% (lines) |
|---|---|---|---|
| identity-access | 119/119 (100) | 508/534 (95.13) | **0** (needs 508) |
| tenant | 65/65 (100) | 511/519 (98.46) | +17 (needs 494) |
| audit | no files (absent) | 177/177 (100) | +8 (needs 169) |
| event-bus | 135/135 (100) | 418/439 (95.22) | **0** (needs 418) |
| api-publication | 77/77 (100) | 376/384 (97.92) | +11 (needs 365) |
| notification | 165/165 (100) | 226/246 (**91.87**) | −8 (needs 234) |
| configuration | 32/32 (100) | 158/169 (**93.49**) | −3 (needs 161) |
| governance | 34/72 (**47.22**) | 856/988 (**86.64**) | −83 (needs 939) |
| module-catalog | 23/29 (**79.31**) | 603/679 (**88.81**) | −43 (needs 646) |
| src/shared (no context) | 9/9 (100) | 367/399 (91.98) | −13 (needs 380), if ever made critical |

Per-file sums used for the verification:

| Scope | Files (covered/total) | Sum |
|---|---|---|
| identity-access/application | authenticate-user 45/47; bootstrap-tenant-admin 122/130; normalization 1/1; platform-operator-policy 13/14; session-lifecycle 35/40; commands/manage-tenant-users 198/198; developer-credentials/manage-credentials 75/83; ports/session-status 19/21 | 508/534 |
| event-bus/application | deliver-integration-event 79/79; delivery-policy 94/100; event-registry 25/27; publish-tenant-event 134/139; subscription-lifecycle 33/39; validate-event-context 53/55 | 418/439 |
| tenant/application | delegated-administration 106/106; request-child-provisioning 238/246; tenant-lifecycle 167/167 | 511/519 |
| audit/application | record-identity-audit 38/38; tenant-audit 139/139 | 177/177 |
| api-publication/application | canonical-api-resolution 23/31; publication-service 278/278; validate-api-declaration 75/75 | 376/384 |
| src/shared/application | canonical-capability-invoker 170/192; register-contexts 26/26; error-hierarchy 38/40; persistence-ports 6/6; request-context 60/62; comparison-keys 6/6; request-validation 61/67 | 367/399 |

Ports with 0 lines (e.g. `audit/application/ports/audit-writer.ts`) add nothing to the denominators. No divergence from the earlier figures was found.

## Options

- **O1 – Scope unit**
  - O1a: one aggregated "critical" bucket per layer (status quo). Rejected: it averages across scopes.
  - O1b: context × layer (`src/contexts/<ctx>/{domain,application}`). Recommended.
  - O1c: per file or per use case. More precise, but there is no anchor for file granularity, and many entries would carry tiny denominators.
- **O2 – Classification source**
  - O2a: hardcoded array in two scripts (status quo). Rejected: duplicated and without authority.
  - O2b: one versioned manifest, read by both scripts. Recommended.
  - O2c: code annotations. Rejected: requires `src/**` changes, which are prohibited in R6e.
- **O3 – Classification rule**
  - O3a: status-quo list.
  - O3b: textual-anchor rule. A context × layer is critical when the spec qualifies the context **as a whole** as critical, or when it is the mechanism of a critical requirement as a whole (`spec.md:115`; SC-015 audit/configuration/tenant-user creation; FR-121 "critical security and authorization paths"). An anchor that names a single operation inside a broader context does not make the whole context critical; that case goes to REQUER_HUMANO.
  - O3c: every context critical. Rejected: inflates scope without a basis and approaches the blanket rule that FR-121 prohibits.
- **O4 – Zero denominator**
  - O4a: FAIL (status quo).
  - O4b: declared-absent entry, recorded explicitly and never measured.

## Decision

### 1. Scope unit (O1b)

- A **critical scope** is one *context × layer* pair, for the Domain and Application layers only. Example: `src/contexts/notification/application/**`.
- Each pair is measured with **its own numerator and denominator**.
- Critical scopes are never aggregated with one another or with the general layer scope.
- The general layer scopes (Domain ≥85, Application ≥85, Infrastructure ≥70, Presentation ≥60) remain as separate entries. Critical scopes do not replace them.
- Infrastructure and Presentation have no critical column in the Constitution (`-`). No critical scope exists for them.

### 2. Manifest (O2b)

**Path:** `scripts/coverage-scopes.manifest.json`. It lives in `scripts/` because both consuming scripts are there and STATE R6e authorizes that location.

The manifest is the single source for both `scripts/check-coverage-thresholds.mjs` and `scripts/write-real-coverage-report.mjs`. Both hardcoded `criticalContexts` arrays are removed.

Format (JSON, normative fields). The format is a reversible design decision.

```json
{
  "schemaVersion": 1,
  "constitutionVersion": "2.4.1",
  "decision": "ADR-001-critical-scope (PROPOSED)",
  "gatingMetric": "lines",
  "gatingMetricStatus": "provisional until ADR-001 R2",
  "reportedMetrics": ["lines", "branches", "functions", "statements"],
  "generalScopes": [
    { "id": "layer:domain", "layer": "domain", "threshold": 85, "match": ["/domain/"] },
    { "id": "layer:application", "layer": "application", "threshold": 85, "match": ["/application/"] },
    { "id": "layer:infrastructure", "layer": "infrastructure", "threshold": 70, "match": ["/infrastructure/"] },
    { "id": "layer:presentation", "layer": "presentation", "threshold": 60, "match": ["/presentation/", "/channels/"] }
  ],
  "appliedCriticalBaseline": [
    "identity-access:domain", "identity-access:application",
    "tenant:domain", "tenant:application",
    "audit:application",
    "event-bus:domain", "event-bus:application",
    "api-publication:domain", "api-publication:application",
    "notification:domain", "notification:application",
    "configuration:domain", "configuration:application"
  ],
  "contextScopes": [
    {
      "id": "critical:notification:application",
      "context": "notification",
      "layer": "application",
      "path": "src/contexts/notification/application/",
      "classification": "critical",
      "gating": true,
      "threshold": 95,
      "anchor": "<literal citation file:line, or 'none – applied status quo'>",
      "authority": "ADR-001 (PROPOSED) | REQUER_HUMANO R3"
    },
    {
      "id": "pending:governance:application",
      "context": "governance",
      "layer": "application",
      "path": "src/contexts/governance/application/",
      "classification": "pending-human",
      "gating": false,
      "threshold": 95,
      "authority": "REQUER_HUMANO R1 (ADR-001)",
      "note": "reported per scope, not gated at 95% until R1; still counted in general Application ≥85%"
    },
    {
      "id": "absent:audit:domain",
      "context": "audit",
      "layer": "domain",
      "classification": "absent",
      "reason": "no src/contexts/audit/domain files"
    }
  ],
  "sharedScopes": [
    { "id": "shared:application", "path": "src/shared/application/", "layer": "application", "classification": "non-critical", "gating": false, "authority": "REQUER_HUMANO R4", "note": "counted only in general Application ≥85%" },
    { "id": "shared:domain", "path": "src/shared/domain/", "layer": "domain", "classification": "non-critical", "gating": false, "authority": "ADR-001 (PROPOSED)" }
  ],
  "unmappedFiles": [
    { "path": "src/main.ts", "status": "REQUER_HUMANO R5", "reason": "G9: layer for composition root not defined" },
    { "path": "packages/cli/", "status": "REQUER_HUMANO R5", "reason": "G9" },
    { "path": "src/contexts/identity-access/contracts/", "status": "REQUER_HUMANO R5", "reason": "G9: 'contracts' is not a constitutional layer" },
    { "path": "src/shared/observability/", "status": "REQUER_HUMANO R5", "reason": "G9" },
    { "path": "packages/extension-sdk/", "status": "provisional generated-feature scope only (ADR-002)", "reason": "G9" },
    { "path": "scripts/", "status": "REQUER_HUMANO R5", "reason": "tooling is measured but is not product code" }
  ]
}
```

### 3. Fail-closed rules for the scripts

1. Every `src/contexts/<ctx>/{domain,application}` directory found in the coverage summary must have exactly one `contextScopes` entry: `critical`, `pending-human`, `non-critical` or `absent`. A missing entry fails CI.
2. A `critical` entry whose denominator is 0 fails CI. `absent` is permitted only when no file exists for that pair. If a file later appears under an `absent` pair, CI fails until the entry is reclassified (O4b with a guard).
3. A threshold field below the Constitution values (85/95/70/60) fails CI. The manifest cannot lower a target.
4. Every measured file must belong to a layer scope or a `sharedScopes` entry, or appear in `unmappedFiles`. An unlisted unmapped file fails CI. A file listed in `unmappedFiles` is reported as `unmapped` only. It never produces `passed: true`, never counts toward any scope's numerator or denominator, and is never reported as "approved".
5. The report contains one entry per general scope, per critical scope, per pending-human scope and per shared scope: `id`, `classification`, `gating`, `files[]`, `covered`, `total`, metric, `threshold`, `passed`. Pending-human and shared entries are informational: they are reported but `gating: false`.
6. **Applied-critical-baseline guard (N1).**
   - Every pair in `appliedCriticalBaseline` must be `classification: critical` and `gating: true`. If any pair becomes `non-critical`, `pending-human` or `absent`, or disappears, CI fails.
   - The baseline is the seven contexts the scripts enforce today (`check-coverage-thresholds.mjs:4-12`), on both layers, except audit/domain, which has no files.
   - The same list is frozen as a constant in `tests/governance/coverage-scope-manifest.test.ts`. Removing a pair requires editing both the manifest and the test, and is permitted only with recorded human approval (N3: critical → non-critical is a relaxation).
   - Adding pairs is allowed by an accepted ADR.

### 4. Classification (O3b only where the literal anchor covers the whole scope; status quo kept; everything else REQUER_HUMANO)

| Context | Domain | Application | Classification | Anchor / justification |
|---|---|---|---|---|
| identity-access | critical | critical | anchored; applied baseline | `spec.md:115` "IAM is critical for security"; SC-015 "user creation", "authentication"; FR-121 "critical security and authorization paths" |
| tenant | critical | critical | anchored; applied baseline | SC-015 "tenant/user creation"; tenant isolation is an authorization path (FR-121) |
| audit | **absent** | critical | anchored; applied baseline | SC-015 "immutable audit logs" for "critical and sensitive operations"; audit records those operations |
| configuration | critical | critical | anchored; applied baseline | SC-015 "applicable [...] configuration events" |
| event-bus | critical | critical | **applied baseline, no literal anchor – REQUER_HUMANO R3** | FR-061 ("Event publication [...] MUST preserve applicable authentication, authorization, policy evaluation, tenant isolation") is an authorization path but is not qualified as critical. Kept, because declassifying would relax a 95% target currently applied (N3). |
| api-publication | critical | critical | **applied baseline, no literal anchor – REQUER_HUMANO R3** | No literal anchor. Kept for the same N3 reason. |
| notification | critical | critical | **applied baseline, no literal anchor – REQUER_HUMANO R3** | No literal anchor (SC-082 lists controls but does not say "critical"). Kept for the same N3 reason. |
| governance | pending-human | pending-human | **provisional – REQUER_HUMANO R1**, not gated at 95% | SC-015 (`spec.md:891`) is about **emitting audit logs**, not coverage scopes, and names only the operation "standards changes". At most `publish-standards.ts` and `standards-lifecycle.ts` would be anchored. The missing lines are mostly in unanchored files (`capability-port.ts`, `data-ownership.ts`, `compliance-assessment.ts`, `architecture-certification.ts`, …). Declaring the whole context critical would contradict the rejection of O3c. |
| module-catalog | pending-human | pending-human | **provisional – REQUER_HUMANO R1**, not gated at 95% | Same reasoning. SC-015 "module installation" anchors at most `module-lifecycle.ts` and `tenant-module-enablement.ts`, not `refresh-module-template.ts`, `scaffold-*`, `manifest-validation.ts` or `module-catalog-models.ts`. |
| `src/shared/application` | — | non-critical (`sharedScopes`) | **REQUER_HUMANO R4** | Contains `security/request-context.ts` and `canonical-capability-invoker.ts` (authorization path, FR-058). The scope is not a bounded context. FR-121 forbids a blanket 95% for security code "regardless of layer or classification". Counted only in general Application ≥85%. Promoting it would add 13 lines (367/399 → 380). |
| `src/shared/domain` | non-critical (`sharedScopes`) | — | — | Error primitive only (`domain-error.ts`). |

governance and module-catalog were never in the applied critical list. Leaving them `pending-human` therefore lowers no target. Their per-scope percentages are reported, so the gap stays visible. R1 decides whether they become critical as whole contexts, as file-level sub-scopes for the SC-015 operations only (which would need an O1c exception), or stay non-critical.

The label `criticalSubsetAuthority: 'scope decision, owner-approved'` (`write-real-coverage-report.mjs:94`) is replaced by `"ADR-001-critical-scope (PROPOSED); no recorded owner approval"`. It is not removed silently.

### 5. Metric (G4) – provisional

- **Lines** stays the gating metric **provisionally**, until R2. This is the status quo (`check-coverage-thresholds.mjs:62`, `measured = totals.line`).
- Branches, functions and statements are reported per scope but do not gate.
- Whether branches or other metrics must also gate changes the meaning of the threshold: **REQUER_HUMANO (R2)**. Until then, every PASS in the report is labelled `metric: lines (provisional)`.

### 6. No exceptions

Any **gating** critical scope below 95% requires **new unit tests** under `tests/unit/**`. Exclusions, lowered thresholds, `/* c8 ignore */` or `coverage.exclude` additions are not allowed (N3).

### 7. Phase 5 boundary: what the developer may implement without a human decision

**Firm baseline (implementable in R6e):**

1. Create `scripts/coverage-scopes.manifest.json` with:
   - the four general scopes;
   - the **13 applied critical pairs** (seven contexts × Domain/Application, minus audit/domain, which is `absent`);
   - governance/module-catalog as `pending-human` (`gating: false`);
   - `sharedScopes`, `unmappedFiles` and `appliedCriticalBaseline`.
2. Change both scripts to read the manifest and to evaluate **each** critical pair with its own denominator. This removes the aggregated `critical Domain` / `critical Application` buckets (literal FR-121 "each critical [...] scope"; tightening only). Apply fail-closed rules 1–6.
3. Write the unit tests for the **11 lines**: configuration/application +3, notification/application +8. These must land **before or together with** step 2; otherwise CI turns red on the per-scope split.
4. Allow **zero regression** in the other baseline pairs:
   - identity-access/application and event-bus/application have margin 0, so any new uncovered line there fails;
   - tenant (+17), api-publication (+11) and audit (+8) must stay ≥95%.
5. In `scripts/write-real-coverage-report.mjs:94`, replace `criticalSubsetAuthority: 'scope decision, owner-approved'` with the text defined in §4: `"ADR-001-critical-scope (PROPOSED); no recorded owner approval"`. Recording an actual approval is R6 and stays with the human.
6. Write the governance tests in "Required tests" below.

**Blocked (requires a human decision; do not implement):**

- B-R1: gating governance and module-catalog at 95% and the 166 lines (+35, +83, +5, +43).
- B-R2: gating branches or any metric other than lines.
- B-R3: any change of classification for event-bus, api-publication or notification (removal is N3; ratification is R3).
- B-R4: promoting `src/shared/application` to critical.
- B-R5: assigning a layer to any `unmappedFiles` entry.
- Generated-feature scope changes (ADR-002).
- `ci.yml`, `package.json` and `run-coverage-tests.ps1` changes (ADR-003).

## Lines that require new unit tests (lines metric, ceil(0.95 × total))

### Firm baseline (applied critical scopes; implementable in R6e)

| Critical scope | Covered/total | Needed | Missing | Files with uncovered lines (covered/total) |
|---|---|---|---|---|
| configuration/application | 158/169 | 161 | **3** | `apply-configuration.ts` 96/107 (all 11 uncovered lines are here; `tenant-settings.ts` is 62/62) |
| notification/application | 226/246 | 234 | **8** | `submit-notification-intent.ts` 117/129; `validate-notification-template.ts` 38/44; `notification-operations.ts` 18/20 |
| identity-access/application | 508/534 | 508 | 0 (margin 0) | Passing exactly at threshold; no regression permitted. The uncovered lines in `session-lifecycle.ts` 35/40, `bootstrap-tenant-admin.ts` 122/130, `manage-credentials.ts` 75/83 and `ports/session-status.ts` 19/21 are recommended (not required) to remove the zero margin. |
| event-bus/application | 418/439 | 418 | 0 (margin 0) | Passing exactly at threshold; no regression permitted (`subscription-lifecycle.ts` 33/39, `delivery-policy.ts` 94/100). |
| tenant / api-publication / audit application; all baseline Domain pairs | — | — | 0 | Passing; margins +17 / +11 / +8. Domain pairs are at 100%. |

Firm total: **11 newly covered lines**.

### Conditional on R1 (blocked; do not implement before the human decision)

| Pending scope | Covered/total | Needed | Missing | Files with uncovered lines (covered/total) |
|---|---|---|---|---|
| governance/domain | 34/72 | 69 | 35 | `capability-port.ts` 0/28; `data-ownership.ts` 15/25 (`standards-models.ts` 19/19) |
| governance/application | 856/988 | 939 | 83 | `compliance-assessment.ts` 30/51; `architecture-certification.ts` 156/187; `module-data-declaration-validation.ts` 70/88; `data-sovereignty-certification.ts` 138/152; `standards-lifecycle.ts` 52/62; `deployment-readiness.ts` 26/34; `notification-certification.ts` 32/40; `publish-standards.ts` 28/34; `persistence-safety-certification.ts` 17/21; `coverage-enforcement.ts` 20/23; others per R6d-3 |
| module-catalog/domain | 23/29 | 28 | 5 | `module-catalog-models.ts` 23/29 |
| module-catalog/application | 603/679 | 646 | 43 | `refresh-module-template.ts` 30/48; `manifest-validation.ts` 66/78; `scaffold-validation.ts` 65/77; `submission-lifecycle.ts` 84/96; `module-lifecycle.ts` 105/116; `scaffold-module.ts` 32/36; `tenant-module-enablement.ts` 19/23; `catalog-queries.ts` 59/62 |

Conditional total: **166 lines**. This is a whole-context figure; a file-level R1 outcome would be smaller.

**Exact line numbers are not available.** The repository holds only `coverage/coverage-summary.json`; no `coverage-final.json` or `lcov.info` exists. The developer must produce a per-line report without altering versioned files. For example, run the official measurement with an additional `json`/`lcov` reporter passed on the command line. Then attach the uncovered-line list per file above to the R6e report before writing tests. The tests must assert behaviour, not just execute lines; a test that only touches lines does not count as evidence.

## Consequences

- With the firm baseline, CI turns red on the per-scope split until configuration (+3) and notification (+8) are covered. These two scopes are hidden today by the aggregated "critical Application" (96.19%). This is the honest result of FR-121 "MUST fail when any applicable target is missed".
- Sequence: tests first, then the per-scope switch. The switch must not be merged while red without the human's knowledge.
- governance and module-catalog remain visible but not gated at 95% until R1. They are still inside the general Domain/Application ≥85% layers, unchanged.
- The two scripts lose their duplicated hardcoded lists. The applied baseline is protected by guard rule 6.
- Per-scope reporting exposes margins of 0 lines (identity-access, event-bus application), so any regression fails immediately.
- `evidence/reports/coverage-report.json` changes shape. It must be regenerated only by `scripts/run-coverage-tests.ps1` (STATE), and its protected hash will change. The developer records before/after hashes.
- The CI measurement (`npm run test:coverage`, `ci.yml:46-57`, without integration suites) differs from the official one (`run-coverage-tests.ps1`). Per-scope results in CI may therefore be lower than those in the official report; see ADR-003 (gap, outside the marco).

## Reversibility

- High. The manifest is one data file plus script reading.
- Reclassifying a scope from critical to non-critical, pending-human or absent is a relaxation: N3 (human only), enforced by guard rule 6.
- Reclassifying from pending-human or non-critical to critical requires R1 or R4 and an accepted ADR.

## Impact on tasks and gates

- T137 (`tasks.md:441`): this ADR provides the "own denominator" and scope definition. T137 remains `[ ]` (checkbox is N3).
- T145 (`tasks.md:449`): its completeness audit must read the manifest and fail on unclassified or zero-denominator scopes.
- FR-121 / SC-073 register rows (`defect-register.md:275`, `:306`) stay OPEN_TASK until ADR-005 tests are PROVEN.
- audit/application passes 95%, but all of its code (`tenant-audit.ts` 139 + `record-identity-audit.ts` 38) has no production caller (ADR-006). Its PASS is coverage, not wiring evidence.
- Gate: `coverage-thresholds` job (`ci.yml:46-57`), unchanged file.

## Required tests (new, `tests/governance/**` and `tests/unit/**`)

1. `tests/governance/coverage-scope-manifest.test.ts`
   - "classifies every src/contexts context × domain/application directory exactly once"
   - negative: "rejects a context directory missing from the manifest"
   - "rejects a critical scope with zero denominator"
   - "rejects a threshold below the constitutional value"
   - "rejects an unmapped measured file not listed in unmappedFiles"
   - negative (rule 4): "never reports an unmapped file as passed or approved and never counts it in any scope denominator", for both listed and unlisted unmapped files
   - negative (N1): "fails when any appliedCriticalBaseline pair is not critical and gating" (frozen constant of the 13 pairs)
   - "keeps pending-human and shared scopes reported but non-gating"
2. `tests/governance/coverage-threshold-independence.test.ts`
   - "fails a single critical scope below 95% while the aggregate of all critical scopes is ≥95%" (negative case for averaging; synthetic fixture)
   - "reports id, classification, gating, files, covered, total, metric, threshold and passed for every scope"
3. Unit tests under `tests/unit/configuration/**` and `tests/unit/notification/**` for the 11 firm-baseline lines. They are named per behaviour once the developer supplies line numbers. The 166 conditional lines wait for R1.

## REQUER_HUMANO

- R1: whether governance and module-catalog are critical (whole context, file-level SC-015 operations only, or not critical), and whether SC-015's operation list is an acceptable criterion for critical coverage scopes at all. Blocks 166 lines.
- R2: whether branches (or other metrics) also gate; "lines" is provisional until then.
- R3: ratify event-bus, api-publication and notification as critical. They have no textual anchor; they are kept only because removal is N3.
- R4: classification of `src/shared/application` (authorization path outside a bounded context); provisional `non-critical`.
- R5: layer mapping for every `unmappedFiles` entry (`src/main.ts`, `packages/cli/**`, `identity-access/contracts/`, `src/shared/observability/**`, `packages/extension-sdk/**`, `scripts/**`) (G9).
- R6: record (or refuse) the owner approval claimed by the `owner-approved` label.
