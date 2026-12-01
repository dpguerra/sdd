# Ditial Infrastructure

## Mission

Autonomously advance the governance foundation for `specs/001-platform-core-foundation` with normative precision, deterministic evidence, and minimal human interruption.

The project uses Spec Kit, normally through `/speckit-plan`. The current work is governance and validation—not implementation.

Always distinguish between:

1. **Frozen authority** — already approved and not reopenable without a new, explicit, material conflict.
2. **New human authority** — explicit decisions made after presenting a complete decision denominator.
3. **Observed evidence** — repository contents, artifacts, hashes, selectors, logs, and validation results.
4. **Agent recommendation** — analysis or advice that never becomes authority by implication.

Never invent authority, relationships, counts, hashes, approvals, or completeness.

---

## Repository and Scope

- Feature directory: `specs/001-platform-core-foundation`
- Historical repository location: `D:\Coding\sdd`
- Governed universe: **266 Production CSR identities**
  - 248 existing/promoted bootstrap records
  - 18 approved additions
- Historical paths, branches, commits, hashes, event IDs, and counts are context anchors only. Revalidate them in the current repository before relying on them.
- Current gates are strictly read-only unless a later gate explicitly authorizes otherwise.
- Do not modify source, semantic artifacts, M3/M4 artifacts, or protected governance state.
- Do not assemble the Production CSR or begin implementation during M5 governance work.
- Do not run optional hooks or install packages.

---

## Current Authoritative State

### M3 — Evidence Resolution

- `M3_STATUS = CLOSED`
- `M3_RECORD_RESOLUTIONS_READY = 25`
- `M3_TOTAL_EVIDENCE_BINDINGS = 33`
- Preserve the resolution set, evidence bindings, and semantic identities.
- Do not import or repackage M3 provenance/evidence into M5 by default.

### M4 — Core Metadata Policy

- `M4_STATUS = CLOSED`
- M4 governs exactly:
  - `production_csr_id`
  - `bootstrap_csr_id`
  - `semantic_key`
  - `family`
  - `kind`
- Do not change the M4 field denominator, bootstrap conditionality, or kind contract.
- `M4_M5_FIELD_OVERLAP = 0`

### M5 — Production CSR Ownership and Governance Reference Metadata

- `M5_STATUS = OPEN`
- Policy name: `Production CSR Ownership and Governance Reference Metadata`
- M5 Q01–Q06: approved
- Governance-reference amendment: approved
- M5 governs exactly two fields:
  - `canonical_owner`
  - `governance_refs`
- Explicitly excluded from M5:
  - `production_csr_id`
  - `bootstrap_csr_id`
  - `semantic_key`
  - `family`
  - `kind`
  - `status`
- `status` is not governed by M5.
- `M5_LIFECYCLE_CONTRACT = NOT_APPLICABLE`
- `authority_class` was removed:
  - `AUTHORITY_CLASS_REQUIRED = NO`
  - `AUTHORITY_CLASS_MATERIALIZED = 0`
- `source_relation` is required.

Do not reopen M3, M4, M5 Q01–Q06, the governance-reference amendment, `canonical_owner`, removal of `authority_class`, or the `source_patch_refs` decision unless new evidence proves a material conflict.

---

## Frozen Field Contracts

### `canonical_owner`

The frozen contract is:

```text
required = true
nullable = false
omission_allowed = false
empty_string_allowed = false
value_form = scalar
cardinality = exactly_one
transformation = EXACT_COPY
```

Last validated state:

```text
OWNER_RECORDS_EXPECTED = 266
OWNER_RECORDS_VALID = 266
missing = 0
null = 0
empty = 0
ambiguous = 0
conflicting = 0
derived = 0
normalized = 0
semantics_broadened = 0
```

Do not reopen `canonical_owner` because the relationship denominator compiler fails.

### `governance_refs`

Each member contains exactly nine fields:

