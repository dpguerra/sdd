---
title: Line-by-line ownership of T050–T053 in the FR/SC crosswalk
date: 2026-12-01
status: proposed
---

# ADR: Line-by-line ownership of T050–T053 in the FR/SC crosswalk

Status: PROPOSED
Marco: R6e (N2), Phase 2. Author: architect.

## Normative clauses (quoted literally)

Requirements kept as T050–T053 primary:

- FR-014 (`spec.md:639`): "Platform Core MUST provide at-least-once delivery for accepted events to applicable subscribers and retry delivery when subscribers are temporarily unavailable. [...] Retry and terminal/dead-letter decisions MUST follow the documented, versioned event-delivery policy established for the deployment; each decision and outcome MUST be observable, and a dead-lettered event MUST NOT be reported as successfully processed."
- FR-059 (`spec.md:720`): "For a business operation whose committed state requires an Integration Event, the platform MUST reliably coordinate committed business state with a durably recorded pending publication according to the constitutional Outbox model. Pending publications MUST be eligible for reliable eventual publication with at-least-once delivery and idempotent consumption; this MUST NOT be represented as generic end-to-end exactly-once processing."
- FR-069 (`spec.md:730`): "The Platform Event Bus MUST NOT backfill events accepted before a subscription becomes active to a newly registered subscriber. This rule does not remove governed retry or replay obligations for deliveries already assigned to an active subscription."

Requirements T050–T053 serve only as reference:

- FR-104 (`spec.md:776`): "When an Integration Event results from a local authoritative state change, the publishing module MUST coordinate its private business-state transaction and pending Integration Event according to the existing Outbox requirements. A module MUST NOT write Outbox records into another module's private persistence. [...]"
- FR-111 (`spec.md:783`): "Every private persistence schema change MUST have one owning bounded context and MUST be statically discoverable or otherwise verifiable by platform certification. [...]"

Task text:

- T050 (`tasks.md:155`): "Define publisher-owned Outbox and consumer-owned Inbox ports [...] in `src/contexts/event-bus/application/ports/outbox.ts` and `src/contexts/event-bus/application/ports/inbox.ts` [...]"
- T051 (`tasks.md:156`): "Define the FR-014 Event Bus delivery-policy decision before policy-dependent T053 behavior. [...] T051 owns the policy rule and validation contract; T053 owns the RabbitMQ confirmation-timeout behavior [...]"
- T052 (`tasks.md:157`): "Implement Outbox/Inbox PostgreSQL persistence in `src/contexts/event-bus/infrastructure/persistence/outbox-inbox-adapters.ts`: atomically claim and consume attempts, promote exhausted expired/NULL leases, and fence [...]"
- T053 (`tasks.md:158`): "[...] implement the use-case behavior in `src/contexts/event-bus/application/deliver-integration-event.ts`, including fenced `invalid_payload` terminalization, and designate Event Bus-owned migration `migrations/event-bus/005-outbox-claim-lease.sql` [...] Preserve at-least-once semantics, assigned obligations, and no historical delivery to new subscriptions."

## Context

The ownership generator (`tests/governance/task-row-ownership.ts:26`, `generateOwnershipMap(tasks, register)`) works as follows:

- The FR crosswalk column 2 ("Implementing tasks") is **primary** (`:63`).
- Every task in columns 2–8 of a crosswalk row (`cells.slice(1)`, `:64`) is a **reference** for **every** FR/SC in that row. The same applies to register owner cells (`:73-86`).
- A reference that is also primary is dropped from `reference` (`:96-100`).
- FR/SC mentions in task text are primary + textCited (`:46-54`). `(reopened: …)` and `(proof pending: …)` trailers are stripped first.
  - T051's text "Define the FR-014 Event Bus delivery-policy decision" and T053's text "After T051 closes the FR-014 delivery-policy decision" make **T051 and T053 primary + textCited for FR-014**, whatever the crosswalk says.

The JSON is validated by exact equality: `defect-register.test.ts:219-222` compares `JSON.stringify(map)` with `JSON.stringify(generateOwnershipMap(tasks, register))`. No script in the repository writes `task-row-ownership.json`. The only reference is the read at `defect-register.test.ts:30-32`.

