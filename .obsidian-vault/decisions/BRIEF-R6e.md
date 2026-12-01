# BRIEF-R6e — Constitutional Testing Assurance (FR-121 / SC-073)

AGENT_ID: product-manager
Status: brief (sem decisão). Nenhum spec.md/tasks.md foi alterado.

## 0. Verificação de números de linha

| Item | Linha pedida | Linha real | Divergência |
|---|---|---|---|
| FR-121 | spec.md:796 | spec.md:796 | não |
| SC-073 | spec.md:964 | spec.md:964 | não |
| T137 | tasks.md:441 | tasks.md:441 | não |
| T005 | tasks.md:50 | tasks.md:50 | não |
| T050–T053 | — | tasks.md:155–158 (grep) | n/a |
| Constituição | .specify/memory/constitution.md | caminho confirmado por glob (único resultado) | não |
| Constituição 1612-1619 | tabela Coverage Targets | 1612 = heading, 1614–1619 = tabela | não |
| Constituição 1947-1960 | "Every generated feature SHALL include" | item 9 começa em 1960 e continua em 1961 (citado abaixo até 1961) | **leve**: o intervalo pedido corta o item 9 ao meio |

Observação: os números de linha da Constituição derivam da contagem a partir do início do intervalo lido (1610 e 1945); o texto é literal.

## 1. Texto literal

### FR-121 (specs/001-platform-core-foundation/spec.md:796)
> **FR-121**: CI MUST verify the Constitution's test-coverage targets separately: Domain and Application each at least 85%, and at least 95% for each critical Domain or Application scope; Infrastructure at least 70%; and Presentation at least 60%. Security and authorization code in critical Domain or Application scope is subject to that scope's 95% target; no blanket 95% target applies to all security or authorization code regardless of layer or classification. Every generated feature MUST include unit tests with at least 85% coverage as required by the Constitution; this unit-test requirement does not establish a separate overall code-coverage percentage. CI reports MUST identify each measured scope and coverage metric and MUST fail when any applicable target is missed. Unit, integration, contract, architecture, and end-to-end tests MUST verify applicable business rules and constitutional boundaries, including critical security and authorization paths; mandatory tests and boundary gates MUST pass independently of aggregate coverage so high aggregate coverage cannot hide untested boundaries. No new percentage is imposed on individual contract, architecture, integration, or end-to-end test types.

### SC-073 (spec.md:964)
> **SC-073**: CI verifies each constitutional target independently: Domain and Application each at least 85%, each critical Domain or Application scope at least 95%, Infrastructure at least 70%, Presentation at least 60%, and unit-test coverage for every generated feature at least 85%. Required unit, integration, contract, architecture, and end-to-end tests and applicable security/authorization boundary gates pass independently; zero failing or untested mandatory boundaries are accepted because aggregate coverage is high (FR-121).

### T137 (specs/001-platform-core-foundation/tasks.md:441)
> - [ ] T137 Enforce each Constitution v2.4.1 coverage threshold independently with its own denominator, machine-readable report, pass/fail result, and CI block: Domain >=85%, critical Domain >=95%, Application >=85%, critical Application >=95%, Infrastructure >=70%, Presentation >=60%, and each generated feature's unit tests >=85%. Prohibit cross-layer averaging and blanket thresholds; any missing/failed threshold blocks CI independently of all other percentages in `.github/workflows/ci.yml` (FR-121, SC-073)

### T005 (tasks.md:50)
> - [ ] T005 Establish independently blocking unit, contract, architecture, integration, E2E, security, authorization, tenant-isolation, lifecycle/recovery, migration, Notification, and applicable module-certification suites; each suite reports its own outcome and coverage cannot compensate for any failed suite in `tests/support/test-environment.ts` and `.github/workflows/ci.yml` (FR-121, SC-073) (reopened: dod-item-5 FR-121, SC-073)

(Texto autoritativo: tasks.md:50.)

### T050–T053 (tasks.md:155–158), literal