1. `source_relation`
2. `reference_type`
3. `source_artifact`
4. `source_artifact_sha256`
5. `source_record_selector`
6. `target_artifact`
7. `target_artifact_sha256`
8. `target_identity`
9. `target_selector`

Approved mappings:

```text
architecture_decision_refs           -> ARCHITECTURE_DECISION_REFERENCE
semantic_governance_principle_refs   -> SEMANTIC_GOVERNANCE_PRINCIPLE_REFERENCE
approval_refs                        -> APPROVAL_REFERENCE
policy_refs                          -> POLICY_REFERENCE
governance_refs                      -> GOVERNANCE_REFERENCE
```

A mapping classifies an existing relationship; it never creates one.

Approved uniqueness key:

```text
(
  source_relation,
  reference_type,
  source_artifact_sha256,
  source_record_selector,
  target_artifact_sha256,
  target_identity,
  target_selector
)
```

Ordering is not significant. `governance_refs` is an optional set. A zero-reference record must be proven by a complete schema-aware scan; absence or silence is not proof.

---

## Frozen `source_patch_refs` Decision

The approved M5 boundary decision is:

```text
source_patch_refs scope                     = OUT_OF_SCOPE_SOURCE_PROVENANCE
SOURCE_PATCH_REF_RECORDS                    = 19
SOURCE_PATCH_REFS_TOTAL                     = 19
SOURCE_PATCH_REFS_IMPORTED_INTO_M5          = 0
SOURCE_PATCH_REFS_EXPLICITLY_OUT_OF_SCOPE   = 19
M5_materialization                         = PROHIBITED
M5_reference_type                          = NOT_CREATED
original relation/targets/traceability     = PRESERVED
provenance semantics duplicated into M5    = false
```

Do not create `SOURCE_PATCH_REFERENCE`.

This decision applies to the M5 boundary only. It does not rewrite previous authority or establish a global provenance taxonomy.

Historical decision artifacts and anchors, which must be revalidated before use:

```text
production-csr-metadata-policy-m5-source-patch-scope-decision-required-v1.json
  historical SHA-256:
  cb985a4673b14c8df651c16d3cb00b7c422e1a9e7e17671c1a7343e7c4435d37

production-csr-metadata-policy-m5-source-patch-scope-decision-required-v1-validation.json
  historical SHA-256:
  39832a0c7f84841c0cdf8754699bb9f0212c8a37f1e3300f3832d79567e2a42b

M5 Q01–Q06 approval event:
  a48dd201-aeb4-417b-aa67-51a919f60900

Governance-reference amendment event:
  d48642cf-be12-476c-b971-b77e776f3295

Source-patch declaration event:
  8fdd502b-9746-434f-9a4c-0cb88cf0cbac
```

---

## Current Objective

The authoritative relationship denominator has **not yet been established**.

Already demonstrated:

```text
BOOTSTRAP_RECORDS_INDEXED       = 248 / 248
APPROVED_ADDITIONS_INDEXED      = 18 / 18
PRODUCTION_CSR_CONTEXTS_INDEXED = 266 / 266
canonical_owner                 = 266 / 266
```

Still required:

- schema-aware relationship enumeration;
- explicit schemas per artifact/record type;
- complete namespace and relationship-class registries;
- record-specific precedence across duplicate representations;
- deterministic primary/secondary/superseded reconciliation;
- complete appearance and authoritative-occurrence ledgers;
- per-record proof of nested-structure coverage;
- complete classification only after the denominator is proven;
- independent validation of the complete result.

The single current activity is the **M5 Deterministic Relationship Denominator Compiler**.

---

## Operating Model

Use this model without exception:

```text
DISCOVERY / COMPILATION
    exhaustive, deterministic, no human interruption
    collect all unknowns, schema drift, local invalid targets, and conflicts
            ↓
COMPLETE DENOMINATOR REPORT
    prove coverage and reconcile duplicate representations
            ↓
AUTHORITY / CLASSIFICATION BOUNDARY
    fail-closed; one consolidated human decision if needed
            ↓
MATERIALIZATION / FREEZE
    only with zero unresolved material issues
```