The closure rule (`tests/governance/defect-register.test.ts:249`, `validateCompletedTaskOwners`): when a task is checked, each primary row must be PROVEN, GATED, OPEN_TASK (T137/T140/T141) or CONDITIONAL. textCited rows require PROVEN.

The crosswalk ranges currently make T050–T053 primary owners of 27 FRs. These match exactly the T051 trailer list "(reopened: ownership FR-012 … FR-111)" (`tasks.md:156`). The ranges come from three rows:

- `tasks.md:479` `| FR-012–017 | T047–053 | …`
- `tasks.md:487` `| FR-055–070 | T047–053, T056–066, T069–072 | …`
- `tasks.md:494-497` `| FR-107 | / FR-108–109 | / FR-110 | / FR-111 | T050–053, T075–079, T083–085 | …`

Most of these are range-expansion artifacts. For example, FR-070 (parent-child tenants) and FR-107 (API Gateway persistence) have no relation to an Outbox port, a delivery policy, a persistence adapter or a delivery use case.

## Options

- O1: keep the ranges (status quo). Rejected. It attributes requirements that the Outbox does not implement, and T050–T053 could then never close.
- O2: split the crosswalk rows so that T050–T053 stay primary only where **the task text names the clause, or the register recognizes the task as owner of that clause**. The code not yet satisfying the clause does not remove ownership: the task stays open, and the closure rule blocks it. Elsewhere they are at most reference. Recommended.
- O3: remove T050–T053 from every primary cell and leave only references. Rejected. FR-014 and FR-069 are named in T051/T053 text, and FR-014, FR-059 and FR-069 are recognized by register owner cells (T052, T053).

## Decision (O2): ownership per FR row

Criterion: a task is **primary** for an FR when (a) the task text names the clause, or (b) the register recognizes the task as owner of that clause. A task is **reference** when it appears in any other column of the crosswalk row or in a register owner cell. That rule is mechanical (generator `:64`, `:73-86`) and applies to every FR of the row.

The "Reference (generator)" column below lists T050–T053 references produced by the proposed crosswalk rows. Register owner-cell references are added on top; they are unchanged and not listed here.

| FR | T050 | T051 | T052 | T053 | Reference (generator) from proposed row | Evidence (existing; register status) | Remaining primary |
|---|---|---|---|---|---|---|---|
| FR-012–013 | — | ref | ref | ref | col. 6 `T051–053` (unchanged) | FR-012 pub/sub authority is T048 ("reopened: defect-register FR-012"); FR-013 envelope is T047 | T047–049 |
| **FR-014** | **ref** | **primary + textCited** | **primary** | **primary + textCited** | col. 6 `T050–053` | `tests/unit/event-bus/delivery-policy.test.ts`; `tests/unit/event-bus/env-example-policy.test.ts`; `tests/integration/event-bus/outbox-claim-lease.test.ts`; `tests/integration/event-bus/outbox-confirm-timeout.test.ts`; `tests/unit/event-bus/rabbitmq-confirm-timeout.test.ts`; `tests/integration/event-bus/delivery.test.ts:24`. Register `defect-register.md:47`: **DEFECT_BEHAVIOR** | T047–049, T051–053 |
| FR-015–017 | — | ref | ref | ref | col. 6 `T051–053` (unchanged) | filtering / Event Registry / versioning (T047 reopened FR-017) | T047–049 (**PENDENTE** FR-015, FR-016: no task text names event filtering or `event-registry.ts`) |
| FR-055–058 | — | — | — | ref | col. 6 `T053` (copied from original row) | interaction-mechanism / sync-contract rules | T047–049, T056–066, T069–072 |
| **FR-059** | ref | ref | **primary** | ref | col. 6 `T050–051, T053` | `tests/integration/event-bus/rabbitmq.test.ts:362`; `tests/integration/event-bus/outbox-relay.test.ts`; `tests/integration/event-bus/delivery.test.ts:66`. Register `defect-register.md:133`: **DEFECT_NOT_WIRED**; owner cell "T052" (criterion b); T052 trailer `(reopened: defect-register FR-059, …)` (`tasks.md:157`). T050 (trailer FR-104/SC-061, `tasks.md:155`) and T053 (trailer FR-014/FR-069/SC-033, `tasks.md:158`) satisfy neither (a) nor (b) for FR-059, so they are reference: T050 declares the pending-record port and T053 relays it. T051 (policy) governs retry, not state/publication coordination. | T047–049, T052, T056–066, T069–072 |
| FR-060–068 | — | — | — | ref | col. 6 `T053` | no Outbox clause | T047–049, T056–066, T069–072 |
| **FR-069** | — | — | — | **primary** | col. 6 `T053` (dropped from `reference` because primary, `:98`) | T053 text "no historical delivery to new subscriptions" (criterion a); register `defect-register.md:143` owner "T053" (criterion b); `tests/unit/event-bus/subscriptions.test.ts:44`. **DEFECT_NOT_WIRED** | T047–049, T053, T056–066, T069–072 |
| FR-070 | — | — | — | ref | col. 6 `T053` | parent-child tenants (FR-001 family) | T047–049, T056–066, T069–072 (**PENDENTE**: no remaining task implements parent-child tenancy; see T021) |
| FR-107, FR-108–109, FR-110 | — | — | — | — | — (cols. 3–8 of `tasks.md:494-496` contain no T050–053) | Gateway persistence / manifest / SDK / scaffolding | T075–079, T083–085 |
| FR-111 | — | — | — | ref | col. 6 `T053` | T053 designates `migrations/event-bus/005-outbox-claim-lease.sql` as Event Bus-owned: an instance of the rule, not its implementation | T075–079, T083–085 |
| FR-104 | (ref via register) | — | (ref via register) | (ref via register) | — (row `tasks.md:493` unchanged) | Register `defect-register.md:243` DEFECT_NOT_WIRED, owner cell "T050, T052–T053" (reference only, per the generator). Adding primary would require splitting `tasks.md:493` and would assign a clause they do not close (no publisher-owner attribution). | **PENDENTE** (stays T073–079, T083–085) |