> - [ ] T050 [US4] Define publisher-owned Outbox and consumer-owned Inbox ports using `data-model.md` persistence fields `OutboxEntry.id`, `OutboxEntry.event_id`, `OutboxEntry.tenant_id`, `OutboxEntry.created_at`, `OutboxEntry.status`, `OutboxEntry.attempt_count`, `OutboxEntry.published_at`, `OutboxEntry.claim_token`, `OutboxEntry.claimed_by`, `OutboxEntry.lease_expires_at`, `OutboxEntry.terminal_reason`, `EventInbox/ProcessedEvent.subscription_id`, `EventInbox/ProcessedEvent.subscriber_module_id`, `EventInbox/ProcessedEvent.event_id`, `EventInbox/ProcessedEvent.tenant_id`, and `EventInbox/ProcessedEvent.processed_at` in `src/contexts/event-bus/application/ports/outbox.ts` and `src/contexts/event-bus/application/ports/inbox.ts`. The Outbox port exposes `claimNextPending(policy): Promise<OutboxClaim | null>`, `markPublished(entryId, claimToken, publishedAt)`, `markTerminalFailure(entryId, claimToken, reason)`, and `recordFailure(entryId, claimToken, maxAttempts): Promise<{status, attemptCount} | null>`; every completion transition is fenced. The persisted claim fields are represented by `OutboxClaim.claimToken` and database columns rather than returned `OutboxEntry` properties. (Implementation correspondence: declarations are present in the committed code; human task marking remains pending.) (reopened: defect-register FR-104, SC-061)

> - [ ] T051 [US4] Define the FR-014 Event Bus delivery-policy decision before policy-dependent T053 behavior. Define required `EVENT_DELIVERY_POLICY` fields `leaseDurationMs`, `confirmationTimeoutMs`, and `leaseMarginMs` as positive safe-integer milliseconds with safe addition and strict `leaseDurationMs > confirmationTimeoutMs + leaseMarginMs`; select no production defaults. T051 owns the policy rule and validation contract; T053 owns the RabbitMQ confirmation-timeout behavior, additionally gated by G-EVENT-001. (Implementation correspondence: `src/contexts/event-bus/application/delivery-policy.ts`; parser is present in committed code; human task marking remains pending.) (reopened: ownership FR-012, FR-013, FR-014, FR-015, FR-016, FR-017, FR-055, FR-056, FR-057, FR-058, FR-059, FR-060, FR-061, FR-062, FR-063, FR-064, FR-065, FR-066, FR-067, FR-068, FR-069, FR-070, FR-107, FR-108, FR-109, FR-110, FR-111)

> - [ ] T052 [US4] Implement Outbox/Inbox PostgreSQL persistence in `src/contexts/event-bus/infrastructure/persistence/outbox-inbox-adapters.ts`: atomically claim and consume attempts, promote exhausted expired/NULL leases, and fence `markPublished`, `markTerminalFailure`, and `recordFailure` by `(id, claim_token, status='pending')`. Preserve publisher/consumer ownership. (Implementation correspondence: these persistence operations are present in committed code; `markPublished` and `markTerminalFailure` ignore rowcount, while `recordFailure` returns `null` on lease loss. Human task marking remains pending.) (reopened: defect-register FR-059, SC-023, SC-029)

> - [ ] T053 [US4] After T051 closes the FR-014 delivery-policy decision, implement the use-case behavior in `src/contexts/event-bus/application/deliver-integration-event.ts`, including fenced `invalid_payload` terminalization, and designate Event Bus-owned migration `migrations/event-bus/005-outbox-claim-lease.sql` with the `failed`-reason CHECK as `NOT VALID` and no backfill. Configure broker confirmation timeout in `src/contexts/event-bus/infrastructure/adapters/rabbitmq-event-bus-adapter.ts` after G-EVENT-001; timeout raises `InfrastructureError` code `RABBITMQ_CONFIRMATION_TIMEOUT`. Preserve at-least-once semantics, assigned obligations, and no historical delivery to new subscriptions. (Implementation correspondence: use case, migration, and timeout path are present in committed code; `recordFailure === null` and failed `markPublished`/`markTerminalFailure` rowcounts are not surfaced to the use case. Human task marking remains pending.) (reopened: defect-register FR-014, FR-069, SC-033)

Nota de relevância: T050–T053 não citam FR-121 nem SC-073; são listadas por pedido, sem inferir vínculo.

### Constituição (.specify/memory/constitution.md)