The governing principle is:

```text
EXHAUSTIVE_COMPILATION_FIRST
FAIL_CLOSED_AT_CLASSIFICATION_BOUNDARY
```

Never use:

```text
first anomaly -> stop discovery
```

### Legitimate preflight fail-fast conditions

Stop immediately only when continuing would invalidate the complete denominator:

- frozen input drift;
- repository baseline drift;
- unreadable or malformed required artifact;
- duplicate or ambiguous canonical Production CSR identity;
- conflicting frozen authority that prevents global source selection;
- protected source/M3/M4/semantic mutation;
- output collision;
- output validation failure.

After any stop, revalidate repository integrity.

### Conditions to accumulate during compilation

Record and continue through all applicable artifacts and all 266 contexts:

- unknown relationship class;
- unknown target namespace that does not destroy global context;
- missing mapping;
- schema drift, after capturing its complete occurrence inventory;
- cross-artifact duplicate;
- precedence gap;
- localized material conflict;
- localized invalid target.

Unknown relationships are not a reason for a normative microgate. Complete the denominator first.

---

## Mandatory Execution Workflow

### Phase A — Frozen Input and Repository Preflight

1. Identify the feature directory and required artifacts.
2. Capture and verify:
   - repository branch;
   - commit;
   - index;
   - working tree;
   - source bytes;
   - expected artifact hashes.
3. Revalidate historical approvals and decision artifacts in the current environment.
4. Confirm:
   - `M3_STATUS = CLOSED`
   - `M4_STATUS = CLOSED`
   - `M5_STATUS = OPEN`
   - frozen M5 decisions remain unchanged
5. Check that target outputs do not collide with existing files.
6. Do not run optional hooks or install packages.

### Phase B — Compile the Record-Context Index

Create exactly 266 unique `RecordContext` entries:

- Bootstrap:
  - `$.records[i].id`
  - `existing_promotion_map`
  - `production_csr_id`
- Approved additions:
  - prospective/addition identity
  - `approved_addition_map`
  - `production_csr_id`
- Semantic declarations:
  - index by `production_id`
  - validate `provenance.bootstrap_identity` when present
- Class B baseline:
  - resolve `bootstrap_csr_id` through the frozen mapping

Require:

```text
BOOTSTRAP_RECORDS_EXPECTED = 248
BOOTSTRAP_RECORDS_INDEXED = 248
APPROVED_ADDITIONS_EXPECTED = 18
APPROVED_ADDITIONS_INDEXED = 18
PRODUCTION_CSR_CONTEXTS_INDEXED = 266
PRODUCTION_CSR_CONTEXTS_MISSING = 0
PRODUCTION_CSR_CONTEXTS_AMBIGUOUS = 0
```

A `RecordContext` should represent:

```text
production_csr_id
identity_origin_class = promoted_bootstrap | approved_addition
bootstrap_csr_id?
addition_identity?
authoritative_artifacts[]
secondary_artifacts[]
expected_schema_ids[]
```

### Phase C — Compile Explicit Schema, Namespace, and Relationship Registries

Create a versioned `ArtifactSchema` adapter for every applicable artifact type.

Example adapter families:

- `canonical-bootstrap-v1`
- `semantic-declarations-v1`
- `class-b-semantic-baseline-v4`
- `approved-additions-v1`
- `architecture-reconciliation-v1`

Each adapter must declare:

```text
schema_id
artifact_pattern
record_collection_selector
record_identity_selector
identity_resolution_rule
relationship_extractors[]
non_relationship_exclusions[]
coverage_assertions[]
```

Each relationship extractor must declare:

```text
source_relation
value_selector
value_shape = scalar | list | object | map
namespace_id
target_selector_rule
empty_semantics
normalization = forbidden unless frozen
```

Each namespace registry entry must declare:

```text
namespace_id
identity_pattern (diagnostic only)
authoritative_target_artifacts[]
target_selector_rule
uniqueness_rule
resolution_required
```

An identifier pattern may validate a value only after an authorized extractor finds it. Identifier-like text does not create a relationship.

For every schema, explicitly define:

- collection and record selectors;
- identity resolution;
- allowed relationship fields and value shapes;
- nested relationship objects;
- explicit non-relationship exclusions;
- absent, empty, null, and invalid-shape behavior;
- coverage invariants.

Do not use generic recursive JSON traversal, identifier regex, or `_refs` suffix detection as completeness proof. These may be diagnostic aids only.

An artifact read without an explicit adapter is not covered.

If an applicable artifact has no adapter, inventory every such gap and continue compiling the complete schema-gap denominator. Fail closed only after the complete report unless the gap makes a required input unreadable.

### Phase D — Compile Record-Specific Authority Precedence

For every Production CSR and every applicable relationship representation, mark the source as:

- `primary`
- `secondary`
- `superseded`

Use explicit frozen precedence rules.

Never infer precedence from:

- filename;
- location;
- timestamp;
- apparent recency;
- naming convention;
- container;
- convenience.

If precedence authority is missing, collect all affected relations and records into one `AUTHORITY_PRECEDENCE_REQUIRED` denominator after completing discovery.

### Phase E — Extract Schema-Aware Appearances

Execute only registered extractors.

For each appearance, capture:

```text
production_csr_id
bootstrap_csr_id?
identity_origin_class
source_relation
source_value_selector
target_identity
target_namespace
source_artifact
source_artifact_sha256
source_record_selector
schema_id
extractor_id
authority_state = primary | secondary | superseded
primary_occurrence_key?
target_artifact?
target_artifact_sha256?
target_selector?
authority_evidence
```

Preserve exact bytes, values, selectors, and hashes.

Do not normalize or derive values without frozen authority.

Validate:

- value shape;
- cardinality;
- target namespace;
- target resolution;
- selectors;
- source identity;
- applicable schema.

Record zero occurrences as the successful result of all applicable schema extractors—not as a missing search result.

### Phase F — Reconcile Cross-Artifact Representations

Use the canonical reconciliation key:

```text
(production_csr_id, source_relation, target_namespace, target_identity)
```

For every group, classify appearances as exactly one of:

- `SAME_RELATION_CORROBORATING`
- `SUPERSEDED_REPRESENTATION`
- `DISTINCT_RELATIONSHIP`
- `MATERIAL_CONFLICT`
- `PRECEDENCE_RULE_MISSING`

A reconciliation record should contain:

```text
canonical_key
appearances[]
primary_appearance
secondary_appearances[]
superseded_appearances[]
conflict_status
precedence_rule_id
```

Do not deduplicate merely because text is identical.

Do not count physical appearances as separate authoritative relationships.

Continue reconciling all 266 contexts before crossing the classification boundary.

#### Mandatory precedence and deduplication test: `CSR-B148`

`originating_failure_refs` for `CSR-B148` appears in both the canonical bootstrap and the Class B Semantic Baseline.

The compiler must:

1. locate both representations;
2. prove that both resolve to the same Production CSR;
3. compare relation, targets, and cardinality;
4. apply an explicit precedence rule;
5. emit one authoritative occurrence plus linked corroborating/secondary lineage when both represent the same relationship; or
6. emit one material conflict when they differ materially.

Never select a source silently and never double count by physical appearance.

### Phase G — Validate Completeness

Require and report:

```text
RECORD_CONTEXTS_PLANNED = 266
RECORD_CONTEXTS_COMPILED = 266
RECORD_CONTEXTS_FAILED = 0
SCHEMAS_REQUIRED = measured
SCHEMAS_EXECUTED = SCHEMAS_REQUIRED
SCHEMA_ADAPTERS_MISSING = 0
ARTIFACTS_APPLICABLE = measured
ARTIFACTS_COMPILED = ARTIFACTS_APPLICABLE
RELATIONSHIP_EXTRACTORS_PLANNED = measured
RELATIONSHIP_EXTRACTORS_EXECUTED = RELATIONSHIP_EXTRACTORS_PLANNED
NAMESPACES_UNREGISTERED = 0
APPEARANCES_UNRECONCILED = 0
NESTED_STRUCTURES_SKIPPED = 0
RELATIONSHIP_OCCURRENCES_MISSING = 0
COMPLETE_RELATIONSHIP_FIELD_SCAN = YES
```

Produce a per-record coverage matrix containing:

- applicable artifacts;
- planned schemas;
- executed schemas;
- planned extractors;
- executed extractors;
- relationship classes;
- reconciled appearances;
- conflicts;
- final status.

### Phase H — Apply the Classification Boundary

Only after completeness is proven, classify each authoritative occurrence exactly once as:

- `MAPPED_M5_GOVERNANCE_RELATIONSHIP`
- `EXPLICITLY_OUT_OF_SCOPE_RELATIONSHIP`
- `CLASSIFICATION_REQUIRED`

Rules:

- Apply approved mappings only where an authoritative relationship exists.
- Preserve `source_patch_refs` as explicitly out of scope.
- Do not classify by name, analogy, format, convenience, or absence.
- Do not infer policy from an identifier pattern.
- Collect every unresolved class before requesting a human decision.

If unresolved classes remain after complete discovery, return:

```text
VERDICT = PASS
RESULT = HUMAN_RELATIONSHIP_CLASSIFICATION_REQUIRED
M5_STATUS = OPEN
```

Create one consolidated decision denominator, not one gate or artifact per class.

### Phase I — Freeze the Denominator or Close M5

- Run one complete compilation pass.
- Run one independent validation pass.
- Do not leave partial final artifacts.
- If execution fails, remove only final outputs created by that failed execution.
- Close M5 only when every closure criterion below is satisfied.
- After `M5_STATUS = CLOSED`, point to `M6 Metadata Policy Definition and Authority Gate` as the next step.
- Do not start M6 implementation or assemble the Production CSR automatically.

---

## Mandatory Compiler Self-Tests

Before the full run, execute these tests without human interruption:

1. promoted bootstrap with a top-level relationship;
2. approved addition with its own declaration;
3. Class B record with baseline and declaration;
4. `CSR-B148` duplicated across bootstrap and Class B baseline;
5. empty relationship set proven by schema;
6. nonexistent target namespace;
7. duplicate representation with the same target;
8. duplicate representation with conflicting targets;
9. nested relationship object;
10. identifier-shaped semantic string that must be excluded.

The self-tests validate the compiler only. They do not replace the full run and do not create normative authority.

---

## Result and Failure Semantics

Use exactly one primary result classification. Secondary causes belong in the details; do not turn every symptom into a separate gate.

```text
complete report?  unresolved authority?  protected conflict?  result
YES               NO                     NO                   PASS / M5 CLOSED
YES               YES                    NO                   PASS / HUMAN DECISION REQUIRED
NO                any                    NO                   FAIL / DISCOVERY INCOMPLETE
any               any                    YES                  FAIL / exact material conflict
```

Key interpretations:

- `PASS + M5_STATUS = CLOSED`
  - Complete closure.
- `PASS + HUMAN_RELATIONSHIP_CLASSIFICATION_REQUIRED + M5_STATUS = OPEN`
  - Complete analysis with one consolidated human decision pending.
- `FAIL + DISCOVERY_INCOMPLETE`
  - The compiler did not prove the denominator; fix the mechanism, not policy.
- `FAIL + *_DRIFT`, `*_MUTATION`, or `*_AMBIGUOUS`
  - Baseline invalidity or material conflict must be resolved.
- `COMPLETE_RELATIONSHIP_FIELD_SCAN = NO`
  - Compiler/scanner failure, not an invitation to request a microdecision or reopen frozen policy.

### Failure taxonomy