**Why T050 is demoted to reference for FR-014 (F1).**

- T050's text does not name FR-014; its trailer is FR-104, SC-061.
- The register owner cell for FR-014 does not list T050: it cites T052–T053.
- T050 declares ports; it does not provide delivery, retry or terminal behaviour.
- Under the criterion, T050 is therefore reference only. The same criterion also demotes T050 for FR-059 (round 2), so T050 has no primary row **among the R6e-edited rows**; it keeps the pre-existing conditional FR-146 primary (`tasks.md:508`).

**FR-014 unblocking (F2).**

- FR-014 is DEFECT_BEHAVIOR because of two things:
  - delivery records the inbox without an atomic business effect (`deliver-integration-event.ts`, T053);
  - the adapter reports any database failure as a duplicate (`outbox-inbox-adapters.ts:114`, T052).
- FR-014 can reach PROVEN only after T052 and T053 fix those behaviours and a named test proves them.
- T051 is textCited for FR-014, so it needs FR-014 **PROVEN** to close. T051 therefore cannot be marked before T052/T053 are fixed, even though its own policy parser is complete.
- **Reversible decision, subject to human veto (N2).** "T051 only closes after T052/T053" is a consequence of this ADR's mechanical reading: textCited plus a whole-row FR-014 status. The human may veto it. The alternative is splitting FR-014 into clause-level rows, so that T051 closes on the policy clauses alone. That would be a register/crosswalk change outside R6e (REQUER_HUMANO R4).

SC rows (crosswalk SC table) give **reference** only. No change:

- SC-017, SC-020, SC-023, SC-024, SC-025, SC-028, SC-029, SC-030, SC-033, SC-034, SC-061.
- SC-031 and SC-032 show T053 as reference in `task-row-ownership.json`, coming from register owner cells. This is documentary and kept.
- SC-061 (`defect-register.md:285`) and SC-023/SC-029 (`:477`, `:483`) remain DEFECT and reference-only.

### Exact crosswalk edits (tasks.md, crosswalk only)

Columns 3–5 and 7–8 are copied unchanged. Each FR still appears exactly once (`tasks.md:830`).