Linhas 1612–1619:
```
### Coverage Targets

| Layer | Minimum | Critical |
|-------|---------|----------|
| Domain | 85% | 95% |
| Application | 85% | 95% |
| Infrastructure | 70% | - |
| Presentation | 60% | - |
```
(Há uma linha em branco entre o heading e a tabela; o fence de fechamento ``` pertence ao bloco anterior à 1612, não à tabela.)

Linhas 1945–1961 (1947–1960 pedidas; estendido até 1961 para não cortar o item 9):
```
### Code Generation Standards

**Every generated feature SHALL include:**

1. Domain models (entities, aggregates, value objects)
2. Immutable Domain Events internal to their bounded context; explicitly mapped
   versioned Integration Event contracts for cross-context publication
3. Application use cases (commands/queries, handlers)
4. Repository/persistence ports owned by the Domain or Application inner boundary
5. Infrastructure implementations (Prisma repositories)
6. Versioned, documented synchronous API contracts and versioned Integration Event
   contracts, with contract and architecture tests before channel exposure
7. Transactional Outbox publication and idempotent at-least-once consumers where asynchronous
   inter-module communication is required
8. Unit tests (minimum 85% coverage)
9. Integration and contract tests for repositories, handlers, event schemas, compatibility,
   tenant isolation, idempotency, retries, dead-letter handling, and trace propagation
```

## 2. Decomposição em cláusulas atômicas

### FR-121
- FR-121.01 CI verifica as metas de cobertura da Constituição **separadamente** (não agregadas).
- FR-121.02 Domain ≥ 85%.
- FR-121.03 Application ≥ 85%.
- FR-121.04 Cada escopo crítico de Domain ≥ 95%.
- FR-121.05 Cada escopo crítico de Application ≥ 95%.
- FR-121.06 Infrastructure ≥ 70%.
- FR-121.07 Presentation ≥ 60%.
- FR-121.08 Código de segurança/autorização em escopo crítico Domain/Application está sujeito à meta de 95% desse escopo.
- FR-121.09 Nenhuma meta geral de 95% se aplica a todo código de segurança/autorização independentemente de camada ou classificação (negativa: o gate não deve existir).
- FR-121.10 Toda feature gerada inclui testes unitários com ≥ 85% de cobertura.
- FR-121.11 O requisito de FR-121.10 não estabelece percentual global de cobertura (negativa).
- FR-121.12 Relatórios de CI identificam cada escopo medido e cada métrica de cobertura.
- FR-121.13 CI falha quando qualquer meta aplicável não é atingida.
- FR-121.14 Testes unit, integration, contract, architecture e e2e verificam regras de negócio aplicáveis e fronteiras constitucionais, incluindo caminhos críticos de segurança/autorização.
- FR-121.15 Testes obrigatórios e gates de fronteira passam independentemente da cobertura agregada.
- FR-121.16 Nenhum novo percentual é imposto a tipos individuais de teste contract/architecture/integration/e2e (negativa).

### SC-073
- SC-073.01 CI verifica cada meta constitucional de forma independente.
- SC-073.02 Domain ≥ 85%; SC-073.03 Application ≥ 85%.
- SC-073.04 Cada escopo crítico Domain/Application ≥ 95%.
- SC-073.05 Infrastructure ≥ 70%; SC-073.06 Presentation ≥ 60%.
- SC-073.07 Cobertura de testes unitários de toda feature gerada ≥ 85%.
- SC-073.08 Testes unit/integration/contract/architecture/e2e requeridos e gates de fronteira de segurança/autorização aplicáveis passam independentemente.
- SC-073.09 Zero fronteiras obrigatórias falhando ou sem teste são aceitas por a cobertura agregada ser alta.

## 3. O que o texto NÃO define (lacunas)

- G1 "critical scope" / "critical Domain or Application scope": sem definição, lista, critério de classificação nem dono da classificação em FR-121/SC-073. A Constituição (1614–1619) só tem a coluna "Critical" sem definir o termo no trecho citado.
- G2 "generated feature": sem definição de unidade (módulo? caso de uso? bounded context? tarefa?) nem de como identificar a feature gerada.
- G3 "scope" (unidade de medição): diretório, bounded context, módulo, arquivo? Não definido.
- G4 "coverage metric": não diz se linhas, branches, funções ou statements; nem qual ferramenta.
- G5 "applicable target"/"applicable": critério de aplicabilidade não definido.
- G6 "untested mandatory boundary" / "constitutional boundaries" / "boundary gates": sem enumeração; como detectar fronteira sem teste não definido.
- G7 "security and authorization boundary gates" e "critical security and authorization paths": sem lista.
- G8 Denominador: o texto de FR-121/SC-073 não diz como calcular (T137 fala em "own denominator" mas não o define).
- G9 Escopo Presentation/Infrastructure: mapeamento de diretórios `src/` para camadas não definido no texto citado.
- G10 Formato "machine-readable report": citado em T137, não em FR-121 (FR-121 só exige "CI reports MUST identify each measured scope and coverage metric").
- G11 Alvo do "unit-test coverage ≥ 85%" por feature: contra qual código é medido (a feature inteira ou só Domain/Application dela) não definido.
- G12 Tratamento de escopo sem código (denominador zero) e de threshold ausente: T137 diz "any missing/failed threshold blocks CI"; FR-121 só diz "fail when any applicable target is missed".
- G13 T137 cita "Constitution v2.4.1"; FR-121/SC-073 não citam versão. Não verifiquei neste brief a versão no arquivo da Constituição.
- G14 T137 menciona "each generated feature's unit tests >=85%" mas só aponta `.github/workflows/ci.yml` como arquivo; scripts/ferramentas de medição não são nomeados.
- G15 Divergência de redação: T137 usa ">=" e SC/FR "at least"; equivalentes, sem divergência material. T005 cobre suites (inclui security, tenant-isolation, migration, Notification, module-certification) além da lista de FR-121 (unit, integration, contract, architecture, e2e): lista maior em T005 que em FR-121/SC-073.

## 4. Opções (sem decidir)

Para G1 (critical scope):
- O1a Lista explícita versionada (arquivo de configuração) de escopos críticos.
- O1b Marcação por convenção no código (ex.: tag/anotação/diretório).
- O1c Derivação a partir da classificação de risco existente em outro artefato (verificar se existe antes; não confirmado aqui).
Para G2 (generated feature):
- O2a Feature = bounded context em `src/contexts/*`.
- O2b Feature = diretório/spec numerado em `specs/`.
- O2c Feature = unidade registrada em manifesto de módulo.
Para G3/G9: mapeamento por glob de caminhos para camada (O3a configuração única em CI; O3b convenção por nome de diretório).
Para G4: O4a linhas; O4b branches; O4c múltiplas métricas reportadas, cada uma com meta.
Para G6/G7: O6a lista fechada de gates; O6b checagem por rastreabilidade FR→teste.
Para G12: O12a denominador zero = BLOCKED/fail; O12b = N/A com registro explícito.

## 5. Critérios de aceite (testáveis, derivados das cláusulas)

- AC-1 (FR-121.01/SC-073.01) O relatório contém uma linha/entrada própria por escopo, sem média entre camadas.
- AC-2 (.02–.07 / SC-073.02–.06) Reduzir artificialmente cada métrica abaixo da meta, uma por vez, faz o CI falhar apenas por essa meta, mantendo as demais aprovadas.
- AC-3 (.08) Código de segurança em escopo crítico Domain/Application é medido contra 95%.
- AC-4 (.09) Não existe gate de 95% sobre "todo código de segurança" fora de escopo crítico (teste negativo).
- AC-5 (.10/.11/SC-073.07) Para cada feature gerada, existe medição unitária ≥ 85%; não existe gate de percentual global adicional.
- AC-6 (.12) O relatório nomeia escopo e métrica para cada entrada.
- AC-7 (.13) Qualquer meta aplicável não atingida ⇒ exit code do CI ≠ 0.
- AC-8 (.14/.15/SC-073.08) Falha de suite obrigatória ou gate de fronteira bloqueia CI mesmo com todas as coberturas acima da meta (alinhado a T005).
- AC-9 (.16) Não há limiar percentual por tipo de teste contract/architecture/integration/e2e.
- AC-10 (SC-073.09) Fronteira obrigatória sem teste bloqueia CI mesmo com cobertura agregada alta.
- AC-11 Lacunas G1, G2, G3, G4 e G12 têm decisão registrada antes de implementar T137.

## 6. Pontos abertos
- Decidir G1–G14 (acima) com o dono apropriado; nenhuma autoridade foi inventada neste brief.
- Confirmar se "Constitution v2.4.1" (T137) corresponde à versão do arquivo de Constituição.
- Item 9 da Constituição ultrapassa o intervalo 1947-1960 pedido (termina em 1961).