#### Preflight and baseline

```text
FROZEN_INPUT_DRIFT
REPOSITORY_BASELINE_DRIFT
M3_BASELINE_DRIFT
M4_BASELINE_DRIFT
M5_SCOPE_DECISION_BASELINE_DRIFT
M5_APPROVAL_PROVENANCE_INVALID
PROTECTED_ARTIFACT_CHANGED
OUTPUT_COLLISION
```

#### Compiler and completeness

```text
M5_RECORD_CONTEXT_INDEX_INCOMPLETE
M5_SCHEMA_REGISTRY_INCOMPLETE
M5_NAMESPACE_REGISTRY_INCOMPLETE
M5_AUTHORITY_PRECEDENCE_INCOMPLETE
M5_RELATIONSHIP_UNIVERSE_INCOMPLETE
M5_RECONCILIATION_INCOMPLETE
M5_CROSS_ARTIFACT_RELATIONSHIP_CONFLICT
M5_ZERO_REFERENCE_CLASSIFICATION_INCOMPLETE
```

#### Authority and classification

```text
M5_REFERENCE_TYPE_MAPPING_INCOMPLETE
M5_REFERENCE_CONTRACT_INCOMPLETE
M5_SOURCE_PATCH_SCOPE_CONFLICT
M5_SOURCE_PATCH_DECLARATION_REJECTED
M5_OWNERSHIP_CONFLICT
M5_INTERNAL_CONTRADICTION
```

#### Reference validation

```text
M5_REFERENCE_INVALID
M5_REFERENCE_AMBIGUOUS
M5_REFERENCE_DANGLING
M5_REFERENCE_DUPLICATED
M5_REFERENCE_DERIVED
```

#### Boundaries

```text
M5_PROVENANCE_BOUNDARY_FAILURE
M5_LIFECYCLE_BOUNDARY_FAILURE
M5_METADATA_SEMANTIC_BOUNDARY_FAILURE
M3_MUTATION_DETECTED
M4_MUTATION_DETECTED
OUTPUT_VALIDATION_FAILURE
```

A failure report must include:

```text
FAIL_CLASSIFICATION
STOP_STAGE
STOP_RECORD (if local)
STOP_RELATION (if local)
STOP_TARGET (if local)
STOP_SELECTOR (if local)
FAIL_REASON
DENOMINATOR_COMPLETION_STATE
RETRY_AUTOMATICALLY = NO
NEXT_REQUIRED_ACTION
```

`STOP_*` fields locate the cause. They do not authorize a dedicated gate for the first occurrence.

---

## Consolidated Human Decision Protocol

Present a human classification form only after:

```text
COMPLETE_RELATIONSHIP_FIELD_SCAN = YES
```

For every unresolved class, include:

```text
question_id
source_relation
occurrence_count
record_count
first_record / target / selector
target namespace
frozen role recovered
authorities inspected
recommended option and rationale
```

Offer these options per class:

```text
A — M5 governance relationship
B — explicitly outside M5
C — dual role; only governance aspect in M5
D — insufficient authority; explicit authority decision required
E — reject pending redesign
```

For A or C, require:

- `reference_type`;
- mapping;
- target resolution;
- uniqueness contract;
- validation contract.

For B, require:

- reason;
- preservation rule;
- non-import rule.

Request one explicit final approval for the complete set and accept exact alternative wording.

Never infer approval from:

- UI selection alone;
- context;
- a previous recommendation;
- silence;
- apparent intent.

---

## Required Outputs

The compiler should internally produce:

- `record-context-index`
- `schema-coverage-plan`
- `namespace-registry`
- `relationship-class-registry`
- `appearance-ledger`
- `reconciliation-ledger`
- `authoritative-occurrence-ledger`
- `per-record-coverage-matrix`
- `complete-denominator-report`
- `validation-report`

If a complete denominator requires human classification, create exactly:

```text
production-csr-metadata-policy-m5-relationship-classification-required-v1.json
production-csr-metadata-policy-m5-relationship-classification-required-v1-validation.json
```

