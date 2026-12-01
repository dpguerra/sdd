# Tasks: Platform Core Foundation

## Remediation Definition of Done

A task may be marked [x] only when:
1. its behavior is reachable from the composition root through a real entry point (HTTP, CLI, event consumer);
2. an acceptance test derived from a spec.md scenario passes through that entry point; for work started after this amendment it must also have been written and seen failing before implementation, with the failing output recorded in the round report or under evidence/. Work delivered before the amendment is judged by items 1, 3, 4 and 5 and by a currently passing test through the real entry point.
3. a negative case fails for the correct reason;
4. no test replicates production rules or receives facts or booleans the system should compute;
5. every register row cited in the task's own text is PROVEN; every other register row the task owns through the crosswalk is PROVEN, GATED, CONDITIONAL or OPEN_TASK, with the gate, condition or task named in the register.

Item 2 amended on 2026-11-28 by owner decision A.


**Input**: Design documents in `specs/001-platform-core-foundation/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md),
[data-model.md](./data-model.md), [contracts/](./contracts/), and [quickstart.md](./quickstart.md)

**Organization**: Tasks are ordered by current story priority. Every user-story phase
has an independent test criterion. The specification and Constitution require tests
for business rules and independent architecture/security boundaries, so focused test
tasks precede their implementation tasks.

**Task format**: `- [ ] Tnnn [P?] [USn?] Action with a repository-relative path`

- `[P]` means the task can proceed in parallel with other marked tasks after its
  prerequisites; omit it when work shares files or depends on incomplete tasks.
- `[USn]` is required for user-story tasks. Setup, foundational, and polish tasks do
  not use a story label.
- Constrained field citations refer to the canonical definitions in `data-model.md`;
  tasks cite exact `Entity.field` names instead of duplicating field constraints.

## Phase 1: Setup

**Purpose**: Establish the Node.js/TypeScript workspace and repeatable local development
and test commands without choosing a production persistence topology.

- [ ] T001 Initialize the Node.js 22+ and TypeScript 5+ workspace with NestJS, the Fastify adapter, and workspace scripts in `package.json` (FR-049, FR-054, SC-012) (reopened: ownership FR-049, FR-054, SC-012)
- [ ] T002 Configure strict TypeScript options, including `strictNullChecks`, `noImplicitAny`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, and `useUnknownInCatchVariables`, in `tsconfig.json` (FR-049, FR-054, SC-012) (reopened: ownership FR-049, FR-054, SC-012)
- [ ] T003 [P] Configure formatting, linting, and unit/contract test commands in `eslint.config.js`, `.prettierrc.json`, and `package.json` (FR-121, SC-073) (reopened: dod-item-5 FR-121, SC-073)
- [ ] T004 [P] Add a container build definition and secret-free environment example without embedding credentials or selecting database topology in `Dockerfile` and `.env.example` (SC-014) (proof pending: defect-register SC-014)

## Phase 2: Foundational

**Purpose**: Implement blocking cross-context controls and shared application infrastructure.

**Checkpoint**: Complete this phase before beginning user-story implementation.

- [ ] T005 Establish independently blocking unit, contract, architecture, integration, E2E, security, authorization, tenant-isolation, lifecycle/recovery, migration, Notification, and applicable module-certification suites; each suite reports its own outcome and coverage cannot compensate for any failed suite in `tests/support/test-environment.ts` and `.github/workflows/ci.yml` (FR-121, SC-073) (reopened: dod-item-5 FR-121, SC-073)
- [ ] T006 Define typed Domain, Application, validation, authentication, authorization, integration, and infrastructure error contracts in `src/shared/application/errors/error-hierarchy.ts` (FR-061, SC-044) (reopened: ownership FR-061, SC-044)
- [ ] T007 Implement the composition root and bounded-context registration without placing business rules in shared technical modules in `src/main.ts` and `src/shared/application/composition/register-contexts.ts` (FR-022, SC-021) (reopened: defect-register FR-071, SC-007)
- [ ] T008 Define shared input-validation, context-aware output-safety, and secret-redaction primitives for inbound adapters in `src/shared/application/validation/request-validation.ts` (FR-065, SC-044) (reopened: ownership FR-065, SC-044)
- [ ] T009 Define authenticated principal, tenant context, explicit platform scope, and application authorization ports with fail-closed behavior in `src/shared/application/security/request-context.ts` (FR-005, FR-061, SC-007) (reopened: ownership FR-005, FR-061, FR-141, FR-142, FR-143, FR-144, FR-145, SC-007)
- [ ] T010 Define inward-owned persistence, transaction, tenant-predicate, and row-level-security context ports without implementing physical adapters before G-PERSIST-001/002 acceptance in `src/shared/application/persistence/persistence-ports.ts` (FR-092, FR-098, SC-052) (reopened: ownership FR-092, FR-098, SC-052)
- [ ] T011 Define the immutable, secret-free audit/evidence Application capability and owner boundary in `src/contexts/audit/application/ports/audit-writer.ts` (FR-011, FR-033, SC-015) (dod-eval 2026-11-28: item 5 fails: FR-011, FR-033, SC-015)
- [ ] T012 Implement structured logging, correlation IDs, and W3C trace propagation behind provider-neutral observability interfaces without selecting an exporter/backend in `src/shared/observability/telemetry.ts` (FR-062, SC-030) (reopened: ownership FR-062, SC-030)
- [ ] T013 Define session-status and revocation ports with fail-closed authorization behavior; defer mechanism selection to G-IDENTITY-001 in `src/contexts/identity-access/application/ports/session-status.ts` (FR-009, SC-007) (dod-eval 2026-11-28: item 5 fails: FR-009, SC-007)
- [ ] T014 Add blocking architecture tests for inward dependency direction, tenant isolation, private persistence, and framework/provider boundaries in `tests/architecture/platform-boundaries.test.ts` (FR-022, SC-021) (reopened: ownership FR-005, FR-022, SC-021)

## Phase 3: User Story 1 - Platform Operator Provisions and Tenant Admin Manages Tenant (Priority: P1)

**Goal**: Provision and govern tenants, bootstrap their first Tenant Admin, and ensure
tenant-scoped administration and delegated access preserve isolation.

**Independent Test**: Provision root and child tenants as a Platform Operator, bootstrap
the initial Tenant Admin, and verify isolation, settings access, suspension, delegation,
and denied unauthorized operations end to end.

### Tests for User Story 1

- [x] T015 [P] [US1] Test tenant provisioning authority, lifecycle, case-insensitive slug conflicts, and concurrent initial bootstrap in `tests/unit/contexts/tenant/tenant-provisioning.test.ts`
- [ ] T016 [P] [US1] Test tenant lifecycle, member/settings, delegation, bootstrap, and `contracts/child-provisioning-request.schema.json`: parse JSON Schema, validate Draft 2020-12 and local references, accept valid intent/RECEIVED fixtures, reject caller-selected parent or requester authority, `creation_authorized=true`, and terminal outcomes while RECEIVED; validate a separate correct closure fixture for each of NOT_APPROVED, WITHDRAWN, and FULFILLED, require authoritative correlated evidence of a successful independently authorized `createTenant` operation for FULFILLED, prove NOT_APPROVED is not an AuthorizationDecision, and revalidate authority on withdrawal. Prove exact replay has no duplicate request/effect, materially different idempotency reuse conflicts deterministically, concurrent terminal operations yield at most one authoritative outcome and the loser has zero conflicting governed effects, denial/conflict evidence is attributable, creation authority is never conveyed, no tenant/ID/slug/namespace/capacity/infrastructure is reserved or created, `createTenant` is not invoked, no ChildProvisioningRequest REST route or event is introduced, Notification cannot mutate request state/authority, and no RACI workflow is introduced in `tests/contract/tenant/tenant-governance.test.ts` and `tests/unit/tenant/child-provisioning-schema.test.ts` (FR-158–FR-160, SC-084–SC-089) (reopened: ownership FR-158, FR-159, FR-160, SC-084, SC-085, SC-086, SC-087, SC-088)
- [ ] T017 [P] [US1] Test tenant isolation, delegated-operation scope, configuration access, immutable attributable child-request audit/evidence, suspended-tenant behavior, fail-closed unauthorized and cross-tenant parent/requester substitution, terminal losing-operation zero effects, and Notification non-authority over ChildProvisioningRequest in `tests/integration/tenant/tenant-boundary.test.ts` and `tests/e2e/tenant/tenant-provisioning.test.ts` (reopened: ownership FR-160)

### Implementation for User Story 1

- [ ] T018 [US1] Model tenant identity and lifecycle using `data-model.md` fields `Tenant.id`, `Tenant.name`, `Tenant.slug`, `Tenant.status`, `Tenant.parent_tenant_id`, `Tenant.isolation_root`, `Tenant.created_at`, and `Tenant.updated_at` in `src/contexts/tenant/domain/tenant.ts` (reopened: ownership FR-001, FR-002, FR-003, FR-004)
- [ ] T019 [US1] Define tenant-owned repository contracts for tenant-scoped reads and atomic deployment-wide slug uniqueness, citing `data-model.md` fields `Tenant.slug`, `Tenant.parent_tenant_id`, and `Tenant.isolation_root` without selecting persistence technology or topology in `src/contexts/tenant/application/ports/tenant-repository.ts` (proof pending: defect-register FR-003)
- [ ] T020 [US1] Implement Platform Operator-authorized root/child provisioning and tenant suspension/reactivation using `data-model.md` fields `Tenant.name`, `Tenant.slug`, `Tenant.status`, and `Tenant.parent_tenant_id` in `src/contexts/tenant/application/tenant-lifecycle.ts` (reopened: defect-register FR-004)
- [ ] T021 [US1] Implement child-owned delegated-administration grants and per-request direct-parent and operation-scope validation using `data-model.md` fields `TenantDelegatedAdministrationGrant.id`, `TenantDelegatedAdministrationGrant.child_tenant_id`, `TenantDelegatedAdministrationGrant.parent_tenant_id`, `TenantDelegatedAdministrationGrant.allowed_operations`, `TenantDelegatedAdministrationGrant.status`, `TenantDelegatedAdministrationGrant.created_by`, `TenantDelegatedAdministrationGrant.created_at`, `TenantDelegatedAdministrationGrant.revoked_by`, `TenantDelegatedAdministrationGrant.revoked_at`, and `TenantDelegatedAdministrationGrant.revocation_reason` in `src/contexts/tenant/application/delegated-administration.ts` (reopened: defect-register SC-035)
- [ ] T022 [US1] Specify and implement technology-neutral initial Tenant Admin bootstrap semantics: concurrent attempts produce exactly one effective bootstrap result and every losing attempt has zero conflicting governed effect, using `data-model.md` fields `User.tenant_id`, `User.email`, `User.password_hash`, `User.display_name`, `User.status`, `UserRole.user_id`, `UserRole.role_id`, `UserRole.tenant_id`, `UserRole.assigned_at`, and `UserRole.assigned_by`; do not select or implement a physical uniqueness mechanism, database constraint, lock, compare-and-set, or transaction mechanism; keep such implementation blocked on G-IDENTITY-001 in `src/contexts/identity-access/application/bootstrap-tenant-admin.ts` (reopened: ownership FR-001, FR-002, FR-003, FR-004)
- [ ] T023 [US1] Implement authorized tenant-scoped configuration values, resolution, and precedence only, using `data-model.md` fields `ConfigurationValue.key`, `ConfigurationValue.scope_type`, `ConfigurationValue.tenant_id`, `ConfigurationValue.value`, and `ConfigurationValue.secret_reference`; map change history only from the canonical `ConfigurationChange` definition, whose concepts are not asserted as individual machine-stable field identifiers. Configuration may provide governed input to an access policy, but tenant membership, user access, role assignment, authorization consequences, and access revocation remain owned by the identity/access Application capability in T032–T034; do not duplicate IAM/RBAC or member lifecycle here in `src/contexts/configuration/application/tenant-settings.ts` (proof pending: defect-register FR-030)
- [ ] T024 [US1] Record attributable tenant lifecycle, bootstrap, configuration, delegation, isolation-denial, and ChildProvisioningRequest decision/effect evidence using `data-model.md` fields `AuditRecord.tenant_id`, `AuditRecord.actor_type`, `AuditRecord.actor_id`, `AuditRecord.action`, `AuditRecord.target_type`, `AuditRecord.target_id`, `AuditRecord.occurred_at`, `AuditRecord.reason`, `AuditRecord.correlation_id`, `AuditRecord.effective_tenant_id`, `AuditRecord.parent_tenant_id`, `AuditRecord.parent_actor_id`, and `AuditRecord.delegation_grant_id`, plus `ChildProvisioningRequest.closed_by`, `ChildProvisioningRequest.created_tenant_id`, `ChildProvisioningRequest.creation_evidence_reference`, `ChildProvisioningRequest.governing_authority_reference`, `ChildProvisioningRequest.correlation_id`, `ChildProvisioningRequest.trace_id`, `ChildProvisioningRequest.version`, `ChildProvisioningRequest.classification`, and `ChildProvisioningRequest.audit_reference` in `src/contexts/audit/application/tenant-audit.ts` (reopened: defect-register SC-084)
- [ ] T025 [US1] Implement ChildProvisioningRequest as a current, internal Foundation Application capability that records business intent only: authenticated authority supplies requester and authoritative parent context; callers cannot override either; `creation_authorized` remains false; no request creates a tenant, reserves an ID/slug/namespace/capacity, allocates infrastructure, or invokes `createTenant`; `createTenant` remains independently authorized. Enforce RECEIVED → CLOSED with only NOT_APPROVED/WITHDRAWN/FULFILLED, terminal CLOSED, withdrawal authority revalidation, FULFILLED only on authoritative correlated evidence of a successful independently authorized `createTenant` operation, NOT_APPROVED as a request outcome and never an AuthorizationDecision, exact idempotent replay with no duplicate request/effect, deterministic conflict on materially different reuse, and at most one concurrent terminal outcome with zero losing effects. Do not require Notification, and publish no Child Provisioning Integration Event or Notification event absent an identified current consumer need and permitted Event Bus governance. Cite every field as `data-model.md` defines it: `ChildProvisioningRequest.request_id`, `ChildProvisioningRequest.parent_tenant_id`, `ChildProvisioningRequest.requester_user_id`, `ChildProvisioningRequest.proposed_name`, `ChildProvisioningRequest.proposed_slug`, `ChildProvisioningRequest.request_reason`, `ChildProvisioningRequest.idempotency_identity`, `ChildProvisioningRequest.status`, `ChildProvisioningRequest.creation_authorized`, `ChildProvisioningRequest.closure_outcome`, `ChildProvisioningRequest.submitted_at`, `ChildProvisioningRequest.closed_at`, `ChildProvisioningRequest.closed_by`, `ChildProvisioningRequest.created_tenant_id`, `ChildProvisioningRequest.creation_operation`, `ChildProvisioningRequest.creation_authority`, `ChildProvisioningRequest.creation_evidence_reference`, `ChildProvisioningRequest.governing_authority_reference`, `ChildProvisioningRequest.correlation_id`, `ChildProvisioningRequest.trace_id`, `ChildProvisioningRequest.version`, `ChildProvisioningRequest.classification`, and `ChildProvisioningRequest.audit_reference` in `src/contexts/tenant/application/request-child-provisioning.ts` (reopened: defect-register FR-158, FR-159)
- [ ] T026 [US1] Map only contracted tenant, bootstrap, identity/access, and configuration operations to canonical Application capabilities; keep `createTenant` independently authorized and externally exposed only through its existing contract; expose no ChildProvisioningRequest REST route or external channel in `src/channels/rest/tenant-administration.adapter.ts` (reopened: ownership FR-001, FR-002, FR-003, FR-004, FR-005, FR-158, FR-160)

## Phase 4: User Story 2 - Identity Administrator Creates Users and Assigns Roles (Priority: P1)

**Goal**: Manage tenant users and roles with tenant-qualified identity, deny-by-default
authorization, and the specified session revocation behavior.

**Independent Test**: Create users and roles in multiple tenants, verify tenant-qualified
sign-in and authorization, and confirm single-session logout differs from all-session
deactivation.

### Tests for User Story 2

- [ ] T027 [P] [US2] Test tenant-qualified identity, case-insensitive email uniqueness, valid role assignment, and deactivate-not-delete account retention rules in `tests/unit/identity-access/user-role-rules.test.ts` (dod-eval 2026-11-28: item 4 fails: C31)
- [ ] T028 [P] [US2] Test user, role, sign-in, refresh, logout, and deactivation contracts, including rejection of new authentication, denial of tenant-granted platform authority, and denial of non-admin and cross-tenant deactivation attempts in `tests/contract/identity-access/tenant-identity.test.ts` (dod-eval 2026-11-28: item 4 fails: C51)
- [ ] T029 [P] [US2] Test current-session logout versus all-session deactivation across devices: invalidate every refresh token and issued access token, retain account/audit/history, fail closed when session status is unavailable, and prove reactivation does not restore prior sessions or tokens in `tests/integration/identity-access/session-lifecycle.test.ts` (dod-eval 2026-11-28: item 4 fails: C46)

### Implementation for User Story 2

- [ ] T030 [US2] Implement tenant-bound user, role, and assignment rules using `data-model.md` fields `User.id`, `User.created_at`, `User.updated_at`, `User.last_login_at`, `User.tenant_id`, `User.email`, `User.password_hash`, `User.display_name`, `User.status`, `User.deactivated_at`, `Role.scope`, `Role.tenant_id`, `Role.permissions`, `UserRole.user_id`, `UserRole.role_id`, `UserRole.tenant_id`, `UserRole.assigned_at`, and `UserRole.assigned_by` in `src/contexts/identity-access/domain/user-role.ts` (dod-eval 2026-11-28: item 5 fails: C31, C32, C34, C38)
- [ ] T031 [US2] Define an owner-controlled identity repository contract for tenant-qualified uniqueness, bootstrap concurrency semantics, and role assignment using `data-model.md` fields `User.tenant_id`, `User.email`, and `UserRole.tenant_id`; keep every technology-dependent comparison/uniqueness mechanism blocked on G-IDENTITY-001 in `src/contexts/identity-access/application/ports/identity-repository.ts` (dod-eval 2026-11-28: item 5 fails: C31, C32, C34, C38)
- [ ] T032 [US2] Implement tenant-authorized user creation, role assignment, role replacement, and deactivation commands in `src/contexts/identity-access/application/commands/manage-tenant-users.ts` (dod-eval 2026-11-29: item 5 fails: C63, C58, C59, C54)
- [ ] T033 [US2] Implement explicit-tenant sign-in, JWT access/refresh validation, and session-bound authentication using `data-model.md` fields `AuthenticationSession.session_id`, `AuthenticationSession.user_id`, `AuthenticationSession.tenant_id`, and `AuthenticationSession.status` in `src/contexts/identity-access/application/authenticate-user.ts` (dod-eval 2026-11-28: item 5 fails: C31, C32, C34, C38)
- [ ] T034 [US2] Implement session-only logout and all-session deactivation revocation, denying requests when sufficiently current status cannot be established, using `data-model.md` fields `AuthenticationSession.session_id`, `AuthenticationSession.status`, `User.status`, and `User.deactivated_at` in `src/contexts/identity-access/application/session-lifecycle.ts` (dod-eval 2026-11-28: item 5 fails: C31, C32, C34, C38)
- [ ] T035 [US2] Expose the contracted identity operations through authorized handlers and record authentication, role, logout, and deactivation outcomes using `data-model.md` fields `AuditRecord.tenant_id`, `AuditRecord.actor_type`, `AuditRecord.actor_id`, `AuditRecord.action`, `AuditRecord.target_type`, `AuditRecord.target_id`, and `AuditRecord.correlation_id` in `src/contexts/identity-access/presentation/identity-handlers.ts` and `src/contexts/audit/application/record-identity-audit.ts` (dod-eval 2026-11-28: item 5 fails: C31, C32, C34, C38)

## Phase 5: User Story 3 - Developer Scaffolds a New Module Using Platform Templates (Priority: P1)

**Goal**: Generate a deterministic module scaffold that follows platform standards and
declares governed contracts and ownership boundaries without imposing artificial APIs.

**Independent Test**: Scaffold and validate a module, inspect its generated structure
and declarations, refresh it under a supported standards version, and verify prohibited
dependencies are rejected.

### Tests for User Story 3

- [ ] T036 [P] [US3] Test deterministic scaffold output, manifest validation, actionable invalid-input errors, and standards-compatible registration without modifying existing Core Domain/Application source. For SC-003, start with a clean supported generation workspace containing authoritative Foundation scaffold/templates and no generated artifacts for a version-controlled representative module fixture; invoke the canonical workflow with only the declared required inputs. Mechanically compare output with the applicable expected inventory derived from the fixture and authoritative module/scaffold contracts: module structure and Domain/Application/Infrastructure/Presentation boundaries, manifest and governed metadata, canonical contract/declaration artifacts, configuration/bootstrap integration points, test structure, required README/documentation, and architecture/dependency-rule configuration. Measure from invocation after workspace and fixture preparation to successful completion with the required inventory present and require under five seconds. Prove entry into normal validation/certification without manual file creation or editing, registration or dependency-wiring edits, hidden allowlist edits, or Core Domain/Application source modification; declared business implementation after scaffolding is not manual scaffold configuration. Preserve evidence in `tests/unit/module-catalog/scaffold.test.ts` (reopened: ownership SC-003)
- [x] T037 [P] [US3] Test generated API/event declarations, optional synchronous capabilities, and absence of artificial public APIs in `tests/contract/module-catalog/scaffold-contract.test.ts`
- [x] T038 [P] [US3] Test dependency direction, prohibited imports, owner-controlled persistence responsibilities, absence of a hard-coded module allowlist, governed metadata/contract discovery, and rejection of incompatible module standards in scaffold fixtures in `tests/architecture/module-catalog/scaffold-boundaries.test.ts`

### Implementation for User Story 3

- [ ] T039 [US3] Create context-first scaffold templates for Domain, Application, inbound adapters, outbound ports, Infrastructure, tests, contracts, and governance files in `src/contexts/module-catalog/infrastructure/templates/module-template.ts` (reopened: ownership FR-018, FR-019, FR-020, FR-021, FR-022, FR-023, FR-024, FR-025, FR-026, FR-027, FR-028)
- [ ] T040 [US3] Validate module identity and immutable manifest references using `data-model.md` fields `ModuleDefinition.id` and `ModuleDefinition.manifest_reference` in `src/contexts/module-catalog/application/manifest-validation.ts` (reopened: defect-register FR-018, FR-073)
- [ ] T041 [US3] Implement deterministic scaffold rendering and the `module:scaffold` CLI command through the canonical Application capability in `src/contexts/module-catalog/application/scaffold-module.ts` and `packages/cli/src/commands/module-scaffold.ts` (reopened: defect-register FR-025, FR-027)
- [ ] T042 [US3] Implement standards-aware template refresh through governed metadata/contracts/certification/configuration, with explicit version/migration policy; support compatible updates without Core Domain/Application edits, reject or lifecycle-gate incompatible modules, and require a Core change for genuinely new Core capabilities using `data-model.md` fields `StandardsVersion.version`, `StandardsVersion.release_date`, `StandardsVersion.breaking_changes`, and `StandardsVersion.migration_guide` in `src/contexts/module-catalog/application/refresh-module-template.ts` (reopened: defect-register FR-028)
- [ ] T043 [US3] Integrate the scaffold validator with contract, Dependency Inversion, private-state, and certification checks without requiring specific directory names in `src/contexts/module-catalog/application/scaffold-validation.ts` (reopened: defect-register FR-036, FR-087)

## Phase 6: User Story 4 - Module Developer Communicates Through the Platform Event Bus (Priority: P1)

**Goal**: Publish and consume governed, versioned Integration Events with tenant
isolation, independent subscribers, durable obligations, and observable retries.

**Independent Test**: Publish a conforming event and verify authorized independent
subscribers receive it with duplicate-safe effects and retry/replay behavior, without
requiring publisher availability after durable acceptance.

### Tests for User Story 4

- [ ] T044 [P] [US4] Test event-envelope validation, required metadata, schema compatibility, and rejection of malformed or unsupported events in `tests/contract/event-bus/integration-event-envelope.test.ts` (dod-item-5 satisfied under B'; DoD items 1-4 not evaluated)
- [ ] T045 [P] [US4] Test authorized tenant subscription matching, duplicate registration, no historical delivery to new subscriptions, and ordering constraints in `tests/unit/event-bus/subscriptions.test.ts` (dod-item-5 satisfied under B'; DoD items 1-4 not evaluated)
- [ ] T046 [P] [US4] Test Outbox atomicity, Inbox deduplication, retries, dead-letter obligations, audit/policy checks, and trace propagation in `tests/integration/event-bus/delivery.test.ts` (dod-item-5 satisfied under B'; DoD items 1-4 not evaluated)

### Implementation for User Story 4

- [ ] T047 [US4] Model immutable internal events and versioned event contracts using `data-model.md` fields `DomainEvent.event_id`, `DomainEvent.aggregate_id`, `DomainEvent.tenant_id`, `DomainEvent.timestamp`, `DomainEvent.event_type`, `DomainEvent.data`, `DomainEvent.metadata`, `DomainEvent.schema_version`, `DomainEvent.source_module_id`, `DomainEvent.correlation_id`, `EventContract.event_type`, `EventContract.schema_version`, and `EventContract.source_module_id` in `src/contexts/event-bus/domain/domain-event.ts` and `src/contexts/event-bus/domain/event-contract.ts` (reopened: defect-register FR-017, FR-056)
- [ ] T048 [US4] Define inward-owned publish/subscribe capabilities and subscription lifecycle using `data-model.md` fields `EventSubscription.id`, `EventSubscription.subscriber_module_id`, `EventSubscription.event_type`, `EventSubscription.handler_id`, and `EventSubscription.status` in `src/contexts/event-bus/application/ports/event-bus.ts` (reopened: defect-register FR-012, FR-085)
- [ ] T049 [US4] Validate authoritative tenant context and delivery obligations using `data-model.md` fields `EventDelivery.event_id`, `EventDelivery.subscription_id`, `EventDelivery.subscriber_module_id`, `EventDelivery.tenant_id`, `EventDelivery.status`, `EventDelivery.attempt_count`, `EventDelivery.next_attempt_at`, `EventDelivery.last_error`, `EventDelivery.assigned_at`, and `EventDelivery.processed_at` in `src/contexts/event-bus/application/validate-event-context.ts` (reopened: defect-register FR-061, SC-032)
- [ ] T050 [US4] Define publisher-owned Outbox and consumer-owned Inbox ports using `data-model.md` persistence fields `OutboxEntry.id`, `OutboxEntry.event_id`, `OutboxEntry.tenant_id`, `OutboxEntry.created_at`, `OutboxEntry.status`, `OutboxEntry.attempt_count`, `OutboxEntry.published_at`, `OutboxEntry.claim_token`, `OutboxEntry.claimed_by`, `OutboxEntry.lease_expires_at`, `OutboxEntry.terminal_reason`, `EventInbox/ProcessedEvent.subscription_id`, `EventInbox/ProcessedEvent.subscriber_module_id`, `EventInbox/ProcessedEvent.event_id`, `EventInbox/ProcessedEvent.tenant_id`, and `EventInbox/ProcessedEvent.processed_at` in `src/contexts/event-bus/application/ports/outbox.ts` and `src/contexts/event-bus/application/ports/inbox.ts`. The Outbox port exposes `claimNextPending(policy): Promise<OutboxClaim | null>`, `markPublished(entryId, claimToken, publishedAt)`, `markTerminalFailure(entryId, claimToken, reason)`, and `recordFailure(entryId, claimToken, maxAttempts): Promise<{status, attemptCount} | null>`; every completion transition is fenced. The persisted claim fields are represented by `OutboxClaim.claimToken` and database columns rather than returned `OutboxEntry` properties. (Implementation correspondence: declarations are present in the committed code; human task marking remains pending.) (reopened: defect-register FR-104, SC-061)
- [ ] T051 [US4] Define the FR-014 Event Bus delivery-policy decision before policy-dependent T053 behavior. Define required `EVENT_DELIVERY_POLICY` fields `leaseDurationMs`, `confirmationTimeoutMs`, and `leaseMarginMs` as positive safe-integer milliseconds with safe addition and strict `leaseDurationMs > confirmationTimeoutMs + leaseMarginMs`; select no production defaults. T051 owns the policy rule and validation contract; T053 owns the RabbitMQ confirmation-timeout behavior, additionally gated by G-EVENT-001. (Implementation correspondence: `src/contexts/event-bus/application/delivery-policy.ts`; parser is present in committed code; human task marking remains pending.) (reopened: ownership FR-012, FR-013, FR-014, FR-015, FR-016, FR-017, FR-055, FR-056, FR-057, FR-058, FR-059, FR-060, FR-061, FR-062, FR-063, FR-064, FR-065, FR-066, FR-067, FR-068, FR-069, FR-070, FR-107, FR-108, FR-109, FR-110, FR-111)
- [ ] T052 [US4] Implement Outbox/Inbox PostgreSQL persistence in `src/contexts/event-bus/infrastructure/persistence/outbox-inbox-adapters.ts`: atomically claim and consume attempts, promote exhausted expired/NULL leases, and fence `markPublished`, `markTerminalFailure`, and `recordFailure` by `(id, claim_token, status='pending')`. Preserve publisher/consumer ownership. (Implementation correspondence: these persistence operations are present in committed code; `markPublished` and `markTerminalFailure` ignore rowcount, while `recordFailure` returns `null` on lease loss. Human task marking remains pending.) (reopened: defect-register FR-059, SC-023, SC-029)
- [ ] T053 [US4] After T051 closes the FR-014 delivery-policy decision, implement the use-case behavior in `src/contexts/event-bus/application/deliver-integration-event.ts`, including fenced `invalid_payload` terminalization, and designate Event Bus-owned migration `migrations/event-bus/005-outbox-claim-lease.sql` with the `failed`-reason CHECK as `NOT VALID` and no backfill. Configure broker confirmation timeout in `src/contexts/event-bus/infrastructure/adapters/rabbitmq-event-bus-adapter.ts` after G-EVENT-001; timeout raises `InfrastructureError` code `RABBITMQ_CONFIRMATION_TIMEOUT`. Preserve at-least-once semantics, assigned obligations, and no historical delivery to new subscriptions. (Implementation correspondence: use case, migration, and timeout path are present in committed code; `recordFailure === null` and failed `markPublished`/`markTerminalFailure` rowcounts are not surfaced to the use case. Human task marking remains pending.) (reopened: defect-register FR-014, FR-069, SC-033)

#### Outbox implementation mapping (human marking proposal only)

Proposed eligibility, not a checkbox change: T050 matches the committed port; T051
matches the policy parser; T052 matches the persistence adapter with the rowcount
limitation above; T053 matches the use case, migration, and confirmation-timeout
adapter with the silent lease-loss limitations above. Executions of
`tests/integration/event-bus/outbox-claim-lease.test.ts`,
`tests/integration/event-bus/outbox-confirm-timeout.test.ts`,
`tests/unit/event-bus/rabbitmq-confirm-timeout.test.ts`,
`tests/unit/event-bus/env-example-policy.test.ts`, and
`tests/unit/event-bus/delivery-policy.test.ts` are reported by developer on
`ae8c216e93f2e8871421e6236cd23f6bdf6389a5`, not reproduced by the reviewer.

## Phase 7: User Story 11 - Platform Operator Governs External API Publication (Priority: P1)

**Goal**: Govern publication, updates, disablement, and withdrawal of module-owned
external API capabilities without transferring business semantics to the Gateway.

**Independent Test**: Expose a declared capability only after mandatory gates pass,
verify application authorization remains authoritative, and exercise withdrawal and
last-validated routing during a Gateway control-plane outage.

### Tests for User Story 11

- [ ] T054 [P] [US11] Test route lifecycle transitions, declaration correspondence, mandatory exposure evidence, and rejection of unmanaged routes in `tests/contract/api-publication/route-lifecycle.test.ts` (reopened: ownership FR-071, FR-072, FR-073, FR-074, FR-075, FR-076, FR-077, FR-078, FR-079, FR-155)
- [ ] T055 [P] [US11] Test Gateway control-plane outages, last-validated configuration, route discrepancies, and application-level authorization in `tests/integration/api-publication/gateway-outage.test.ts` (proof pending: defect-register SC-042, SC-051)

### Implementation for User Story 11

- [ ] T056 [US11] Validate module-owned canonical API declarations and publishable operations using `data-model.md` fields `CanonicalApiDeclaration.module_id`, `CanonicalApiDeclaration.contract_version`, `CanonicalApiDeclaration.authentication_requirement`, `CanonicalApiDeclaration.authorization_requirement`, `CanonicalApiDeclaration.tenant_requirement`, `CanonicalApiDeclaration.observability_requirement`, `PublishableOperation.canonical_api_declaration_id`, `PublishableOperation.operation_name`, `PublishableOperation.authentication_requirement`, `PublishableOperation.authorization_requirement`, `PublishableOperation.tenant_requirement`, and `PublishableOperation.observability_requirement` in `src/contexts/api-publication/application/validate-api-declaration.ts` (reopened: defect-register SC-040)
- [ ] T057 [US11] Model product-neutral route publication using `data-model.md` fields `GatewayRoutePublication.id`, `GatewayRoutePublication.module_id`, `GatewayRoutePublication.module_installation_id`, `GatewayRoutePublication.canonical_api_declaration_id`, `GatewayRoutePublication.publishable_operation_id`, `GatewayRoutePublication.supported_contract_version`, `GatewayRoutePublication.route_publication_metadata_id`, `GatewayRoutePublication.status`, `GatewayRoutePublication.validation_evidence`, `GatewayRoutePublication.last_validated_configuration`, `GatewayRoutePublication.last_validated_at`, `GatewayRoutePublication.data_plane_status`, `GatewayRoutePublication.control_plane_status`, `GatewayRoutePublication.discrepancy_reason`, and `GatewayRoutePublication.correlation_id` in `src/contexts/api-publication/domain/gateway-route-publication.ts` (proof pending: defect-register SC-042)
- [ ] T058 [US11] Implement mandatory gate evaluation and operator-authorized register/update/disable/withdraw use cases; fail closed for unavailable capabilities or missing authorization context in `src/contexts/api-publication/application/publication-service.ts` (reopened: defect-register FR-078, FR-090)
- [ ] T059 [US11] Define the Platform Core-owned Gateway-management port and keep concrete product adapters, route configuration, and production deployment blocked until G-GATEWAY-001 is accepted in `src/contexts/api-publication/application/ports/gateway-management.ts` (reopened: ownership FR-055, FR-056, FR-057, FR-058, FR-059, FR-060, FR-061, FR-062, FR-063, FR-064, FR-065, FR-066, FR-067, FR-068, FR-069, FR-070, FR-071, FR-072, FR-073, FR-074, FR-075, FR-076, FR-077, FR-078, FR-079, FR-155)
- [ ] T060 [US11] Expose governed publication operations through the existing canonical contract and reconcile outcomes without allowing Gateway acceptance to authorize business operations in `src/contexts/api-publication/presentation/route-publication-handler.ts` (reopened: defect-register FR-071)

## Phase 8: User Story 12 - External Consumer Uses a Topology-Independent API (Priority: P1)

**Goal**: Keep external consumer contracts independent of module process, host, or
deployment topology.

**Independent Test**: Use the same consumer and supported contract version before and
after a module topology change without changing the external entry point or configuring
internal deployment addresses.

### Tests for User Story 12

- [ ] T061 [P] [US12] Test an unchanged consumer against the same supported API version before and after a topology change in `tests/e2e/api-publication/topology-independence.test.ts` (reopened: ownership FR-055, FR-056, FR-057, FR-058, FR-059, FR-060, FR-061, FR-062, FR-063, FR-064, FR-065, FR-066, FR-067, FR-068, FR-069, FR-070, FR-155)
- [ ] T062 [P] [US12] Test that every actually exposed channel preserves authentication, tenant, policy, validation, error, idempotency, precondition, audit, and trace semantics in `tests/integration/channels/canonical-capability-conformance.test.ts` (reopened: ownership FR-055, FR-056, FR-057, FR-058, FR-059, FR-060, FR-061, FR-062, FR-063, FR-064, FR-065, FR-066, FR-067, FR-068, FR-069, FR-070, FR-155)

### Implementation for User Story 12

- [ ] T063 [US12] Implement canonical capability resolution through the published contract without exposing internal hosts, ports, service-discovery names, or process boundaries in `src/contexts/api-publication/application/canonical-api-resolution.ts` (reopened: ownership FR-055, FR-056, FR-057, FR-058, FR-059, FR-060, FR-061, FR-062, FR-063, FR-064, FR-065, FR-066, FR-067, FR-068, FR-069, FR-070, FR-071, FR-072, FR-073, FR-074, FR-075, FR-076, FR-077, FR-078, FR-079, FR-155)
- [ ] T064 [US12] Implement a shared invocation boundary that applies caller context, authorization, tenant scope, policy, validation, idempotency, and preconditions using `data-model.md` fields `IdempotencyRecord.tenant_id`, `IdempotencyRecord.principal_id`, `IdempotencyRecord.operation`, `IdempotencyRecord.idempotency_key`, `IdempotencyRecord.request_fingerprint`, and `IdempotencyRecord.status` in `src/shared/application/canonical-capability-invoker.ts` (reopened: defect-register FR-065, FR-077)
- [ ] T065 [US12] Route the existing REST adapter through the shared invocation boundary and preserve canonical errors and output-safety rules in `src/channels/rest/canonical-capability.adapter.ts` (reopened: ownership FR-055, FR-056, FR-057, FR-058, FR-059, FR-060, FR-061, FR-062, FR-063, FR-064, FR-065, FR-066, FR-067, FR-068, FR-069, FR-070, FR-071, FR-072, FR-073, FR-074, FR-075, FR-076, FR-077, FR-078, FR-079, FR-155)
- [ ] T066 [US12] Gate channel conformance only for channels that actually expose a capability and do not add absent channels as a requirement in `src/contexts/governance/application/channel-conformance.ts` (reopened: defect-register FR-079, FR-088)

## Phase 9: User Story 13 - Module Developer Applies Dependency Inversion (Priority: P1)

**Goal**: Keep business policies independent of frameworks, persistence, brokers, and
providers using inward-owned capabilities and Infrastructure adapters.

**Independent Test**: Accept compliant in-process and standalone module fixtures,
reject prohibited inner-layer dependencies, and allow pure domain collaborators
without requiring artificial interfaces.

### Tests for User Story 13

- [ ] T067 [P] [US13] Test valid dependency direction and reject framework, ORM, broker, Gateway, provider, and Infrastructure leakage in `tests/architecture/dependency-direction.test.ts` (proof pending: defect-register SC-028)
- [ ] T068 [P] [US13] Test that architecture findings identify actionable source boundaries and independently block CI regardless of coverage results in `tests/integration/governance/architecture-certification.test.ts` (reopened: ownership FR-081, FR-082, FR-083, FR-084, FR-085, FR-086, FR-087, FR-088, FR-089, FR-090, FR-091, FR-147, FR-148, FR-149, FR-150)

### Implementation for User Story 13

- [ ] T069 [US13] Define inward-owned capability contracts using `data-model.md` fields `CapabilityPort.id`, `CapabilityPort.owner_inner_layer`, `CapabilityPort.owner_bounded_context_id`, `CapabilityPort.capability_semantics`, `CapabilityPort.operation_contract`, and `CapabilityPort.error_contract` in `src/contexts/governance/domain/capability-port.ts` (proof pending: defect-register FR-083, FR-086, FR-106)
- [ ] T070 [US13] Implement layer-aware dependency certification for inner-layer imports, vendor-shaped ports, and Infrastructure adapter direction in `src/contexts/governance/application/architecture-certification.ts` (reopened: defect-register FR-088, SC-021, SC-045)
- [ ] T071 [US13] Produce machine-readable findings with source locations, violated boundaries, and remediation guidance in `src/contexts/governance/application/architecture-certification-report.ts` (reopened: ownership FR-055, FR-056, FR-057, FR-058, FR-059, FR-060, FR-061, FR-062, FR-063, FR-064, FR-065, FR-066, FR-067, FR-068, FR-069, FR-070, FR-081, FR-082, FR-083, FR-084, FR-085, FR-086, FR-087, FR-088, FR-089, FR-090, FR-091, FR-147, FR-148, FR-149, FR-150)
- [ ] T072 [US13] Make architecture certification an independent blocking CI gate in `.github/workflows/ci.yml` (reopened: ownership FR-055, FR-056, FR-057, FR-058, FR-059, FR-060, FR-061, FR-062, FR-063, FR-064, FR-065, FR-066, FR-067, FR-068, FR-069, FR-070, FR-081, FR-082, FR-083, FR-084, FR-085, FR-086, FR-087, FR-088, FR-089, FR-090, FR-091, FR-147, FR-148, FR-149, FR-150)

## Phase 10: User Story 14 - Module Developer Owns and Integrates Private State (Priority: P1)

**Goal**: Let each module own authoritative private state and maintain only its own
derived projections of data owned elsewhere.

**Independent Test**: Verify distinct logical ownership on shared infrastructure,
reject cross-module reads/writes and migrations, and confirm event-fed projections and
supported contracts survive extraction.

### Tests for User Story 14

- [ ] T073 [P] [US14] Test rejection of cross-module SQL, views, repositories, writes, foreign migrations, and overprivileged identities in `tests/architecture/data-sovereignty/private-persistence.test.ts` (proof pending: defect-register FR-094)
- [ ] T074 [P] [US14] Test consumer-owned projections, duplicate delivery, replay/rebuild, tenant context, and owner-specific copy controls in `tests/integration/data-sovereignty/projections-and-copies.test.ts` (proof pending: defect-register FR-101–FR-102, FR-119, SC-057, SC-060, SC-069)

### Implementation for User Story 14

- [ ] T075 [US14] Define module-owned logical persistence boundaries, inward-owned persistence ports, and data-owner declarations without prescribing physical topology in `packages/extension-sdk/src/scaffold/templates/private-persistence.port.ts` (reopened: defect-register SC-052)
- [ ] T076 [US14] Implement owner-only persistence and migration templates for standalone extensions; defer production adapter execution until G-PERSIST-001/002 are accepted in `packages/extension-sdk/src/scaffold/templates/private-persistence.adapter.ts` (reopened: ownership FR-092, FR-093, FR-094, FR-095, FR-096, FR-097, FR-098, FR-099, FR-101, FR-102, FR-103, FR-104, FR-105, FR-106, FR-107, FR-108, FR-109, FR-110, FR-111, FR-112, FR-113, FR-114, FR-115, FR-116, FR-117, FR-118, FR-119, FR-120, FR-151, FR-152, FR-153)
- [ ] T077 [US14] Implement a consumer-owned derived-projection template for governed Integration Events, preserving source and tenant attribution without reading source persistence, using `data-model.md` fields `EventInbox/ProcessedEvent.subscription_id`, `EventInbox/ProcessedEvent.tenant_id`, and `EventInbox/ProcessedEvent.event_id` in `packages/extension-sdk/src/scaffold/templates/derived-projection.ts` (reopened: defect-register FR-109)
- [ ] T078 [US14] Generate distinct publisher-owned Outbox and consumer-owned Inbox persistence declarations using `data-model.md` fields `OutboxEntry.event_id`, `OutboxEntry.tenant_id`, `OutboxEntry.status`, `EventInbox/ProcessedEvent.subscription_id`, `EventInbox/ProcessedEvent.tenant_id`, and `EventInbox/ProcessedEvent.event_id` in `packages/extension-sdk/src/scaffold/templates/messaging-ownership.ts` (reopened: ownership FR-092, FR-093, FR-094, FR-095, FR-096, FR-097, FR-098, FR-099, FR-101, FR-102, FR-103, FR-104, FR-105, FR-106, FR-107, FR-108, FR-109, FR-110, FR-111, FR-112, FR-113, FR-114, FR-115, FR-116, FR-117, FR-118, FR-119, FR-120, FR-151, FR-152, FR-153)
- [ ] T079 [US14] Document owner-specific backup, restore, export, archive, deletion, upgrade, and extraction responsibilities, with production copy protection gated on G-PERSIST-005/006 in `docs/operations/module-data-sovereignty.md` (reopened: ownership FR-092, FR-093, FR-094, FR-095, FR-096, FR-097, FR-098, FR-099, FR-101, FR-102, FR-103, FR-104, FR-105, FR-106, FR-107, FR-108, FR-109, FR-110, FR-111, FR-112, FR-113, FR-114, FR-115, FR-116, FR-117, FR-118, FR-119, FR-120, FR-151, FR-152, FR-153)

## Phase 11: User Story 15 - Platform Operator Certifies Module Data Boundaries (Priority: P1)

**Goal**: Certify module data ownership, private persistence, tenant isolation, and
least-privilege access before affected capabilities become available.

**Independent Test**: Accept declared boundaries that preserve ownership on shared
infrastructure and reject ambiguous ownership, foreign access, overprivileged identities,
and missing required persisted-copy protection evidence.

### Tests for User Story 15

- [ ] T080 [P] [US15] Test positive and negative certification cases for ownership declarations, foreign access, migration authority, and tenant isolation in `tests/unit/governance/module-data-boundaries.test.ts` (reopened: ownership FR-112, FR-113, FR-114, FR-115, FR-116, FR-117, FR-118, FR-119, FR-120, FR-151, FR-152, FR-153)
- [ ] T081 [P] [US15] Test certification contracts and secret-free evidence for primary state, projections, and persisted copies in `tests/contract/governance/module-data-boundary-certification.test.ts` (proof pending: defect-register FR-117, SC-064)
- [ ] T082 [P] [US15] Test module runtime and migration identity boundaries on shared physical infrastructure without cross-owner access in `tests/integration/governance/module-data-boundary-isolation.test.ts` (proof pending: defect-register FR-098–FR-099, FR-113, SC-054, SC-058, SC-063)

### Implementation for User Story 15

- [ ] T083 [US15] Validate ownership declarations against the canonical module identity and manifest using `data-model.md` fields `ModuleDefinition.id` and `ModuleDefinition.manifest_reference` in `src/contexts/governance/application/module-data-declaration-validation.ts` (reopened: defect-register FR-092, SC-052)
- [ ] T084 [US15] Implement certification checks for owner-controlled migrations, least-privilege runtime identity, tenant isolation, access attribution, and AES-256 protection evidence across applicable persisted copies; do not select topology or key-management mechanisms in `src/contexts/governance/application/data-sovereignty-certification.ts` (reopened: defect-register FR-097, SC-055)
- [ ] T085 [US15] Expose attributable, secret-free certification findings and block affected availability when a mandatory boundary fails in `src/contexts/governance/presentation/data-sovereignty-certification.ts` (reopened: ownership FR-092, FR-093, FR-094, FR-095, FR-096, FR-097, FR-098, FR-099, FR-101, FR-102, FR-103, FR-104, FR-105, FR-106, FR-107, FR-108, FR-109, FR-110, FR-111, FR-112, FR-113, FR-114, FR-115, FR-116, FR-117, FR-118, FR-119, FR-120, FR-151, FR-152, FR-153)

## Phase 12: User Story 16 - Authorized Capabilities Deliver Governed Human Notifications (Priority: P1)

**Goal**: Deliver human notifications through an authorized, provider-neutral capability
while the consuming context retains its business obligation and workflow authority.

**Independent Test**: Verify authorized intent acceptance/rejection and evidence-backed
delivery status, including tenant isolation, exact retries, safe templates, and outcomes
that do not imply human receipt or mutate consumer business state.

### Tests for User Story 16

- [ ] T086 [P] [US16] Test synchronous intent acceptance/rejection separately from delivery, using the canonical Notification Application contract without adding an HTTP route in `tests/contract/notification/intent-submission.test.ts` (reopened: ownership FR-122, FR-123, FR-124, FR-125, FR-126, FR-127, FR-128, FR-129, FR-130, FR-131, FR-132, FR-133, FR-134, FR-135, FR-136, FR-137, FR-138, FR-157)
- [ ] T087 [P] [US16] Test positive and negative Notification authority: authorized logical-recipient resolution succeeds; arbitrary/cross-tenant recipients, caller-supplied physical-address substitution, unrestricted relay, provider selection/override, provider-specific canonical input, classification downgrade, unauthorized template selection, unsafe action context, and bypass of minimization/redaction/encryption/retention fail in `tests/unit/notification/intent-boundaries.test.ts` (reopened: ownership FR-122, FR-123, FR-124, FR-125, FR-126, FR-127, FR-128, FR-129, FR-130, FR-131, FR-132, FR-133, FR-134, FR-135, FR-136, FR-137, FR-138, FR-141, FR-142, FR-143, FR-144, FR-145, FR-157)
- [ ] T088 [P] [US16] Test named positive and negative lifecycle distinctions: platform acceptance != queueing; queueing != provider submission; submission != provider acceptance; provider acceptance != delivery or human receipt; delivery != approval/acknowledgment/consent/authorization; opens cause no business action; timeout/unknown != success; exact retry creates no duplicate; delivery/open telemetry cannot mutate consumer business state in `tests/integration/notification/delivery-governance.test.ts` (reopened: ownership FR-122, FR-123, FR-124, FR-125, FR-126, FR-127, FR-128, FR-129, FR-130, FR-131, FR-132, FR-133, FR-134, FR-135, FR-136, FR-137, FR-138, FR-141, FR-142, FR-143, FR-144, FR-145, FR-157)

### Implementation for User Story 16

- [ ] T089 [US16] Model consumer-owned intent facts using `data-model.md` fields `NotificationIntent.intent_id`, `NotificationIntent.idempotency_identity`, `NotificationIntent.source_context`, `NotificationIntent.source_module`, `NotificationIntent.source_capability`, `NotificationIntent.requesting_principal_ref`, `NotificationIntent.scope_type`, `NotificationIntent.tenant_id`, `NotificationIntent.logical_recipient_ref`, `NotificationIntent.purpose`, `NotificationIntent.notification_type`, `NotificationIntent.requested_channel`, `NotificationIntent.template_id`, `NotificationIntent.template_version`, `NotificationIntent.locale`, `NotificationIntent.validated_parameters`, `NotificationIntent.classification`, `NotificationIntent.action_context`, `NotificationIntent.correlation_id`, `NotificationIntent.trace_context`, `NotificationIntent.created_at`, `NotificationIntent.importance`, and `NotificationIntent.semantic_category` in `src/contexts/notification/domain/notification-intent.ts` (reopened: defect-register FR-123, SC-074)
- [ ] T090 [US16] Model `NotificationDelivery` with exact canonical `data-model.md` citations `NotificationDelivery.delivery_id`, `NotificationDelivery.intent_id`, `NotificationDelivery.scope_type`, `NotificationDelivery.tenant_id`, `NotificationDelivery.logical_recipient_ref`, `NotificationDelivery.resolved_channel`, `NotificationDelivery.destination_ref`, `NotificationDelivery.template_id`, `NotificationDelivery.template_version`, `NotificationDelivery.classification`, `NotificationDelivery.status`, `NotificationDelivery.latest_outcome`, `NotificationDelivery.attempt_count`, `NotificationDelivery.created_at`, `NotificationDelivery.accepted_at`, `NotificationDelivery.queued_at`, `NotificationDelivery.submitted_at`, `NotificationDelivery.provider_accepted_at`, `NotificationDelivery.delivered_at`, `NotificationDelivery.latest_outcome_at`, `NotificationDelivery.correlation_id`, `NotificationDelivery.trace_context`, and `NotificationDelivery.evidence_ref`. Model `NotificationDeliveryAttempt` only by its canonical data-model definition/invariants (attempt identity, delivery association, sequence, channel, normalized outcome/failure, retry eligibility, timestamps, correlation/trace, evidence); the model declares no machine-stable field identifiers for those attempt concepts, so do not invent `Entity.field` names or transitions in `src/contexts/notification/domain/notification-delivery.ts` (reopened: defect-register FR-126, FR-127, FR-140)
- [ ] T091 [US16] Implement provider-neutral template, parameter, locale, classification, and safe-navigation validation using exact named `NotificationTemplate.template_id`, `NotificationTemplate.version`, `NotificationTemplate.scope_type`, and applicable `NotificationTemplate.tenant_id` fields plus the schema's named classification/lifecycle concepts; reject unauthorized template selection, missing/undeclared parameters, unsafe URLs, injection, and secret or over-classified content without inventing `classification`/`status` field identifiers or selecting a rendering engine in `src/contexts/notification/application/validate-notification-template.ts` (reopened: defect-register FR-134, FR-135, FR-137)
- [ ] T092 [US16] Implement authorized synchronous intent acceptance/rejection and provider-neutral exact-retry semantics using `data-model.md` fields `NotificationIntent.idempotency_identity`, `NotificationIntent.scope_type`, `NotificationIntent.tenant_id`, `NotificationIntent.logical_recipient_ref`, and `NotificationIntent.classification`; define deterministic replay/conflict contracts and fixtures now, but defer the state-changing idempotency mechanism and Outbox/Inbox integration until G-PERSIST-004 is accepted in `src/contexts/notification/application/submit-notification-intent.ts` (reopened: defect-register FR-122, FR-130, FR-136)
- [ ] T093 [US16] Define inward-owned provider-neutral delivery and destination-resolution ports; initially require EMAIL without selecting a provider, using `data-model.md` fields `NotificationIntent.requested_channel`, `NotificationDelivery.resolved_channel`, and `NotificationChannel` in `src/contexts/notification/application/ports/notification-delivery.ts` (reopened: defect-register FR-124, FR-139, FR-141)
- [ ] T094 [US16] Implement provider-neutral Notification state-transition semantics and authorized tenant-scoped redacted status/query state using `NotificationIntent.idempotency_identity`, `NotificationIntent.scope_type`, `NotificationIntent.tenant_id`, `NotificationIntent.classification`, `NotificationIntent.correlation_id`, and `NotificationIntent.trace_context`; use exact `data-model.md` fields `NotificationDelivery.status`, `NotificationDelivery.latest_outcome`, `NotificationDelivery.attempt_count`, `NotificationDelivery.latest_outcome_at`, `NotificationDelivery.scope_type`, `NotificationDelivery.tenant_id`, `NotificationDelivery.destination_ref`, `NotificationDelivery.classification`, `NotificationDelivery.correlation_id`, `NotificationDelivery.trace_context`, and `NotificationDelivery.evidence_ref`, plus the canonical `NotificationDeliveryAttempt` definition/invariants for sequence, normalized outcome/failure, retry eligibility, timestamps, and evidence without inventing field names. Keep acceptance distinct from queueing/submission/provider acceptance/delivery; represent unknown/indeterminate and terminal failure without success fallback; keep evidence, correlation, trace, and query visibility scoped/redacted. Defer state-changing retry mechanics to G-PERSIST-004 and provider/routing work to G-NOTIF-001, rendering-engine selection to G-NOTIF-002, tracking to G-NOTIF-003, numeric timeout/retry/retention policy to G-NOTIF-004, and any outcome Integration Event to G-NOTIF-005 in `src/contexts/notification/application/query-delivery-status.ts` (reopened: defect-register FR-133, FR-140, FR-145)

## Phase 13: User Story 5 - Extension Developer Discovers and Installs Available Extensions (Priority: P2)

**Goal**: Discover reviewed extensions, inspect their contracts, and install only
approved artifacts with their compatible dependencies.

**Independent Test**: Search the catalog, inspect release details, and install an
approved extension with dependencies; verify exact-digest approval, compatibility,
and failure containment.

### Tests for User Story 5

- [x] T095 [P] [US5] Test catalog filtering, release details, and documentation references in `tests/unit/module-catalog/catalog-discovery.test.ts`
- [x] T096 [P] [US5] Test review/approval transitions, concurrency preconditions, exact-digest binding, and denial of premature installation in `tests/contract/module-catalog/review-workflow.test.ts`
- [x] T097 [P] [US5] Test dependency resolution, cycle rejection, failed-module containment, and preservation of assigned event obligations in `tests/integration/module-catalog/install-lifecycle.test.ts`

### Implementation for User Story 5

- [ ] T098 [US5] Model submission, catalog, and installation state using the canonical `ModuleSubmission` definition (versioned manifest, immutable artifact reference/digest, and permitted status transitions; do not invent a separately named manifest field), `data-model.md` fields `ModuleSubmission.id`, `ModuleSubmission.tenant_id`, `ModuleSubmission.submitted_by`, `ModuleSubmission.submitted_at`, `ModuleSubmission.artifact_digest`, `ModuleSubmission.status`, `ModuleDefinition.id`, `ModuleDefinition.current_version`, `ModuleDefinition.manifest_reference`, `ModuleInstallation.id`, `ModuleInstallation.approved_artifact_digest`, and `ModuleInstallation.status` in `src/contexts/module-catalog/domain/module-catalog-models.ts` (reopened: ownership FR-018, FR-019, FR-020, FR-021, FR-022, FR-023, FR-024)
- [ ] T099 [US5] Implement catalog list/detail queries and compatibility filters using `data-model.md` fields `ModuleDefinition.description`, `ModuleDefinition.current_version`, and `ModuleDefinition.manifest_reference`; add provider-neutral marketplace filters by category, language and compatibility and return installed-module version/status views (FR-046–FR-047) in `src/contexts/module-catalog/application/catalog-queries.ts` (reopened: defect-register FR-020, FR-046, FR-047)
- [ ] T100 [US5] Implement authorized review, approval, publication, and revocation with exact digest binding and immutable decision evidence using `data-model.md` fields `ModuleSubmission.status`, `ModuleSubmission.artifact_digest`, `ModuleReviewDecision.artifact_digest`, `ModuleReviewDecision.reviewer_identity`, `ModuleReviewDecision.reviewed_at`, `ModuleReviewDecision.result`, `ModuleApprovalDecision.artifact_digest`, `ModuleApprovalDecision.effective_policy_version`, `ModuleApprovalDecision.approver_identity`, `ModuleApprovalDecision.approved_at`, and `ModuleApprovalDecision.result` in `src/contexts/module-catalog/application/submission-lifecycle.ts` (reopened: defect-register FR-019, SC-037)
- [ ] T101 [US5] Implement approved-artifact eligibility, dependency resolution, and install/start/stop/upgrade/uninstall transitions using `data-model.md` fields `ModuleInstallation.approved_artifact_digest`, `ModuleInstallation.status`, `ModuleInstallation.installed_at`, `ModuleInstallation.updated_at`, `ModuleInstallation.failure_reason`, and `ModuleInstallation.standards_grace_id` in `src/contexts/module-catalog/application/module-lifecycle.ts` (reopened: defect-register FR-021, FR-023, FR-024, SC-015)
- [ ] T102 [US5] Implement tenant enablement without permitting one tenant to mutate another tenant's installation using exact `data-model.md` fields `TenantModuleEnablement.tenant_id`, `TenantModuleEnablement.module_installation_id`, `TenantModuleEnablement.status`, `TenantModuleEnablement.version`, and model-defined timestamps in `src/contexts/module-catalog/application/tenant-module-enablement.ts` (reopened: ownership FR-018, FR-019, FR-020, FR-021, FR-022, FR-023, FR-024)
- [ ] T103 [US5] Implement extension list, detail, and install CLI commands through catalog and installation Application capabilities; include provider-neutral CLI download and installation instructions (FR-048), with no real artifact download, in `packages/cli/src/commands/extension/extension-commands.ts` (reopened: defect-register FR-048)

## Phase 14: User Story 6 - Configuration Manager Updates Environment-Specific Settings (Priority: P2)

**Goal**: Resolve and update environment-specific configuration with validation,
secret-reference handling, and safe activation semantics.

**Independent Test**: Verify source/scope precedence, immediate feature-flag changes,
rejected-update preservation, secret redaction, and staged database URL activation
after restart.

### Tests for User Story 6

- [ ] T104 [P] [US6] Test source and scope precedence, environment-specific resolution, invalid-update preservation, and feature-flag application in `tests/unit/configuration/configuration-resolution.test.ts` (reopened: ownership FR-029, FR-030, FR-031, FR-032, FR-033)
- [ ] T105 [P] [US6] Test authorization, conditional updates, secret redaction, and audit records in `tests/contract/configuration/configuration-api.test.ts` (reopened: ownership FR-029, FR-030, FR-031, FR-032, FR-033)
- [ ] T106 [P] [US6] Test secret references and staged database URL activation across restart without replacing the active setting early. For SC-008, distinguish runtime-reloadable from restart-staged items using each item's governed schema/policy: runtime reload is the default, and staging is allowed only for a documented Infrastructure resource or process bootstrap dependency that cannot safely be replaced in place, not automatically for a dependency class. Prove authorized valid runtime-reloadable changes become effective without restart, including ordinary business configuration, tenant settings, feature and RBAC/policy data; prove an authorized valid restart-staged change is validated and staged while the old effective value remains authoritative until restart, and an invalid staged value never becomes effective. Verify secret redaction in captured input, output, logs, traces, and evidence in `tests/integration/configuration/configuration-lifecycle.test.ts` (reopened: ownership FR-029, FR-030, FR-031, FR-032, FR-033, SC-008)

### Implementation for User Story 6

- [ ] T107 [US6] Model configuration values using exact `data-model.md` fields `ConfigurationValue.id`, `ConfigurationValue.key`, `ConfigurationValue.source`, `ConfigurationValue.scope_type`, `ConfigurationValue.tenant_id`, `ConfigurationValue.module_id`, `ConfigurationValue.environment`, `ConfigurationValue.version`, `ConfigurationValue.value`, `ConfigurationValue.secret_reference`, `ConfigurationValue.secret`, `ConfigurationValue.valid_from`, and `ConfigurationValue.updated_at`; model change history only from the canonical `ConfigurationChange` definition, which names actor/reason/timestamp/validation result as concepts rather than machine-stable field identifiers, in `src/contexts/configuration/domain/configuration-records.ts` (reopened: ownership FR-029, FR-030, FR-031, FR-032, FR-033)
- [ ] T108 [US6] Implement source/scope resolution, validated updates, last-valid-value preservation, immediate feature-flag application, and restart-staged database URL changes using exact `data-model.md` fields `ConfigurationValue.source`, `ConfigurationValue.scope_type`, `ConfigurationValue.environment`, `ConfigurationValue.value`, `ConfigurationValue.secret_reference`, `ConfigurationValue.valid_from`, and `ConfigurationValue.version`; implement the validation-result concept without inventing a field identifier in `src/contexts/configuration/application/apply-configuration.ts` (reopened: defect-register FR-031, FR-032)
- [ ] T109 [US6] Implement authorized configuration handlers and immutable history with strong concurrency preconditions, external secret references, redacted before/after evidence, and no secret product selection; use only identifiers explicitly present in `data-model.md` and map the remaining `ConfigurationChange` concepts through its canonical definition in `src/contexts/configuration/presentation/configuration-handlers.ts` (reopened: defect-register FR-033, SC-015)

## Phase 15: User Story 7 - Governance Officer Audits Module Compliance and Standards Evolution (Priority: P2)

**Goal**: Assess modules against versioned standards and govern standards evolution
with impact preview, explicit release, provenance, and controlled grace.

**Independent Test**: Inspect compliance reports and standards history, preview a
change without mutation, then explicitly publish it and verify grace and lifecycle
outcomes.

### Tests for User Story 7

- [ ] T110 [P] [US7] Test standards versioning, immutable history, preview without mutation, and explicit release authorization in `tests/unit/governance/standards-evolution.test.ts` (reopened: ownership FR-034, FR-035, FR-036, FR-037, FR-038, FR-039)
- [ ] T111 [P] [US7] Test compliance reports, remediation guidance, audit provenance, and transition history in `tests/contract/governance/compliance-reports.test.ts` (reopened: ownership FR-034, FR-035, FR-036, FR-037, FR-038, FR-039)
- [ ] T112 [P] [US7] Test existing-installation-only grace, rejection of new non-compliant installs, and expiry impact on dependents in `tests/integration/governance/standards-grace.test.ts` (reopened: defect-register SC-019)

### Implementation for User Story 7

- [ ] T113 [US7] Model standards versions and grace using `data-model.md` fields `StandardsVersion.version`, `StandardsVersion.release_date`, `StandardsVersion.breaking_changes`, `StandardsVersion.migration_guide`, `StandardsGrace.id`, `StandardsGrace.standards_version`, `StandardsGrace.started_at`, and `StandardsGrace.expires_at` in `src/contexts/governance/domain/standards-models.ts` (proof pending: defect-register FR-034)
- [ ] T114 [US7] Implement an impact-preview query that identifies affected modules and certifications without changing standards or reports in `src/contexts/governance/application/standards-impact-preview.ts` (reopened: ownership FR-034, FR-035, FR-036, FR-037, FR-038, FR-039)
- [ ] T115 [US7] Implement explicit Platform Operator-authorized standards publish/refresh with retained history and audit provenance in `src/contexts/governance/application/publish-standards.ts` (reopened: defect-register FR-038, SC-015)
- [ ] T116 [US7] Implement compliance assessment and report history using `data-model.md` fields `ComplianceReport.id`, `ComplianceReport.module_installation_id`, `ComplianceReport.standards_version`, `ComplianceReport.assessed_at`, `ComplianceReport.violations`, and `ComplianceReport.status`; record `ComplianceTransition` history using only the canonical concepts of module, standards version, prior/new status, and timestamp because the model does not enumerate separate transition field identifiers in `src/contexts/governance/application/compliance-assessment.ts` (reopened: ownership FR-034, FR-035, FR-036, FR-037, FR-038, FR-039)
- [ ] T117 [US7] Enforce grace only for installations already present when it begins, gate new installations against current standards, and disable affected non-compliant modules/dependents at expiry using `data-model.md` fields `StandardsGrace.standards_version`, `StandardsGrace.started_at`, `StandardsGrace.expires_at`, `ModuleInstallation.installed_at`, `ModuleInstallation.status`, and `ModuleInstallation.standards_grace_id` in `src/contexts/governance/application/standards-lifecycle.ts` (reopened: defect-register FR-039, SC-019)

## Phase 16: User Story 8 - Developer Accesses Developer Portal for Documentation and Examples (Priority: P2)

**Goal**: Provide accessible, searchable developer documentation, examples, portal
capabilities, and tooling credentials without granting business authority.

**Independent Test**: Search for event-publishing guidance, run an example against its
contract, inspect module and standards documentation, and verify accessible portal
navigation and tooling-only credential behavior.

### Tests for User Story 8

- [ ] T118 [P] [US8] Test documentation search/page contracts and links to canonical API and event contracts. For SC-010, use a representative version-controlled corpus and query fixtures mapping every query to expected document/section identifiers covering module scaffolding (`module-scaffolding/quickstart`, `module-scaffolding/template-contract`), API-first/Application capability usage (`api-first/application-capability`), authentication/IAM/RBAC (`identity-access/rbac`), tenant context (`multi-tenancy/tenant-context`), Event Bus (`event-bus/publish-and-consume`), and module contracts/certification (`module-governance/contracts-and-certification`). Prove at least one expected identifier for every query appears in the normal user-visible result window and measure the search response against the under-one-second target; verify no other-tenant or private-scope content leaks and an unknown-topic fixture yields the documented no-match response without a fabricated result. Record fixture revision, results, and timings in `tests/contract/portal/documentation-api.test.ts` (reopened: dod-item-5 SC-010)
- [ ] T119 [P] [US8] Test runnable examples and an external-partner portal workflow without Core-repository access, plus developer credentials limited to developer/extension tooling, deny-by-default allowlisted scopes, denied tenant-business APIs and tenant-user RBAC, denied tenant-context override, and a separately authenticated tenant identity for business APIs in `tests/e2e/portal/developer-portal.test.ts` (proof pending: defect-register SC-011)
- [x] T120 [P] [US8] Test WCAG 2.2 AA requirements for the in-scope documentation and developer portals in `tests/accessibility/portal/wcag22-aa.test.ts`

### Implementation for User Story 8

- [ ] T121 [US8] Publish current API, Event Bus, SDK, module-template, and standards guidance from canonical contracts, including standards version-history publication, in `docs/developer/api-reference.md`, `docs/developer/event-bus.md`, `docs/developer/extension-sdk.md`, and `docs/developer/standards.md` (reopened: ownership FR-040, FR-041, FR-042, FR-043, FR-044)
- [ ] T122 [US8] Implement accessible documentation search and portal views without duplicating Application authorization, including standards-history consultation, in `src/channels/portal/documentation-search.adapter.ts` (reopened: defect-register FR-040–FR-044)
- [ ] T123 [US8] Implement developer credential issue/revoke operations through identity capabilities, with tooling-only authority and issuance-only secret display, using `data-model.md` fields `ApiCredential.id`, `ApiCredential.tenant_id`, `ApiCredential.owner_user_id`, `ApiCredential.label`, `ApiCredential.status`, `ApiCredential.created_at`, `ApiCredential.expires_at`, `ApiCredential.last_used_at`, `ApiCredential.revoked_at`, and `ApiCredential.secret_verifier` in `src/contexts/identity-access/application/developer-credentials/manage-credentials.ts` (reopened: defect-register FR-045)

## Phase 17: User Story 9 - SDK Consumer Implements Standalone Extension Outside Core Repository (Priority: P3)

**Goal**: Enable external consumers to build typed, standalone extensions against
governed platform contracts without forking Core or accessing another module's state.

**Independent Test**: Build standalone extension fixtures against the SDK and verify
they use governed API/event contracts, preserve tenant/trace context, and cannot
import Core-private state or vendor-specific infrastructure.

### Tests for User Story 9

- [ ] T124 [P] [US9] Test SDK type exports and standalone package compilation from an external consumer fixture. For SC-012, use the existing static type-check/build toolchain to require positive fixtures for applicable canonical Domain/Application, generated-module, and extension/SDK contracts to compile, and negative fixtures for incompatible request/response shapes, invalid required-field types, missing required typed fields, prohibited cross-layer typed dependencies where statically checked, and incompatible contract versions where statically detectable to fail static validation without reaching runtime to expose the specified violation. Limit evidence to statically representable type-contract violations; do not claim static detection of runtime business, authorization, network, persistence, schema, or external-data failures in `tests/contract/extension-sdk/type-surface.test.ts` (proof pending: defect-register SC-012)
- [ ] T125 [P] [US9] Test event compatibility, tenant context, correlation/trace propagation, and duplicate-safe consumption; prove SDK subscribers enter a canonical authoritative Application capability with no domain or persistence shortcut in `tests/integration/extension-sdk/event-bus-interop.test.ts` (reopened: defect-register SC-033)
- [ ] T126 [P] [US9] Test that standalone consumers cannot import Core-private implementations, brokers, providers, or another module's persistence in `tests/architecture/extension-sdk/standalone-boundaries.test.ts` (reopened: ownership FR-049, FR-050, FR-051, FR-052, FR-053, FR-054, FR-081, FR-082, FR-083, FR-084, FR-085, FR-086, FR-087, FR-088, FR-089, FR-090, FR-091)

### Implementation for User Story 9

- [ ] T127 [US9] Configure an independently buildable extension SDK package and declaration checks without registry publication in `packages/extension-sdk/package.json` and `packages/extension-sdk/tsconfig.json` (proof pending: defect-register FR-049, FR-054, SC-012)
- [ ] T128 [US9] Implement typed SDK exports for canonical API/event contracts, tenant and trace context, configuration, logging, and telemetry in `packages/extension-sdk/src/index.ts` (reopened: defect-register FR-050, FR-052, FR-053, FR-060)
- [ ] T129 [US9] Implement standalone extension scaffolding and governed Event Bus/API adapters without exposing broker clients or Core-private persistence in `packages/extension-sdk/src/scaffold/standalone-extension.ts` (reopened: defect-register FR-051, FR-089)

## Phase 18: User Story 10 - System Administrator Monitors Platform Health and Module Telemetry (Priority: P3)

**Goal**: Provide operational health, module telemetry, distributed traces, event
delivery visibility, and deployment-specific capacity/recovery evidence.

**Independent Test**: Trace a request across the Gateway and downstream modules, inspect
health and delivery signals, and verify alerts and capacity/recovery reports do not
reveal protected tenant data or change business state.

### Tests for User Story 10

- [ ] T130 [P] [US10] Test authenticated, bounded module telemetry and trace propagation across Gateway and downstream flows. For SC-016, exercise representative success and failure operations in a compliant Foundation module entering canonical Application capabilities through a governed API/channel and existing Foundation observability abstractions, without operation-specific telemetry calls, provider SDK calls, tracing/metrics boilerplate, or vendor-specific observability code. Verify automatically emitted applicable structured logs, traces, and metrics include operation/capability identity, request/operation identity, safe tenant/scope, correlation identifier, trace context, outcome, duration, and normalized failure classification; prove success and failure emission, correlation/trace linkage, redaction of sensitive and secret data, no need for provider/vendor-specific instrumentation, and module independence from the observability backend in `tests/contract/observability/module-telemetry.test.ts` and `tests/integration/observability/distributed-tracing.test.ts` (reopened: ownership FR-081, FR-082, FR-083, FR-084, FR-085, FR-086, FR-087, FR-088, FR-089, FR-090, FR-091, FR-147, FR-148, FR-149, FR-150, SC-016)
- [ ] T131 [P] [US10] Test tenant-safe queue/delivery visibility using `data-model.md` fields `EventDelivery.event_id`, `EventDelivery.subscription_id`, `EventDelivery.subscriber_module_id`, `EventDelivery.tenant_id`, `EventDelivery.status`, `EventDelivery.attempt_count`, `EventDelivery.next_attempt_at`, `EventDelivery.last_error`, `EventDelivery.assigned_at`, and `EventDelivery.processed_at` in `tests/integration/observability/event-delivery-signals.test.ts` (reopened: ownership FR-081, FR-082, FR-083, FR-084, FR-085, FR-086, FR-087, FR-088, FR-089, FR-090, FR-091, FR-112, FR-113, FR-114, FR-115, FR-116, FR-117, FR-118, FR-119, FR-120, FR-147, FR-148, FR-149, FR-150)
- [ ] T132 [P] [US10] Test that notification delivery outcomes cannot resolve alert state and that health reports unavailable dependencies accurately in `tests/e2e/observability/health-and-alert-authority.test.ts` (proof pending: defect-register SC-082, FR-156, SC-080)

### Implementation for User Story 10

- [ ] T133 [US10] Implement automatic metrics, structured logs, correlation, and trace instrumentation through provider-neutral OpenTelemetry interfaces without choosing an exporter/backend in `src/shared/observability/open-telemetry.ts` (reopened: defect-register FR-062, FR-091, SC-030)
- [ ] T134 [US10] Implement authorized liveness, readiness, module-health, and event-delivery views with tenant-data minimization and secret redaction; add persistence and projection health attribution to owning module and tenant, with no credential, secret or cross-tenant data in `src/contexts/governance/presentation/health-status.ts` (reopened: defect-register FR-118, SC-070)
- [ ] T135 [US10] Implement an alert-to-NotificationIntent bridge that keeps alert state authoritative in Governance using `data-model.md` fields `NotificationIntent.scope_type`, `NotificationIntent.tenant_id`, `NotificationIntent.source_context`, `NotificationIntent.source_module`, `NotificationIntent.source_capability`, `NotificationIntent.purpose`, `NotificationIntent.notification_type`, `NotificationIntent.logical_recipient_ref`, `NotificationIntent.classification`, `NotificationIntent.action_context`, `NotificationIntent.correlation_id`, and `NotificationIntent.trace_context` in `src/contexts/governance/application/notification-alert-bridge.ts` (reopened: ownership FR-081, FR-082, FR-083, FR-084, FR-085, FR-086, FR-087, FR-088, FR-089, FR-090, FR-091, FR-147, FR-148, FR-149, FR-150, FR-156)
- [ ] T136 [US10] Validate deployment-specific capacity and recovery evidence against `DeploymentCapacityProfile` without introducing a universal capacity, RPO, or RTO target; gate production sizing and recovery settings on G-DEPLOY-001, G-PERSIST-006, and G-RESILIENCE-001 in `src/contexts/governance/application/deployment-readiness.ts`

## Phase 19: Polish & Cross-Cutting Concerns

**Purpose**: Validate the complete platform against governance, security, performance,
documentation, and release requirements without weakening independent gates.

- [ ] T137 Enforce each Constitution v2.4.1 coverage threshold independently with its own denominator, machine-readable report, pass/fail result, and CI block: Domain >=85%, critical Domain >=95%, Application >=85%, critical Application >=95%, Infrastructure >=70%, Presentation >=60%, and each generated feature's unit tests >=85%. Prohibit cross-layer averaging and blanket thresholds; any missing/failed threshold blocks CI independently of all other percentages in `.github/workflows/ci.yml` (FR-121, SC-073)
- [ ] T138 [P] Verify tenant isolation, RBAC, session revocation, input validation, output safety, secret management, audit, and AES-256 evidence in `tests/security/platform-security.test.ts` (FR-005–FR-011, FR-061, FR-065; SC-007, SC-044) (reopened: ownership FR-005, FR-006, FR-007, FR-008, FR-009, FR-010, FR-011, FR-061, FR-065, SC-007, SC-044)
- [ ] T139 Validate `openapi.yaml`, `integration-events-v1.yaml`, `notification-application.schema.json`, `child-provisioning-request.schema.json`, and `module-api-declarations.schema.json`: parse syntax; resolve local `$ref`s; validate schemas and OpenAPI semantics; require unique operationIds, valid request/response schemas, response-status semantics, canonical Problem envelopes, authentication/security declarations, and positive/negative fixtures. Require the exact operation matrix and operation-level request/response/Problem, authority, scope, idempotency/precondition, and exposure mappings. A missing semantic validator means BLOCKED, never PASS; block CI and external route exposure until every applicable check passes. Assert zero ChildProvisioningRequest and Notification REST routes and no placeholder Notification Integration Event in `tests/contract/contracts/contract-validation.test.ts` and `.github/workflows/ci.yml` (FR-065, FR-071–FR-079, FR-090, FR-158–FR-160; SC-039–SC-044, SC-050–SC-051, SC-084–SC-089) (reopened: ownership FR-065, FR-071, FR-072, FR-073, FR-074, FR-075, FR-076, FR-077, FR-078, FR-079, FR-090, FR-155, FR-158, FR-159, FR-160, SC-039, SC-040, SC-041, SC-042, SC-043, SC-044, SC-051, SC-084, SC-085, SC-086, SC-087, SC-088)
- [ ] T140 [P] Run criterion-specific performance scenarios for tenant/authentication latency, scaffold time, event-acceptance latency, 10-module startup, governance throughput, documentation-search latency, and time-to-first-event against the exact thresholds in SC-001–005, SC-009–010, and SC-017; report measured evidence without inventing deployment-wide targets in `tests/performance/platform-thresholds.test.ts`
- [ ] T141 [P] Run each scenario enumerated in `specs/001-platform-core-foundation/quickstart.md` as an end-to-end/accessibility case, including tenant/delegation, cross-channel authorization, event retry/drain, module failure/grace, data sovereignty, API publication/topology, trace propagation, credential limits, staged configuration, recovery, Notification, and validation gates; include standards-history publication and consultation, and multiple standalone extensions starting at platform startup and communicating through platform contracts in `tests/accessibility/quickstart-accessibility.test.ts` and `tests/e2e/quickstart/quickstart-scenarios.test.ts`
- [ ] T142 Produce and maintain the mandatory release-blocking Platform Core architecture documentation in `docs/architecture/platform-boundaries.md`: include a component diagram; bounded contexts and module boundaries; authoritative Application capabilities and published module contracts; inbound ports/adapters and outbound ports/adapters; Event Bus, Platform Notification, internal Child Provisioning (no external route), and API/Gateway exposure boundaries; private-state ownership and persistence boundaries; and decision gates/technologies intentionally deferred. Keep the diagram and prose aligned with implemented contracts and architecture tests; missing or outdated documentation is not PASS. Authority: Constitution v2.4.1 Code Generation Standards architecture-documentation requirement, Pre-Implementation Checklist, Contract-First Delivery; FR-087–FR-090, FR-121; SC-021, SC-045, SC-073 (reopened: ownership FR-081, FR-082, FR-083, FR-084, FR-085, FR-086, FR-087, FR-088, FR-089, FR-090, FR-091, SC-021, SC-045)
- [ ] T143 Verify the decision-gate register against current `research.md` and the Constitution v2.4.1 Pre-Implementation Checklist and Contract-First Delivery assurance gates (FR-088, FR-090, FR-108–FR-121; SC-021, SC-045, SC-052–SC-073): each gate must have a stable ID, accountable owner, evidence, stopping condition, selected/deferred/omitted disposition, and exact blocked downstream work; for gate-bound contract/model work, verify the affected canonical contract/schema/fields and positive/negative evidence resolve through T139/T152. Record machine-readable status without redefining decisions; incomplete gate evidence blocks the gated work in `evidence/reports/decision-gate-status.json` (reopened: ownership FR-088, FR-090, FR-108, FR-109, FR-110, FR-111, FR-112, FR-113, FR-114, FR-115, FR-116, FR-117, FR-118, FR-119, FR-120, SC-021, SC-045, SC-052, SC-053, SC-054, SC-055, SC-056, SC-057, SC-058, SC-060, SC-061, SC-062, SC-063, SC-064, SC-065, SC-066, SC-067, SC-068, SC-069, SC-070, SC-071, SC-072)
- [ ] T144 Produce the final Foundation release-readiness evidence and block release unless all checks pass: T154 proves every non-deferred FR-001–FR-160 covered and every BUILDABLE/COMPOSITE SC-001–SC-089 has direct evidence; mandatory suites and T137 thresholds pass independently; T155 architecture review passes; T139 contracts and semantic OpenAPI gate pass wherever exposure applies; no unresolved CRITICAL/HIGH constitutional finding, premature technology selection, unauthorized cross-context persistence, or Foundation RACI leakage remains; every active decision gate is PASS or a valid deferral with owner, evidence, stopping condition, and exact blocked work; and Child Provisioning/Notification authority boundaries hold. Authority: Constitution v2.4.1 Pre-Implementation Checklist and Contract-First Delivery; FR-088, FR-090, FR-121, FR-158–FR-160; SC-073–SC-089. Missing/outdated mandatory architecture documentation or any failed check is BLOCKED, not PASS, in `docs/operations/release-readiness.md` and `evidence/reports/release-readiness.md`. Gateway product selection requires an accepted ADR; until then G-GATEWAY-001 remains a valid deferral (owner Platform Core Architecture)
- [ ] T145 Mechanically audit the completeness of T137's enforcement rather than duplicating coverage enforcement: verify every required threshold has a denominator and machine-readable report; missing report is FAIL; no cross-layer averaging or omitted threshold is permitted; every independently blocking T005 suite reports its own outcome; and a failed suite cannot be compensated for by any coverage percentage. Fail CI on any violation in `tests/governance/coverage-threshold-enforcement-completeness.test.ts` and `.github/workflows/ci.yml` (FR-121, SC-073; meta-verification of T137/T005) (reopened: dod-item-5 FR-121, SC-073)
- [ ] T146 [P] Add positive compliant-design fixtures that pass and negative prohibited-design fixtures that automated implementation tools must refuse: shared authoritative business tables, direct cross-context SQL, foreign repository/ORM imports, another module's migrations, private persistence access, vendor/infrastructure leakage into Domain/Application, persistence bypass of governed contracts/events, undeclared shared schema, and technology selection before its decision gate; emit actionable refusal evidence and independently block CI in `tests/architecture/data-sovereignty/agent-design-refusal.test.ts` (FR-120, SC-072) (proof pending: defect-register FR-120, SC-072, SC-028)
- [ ] T147 [P] Test functional module/standards evolution with at least 10 representative compliant module fixtures and an incompatible fixture: compliant modules register through governed metadata/contracts, compatible standards evolution remains usable, and incompatible modules are rejected or lifecycle-gated. Keep behavior assertions separate from the bounded source-diff audit in T153 in `tests/integration/module-catalog/standards-evolution-registration.test.ts` (FR-018, FR-022, FR-027, FR-034, FR-036, FR-063, SC-005, SC-019, SC-021, SC-045) (reopened: defect-register SC-019)
- [ ] T148 [P] Make Notification C1 authority assurance an independently blocking suite, retaining positive authorized logical-recipient resolution and negative arbitrary/cross-tenant recipient, physical-address substitution, relay, provider override, canonical provider input, classification downgrade, policy bypass, unauthorized template, and unsafe action-context cases in `tests/security/notification/authority-gate.test.ts` (FR-122–FR-143, SC-074–SC-077, G-NOTIF-001, G-NOTIF-002, G-NOTIF-003, G-NOTIF-004) (reopened: defect-register FR-122, FR-124, SC-075)
- [ ] T149 [P] Make Notification C2 lifecycle assurance an independently blocking suite with named positive and negative cases proving Platform acceptance != queueing; queueing != provider submission; submitted_to_provider != accepted_by_provider; accepted_by_provider != delivered; accepted_by_provider != human receipt; delivered != approval, acknowledgment, consent, or authorization; opened/open_tracking produces no business action; timeout/unknown != success; and delivery/open telemetry cannot mutate consumer business state; assert no placeholder outcome event and activate any future outcome-event fixture only after an identified consumer passes G-NOTIF-005 in `tests/security/notification/lifecycle-gate.test.ts` (FR-128–FR-129, FR-146, FR-150, SC-078–SC-083, G-NOTIF-002–G-NOTIF-005) (reopened: defect-register FR-128, SC-078)
- [ ] T150 Implement/certify Notification private-state ownership, idempotency, delivery/attempt recovery, authorized status queries, audit/evidence, observability, bounded readiness, retention/disposition, tenant scope, classification, protected destination, copy controls, applicable AES-256 evidence, and secret suppression. BLOCKED_BY_DECISION_GATE(G-PERSIST-005) for applicable AES-256 evidence and production key/copy protection; BLOCKED_BY_DECISION_GATE(G-PERSIST-006) for delivery/attempt recovery and backup/restore/recovery evidence. Cite `NotificationIntent.idempotency_identity`, `NotificationIntent.scope_type`, `NotificationIntent.tenant_id`, `NotificationIntent.classification`, `NotificationDelivery.scope_type`, `NotificationDelivery.tenant_id`, `NotificationDelivery.destination_ref`, `NotificationDelivery.classification`, `NotificationDelivery.status`, `NotificationDelivery.latest_outcome`, `NotificationDelivery.correlation_id`, `NotificationDelivery.trace_context`, and `NotificationDelivery.evidence_ref`; use only the canonical `NotificationDeliveryAttempt` definition/invariants for retry/outcome/evidence concepts. Where applicable, cite `OutboxEntry.id`, `OutboxEntry.event_id`, `OutboxEntry.tenant_id`, `OutboxEntry.created_at`, `OutboxEntry.status`, `OutboxEntry.attempt_count`, `OutboxEntry.published_at`, `EventInbox/ProcessedEvent.subscription_id`, `EventInbox/ProcessedEvent.subscriber_module_id`, `EventInbox/ProcessedEvent.event_id`, `EventInbox/ProcessedEvent.tenant_id`, and `EventInbox/ProcessedEvent.processed_at`; cite canonical model invariants rather than invented fields for retention/disposition, dead-letter, and backup/restore/export/archive/projection copies. Keep consumer-owned intent/business obligation distinct from Platform Notification-owned delivery; do not select physical persistence, key-management, encryption, broker, provider, template-engine, or delivery-policy technology before its gate in `src/contexts/notification/application/notification-operations.ts` and `src/contexts/governance/application/notification-certification.ts` (FR-122–FR-160, SC-074–SC-089, G-NOTIF-001–G-NOTIF-005, G-PERSIST-001–G-PERSIST-006, G-EVENT-001)
- [ ] T151 [P] Add a mechanically complete operation-to-task registry for the preserved 59-path/74-operation/74-operationId OpenAPI contract; validate exact method/path/operationId correspondence with `contracts/openapi.yaml`, require Application capability, request/response/Problem mapping, authentication, authorization, tenant scope, idempotency/precondition applicability, positive/negative contract tests, and semantic exposure gate for every operation, and reject missing/extra/duplicate rows. Assert zero ChildProvisioningRequest routes and no Notification route in `tests/contract/openapi/operation-task-traceability.test.ts` (FR-065, FR-071–FR-079, FR-090, SC-039–SC-044, SC-050–SC-051) (reopened: ownership FR-065, FR-071, FR-072, FR-073, FR-074, FR-075, FR-076, FR-077, FR-078, FR-079, FR-090, FR-155, SC-039, SC-040, SC-041, SC-042, SC-043, SC-044, SC-051)
- [ ] T152 [P] Generate `evidence/reports/constrained-data-model-fields.json` from the complete authoritative `data-model.md` schema and fail on constrained canonical fields without an implementation task, constrained transitions without an implementation task, fields without validation, fields requiring negative validation without a negative test, and any unresolved `Entity.field` citation. Mechanically enumerate every constrained field/transition, map positive/negative/evidence tasks, and prove every citation resolves exactly in `tests/governance/data-model-field-traceability.test.ts` (FR-018, FR-036, FR-063, FR-108–FR-121, SC-021, SC-045, SC-052–SC-072) (reopened: ownership FR-018, FR-036, FR-063, FR-108, FR-109, FR-110, FR-111, FR-112, FR-113, FR-114, FR-115, FR-116, FR-117, FR-118, FR-119, FR-120, FR-151, FR-152, FR-153, SC-021, SC-045, SC-052, SC-053, SC-054, SC-055, SC-056, SC-057, SC-058, SC-060, SC-061, SC-062, SC-063, SC-064, SC-065, SC-066, SC-067, SC-068, SC-069, SC-070, SC-071, SC-072)
- [ ] T153 Mechanically certify the bounded zero-Core-source-change claim using T147's representative compliant/incompatible fixtures without rerunning its full behavior suite: source diff proves compliant registration/evolution edits no existing Core Domain/Application source; no hard-coded module allowlist exists; governed metadata/contracts/certification drive extensibility; incompatible rejection is evidenced; and genuinely new Core capability is classified as requiring a Core change. Emit auditable evidence in `tests/architecture/module-catalog/standards-evolution.test.ts` (FR-027–FR-028, FR-034–FR-036, FR-039, SC-005, SC-019, SC-045) (reopened: ownership FR-027, FR-028, FR-034, FR-035, FR-036, FR-039, SC-019, SC-045)
- [ ] T154 [P] Mechanically expand and validate the authoritative FR/SC traceability tables: require every FR-001–FR-160 exactly once with only COVERED, INTENTIONAL_DECISION_GATE, NON_BUILDABLE, or CONDITIONAL_NOT_ACTIVATED status; every SC-001–SC-089 exactly once with an allowed classification; exact proving tasks for every BUILDABLE/COMPOSITE criterion; and zero missing, duplicate, PARTIAL, or UNCOVERED identifiers in `tests/governance/requirement-traceability.test.ts` (FR-001–FR-160, SC-001–SC-089)
- [ ] T155 Independently review and certify the mandatory Platform Core architecture documentation produced by T142 against Constitution v2.4.1 Code Generation Standards architecture-documentation requirement, Pre-Implementation Checklist, and Contract-First Delivery; verify every required diagram, context/module/application/contract/adapter boundary, Event Bus/Notification/Child Provisioning/API-Gateway boundary, private-state/persistence ownership boundary, and deferred decision gate is accurate and current. This is a release-blocking review: missing, outdated, incomplete, or failed review evidence is BLOCKED, never PASS, and T144 cannot pass without this review in `evidence/reports/architecture-review.md` (FR-087–FR-090, FR-121; SC-021, SC-045, SC-073)

## FR and SC Task Traceability

The ranges below are inclusive and expand to every identifier in the range. Each row
assigns concrete task IDs; a story label alone is never evidence. `T139` is the
machine-readable contract/Problem mapping and contract-validation task where a
requirement has a contract. `N/A` means that no machine-readable contract exists for
that requirement. `T143` audits decision-gate register completeness only; `T144` is
the final release-readiness gate, not a substitute for direct implementation or test
evidence in individual rows.
Identifier inventory: FR-001, FR-002, FR-003, FR-004, FR-005, FR-006, FR-007, FR-008, FR-009, FR-010, FR-011, FR-012, FR-013, FR-014, FR-015, FR-016, FR-017, FR-018, FR-019, FR-020, FR-021, FR-022, FR-023, FR-024, FR-025, FR-026, FR-027, FR-028, FR-029, FR-030, FR-031, FR-032, FR-033, FR-034, FR-035, FR-036, FR-037, FR-038, FR-039, FR-040, FR-041, FR-042, FR-043, FR-044, FR-045, FR-046, FR-047, FR-048, FR-049, FR-050, FR-051, FR-052, FR-053, FR-054, FR-055, FR-056, FR-057, FR-058, FR-059, FR-060, FR-061, FR-062, FR-063, FR-064, FR-065, FR-066, FR-067, FR-068, FR-069, FR-070, FR-071, FR-072, FR-073, FR-074, FR-075, FR-076, FR-077, FR-078, FR-079, FR-080, FR-081, FR-082, FR-083, FR-084, FR-085, FR-086, FR-087, FR-088, FR-089, FR-090, FR-091, FR-092, FR-093, FR-094, FR-095, FR-096, FR-097, FR-098, FR-099, FR-100, FR-101, FR-102, FR-103, FR-104, FR-105, FR-106, FR-107, FR-108, FR-109, FR-110, FR-111, FR-112, FR-113, FR-114, FR-115, FR-116, FR-117, FR-118, FR-119, FR-120, FR-121, FR-122, FR-123, FR-124, FR-125, FR-126, FR-127, FR-128, FR-129, FR-130, FR-131, FR-132, FR-133, FR-134, FR-135, FR-136, FR-137, FR-138, FR-139, FR-140, FR-141, FR-142, FR-143, FR-144, FR-145, FR-146, FR-147, FR-148, FR-149, FR-150, FR-151, FR-152, FR-153, FR-154, FR-155, FR-156, FR-157, FR-158, FR-159, FR-160.

### Functional requirements

| FR identifiers | Implementing tasks | Positive test | Negative test | Contract task | Evidence/certification | Decision gate | Status |
|---|---|---|---|---|---|---|---|
| FR-001–004 | T018–022, T024–026 | T015–016 | T016–017 | T026, T139 | T024–025 | — | COVERED |
| FR-005 | T009, T014, T026 | T016–017 | T017, T138 | T026, T139 | T012, T024 | — | COVERED |
| FR-006–011 | T030–035 | T027–029 | T028–029, T138 | T028, T035, T139 | T035 | G-IDENTITY-001 | COVERED |
| FR-012–013 | T047–049 | T044–046 | T044–046, T073 | T044, T139 | T051–053 | G-EVENT-001; G-PERSIST-001/004 | COVERED |
| FR-014 | T047–049, T051–053 | T044–046 | T044–046, T073 | T044, T139 | T050–053 | G-EVENT-001; G-PERSIST-001/004 | COVERED |
| FR-015–017 | T047–049 | T044–046 | T044–046, T073 | T044, T139 | T051–053 | G-EVENT-001; G-PERSIST-001/004 | COVERED |
| FR-018–024 | T039–043, T098–103 | T036–037, T095–097 | T038, T096–097 | T037, T139 | T040, T083, T100, T147 | G-PERSIST-001/002 for physical adapters only | COVERED |
| FR-025–028 | T039–043 | T036–037 | T036, T038 | T037, T139 | T041–043, T147, T153 | — | COVERED |
| FR-029–033 | T023, T104–109 | T104, T106 | T105–106 | T105, T139 | T023, T107–109 | G-PERSIST-001/002 for production persistence | COVERED |
| FR-034–039 | T042, T110–116 | T110–112 | T111–112 | T111, T139 | T113–116 | G-COMPLIANCE-001 for additional external frameworks only | COVERED |
| FR-040–044 | T121–122 | T118–119 | T118, T120 | T139 | T121–122, T141 | — | COVERED |
| FR-045–048 | T119, T123 | T119 | T119, T138 | T139 | T123 | — | COVERED |
| FR-049–054 | T124–129 | T124–125 | T126 | T124, T139 | T127–129 | G-EVENT-001 for concrete broker adapter only | COVERED |
| FR-055–058 | T047–049, T056–066, T069–072 | T044–046, T054–062 | T038, T044, T046, T067–068 | T037, T044, T054, T062, T139 | T053, T058, T068, T071–072 | G-EVENT-001; G-GATEWAY-001 for product-specific routing | COVERED |
| FR-059 | T047–049, T052, T056–066, T069–072 | T044–046, T054–062 | T038, T044, T046, T067–068 | T037, T044, T054, T062, T139 | T050–051, T053, T058, T068, T071–072 | G-EVENT-001; G-GATEWAY-001 for product-specific routing | COVERED |
| FR-060–068 | T047–049, T056–066, T069–072 | T044–046, T054–062 | T038, T044, T046, T067–068 | T037, T044, T054, T062, T139 | T053, T058, T068, T071–072 | G-EVENT-001; G-GATEWAY-001 for product-specific routing | COVERED |
| FR-069 | T047–049, T053, T056–066, T069–072 | T044–046, T054–062 | T038, T044, T046, T067–068 | T037, T044, T054, T062, T139 | T053, T058, T068, T071–072 | G-EVENT-001; G-GATEWAY-001 for product-specific routing | COVERED |
| FR-070 | T047–049, T056–066, T069–072 | T044–046, T054–062 | T038, T044, T046, T067–068 | T037, T044, T054, T062, T139 | T053, T058, T068, T071–072 | G-EVENT-001; G-GATEWAY-001 for product-specific routing | COVERED |
| FR-071–073 | T054–060, T063–066 | T054–055, T061–062 | T054–055, T062, T067 | T054, T056, T139 | T058–060, T151 | G-GATEWAY-001 | COVERED |
| FR-074 | T054–060, T063–066 | T054–055, T061–062 | T054–055, T062, T067 | T054, T056, T139 | T058–060, T151 | G-GATEWAY-001 | COVERED |
| FR-075–079 | T054–060, T063–066 | T054–055, T061–062 | T054–055, T062, T067 | T054, T056, T139 | T058–060, T151 | G-GATEWAY-001 | COVERED |
| FR-080 | T054–060, T063–066 | T054–055, T061–062 | T054–055, T062, T067 | T054, T056, T139 | T058–060, T151, T144 | G-GATEWAY-001 | INTENTIONAL_DECISION_GATE(G-GATEWAY-001) |
| FR-081–091 | T067–072, T124–129, T130–136, T142, T155 | T067–068, T124–125, T130 | T067–068, T126, T131–132 | T124, T130, T139 | T071–072, T133–136, T142, T155 | G-OBS-001 for exporter/backend-specific work | COVERED |
| FR-092–106 | T073–079, T083–085 | T074, T080–082 | T073, T080, T082 | T074, T081, T139 | T079, T083–085, T150, T152 | G-PERSIST-001/002/004/005/006 | COVERED |
| FR-107 | T075–079, T083–085 | T046, T074, T080–082 | T073, T080, T082 | T046, T081, T139 | T078–079, T083–085 | G-EVENT-001; G-PERSIST-001/002/004/005 | COVERED |
| FR-108–109 | T075–079, T083–085 | T046, T074, T080–082 | T073, T080, T082 | T046, T081, T139 | T078–079, T083–085 | G-EVENT-001; G-PERSIST-001/002/004/005 | COVERED |
| FR-110 | T075–079, T083–085 | T046, T074, T080–082 | T073, T080, T082 | T046, T081, T139 | T078–079, T083–085 | G-EVENT-001; G-PERSIST-001/002/004/005 | COVERED |
| FR-111 | T075–079, T083–085 | T046, T074, T080–082 | T073, T080, T082 | T046, T081, T139 | T053, T078–079, T083–085 | G-EVENT-001; G-PERSIST-001/002/004/005 | COVERED |
| FR-112 | T073–085, T131, T136, T146, T150, T152 | T074, T080–082, T131, T146 | T073, T080–082, T131, T146 | T081, T139 | T084–085, T146, T150, T152 | G-PERSIST-001/002/005/006; G-DEPLOY-001; G-RESILIENCE-001 | INTENTIONAL_DECISION_GATE |
| FR-113 | T073–085, T131, T136, T146, T150, T152 | T074, T080–082, T131, T146 | T073, T080–082, T131, T146 | T081, T139 | T084–085, T146, T150, T152 | G-PERSIST-001/002/005/006; G-DEPLOY-001; G-RESILIENCE-001 | COVERED |
| FR-114 | T073–085, T131, T136, T146, T150, T152 | T074, T080–082, T131, T146 | T073, T080–082, T131, T146 | T081, T139 | T084–085, T146, T150, T152 | G-PERSIST-001/002/005/006; G-DEPLOY-001; G-RESILIENCE-001 | COVERED |
| FR-115–117 | T073–085, T131, T136, T146, T150, T152 | T074, T080–082, T131, T146 | T073, T080–082, T131, T146 | T081, T139 | T084–085, T146, T150, T152 | G-PERSIST-001/002/005/006; G-DEPLOY-001; G-RESILIENCE-001 | COVERED |
| FR-118 | T073–085, T131, T136, T146, T150, T152 | T074, T080–082, T131, T146 | T073, T080–082, T131, T146 | T081, T139 | T084–085, T146, T150, T152 | G-PERSIST-001/002/005/006; G-DEPLOY-001; G-RESILIENCE-001 | COVERED |
| FR-119–120 | T073–085, T131, T136, T146, T150, T152 | T074, T080–082, T131, T146 | T073, T080–082, T131, T146 | T081, T139 | T084–085, T146, T150, T152 | G-PERSIST-001/002/005/006; G-DEPLOY-001; G-RESILIENCE-001 | COVERED |
| FR-121 | T005, T137, T145 | T137 | T137 | N/A | T137, T145 (T145 meta-verifies T137/T005) | — | COVERED |
| FR-122–138 | T086–093, T148, T150 | T086–087, T148 | T087, T148 | T086, T139 | T090–093, T150 | G-NOTIF-002 for engine-specific rendering; G-PERSIST-004 for retry mechanism | COVERED |
| FR-139–140 | T093–094, T148–150 | T087–088, T148–149 | T087–088, T148–149 | T086, T139 | T093–094, T148–150 | G-NOTIF-001; G-NOTIF-004 | COVERED |
| FR-141–145 | T009, T087–094, T148–150 | T086–088, T148–149 | T087–088, T138, T148–149 | T086, T139 | T090–094, T150 | G-PERSIST-004; G-NOTIF-001/004 | COVERED |
| FR-146 | T044–053 only if an approved consumer/event exists | T149 conditional-event fixture | T149 no-placeholder assertion | T139 only after activation | T149 | G-NOTIF-005 | CONDITIONAL_NOT_ACTIVATED |
| FR-147 | T067–072, T130–136, T148–150 | T055, T130, T148–149 | T055, T067–068, T132, T148–149 | T130, T139 | T071–072, T133–136, T150 | G-GATEWAY-001; G-OBS-001; G-NOTIF-001/002 | COVERED |
| FR-148 | T067–072, T130–136, T148–150 | T055, T130, T148–149 | T055, T067–068, T132, T148–149 | T130, T139 | T071–072, T133–136, T150 | G-GATEWAY-001; G-OBS-001; G-NOTIF-001/002 | COVERED |
| FR-149 | T067–072, T130–136, T148–150 | T055, T130, T148–149 | T055, T067–068, T132, T148–149 | T130, T139 | T071–072, T133–136, T150 | G-GATEWAY-001; G-OBS-001; G-NOTIF-001/002 | COVERED |
| FR-150 | T067–072, T130–136, T148–150 | T055, T130, T148–149 | T055, T067–068, T132, T148–149 | T130, T139 | T071–072, T133–136, T150 | G-GATEWAY-001; G-OBS-001; G-NOTIF-001/002 | COVERED |
| FR-151 | T073–085, T090, T150, T152 | T074, T080–082, T149 | T073, T080–082, T149 | T081, T139 | T084–085, T150, T152 | G-PERSIST-001/002/005/006; G-NOTIF-004 | COVERED |
| FR-152 | T073–085, T090, T150, T152 | T074, T080–082, T149 | T073, T080–082, T149 | T081, T139 | T084–085, T150, T152 | G-PERSIST-001/002/005/006; G-NOTIF-004 | INTENTIONAL_DECISION_GATE |
| FR-153 | T073–085, T090, T150, T152 | T074, T080–082, T149 | T073, T080–082, T149 | T081, T139 | T084–085, T150, T152 | G-PERSIST-001/002/005/006; G-NOTIF-004 | INTENTIONAL_DECISION_GATE |
| FR-154 | T054–066, T139, T151 | T054, T061–062, T151 | T054–055, T062, T151 | T139, T151 | T058–060, T151 | G-GATEWAY-001 | COVERED |
| FR-155 | T054–066, T139, T151 | T054, T061–062, T151 | T054–055, T062, T151 | T139, T151 | T058–060, T151 | G-GATEWAY-001 | COVERED |
| FR-156 | T132, T135 | T132 | T132, T149 | N/A | T135 | — | COVERED |
| FR-157 | T086–094, T148–150 | T086–088, T148–149 | T087–088, T148–149 | T086, T139 | T090–094, T150 | G-NOTIF-001–005; G-PERSIST-001–006 | COVERED |
| FR-158 | T025–026 | T016 | T016–017 | T016, T139 | T024–025 | G-PERSIST-001/004 for physical persistence/idempotency only | COVERED |
| FR-159 | T025 | T016 | T016–017 | T016, T139 | T024–025 | G-PERSIST-001/004 for stateful replay/concurrency only | COVERED |
| FR-160 | T016–017, T025–026 | T016–017 | T016–017 | T016, T139 | T024–026 | G-PERSIST-001/004 for governed effects only | COVERED |

### Success criteria

`BUILDABLE`, `COMPOSITE`, `OPERATIONAL`, `DOCUMENTARY`, and
`NOT_APPLICABLE_TO_IMPLEMENTATION` are the only classifications. BUILDABLE and
COMPOSITE rows cite direct proving task IDs.

| SC | Classification | Direct task evidence |
|---|---|---|
| SC-001 | BUILDABLE | T015–026 |
| SC-002 | BUILDABLE | T027–035, T138, T140 |
| SC-003 | BUILDABLE | T036–043 |
| SC-004 | BUILDABLE | T044–053 |
| SC-005 | BUILDABLE | T147 |
| SC-006 | BUILDABLE | T016–017, T020, T138 |
| SC-007 | BUILDABLE | T028–029, T032–035, T138 |
| SC-008 | BUILDABLE | T104–109 |
| SC-009 | BUILDABLE | T110–116 |
| SC-010 | BUILDABLE | T118–122 |
| SC-011 | BUILDABLE | T118–119, T121, T141 |
| SC-012 | BUILDABLE | T124–129 |
| SC-013 | BUILDABLE | T097, T101 |
| SC-014 | OPERATIONAL | T136, T140 |
| SC-015 | IMPLEMENTATION_GAP | T024, T035, T109, T100 |
| SC-016 | BUILDABLE | T012, T130, T133–134 |
| SC-017 | BUILDABLE | T036–043, T044–053 |
| SC-018 | COMPOSITE | T096–103 |
| SC-019 | BUILDABLE | T042, T110–116, T147, T153 |
| SC-020 | BUILDABLE | T044, T047–053 |
| SC-021 | BUILDABLE | T038, T067–073, T146–147 |
| SC-022 | BUILDABLE | T044, T047, T139 |
| SC-023 | IMPLEMENTATION_GAP | T046, T050–053 |
| SC-024 | IMPLEMENTATION_GAP | T046, T050–053 |
| SC-025 | BUILDABLE | T016–017, T044–046, T049, T053 |
| SC-026 | BUILDABLE | T037–043, T048, T056 |
| SC-027 | BUILDABLE | T037, T056–066 |
| SC-028 | BUILDABLE | T051, T067–072, T146 |
| SC-029 | IMPLEMENTATION_GAP | T046, T050–052 |
| SC-030 | BUILDABLE | T012, T046, T049–053, T130–134 |
| SC-031 | BUILDABLE | T044–046 |
| SC-032 | BUILDABLE | T009, T046, T061–066 |
| SC-033 | BUILDABLE | T048, T053, T062, T065–066 |
| SC-034 | BUILDABLE | T045, T048, T053 |
| SC-035 | BUILDABLE | T016–017, T021, T024 |
| SC-036 | OPERATIONAL | T136 |
| SC-037 | COMPOSITE | T096, T100 |
| SC-038 | BUILDABLE | T118, T120–122, T141 |
| SC-039 | BUILDABLE | T054–060, T063–066, T139, T151 |
| SC-040 | BUILDABLE | T037, T054, T056, T139, T151 |
| SC-041 | BUILDABLE | T054, T056, T070, T072 |
| SC-042 | BUILDABLE | T054, T058–060, T139, T151 |
| SC-043 | BUILDABLE | T055, T012, T130, T133–134 |
| SC-044 | COMPOSITE | T062, T064–068, T138–139, T151 |
| SC-045 | BUILDABLE | T038, T067–072, T147 |
| SC-046 | BUILDABLE | T067, T070–072, T146 |
| SC-047 | BUILDABLE | T067, T069–072 |
| SC-048 | IMPLEMENTATION_GAP | T039, T043, T069–072, T127–129 |
| SC-049 | DOCUMENTARY | T059 |
| SC-050 | BUILDABLE | T061, T063–066 |
| SC-051 | BUILDABLE | T054–060, T055 |
| SC-052 | BUILDABLE | T073–085, T152 |
| SC-053 | BUILDABLE | T073–085, T152 |
| SC-054 | BUILDABLE | T073–085, T146, T152 |
| SC-055 | BUILDABLE | T073, T080, T084–085, T146, T152 |
| SC-056 | BUILDABLE | T063–065, T073–077 |
| SC-057 | BUILDABLE | T074, T077, T080, T131, T152 |
| SC-058 | COMPOSITE | T073–085, T152 |
| SC-059 | COMPOSITE | T061, T063, T075–079, T127–129 |
| SC-060 | BUILDABLE | T074, T077, T080, T152 |
| SC-061 | IMPLEMENTATION_GAP | T046, T050, T052–053, T078 |
| SC-062 | IMPLEMENTATION_GAP | T076, T083–085, `tests/unit/governance/module-data-boundaries.test.ts` — SC-062 rejects a changed published contract without a version change |
| SC-063 | BUILDABLE | T073–085, T152 |
| SC-064 | BUILDABLE | T056, T069–071, T139, T151–152 |
| SC-065 | BUILDABLE | T073–085, T146, T152 |
| SC-066 | IMPLEMENTATION_GAP | T039–043, T075–079, T083–085, T127–129 |
| SC-067 | IMPLEMENTATION_GAP | T079, T084, T136, T150 |
| SC-068 | BUILDABLE | T071, T134, T152 |
| SC-069 | BUILDABLE | T074, T077, T080, T136, T152 |
| SC-070 | BUILDABLE | T073–085, T131, T134, T152 |
| SC-071 | BUILDABLE | T073, T075–076 |
| SC-072 | BUILDABLE | T146 |
| SC-073 | BUILDABLE | T137, T145 |
| SC-074 | BUILDABLE | T086–093, T148 |
| SC-075 | BUILDABLE | T087, T092, T148 |
| SC-076 | BUILDABLE | T087, T091–093, T148 |
| SC-077 | BUILDABLE | T087, T091, T148 |
| SC-078 | BUILDABLE | T088–090, T094, T149–150 |
| SC-079 | BUILDABLE | T088, T132, T149 |
| SC-080 | BUILDABLE | T088, T132, T149 |
| SC-081 | BUILDABLE | T088, T149 |
| SC-082 | INTENTIONAL_DECISION_GATE(G-PERSIST-005, G-PERSIST-006) | T087–088, T148–150 |
| SC-083 | BUILDABLE | T086, T088, T094, T149–150 |
| SC-084 | BUILDABLE | T016, T017, T025–026 |
| SC-085 | BUILDABLE | T016, T024–026 |
| SC-086 | BUILDABLE | T016, T024–025 |
| SC-087 | BUILDABLE | T016–017, T024–025 |
| SC-088 | BUILDABLE | T016, T025–026 |
| SC-089 | BUILDABLE | T016–017, T024–026 |

## Constrained Data-Model Field Traceability

The canonical field source is the complete `specs/001-platform-core-foundation/data-model.md`;
no task may invent identifiers, status values, transitions, or constraints. `T152`
mechanically emits a field/transition row with implementation, mapping (when applicable),
positive validation, negative validation, and evidence task IDs for every constrained
schema element. A missing row, unresolved `Entity.field`, unsupported transition, or
unmapped citation fails the check. The following explicit corrections prevent known
false citations:

| Canonical schema element | Implementation | Mapping | Positive validation | Negative validation | Evidence |
|---|---|---|---|---|---|
| `AuthenticationSession.status` (`active`, `revoked`, `expired`) | T033–034 | T035 | T028–029 | T028–029 | T035 |
| `ConfigurationValue` named fields; `ConfigurationChange` actor/reason/timestamp/validation-result concepts (not machine-stable `Entity.field` identifiers) | T023, T107–109 | T109 | T104, T106 | T105–106 | T109 |
| `ModuleSubmission` versioned-manifest concept and `ModuleDefinition.manifest_reference`; no separately named manifest field | T040, T098 | T040, T083 | T036–037, T096 | T038, T096–097 | T083, T100 |
| `NotificationTemplate.template_id`, `NotificationTemplate.version`, `NotificationTemplate.scope_type`, applicable `NotificationTemplate.tenant_id`; classification constraints/lifecycle are schema concepts, not invented field identifiers | T091 | T086, T139 | T087, T148 | T087, T148 | T091, T150 |
| `TenantModuleEnablement.tenant_id`, `TenantModuleEnablement.module_installation_id`, `TenantModuleEnablement.status`, `TenantModuleEnablement.version`, and model-defined timestamps | T102 | T139 | T097, T080–082 | T080–082 | T084–085 |
| `ComplianceTransition` history concepts (module, standards version, prior/new status, timestamp; no enumerated field identifiers) | T116 | T139 | T110–111 | T111–112 | T113–116 |
| `NotificationDelivery.delivery_id`, `NotificationDelivery.intent_id`, `NotificationDelivery.scope_type`, `NotificationDelivery.tenant_id`, `NotificationDelivery.logical_recipient_ref`, `NotificationDelivery.resolved_channel`, `NotificationDelivery.destination_ref`, `NotificationDelivery.template_id`, `NotificationDelivery.template_version`, `NotificationDelivery.classification`, `NotificationDelivery.status`, `NotificationDelivery.latest_outcome`, `NotificationDelivery.attempt_count`, `NotificationDelivery.created_at`, `NotificationDelivery.accepted_at`, `NotificationDelivery.queued_at`, `NotificationDelivery.submitted_at`, `NotificationDelivery.provider_accepted_at`, `NotificationDelivery.delivered_at`, `NotificationDelivery.latest_outcome_at`, `NotificationDelivery.correlation_id`, `NotificationDelivery.trace_context`, `NotificationDelivery.evidence_ref` | T090 | T086, T139 | T086, T088, T148–149 | T087–088, T148–149 | T090, T150 |
| `NotificationDeliveryAttempt` canonical concepts only (identity, delivery association, sequence, channel, normalized outcome/failure, retry eligibility/decision, timestamps, correlation/trace, evidence; no machine-stable field identifiers or invented transitions) | T090 | T139 | T088, T149 | T088, T149 | T090, T150 |
| `ChildProvisioningRequest.request_id`, `ChildProvisioningRequest.parent_tenant_id`, `ChildProvisioningRequest.requester_user_id`, `ChildProvisioningRequest.proposed_name`, `ChildProvisioningRequest.proposed_slug`, `ChildProvisioningRequest.request_reason`, `ChildProvisioningRequest.idempotency_identity`, `ChildProvisioningRequest.status`, `ChildProvisioningRequest.creation_authorized`, `ChildProvisioningRequest.closure_outcome`, `ChildProvisioningRequest.submitted_at`, `ChildProvisioningRequest.closed_at`, `ChildProvisioningRequest.closed_by`, `ChildProvisioningRequest.created_tenant_id`, `ChildProvisioningRequest.creation_operation`, `ChildProvisioningRequest.creation_authority`, `ChildProvisioningRequest.creation_evidence_reference`, `ChildProvisioningRequest.governing_authority_reference`, `ChildProvisioningRequest.correlation_id`, `ChildProvisioningRequest.trace_id`, `ChildProvisioningRequest.version`, `ChildProvisioningRequest.classification`, and `ChildProvisioningRequest.audit_reference`; canonical lifecycle/authority invariants | T025 | T026, T139 | T016 | T016–017 | T024–025 |
| Tenant user/session deactivation and revocation fields/transitions | T030, T033–034 | T035, T139 | T028–029 | T028–029 | T035 |
| Developer credential exact fields and tooling-only lifecycle | T123 | T139 | T119 | T119, T138 | T123 |

## Decision-Gate Binding and Intentional Deferrals

`T143` records these gates without changing their decisions. A deferred item remains
blocked until its owner accepts the stated evidence and stopping condition; passing
coverage never waives a gate. References to task IDs below block only the named
technology-dependent subwork where a task also contains provider-neutral semantics.

| Gate | Accountable owner | Required evidence | Stopping condition | Exact blocked downstream task work |
|---|---|---|---|---|
| G-PERSIST-001 | Platform Architecture / persistence owner | Reviewed threat/isolation model, owner-to-boundary map, access/migration matrix, tenant enforcement, multi-instance/extraction tests | Every private boundary and enforcement is independently verifiable | Physical persistence adapter/topology/runtime-identity work in T010, T025, T052, T076, T084, T150 |
| G-PERSIST-002 | Each data owner; common rules by Platform Architecture | Owner-specific migration order, compatibility, failure, recovery and rollback tests | Reviewers accept migration and recovery evidence | Migration layout/order/upgrade/rollback subwork in T052, T076, T084, T150 |
| G-PERSIST-003 | Platform Runtime / transient-state owner | State inventory, scope/lifetime/invalidation contract, collision, cross-tenant, invalid-context, expiration and multi-instance tests | Every applicable transient state has an owner and proven isolation/lifecycle | Any transient/session/cache/rate-limit key, invalidation, persistence or deployment setting under T013, T032–034, T150 |
| G-PERSIST-004 | Application capability and persistence owners | Exact-replay/equivalence contract, deterministic mismatch conflict, concurrent retry and retention tests | Tests pass under documented retry windows | State-changing idempotency and terminal-concurrency mechanism, Outbox/Inbox integration and replay subwork in T025, T050–053, T092, T150 |
| G-PERSIST-005 | Security / key-management authority | Reviewed data/key-flow threat model, protected-copy inventory, authorized key use/rotation/revocation/recovery tests | Reviewers accept protection and recovery evidence | Encryption/key integration, rotation, protected copies and security acceptance in T084, T150 |
| G-PERSIST-006 | Deployment Operations with each data owner | Named deployment profile, recovery procedure, tested outcome and accepted gaps | Deployment owner accepts measured recovery evidence | Production backup/restore, recovery runbooks, restoration sign-off and readiness claims in T079, T136, T144, T150 |
| G-IDENTITY-001 | Identity and persistence owners | Concurrent uniqueness tests, immediate revocation/deactivation, other-session survival, retained records and fail-closed recovery tests | Selected consistency/failure/recovery rules are documented and pass | Physical bootstrap uniqueness in T022; tenant-qualified identity uniqueness in T031; session/revocation adapters and user-deactivation mechanism in T033–034 |
| G-NOTIF-001 | Platform Notification / Infrastructure | Adapter boundary, credential isolation, route/failover and ambiguous-submission tests | Approved deployment policy defines routing/failover | Provider-specific adapter/configuration, routing/failover in T093, T150 |
| G-NOTIF-002 | Platform Notification | Security-reviewed parameter, encoding, injection, classification, tenant and action-URL tests | Rendering semantics approved independently of engine | Renderer/library selection and engine-specific implementation in T091; provider-neutral validation remains executable |
| G-NOTIF-003 | Notification and Operations | Demonstrated purpose/necessity, access/retention controls and no identity/business-authority/state-inference tests | Approve narrowly scoped telemetry or explicitly omit it | Tracking technology/schema/retention in T090, T132, T150 |
| G-NOTIF-004 | Platform Operations / Notification | Bounded failure/recovery, exact replay, uncertain outcome, terminal failure and no-business-mutation evidence | Deployment owners approve policy parameters and operational evidence | Numeric timeout/retry/retention settings and provider-specific policy in T094, T150 |
| G-NOTIF-005 | Notification plus the proposed consuming context | Named independent consumer, justified event contract, envelope/tenant/trace/idempotency tests | Approve a real consumer need, otherwise record no event for this release | Future delivery-outcome contract/publication only; T149 must retain the no-placeholder assertion |
| G-GATEWAY-001 | Platform Core Architecture | Approved product/topology ADR, route lifecycle, outage/stale-route and denial tests | Owner and reviewers approve the ADR | Product-specific adapter/configuration and route lifecycle in T057–060 |
| G-EVENT-001 | Platform messaging owner | Durable acceptance, retry/replay, duplicate, tenant isolation and recovery evidence | Owner approves topology and operational procedures | Concrete broker adapter/topology/subscription provisioning and topology-dependent replay in T051–053; provider-neutral semantics and the T051 FR-014 policy decision remain distinct, and T051 closure gates policy-dependent T053 work |
| G-OBS-001 | Platform Core observability owner | End-to-end propagation, access/redaction, tenant controls and failure tests | Deployment observability policy and evidence approved | Exporter/backend-specific instrumentation, dashboards, alert rules and runbooks in T133–136, T142 |
| G-DEPLOY-001 | Deployment/platform operations owner | Named workload/service profile, capacity test method, saturation/recovery results and accepted gaps | Measured results compared with approved deployment profile | Production sizing/scaling and deployment-specific capacity/performance claims in T136, T140, T144 |
| G-RESILIENCE-001 | SRE / Operations | Documented dependency-failure/recovery scenarios tested against deployment profile | Deployment owners accept recovery evidence | Production failover/restore settings, recovery runbooks and readiness sign-off in T136, T144, T150 |
| G-COMPLIANCE-001 | Governance/compliance lead | Explicit future obligation, framework scope, applicability and review | Record accepted applicability or explicit out-of-scope disposition | Additional external-framework assessment only; no Foundation implementation is implied by T113 |

## OpenAPI Operation-to-Task Traceability

The matrix is an exact inventory of the 74 operations in `contracts/openapi.yaml`
(server prefix `/v1`). Auth codes expand as follows: `PUB` = operation declares
`security: []`; `LOGIN-T`/`LOGIN-P` = credential bootstrap with no bearer and explicit
tenant/platform authority; `T` = TenantJWT and verified tenant context; `P` = PlatformJWT
and platform-global context with no ambient tenant; `T|P` or `T|A` = precisely the
alternative schemes declared by that operation; `A` = ApiCredential, limited to
deny-by-default developer/extension tooling scopes, never tenant business RBAC.
Operation-level `x-authority`, `x-authorized-roles`, and delegated-grant declarations
remain authoritative where present; T139 must validate every declaration and deny
missing authority. `K` = declared Idempotency-Key, `M` = declared If-Match, `K+M` =
both, `—` = no key/precondition (read-only or naturally idempotent), and `contract`
= T139 must verify the operation's stated retry/precondition semantics. Every row's
request/response/Problem mapping is checked by T139; its positive and negative
contract case is T139 plus the listed assurance task. Exposure code `E` means T139
semantic validation, T151 exact inventory/coverage, and T137/T005 blocking CI must all
pass; module route lifecycle additionally waits for G-GATEWAY-001. No Notification or
child-provisioning route exists in this matrix.

| Method | Path | operationId | Application capability task | Auth/scope | Authorization + tenant test | Idempotency / precondition | Positive contract | Negative contract | Exposure |
|---|---|---|---|---|---|---|---|---|---|
| GET | /v1/health/live | getLiveness | T134 | PUB | T130, T138 | — | T139, T130 | T139, T138 | E |
| GET | /v1/health/ready | getReadiness | T134 | PUB | T130, T138 | — | T139, T130 | T139, T138 | E |
| POST | /v1/auth/sessions | createTenantSession | T033 | LOGIN-T | T028–029 | K | T139, T028 | T139, T028–029 | E |
| POST | /v1/auth/tokens/refresh | refreshTenantSession | T033–034 | LOGIN-T | T028–029 | K | T139, T029 | T139, T029 | E |
| DELETE | /v1/auth/sessions/current | revokeTenantSession | T034 | T | T028–029 | — | T139, T029 | T139, T029 | E |
| POST | /v1/platform/auth/sessions | createPlatformSession | T033 | LOGIN-P | T028, T138 | K | T139, T028 | T139, T138 | E |
| POST | /v1/platform/auth/tokens/refresh | refreshPlatformSession | T033–034 | LOGIN-P | T028–029 | K | T139, T029 | T139, T029 | E |
| DELETE | /v1/platform/auth/sessions/current | revokePlatformSession | T034 | P | T028–029 | — | T139, T029 | T139, T138 | E |
| GET | /v1/tenants | listTenants | T020 | P | T015–017, T138 | — | T139, T015 | T139, T016–017 | E |
| POST | /v1/tenants | createTenant | T020 | P | T015–017 | K | T139, T015 | T139, T016 | E |
| GET | /v1/tenants/{tenantId} | getTenant | T020 | T\|P | T016–017 | — | T139, T016 | T139, T017 | E |
| PATCH | /v1/tenants/{tenantId} | updateTenant | T020, T026 | P | T016–017 | M | T139, T016 | T139, T017 | E |
| PUT | /v1/tenants/{tenantId}/suspension | setTenantSuspension | T020 | P | T016–017, T138 | M | T139, T016 | T139, T017 | E |
| GET | /v1/tenants/{tenantId}/delegated-admin-grants | listDelegatedAdminGrants | T021 | T | T016–017 | — | T139, T016 | T139, T017 | E |
| POST | /v1/tenants/{tenantId}/delegated-admin-grants | createDelegatedAdminGrant | T021 | T | T016–017 | K | T139, T016 | T139, T017 | E |
| DELETE | /v1/tenants/{tenantId}/delegated-admin-grants/{grantId} | revokeDelegatedAdminGrant | T021 | T | T016–017 | M | T139, T016 | T139, T017 | E |
| POST | /v1/platform/tenants/{tenantId}/bootstrap-administrator | bootstrapTenantAdministrator | T022 | P | T015–017, T138 | K | T139, T015 | T139, T016–017 | E |
| GET | /v1/tenants/{tenantId}/users | listTenantUsers | T035 | T | T027–029 | — | T139, T028 | T139, T028 | E |
| POST | /v1/tenants/{tenantId}/users | createTenantUser | T032 | T | T027–029 | K | T139, T027 | T139, T028 | E |
| GET | /v1/tenants/{tenantId}/users/{userId} | getTenantUser | T035 | T | T027–029 | — | T139, T028 | T139, T028 | E |
| PATCH | /v1/tenants/{tenantId}/users/{userId} | updateTenantUser | T032–034 | T | T027–029 | M | T139, T028 | T139, T028–029 | E |
| PUT | /v1/tenants/{tenantId}/users/{userId}/roles | replaceTenantUserRoles | T032 | T | T027–029 | M | T139, T027 | T139, T028 | E |
| GET | /v1/tenants/{tenantId}/api-credentials | listApiCredentials | T123 | T | T119, T138 | — | T139, T119 | T139, T119 | E |
| POST | /v1/tenants/{tenantId}/api-credentials | issueApiCredential | T123 | T | T119, T138 | K | T139, T119 | T139, T119 | E |
| GET | /v1/tenants/{tenantId}/api-credentials/{credentialId} | getApiCredential | T123 | T | T119, T138 | — | T139, T119 | T139, T119 | E |
| DELETE | /v1/tenants/{tenantId}/api-credentials/{credentialId} | revokeApiCredential | T123 | T | T119, T138 | M | T139, T119 | T139, T119 | E |
| GET | /v1/event-types | listEventTypes | T047–048 | T\|A | T044–046, T126 | — | T139, T044 | T139, T044 | E |
| GET | /v1/event-types/{eventType}/{schemaVersion} | getEventType | T047–048 | T\|A | T044–046, T126 | — | T139, T044 | T139, T044 | E |
| GET | /v1/tenants/{tenantId}/events | listTenantEvents | T049, T053 | T\|A | T045–046 | — | T139, T044 | T139, T045 | E |
| POST | /v1/tenants/{tenantId}/events | publishTenantEvent | T048–052 | T\|A | T044–046 | K | T139, T044 | T139, T046 | E |
| GET | /v1/tenants/{tenantId}/event-subscriptions | listEventSubscriptions | T048 | T\|A | T045–046 | — | T139, T045 | T139, T045 | E |
| POST | /v1/tenants/{tenantId}/event-subscriptions | createEventSubscription | T048 | T\|A | T045–046 | K | T139, T045 | T139, T045 | E |
| GET | /v1/tenants/{tenantId}/event-subscriptions/{subscriptionId} | getEventSubscription | T048 | T\|A | T045–046 | — | T139, T045 | T139, T045 | E |
| PATCH | /v1/tenants/{tenantId}/event-subscriptions/{subscriptionId} | updateEventSubscription | T048 | T | T045–046 | M | T139, T045 | T139, T045 | E |
| DELETE | /v1/tenants/{tenantId}/event-subscriptions/{subscriptionId} | deleteEventSubscription | T048 | T | T045–046 | M | T139, T045 | T139, T045 | E |
| GET | /v1/tenants/{tenantId}/event-subscriptions/{subscriptionId}/failures | listSubscriptionFailures | T053 | T | T046 | — | T139, T046 | T139, T046 | E |
| POST | /v1/tenants/{tenantId}/event-subscriptions/{subscriptionId}/failures/{eventId}/replay | replayFailedDelivery | T053 | T | T046 | K | T139, T046 | T139, T046 | E |
| POST | /v1/tenants/{tenantId}/module-submissions | submitModuleRelease | T098, T100 | T | T096–097 | K | T139, T096 | T139, T096–097 | E |
| GET | /v1/tenants/{tenantId}/module-submissions/{submissionId} | getTenantModuleSubmission | T098–099 | T | T096–097 | — | T139, T096 | T139, T097 | E |
| GET | /v1/platform/modules/submissions | listModuleSubmissionsForReview | T099–100 | P | T096–097 | — | T139, T096 | T139, T096 | E |
| GET | /v1/platform/modules/submissions/{submissionId} | getModuleSubmissionForReview | T099–100 | P | T096–097 | — | T139, T096 | T139, T096 | E |
| GET | /v1/platform/modules/submissions/{submissionId}/artifact | getModuleSubmissionArtifact | T100 | P | T096–097, T138 | — | T139, T096 | T139, T096 | E |
| POST | /v1/platform/modules/submissions/{submissionId}/review | reviewModuleRelease | T100 | P | T096–097 | K+M | T139, T096 | T139, T096–097 | E |
| POST | /v1/platform/modules/submissions/{submissionId}/publication | publishModuleSubmission | T100 | P | T096–097 | K+M | T139, T096 | T139, T096–097 | E |
| POST | /v1/platform/modules/submissions/{submissionId}/revocation | revokeModuleSubmission | T100 | P | T096–097 | K+M | T139, T096 | T139, T096–097 | E |
| GET | /v1/modules/catalog | listModuleCatalog | T099 | T\|P | T095–097 | — | T139, T095 | T139, T096 | E |
| GET | /v1/modules/catalog/{moduleName}/{version} | getCatalogModule | T099 | T\|P | T095–097 | — | T139, T095 | T139, T096 | E |
| POST | /v1/platform/modules/approvals | approveModuleRelease | T100 | P | T096–097 | K+M | T139, T096 | T139, T096–097 | E |
| GET | /v1/tenants/{tenantId}/modules | listInstalledModules | T101–103 | T | T097 | — | T139, T097 | T139, T097 | E |
| POST | /v1/tenants/{tenantId}/modules | installModule | T101–103 | T | T097, T138 | K | T139, T097 | T139, T097 | E |
| GET | /v1/tenants/{tenantId}/modules/{moduleId} | getInstalledModule | T101–103 | T | T097 | — | T139, T097 | T139, T097 | E |
| PUT | /v1/tenants/{tenantId}/modules/{moduleId}/lifecycle | transitionModuleLifecycle | T101–103 | T | T097 | K+M | T139, T097 | T139, T097 | E |
| POST | /v1/tenants/{tenantId}/modules/{moduleId}/uninstallation | uninstallModule | T101–103 | T | T097 | K+M | T139, T097 | T139, T097 | E |
| GET | /v1/platform/modules/operations/{operationId} | getModuleLifecycleOperation | T101 | P | T097 | — | T139, T097 | T139, T097 | E |
| GET | /v1/tenants/{tenantId}/operations/{operationId} | getTenantLifecycleOperation | T101 | T | T097 | — | T139, T097 | T139, T097 | E |
| POST | /v1/scaffolds/modules | scaffoldModule | T041 | T\|A | T036–038, T119 | K | T139, T036–037 | T139, T038 | E |
| GET | /v1/scaffolds/standards | getCurrentScaffoldStandards | T042 | T\|A | T036–038, T119 | — | T139, T037 | T139, T038 | E |
| GET | /v1/scaffolds/templates/{templateVersion} | getScaffoldTemplate | T039, T042 | T\|A | T036–038, T119 | — | T139, T037 | T139, T038 | E |
| GET | /v1/tenants/{tenantId}/configurations | listTenantConfigurations | T107–109 | T\|A | T104–106 | — | T139, T105 | T139, T105 | E |
| GET | /v1/tenants/{tenantId}/configurations/{key} | getTenantConfiguration | T107–109 | T\|A | T104–106 | — | T139, T105 | T139, T105 | E |
| PUT | /v1/tenants/{tenantId}/configurations/{key} | putTenantConfiguration | T108–109 | T | T104–106 | contract | T139, T104 | T139, T105–106 | E |
| GET | /v1/platform/configurations | listPlatformConfigurations | T107–109 | P | T104–106 | — | T139, T105 | T139, T105 | E |
| PUT | /v1/platform/configurations/{key} | putPlatformConfiguration | T108–109 | P | T104–106 | contract | T139, T104 | T139, T105–106 | E |
| GET | /v1/platform/standards | listStandards | T110–114 | T\|P | T110–112 | — | T139, T110 | T139, T111 | E |
| POST | /v1/platform/standards | publishStandards | T110–114 | P | T110–112, T138 | K | T139, T110 | T139, T111–112 | E |
| GET | /v1/platform/standards/{version} | getStandardsVersion | T110–114 | T\|P | T110–112 | — | T139, T110 | T139, T111 | E |
| GET | /v1/tenants/{tenantId}/compliance-reports | listComplianceReports | T115–116 | T | T111–112 | — | T139, T111 | T139, T111 | E |
| POST | /v1/tenants/{tenantId}/compliance-reports | createComplianceReport | T115–116 | T | T111–112 | K | T139, T111 | T139, T111–112 | E |
| GET | /v1/platform/compliance-reports/{reportId} | getComplianceReport | T115–116 | T\|P | T111–112 | — | T139, T111 | T139, T111 | E |
| GET | /v1/tenants/{tenantId}/audit-records | listTenantAuditRecords | T024, T035 | T | T024, T035, T138 | — | T139, T024 | T139, T024, T035 | E |
| GET | /v1/platform/audit-records | listPlatformAuditRecords | T024, T035 | P | T024, T035, T138 | — | T139, T035 | T139, T035 | E |
| GET | /v1/documentation/search | searchDocumentation | T122 | PUB | T118–119 | — | T139, T118 | T139, T118 | E |
| GET | /v1/documentation/pages/{slug} | getDocumentationPage | T121–122 | PUB | T118–119 | — | T139, T118 | T139, T118 | E |
| POST | /v1/telemetry | ingestModuleTelemetry | T130, T133 | T\|A | T119, T130–132, T138 | K | T139, T130 | T139, T130–132 | E |

## Dependencies & Execution Order

### Phase dependencies

- **Setup (Phase 1)**: No dependencies; establishes the workspace and tooling.
- **Foundational (Phase 2)**: Depends on Setup and blocks user-story implementation.
- **User stories (Phases 3-18)**: Follow priority order (P1, then P2, then P3).
  Stories may proceed in parallel only after their listed capability dependencies are
  stable; they integrate through Application contracts, not private module internals.
- **Polish (Phase 19)**: Depends on the desired stories and their independent gates.

### Mandatory decision, contract, and release dependencies

- T051 must close the FR-014 delivery-policy decision before policy-dependent T053 work. T053 may proceed earlier only for provider-neutral semantics independent of unresolved values; retry policy/count, numerical backoff, replay, dead-letter, retention, broker-specific, and topology-dependent work remains blocked until T051 passes. G-EVENT-001 additionally blocks concrete broker/topology work in T051–T053.
- T022 defines the exactly-one-effective-bootstrap and zero-conflicting-loser semantics without selecting a physical mechanism. G-IDENTITY-001 must pass before any technology-dependent bootstrap/identity uniqueness or comparison implementation in T022/T031.
- G-NOTIF-001–G-NOTIF-005 and G-PERSIST-001–G-PERSIST-006 block only their exact provider-, policy-, persistence-, recovery-, and copy-dependent subwork in the gate-binding table; provider-neutral contracts and semantics may proceed where they do not depend on unresolved decisions.
- T139 semantic OpenAPI validation and T151 exact operation-registry validation must pass before external route exposure; unavailable semantic validation is BLOCKED. Apply G-GATEWAY-001 before product-specific Gateway routes/adapters and their deployment.
- T142 architecture documentation precedes the independent, release-blocking T155 review; T155 must pass before final T144 release readiness. T144 also depends on T005 independently blocking suites, T137 thresholds, T143 complete gate evidence, and T154 complete FR/SC traceability.
- Parallel work is allowed only when it does not mutate the same authority, contract, model, or unresolved decision-dependent behavior; a gate or release dependency is never bypassed by a parallel marker.

### User-story dependencies

- **US1**: Starts after the foundation; MVP tenant authority, isolation, bootstrap, and audit path.
- **US2**: Uses US1 tenant context and bootstrap; identity tests may use isolated tenant fixtures.
- **US3 and US4**: Can proceed independently after the foundation; US3 establishes scaffold contracts and US4 establishes the Event Bus.
- **US11**: Uses module declarations from US3, architecture evidence from US13, and existing authorization/audit capabilities; concrete Gateway work is blocked on G-GATEWAY-001.
- **US12**: Depends on US11's canonical publication contracts and the foundational identity/tenant/policy boundaries.
- **US13**: Can begin after the foundation; US3, US11, US14, and US15 consume its architecture rules.
- **US14**: Uses US13 ownership rules and US4 event contracts; physical adapters and migration layout remain gated by G-PERSIST-001/002.
- **US15**: Certifies declarations and boundaries from US13/US14; it is not the former standards-readiness story.
- **US16**: Uses foundational authorization, audit, and idempotency capabilities; provider, template-engine, tracking, retry-number, and event decisions remain gated.
- **US5**: Depends on US3 manifests and the applicable authorization/event lifecycle contracts; catalog publication is not Gateway publication.
- **US6**: Uses US1 tenant context and US2 authorization; persistence and secret mechanisms remain gated.
- **US7**: Uses module lifecycle from US5 and the certification evidence contract from US15; external compliance frameworks remain gated.
- **US8**: Presents canonical documentation and capabilities from US2-US4, US7, and US9; portal access does not add business authority.
- **US9**: Uses US3 scaffold and US4 event/API contracts, with US13/US14 boundary rules.
- **US10**: Uses shared observability, event delivery, publication, and Notification contracts; exporter, deployment profile, and recovery choices remain gated.

### Parallel opportunities

- After Phase 2, US1, US3, US4, and US13 can begin in parallel; US2 test fixtures can be prepared concurrently, while its implementation integrates the tenant capabilities from US1.
- Within each story, independent test files marked `[P]` can be implemented in parallel.
- US11 declaration tests and US13 architecture work can proceed concurrently after the module declaration contract is stable; US11 exposure work depends on applicable US13 certification evidence, and US14/US15 follow the ownership contracts.
- P2 stories can proceed concurrently when their declared dependencies are complete; US7 consumes US15 certification evidence.
- US9 and US10 can proceed concurrently after shared observability and Event Bus interfaces are stable.

## Implementation Strategy

1. **MVP first**: Complete Setup, Foundational, and US1; stop and validate tenant provisioning, isolation, bootstrap, and audit independently.
2. **Identity and platform core**: Complete US2-US4, preserving tenant authority and Event Bus ownership.
3. **Architecture and external API governance**: Complete US11-US15; do not expose capabilities before applicable gate evidence passes.
4. **Notifications**: Complete US16 with evidence-backed provider-neutral status and no transfer of consumer business authority.
5. **Incremental P2/P3**: Add extension discovery, configuration, standards evolution, the developer portal, SDK, and operational observability in their own phases.
6. **Release readiness**: Complete Polish only after independent tests and all security, privacy, architecture, tenant-isolation, and certification gates pass.

## Validation Checklist

- [ ] Every current user story US1-US16 has a phase, goal, and independent test criterion.
- [ ] The original 154 task IDs and checkbox states remain unchanged; any new task is sequential from T155, and every task has a checkbox, correct optional labels, an action, and a repository-relative path.
- [ ] FR-001-FR-160 and SC-001-SC-089 each appear exactly once in their authoritative crosswalk; every BUILDABLE/COMPOSITE criterion cites exact proving tasks, with no PARTIAL or UNCOVERED status.
- [ ] Story-specific tests precede implementation and cover applicable unit, integration, contract, architecture/security, accessibility, performance, recovery, and end-to-end behavior.
- [ ] Every constrained data-model field implemented by a task cites `data-model.md` and its exact `Entity.field`; no field constraint is duplicated or contradicted.
- [ ] Deferred technology choices remain gated; mandated stack constraints are not reopened.
- [ ] Event policy-dependent T053 work waits for T051; physical bootstrap uniqueness waits for G-IDENTITY-001.
- [ ] ChildProvisioningRequest remains current/internal, non-authorizing, terminally governed, attributable, and absent from REST; Notification and RACI grant it no authority.
- [ ] Architecture documentation is complete and independently reviewed before T144 release readiness; missing/outdated documentation is BLOCKED.
- [ ] Semantic OpenAPI validation and exact operation traceability block external exposure; an unavailable semantic validator is BLOCKED.
- [ ] Notification delivery/open telemetry cannot establish receipt, identity, authorization, acknowledgment, consent, or consumer business state.
- [ ] Dependency direction, tenant isolation, coverage thresholds, and certification gates remain independently blocking.