1. Replace `tasks.md:479` with three rows:
   - `| FR-012–013 | T047–049 | T044–046 | T044–046, T073 | T044, T139 | T051–053 | G-EVENT-001; G-PERSIST-001/004 | COVERED |`
   - `| FR-014 | T047–049, T051–053 | T044–046 | T044–046, T073 | T044, T139 | T050–053 | G-EVENT-001; G-PERSIST-001/004 | COVERED |`
   - `| FR-015–017 | T047–049 | T044–046 | T044–046, T073 | T044, T139 | T051–053 | G-EVENT-001; G-PERSIST-001/004 | COVERED |`
   - Only the FR-014 row's column 6 becomes `T050–053` (was `T051–053`), so T050 stays a reference for FR-014 (F1).
   - FR-012–013 and FR-015–017 keep column 6 `T051–053`. T050 has no relation to those rows and becomes absent there; T051–T053 become reference.
2. Replace `tasks.md:487` with five rows. Columns 3–8 are copied from the original row, except FR-059 column 6, which becomes `T050–051, T053, T058, T068, T071–072`, so the generator yields T050, T051 and T053 as reference:
   - `| FR-055–058 | T047–049, T056–066, T069–072 | …`
   - `| FR-059 | T047–049, T052, T056–066, T069–072 | … | T050–051, T053, T058, T068, T071–072 | …`
   - `| FR-060–068 | T047–049, T056–066, T069–072 | …`
   - `| FR-069 | T047–049, T053, T056–066, T069–072 | …`
   - `| FR-070 | T047–049, T056–066, T069–072 | …`
3. `tasks.md:494-496` (FR-107, FR-108–109, FR-110): column 2 becomes `T075–079, T083–085`.
4. `tasks.md:497` (FR-111): column 2 becomes `T075–079, T083–085`; column 6 becomes `T053, T078–079, T083–085`.
5. Regenerate `evidence/reports/task-row-ownership.json` using the existing generator only (next section). The developer reports the before/after hash.

Net effect: +6 lines in `tasks.md` from line 480 onward. T137 (`:441`) and every task line are unaffected.

### Exact regeneration of `task-row-ownership.json` (F5)

Options:

- (i) Edit the JSON by hand. Rejected: STATE.md:27 says "SÓ por gerador existente".
- (ii) An unversioned one-off inline command. Possible, but it is not reproducible or reviewable, and the generator is TypeScript, which needs a TS runner on the command line.
- (iii) A **new** file `tests/governance/write-task-row-ownership.ts`. Permitted: STATE.md:25 allows `tests/governance/**` "SÓ arquivos novos". It contains no logic of its own: it reads `specs/001-platform-core-foundation/tasks.md` and `evidence/reports/defect-register.md`, calls the existing `generateOwnershipMap` (`tests/governance/task-row-ownership.ts:26`) and writes `JSON.stringify(map, null, 2)` plus the existing file's line ending. It is not a `*.test.ts` file, so Vitest does not collect it. **Chosen.**

The generator is the existing one; the helper only does I/O.

Invocation: `npx vite-node tests/governance/write-task-row-ownership.ts`. vite-node ships with Vitest 3; the developer must confirm it is resolvable. If it is not, use `node --experimental-strip-types tests/governance/write-task-row-ownership.ts`, if the installed Node supports it. If neither works, **STOP and report REQUER_HUMANO**; do not hand-edit.

Acceptance:

- `tests/governance/defect-register.test.ts` passes unchanged (exact equality, `:219-222`).
- Before regeneration, the developer runs the helper on unmodified `tasks.md` and confirms that the output equals the current JSON. If it does not, stop and report: the JSON is already stale or formatting differs.

The JSON must be regenerated after **every** edit to the crosswalk **and** after the ADR-005 owner-cell edits to the FR-121/SC-073 register rows, because register owner cells feed `reference`.

## Consequences