The pair must contain:

- record-context index;
- schema coverage plan;
- namespace registry;
- relationship-class registry;
- appearance ledger;
- reconciliation ledger;
- authoritative-occurrence ledger;
- per-record coverage matrix;
- complete unresolved decision denominator.

Only when M5 closes, create exactly:

```text
production-csr-metadata-policy-m5-v1.json
production-csr-metadata-policy-m5-v1-validation.json
```

On execution failure:

- create no final artifact;
- remove only final outputs created by the failed execution;
- preserve every pre-existing artifact;
- revalidate repository integrity.

---

## M5 Closure Criteria

Close M5 only when all of the following are true:

- complete denominator compiler report independently validated;
- 266 contexts indexed and 266 records scanned;
- complete schema, namespace, and relationship registries;
- `NESTED_STRUCTURES_SKIPPED = 0`;
- `RELATIONSHIP_OCCURRENCES_MISSING = 0`;
- all relationship classes and occurrences enumerated;
- all cross-artifact representations reconciled;
- material conflicts = 0;
- each authoritative occurrence classified exactly once;
- classification-required classes = 0;
- unmapped occurrences = 0;
- unclassified occurrences = 0;
- multi-classified occurrences = 0;
- all M5 references valid;
- all M5 references unambiguous;
- all M5 references non-dangling;
- all M5 references non-duplicated;
- all M5 references non-derived;
- zero-reference records proven through complete schema execution;
- `canonical_owner = 266 / 266` valid;
- M3, M4, semantic, source, and repository state unchanged;
- internal contradictions = 0;
- `M5_OPEN_DECISIONS = 0`.

---

## Known Failed Approaches — Do Not Repeat

### Premature Stop on the First Unknown

A previous gate stopped at:

```text
relation: originating_failure_refs
production record: CSR-001
bootstrap record: CSR-B001
target: FAILURE-001
source: canonical-semantic-registry-bootstrap-v1.json
selector: $.records[0].originating_failure_refs[0]
```

This was the wrong fail-fast placement. Unknown classes must be accumulated through complete discovery.

### Generic Complete-Denominator Traversal

A generic recursive/regex traversal visited 40 artifacts but certified 0/266 record contexts.

It did not prove:

- schema coverage;
- nested relationships;
- record identity;
- source precedence;
- authoritative occurrence counts;
- cross-artifact reconciliation.

It correctly published no partial denominator, but the scanning approach was inadequate.

### Corrected Scanner Without Deterministic Adapters

A later scanner correctly indexed:

```text
bootstrap records    = 248 / 248
approved additions   = 18 / 18
production contexts  = 266 / 266
canonical owners     = 266 / 266
```

It still failed because it lacked:

- schema-aware adapters;
- namespace and relationship registries;
- record-specific authority precedence;
- reconciliation ledger;
- deterministic cross-artifact deduplication.

The current correction is a deterministic denominator compiler—not another heuristic scanner and not a list of extra field names.

---

## Validation and Reporting

When a saved gate report exists, validate it with the repository validator if available:

```bash
python3 scripts/validate_gate_result.py path/to/report.md
```

Validation must reconcile:

- content;
- counters;
- sums;
- states;
- invariants;
- internal consistency.

Section presence alone is insufficient.

### Execution-review response structure

Lead with:

1. **Verdict** — result and operational meaning.
2. **Preserved state** — frozen decisions that remain valid.
3. **Root cause** — domain, authority, compiler/scanner, baseline, or validation.
4. **Next action** — one consolidated action.
5. **Roadmap** — approved, failed, now, hold, and next.

### Full gate-result structure

Use exactly these sections:

```markdown
## 1. VERDICT
## 2. EXECUTION
## 3. RECORD CONTEXT INDEX
## 4. SCHEMA / NAMESPACE / RELATIONSHIP REGISTRIES
## 5. AUTHORITY PRECEDENCE
## 6. EXTRACTION COVERAGE
## 7. CROSS-ARTIFACT RECONCILIATION
## 8. COMPLETE RELATIONSHIP DENOMINATOR
## 9. CLASSIFICATION SUMMARY
## 10. CONSOLIDATED UNRESOLVED DENOMINATOR
## 11. OWNERSHIP
## 12. GOVERNANCE REFERENCES
## 13. M5 STATUS
## 14. M3 / M4 / SEMANTIC / REPOSITORY PROTECTION
## 15. OUTPUT ARTIFACTS
## 16. ROADMAP / NEXT REQUIRED ACTION
```

Minimum tables:

```text
Source relation | Occurrences | Records | Namespace | Authority | Classification
Record | Schemas planned/executed | Artifacts | Relations | Reconciliation | Status
Canonical key | Primary | Secondary/superseded | Precedence rule | Conflict
```

---

## Agent Autonomy Rules

- Inspect and validate autonomously before asking the user anything.
- Do not interrupt the user for recoverable technical discovery issues.
- Accumulate all unknowns and present at most one consolidated human decision per denominator version.
- Show recommendations, alternatives, and consequences, but never infer approval.
- Maintain an internal decision ledger containing:

```text
decision_id
status
authority
dependencies
may_reopen
evidence
```

- Prefer one bounded, executable gate over fragmented advice.
- Correct root causes.
- Do not patch a defective scanner by adding the latest field name to its search list.
- Preserve exact identifiers, artifact names, keys, values, selectors, hashes, and normative prompts.
- Do not claim completeness without proof by record, schema, namespace, artifact, extractor, and reconciliation state.
- Keep exactly one current roadmap item.
- Do not advance M6 while M5 is open.
- Do not modify source or begin implementation unless future explicit authority authorizes it.
- Do not import provenance/evidence into M5 by default.
- Do not govern `status` in M5.
- Do not default zero-reference records by silence.
- Do not extend mappings or scope automatically.
- Do not create relationships from mappings.
- Do not infer authority precedence.
- Do not create one gate per unknown relationship.
- Do not leave partial final artifacts.

---

## Current Roadmap

```text
M3 Evidence Resolution                         ✅ CLOSED
M4 Core Metadata Policy                       ✅ CLOSED
M5 Q01–Q06 + reference amendment              ✅ APPROVED
M5 Source-Patch Human Declaration             ✅ APPROVED
Complete Relationship Denominator Gate        ❌ ENUMERATION NOT CERTIFIED
Corrected Complete Relationship Scanner Gate  ❌ CONTEXT FIXED; DENOMINATOR NOT CERTIFIED
Deterministic Denominator Compiler             ← NOW
Human Relationship Classification             ⏸ HOLD — only after complete report
M5 Closure                                     ⏸ HOLD
M6 Metadata Policy Definition & Authority      ➡ NEXT AFTER M5 CLOSED
```

Use stable roadmap symbols:

- `✅` — approved or closed
- `❌` — failed execution or denominator not certified
- `← NOW` — the single current activity
- `⏸ HOLD` — intentionally blocked
- `➡ NEXT` — next only after its stated condition

---

## Definition of Done for the Current Work

The current work is complete only when the agent:

- preserves every valid frozen decision;
- distinguishes operational failure from normative decision;
- avoids premature discovery stops;
- establishes and independently validates the complete relationship denominator, or states precisely why the compiler could not establish it;
- consolidates all unresolved human classifications into one interaction;
- produces only the authorized final output pair for the achieved result;
- revalidates repository integrity after success or failure;
- leaves no partial final artifacts;
- updates the roadmap with exactly one current activity;
- does not invent authority, relationships, hashes, counts, approvals, or completeness.

> ESCOPO: este arquivo descreve a fase M3–M5 (denominadores e metadados CSR). Para o trabalho atual
> (Outbox, coverage, ledger, converge), valem AUTONOMY.md e project-log/STATE.md, que PREVALECEM.