- T050–T053 primary set = {FR-014 (T051, T052, T053), FR-059 (T052), FR-069 (T053)} + FR-146 (T050–T053). FR-146 is **conditional**, pre-existing and outside the R6e lines: `tasks.md:508` "T044–053 only if an approved consumer/event exists", `task-row-ownership.json:4299-4302`, CONDITIONAL per `spec.md:824`. It does not block closure. **PENDENTE**: it is not reviewed by this ADR.
  - All three rows are DEFECT_BEHAVIOR or DEFECT_NOT_WIRED. Marking T051, T052 or T053 would fail `validateCompletedTaskOwners`, which is the correct outcome.
  - T051 has only FR-014 primary (also textCited, so PROVEN is required). FR-014 is DEFECT_BEHAVIOR, and its unblocking depends on T052 and T053 (F2). This is reversible and subject to human veto (see F2/N2).
  - T052 has FR-014 and FR-059 primary; T053 has FR-014 and FR-069 primary.
  - **T050 has no textCited row and, among the R6e-edited rows, no primary row.** Its only primary is the pre-existing conditional FR-146, which does not block closure. Its FR mentions are only in the stripped `(reopened: …)` trailer. `validateCompletedTaskOwners` would therefore **not** mechanically block marking T050. Its reopen (FR-104, SC-061, DEFECT_NOT_WIRED) remains a governance block: human marking must respect the trailer. Making this enforceable needs a test change outside R6e (REQUER_HUMANO R5). This ADR does not inflate T050's ownership to compensate.
- The T051 trailer `(reopened: ownership FR-012 … FR-111)` (`tasks.md:156`) becomes stale. It is a task line, not a crosswalk line, so it is outside the R6e write list. **PENDENTE / REQUER_HUMANO** to authorize the edit.
- Locator drift from +6 lines, in register rows that R6e may **not** edit:
  - `defect-register.md:59` (SC-082 cites `tasks.md:588` → 594)
  - `defect-register.md:355` (FR-146 cites `tasks.md:483` → 485)
  - **PENDENTE**: correct in a later marco, or have the human authorize.
- Register owner cells already stale: FR-014 cites `tasks.md:146-147` and "[x]"; FR-104/SC-061 cite `tasks.md:143,145-146`. The current lines are 155-158, and the boxes are `[ ]`. These are outside R6e: **PENDENTE**.
- PENDENTE without a clear implementing task: FR-015, FR-016, FR-070, FR-104 (publisher attribution).

## Reversibility

High (textual crosswalk plus a regenerated JSON). Reverting restores the ranges.

## Impact on tasks and gates

- T050–T053 stay `[ ]`.
- T048, T049 and T047 keep their primaries.
- No gate (G-EVENT-001, G-PERSIST-001/004) changes.
- The crosswalk "COVERED" status is not altered.

## Required tests

- `tests/governance/task-row-ownership-outbox.test.ts` (new):
  - "assigns T050–T053 primary ownership, within FR-001–FR-145, only to FR-014 (T051, T052, T053), FR-059 (T052) and FR-069 (T053)"
  - "leaves FR-146 ownership unchanged (T050–T053 conditional primary, as in the pre-R6e map)"
  - "keeps T050 and T053 as reference, not primary, for FR-059"
  - "keeps T050 as reference, not primary, for FR-014"
  - "marks T051 and T053 textCited for FR-014"
  - negative: "rejects T050–T053 as primary owner of FR-070 or FR-107"
  - "every FR-001–FR-160 appears exactly once in the FR crosswalk after the split"
- Existing: `tests/governance/defect-register.test.ts` (closure rule) must pass unchanged after regeneration.

## REQUER_HUMANO

- R1: authorize editing the T051 trailer (`tasks.md:156`) and the register locators outside FR-121/SC-073 rows.
- R2: assign an implementing task for FR-015, FR-016, FR-070 and FR-104 publisher attribution.
- R3 (conditional): applies only if neither `npx vite-node` nor `node --experimental-strip-types` runs the regeneration helper, or if the helper's output on unmodified `tasks.md` differs from the current JSON. In that case the human decides how to regenerate. Hand-editing is forbidden by STATE.md:27.
- R4: veto or confirm that T051 closes only after FR-014 is PROVEN (that is, after T052/T053). If vetoed, FR-014 must be split into clause-level ownership (register/crosswalk change outside R6e).
- R5: decide whether T050's reopen (FR-104, SC-061) should be mechanically enforced. Today it is not, because T050 has no textCited row and its only primary is the conditional FR-146, which does not block closure.
