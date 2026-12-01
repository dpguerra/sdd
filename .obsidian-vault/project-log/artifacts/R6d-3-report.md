# Relatório R6d-3 — Marco R6e, Fase 1 (somente leitura)

Data da inspeção: 2026-12-01  
AGENT_ID: `developer`

## Veredito

O diagnóstico foi concluído sem alterar código-fonte, especificações, configuração ou artefatos protegidos. A única escrita deste marco é este relatório.

Há dois desvios factuais que não permitem aceitar, como evidência, o rótulo de autoridade existente:

1. `governance` e `module-catalog` são os dois contextos presentes em `src/contexts` mas omitidos da lista de `criticalContexts`.
2. `"scope decision, owner-approved"` foi inserido no script como uma asserção, mas a documentação atual registra justamente que a definição/dono de “critical scope” está em aberto e não foi localizada aprovação para essa lista.

Há ainda **drift de baseline**: o HEAD observado no P0 é `9cb36df3570e1e4a56a704d8f0ad0baaaddf308c`, enquanto `STATE.md` registra `f9ef7ddcf8f1770e56ca7d844f5c539e23c21855`.

## 1. P0 — preflight e hashes protegidos

| Item | P0 observado | Baseline em `STATE.md` | Resultado |
|---|---|---|---|
| HEAD | `9cb36df3570e1e4a56a704d8f0ad0baaaddf308c` | `f9ef7ddcf8f1770e56ca7d844f5c539e23c21855` | **DIVERGE** |
| `git status --short` | ` M .speckit-wizard/state.json` | o estado era descrito como idêntico entre P0/P2, com vault e state inclusos | Antes deste relatório, somente `.speckit-wizard/state.json` estava modificado |
| `evidence/reports/coverage-report.json` | `C79C0C60065B1F5C66FD52DA42481F6E99BBD5EAB5D4223CA575C2CB5C789E72` | mesmo hash | **IDÊNTICO** |
| `specs/001-platform-core-foundation/tasks.md` | `5EF8A0B8EC1CBFEEE072D71DD5C66E0AE2C288B2B8B3BCF00F0C1FFA4D0DE0BF` | mesmo hash | **IDÊNTICO** |
| `specs/001-platform-core-foundation/spec.md` | `13DF2222B426E4D5267A55ADCEFE06FE08F926534EAABB3BE29B160A7EBB985A` | mesmo hash | **IDÊNTICO** |
| `coverage/coverage-summary.json` | `2450576AF4A610BAB2EEB661AD098C6032D9BE9819059184BC528B4AEFF45F6E` | mesmo hash, referido como `coverage-summary.json` | **IDÊNTICO** |

Fontes: `.obsidian-vault/project-log/STATE.md:3-5`; diretório real do summary: `coverage/coverage-summary.json`.

## 2. Contextos omitidos do relatório de cobertura

O script enumera exatamente sete contextos críticos em `scripts/write-real-coverage-report.mjs:11-18`: `identity-access`, `tenant`, `audit`, `event-bus`, `api-publication`, `notification` e `configuration`. O relatório repete essa mesma lista em `evidence/reports/coverage-report.json:7-15`.

`src/contexts` contém nove contextos. Os dois ausentes são:

### 2.1 `governance`

- **Arquivos:** 25 arquivos TypeScript (20 em `application`, 3 em `domain`, 2 em `presentation`).
- **Há testes?** Sim. Existem testes diretos/distribuídos em `tests/governance/`, `tests/unit/governance/`, `tests/integration/governance/`, `tests/contract/governance/`, `tests/security/`, `tests/architecture/` e `tests/e2e/observability/`. Exemplos: `tests/governance/coverage-threshold-enforcement.test.ts:2`, `tests/integration/governance/architecture-certification.test.ts:7-8`, `tests/unit/governance/standards-evolution.test.ts:2-4`.
- **Cobertura agregada no summary:** 1.015/1.201 linhas = **84,51%**; 266/327 branches = **81,35%**; 37/40 funções = **92,50%**.
- **Arquivos completamente sem linhas cobertas:** `src/contexts/governance/domain/capability-port.ts` (0/28 linhas e 0/1 branch), conforme `coverage/coverage-summary.json:76`.
- `data-ownership.ts` tem 15/25 linhas (**60%**) e 3/5 branches (**60%**), em `coverage/coverage-summary.json:77`.

Inventário e linhas/branches do summary (`coverage/coverage-summary.json:56-80`):

| Arquivo | Linhas | Branches |
|---|---:|---:|
| `application/architecture-certification-report.ts` | 12/12 (100%) | 1/1 (100%) |
| `application/architecture-certification.ts` | 156/187 (83,42%) | 63/69 (91,30%) |
| `application/channel-conformance.ts` | 40/42 (95,23%) | 12/13 (92,30%) |
| `application/compliance-assessment.ts` | 30/51 (58,82%) | 6/8 (75%) |
| `application/contract-validation.ts` | 49/51 (96,07%) | 10/12 (83,33%) |
| `application/coverage-enforcement.ts` | 20/23 (86,95%) | 7/9 (77,77%) |
| `application/data-model-field-traceability.ts` | 23/25 (92%) | 3/5 (60%) |
| `application/data-sovereignty-certification.ts` | 138/152 (90,78%) | 22/25 (88%) |
| `application/deployment-readiness.ts` | 26/34 (76,47%) | 8/12 (66,66%) |
| `application/gate-status.ts` | 22/22 (100%) | 6/7 (85,71%) |
| `application/module-data-declaration-validation.ts` | 70/88 (79,54%) | 24/34 (70,58%) |
| `application/module-evolution-certification.ts` | 19/20 (95%) | 11/12 (91,66%) |
| `application/notification-alert-bridge.ts` | 43/45 (95,55%) | 3/6 (50%) |
| `application/notification-certification.ts` | 32/40 (80%) | 12/15 (80%) |
| `application/operation-task-registry.ts` | 34/34 (100%) | 12/15 (80%) |
| `application/persistence-safety-certification.ts` | 17/21 (80,95%) | 7/8 (87,50%) |
| `application/publish-standards.ts` | 28/34 (82,35%) | 1/4 (25%) |
| `application/requirement-traceability.ts` | 24/24 (100%) | 7/8 (87,50%) |
| `application/standards-impact-preview.ts` | 21/21 (100%) | 3/3 (100%) |
| `application/standards-lifecycle.ts` | 52/62 (83,87%) | 15/21 (71,42%) |
| `domain/capability-port.ts` | 0/28 (0%) | 0/1 (0%) |
| `domain/data-ownership.ts` | 15/25 (60%) | 3/5 (60%) |
| `domain/standards-models.ts` | 19/19 (100%) | 5/5 (100%) |
| `presentation/data-sovereignty-certification.ts` | 23/25 (92%) | 2/3 (66,66%) |
| `presentation/health-status.ts` | 102/116 (87,93%) | 23/26 (88,46%) |

### 2.2 `module-catalog`

- **Arquivos:** 11 arquivos TypeScript (9 em `application`, 1 em `domain`, 1 em `infrastructure/templates`).
- **Há testes?** Sim. Exemplos: `tests/unit/module-catalog/catalog-discovery.test.ts:5-6`, `tests/unit/module-catalog/scaffold.test.ts:5-7`, `tests/integration/module-catalog/install-lifecycle.test.ts:10-11`, `tests/contract/module-catalog/review-workflow.test.ts:2-7` e `tests/architecture/module-catalog/scaffold-boundaries.test.ts:4-5`.
- **Cobertura agregada no summary:** 627/709 linhas = **88,43%**; 105/143 branches = **73,43%**; 20/21 funções = **95,24%**.

Inventário e linhas/branches do summary (`coverage/coverage-summary.json:102-112`):

| Arquivo | Linhas | Branches |
|---|---:|---:|
| `application/catalog-queries.ts` | 59/62 (95,16%) | 13/21 (61,90%) |
| `application/manifest-validation.ts` | 66/78 (84,61%) | 18/23 (78,26%) |
| `application/module-lifecycle.ts` | 105/116 (90,51%) | 26/32 (81,25%) |
| `application/module-template.ts` | 143/143 (100%) | 1/1 (100%) |
| `application/refresh-module-template.ts` | 30/48 (62,50%) | 2/4 (50%) |
| `application/scaffold-module.ts` | 32/36 (88,88%) | 3/6 (50%) |
| `application/scaffold-validation.ts` | 65/77 (84,41%) | 11/15 (73,33%) |
| `application/submission-lifecycle.ts` | 84/96 (87,50%) | 25/31 (80,64%) |
| `application/tenant-module-enablement.ts` | 19/23 (82,60%) | 4/6 (66,66%) |
| `domain/module-catalog-models.ts` | 23/29 (79,31%) | 2/4 (50%) |
| `infrastructure/templates/module-template.ts` | 1/1 (100%) | 0/0 (100%) |

**Fato de escopo:** o report só mede os sete contextos da lista como “critical”; portanto esses 36 arquivos podem continuar contribuindo às camadas globais Domain/Application/Infrastructure/Presentation, mas não às métricas “critical Domain” ou “critical Application”. Isso decorre diretamente de `scripts/write-real-coverage-report.mjs:20-37`; não é uma decisão nova deste relatório.

## 3. Origem e suporte do rótulo `scope decision, owner-approved`

### 3.1 Texto exato e localização

Texto exato:

```text
scope decision, owner-approved
```

- Chave e valor: `scripts/write-real-coverage-report.mjs:94`.
- Cópia gerada: `evidence/reports/coverage-report.json:7`.
- Lista classificada usada por esse campo: `scripts/write-real-coverage-report.mjs:11-18`.

### 3.2 Git blame/log

- `git blame -L 94,94 -- scripts/write-real-coverage-report.mjs` atribui a linha ao commit `9b76d0ecfbec4bbfcc216056bb2baa274e800a16` (Daniel Guerra, 2026-11-27 17:00:33 -0300).
- O commit anterior `71df0be55ff69cf40bcda87cebeb33d3e350a1d1` contém o mesmo diff que introduziu simultaneamente:
  - a lista concreta dos sete contextos;
  - os filtros de “critical Domain/Application”;
  - `criticalSubsetAuthority`;
  - os arquivos críticos.
- O commit `9b76d0e` adiciona o script ao baseline da história visível. Sua mensagem é `feat: phase 19 real coverage baseline and honest traceability`; o corpo informa que T137 estava abaixo dos limiares, mas não registra aprovação do escopo crítico.
- `git log -S"scope decision, owner-approved" --all` retornou apenas os commits `9b76d0e` e `71df0be`, isto é, introdução/cópia dessa linha; não revelou aprovação posterior.

### 3.3 Busca de registro de aprovação

Não foi encontrado registro de aprovação para essa lista nos conjuntos inspecionados:

- **Vault:** o brief atual diz que G1, “critical scope”, não possui definição, lista, critério ou dono (`.obsidian-vault/decisions/BRIEF-R6e.md:114-121`) e manda decidir G1-G14 sem inventar autoridade (`BRIEF-R6e.md:160-165`).
- **Autonomia:** define “critical scope” como decisão protocolada, não inferível pelo developer (`.obsidian-vault/AUTONOMY.md:1-10`).
- **STATE:** mantém D6, definição normativa de `critical`, como **decisão humana pendente** (`.obsidian-vault/project-log/STATE.md:22-27`).
- **Specs:** FR-121 exige ≥95% para “each critical Domain or Application scope”, mas não enumera esses sete contextos (`specs/001-platform-core-foundation/spec.md:796`); T137 exige os thresholds, mas não seleciona contextos (`specs/001-platform-core-foundation/tasks.md:441`).
- **Evidence:** fora da cópia gerada do rótulo em `evidence/reports/coverage-report.json:7`, não foi localizada aprovação do escopo.
- **Commits:** os commits que introduziram/copiaram o texto não contêm uma decisão ou aprovação por dono no assunto.

Conclusão factual: existe apenas uma **asserção de proveniência** no script e no JSON gerado. Os registros normativos atuais ainda tratam a classificação como lacuna/decisão pendente. Não se encontrou evidência para tornar literal o adjetivo “owner-approved”.

## 4. Diagnóstico dos erros de cobertura

### 4.1 `TypeError` no relay

Há dois fenômenos distintos.

#### 4.1.1 Ruído esperado dos testes negativos

`tests/integration/event-bus/outbox-relay.test.ts:76` injeta deliberadamente `new TypeError('Publish failed.')`; `:98-99` injeta `new TypeError('Transient failure.')`. O relay converte qualquer erro lançado pelo publisher em log de nome de erro em `src/contexts/event-bus/infrastructure/adapters/outbox-relay.ts:73-87`, produzindo:

```text
Outbox relay failed: TypeError
```

As asserções desses testes verificam parada após `maxAttempts`, estado terminal, ausência de publicação e recuperação após falha transitória (`tests/integration/event-bus/outbox-relay.test.ts:80-89` e `:101-110`). O log aparece em uma execução aprovada: `evidence/reports/event-relay-fix.txt:956`, seguida de linhas `962` e `965`, e o arquivo encerra com 10 arquivos/90 testes aprovados.

**Classificação:** ruído esperado de testes negativos; não representa falha da suíte.

#### 4.1.2 Falha real histórica no teste P6

`evidence/reports/event-publish-mutation-M3.txt:188-191` registra P6 falhando porque o outbox já estava `published` quando o teste esperava `pending`, seguido por `TypeError: Timed out waiting for outbox publication after confirmation` em `:621-625`. A origem é o helper do próprio teste, não o broker ou Prisma:

- `tests/e2e/event-bus/publish-tenant-event.test.ts:221` lança o `TypeError` após timeout.
- O log evidencia que a publicação foi marcada antes da liberação simulada da confirmação; a expectativa de `pending` falhou em `:444`.
- A própria execução terminou com 1 teste falho (`event-publish-mutation-M3.txt:630+`).

**Classificação:** falha real daquele run M3; o rótulo `TypeError` é apenas o mecanismo de timeout final, enquanto a divergência causal foi a expectativa temporal/ordenação do teste.

Não foi necessário reproduzir testes: os logs existentes contêm causa, asserção, stack e resultado final.

### 4.2 `PrismaClientKnownRequestError` do relay

Um trecho detalhado está em `evidence/reports/event-relay-fix.txt:2397-2402`:

```text
Invalid `prisma.$queryRaw()` invocation
Raw query failed. Code: `42P01`
relation "event_bus.outbox_entries" does not exist
```

Causa observada:

1. O teste cria um banco isolado e aplica apenas migrations de tenant, identity e audit (`tests/integration/identity-access/session-rotation-atomic.test.ts:89-97`).
2. No caso de corpo inválido, chama `bootstrap()` (`:187`).
3. `bootstrap()` inicia o relay em `src/main.ts:250`.
4. O relay consulta o outbox, mas o schema `event_bus` não foi criado nesse fixture.
5. `OutboxRelay.run` captura a exceção e imprime apenas o nome em `src/contexts/event-bus/infrastructure/adapters/outbox-relay.ts:82`.
6. O teste prossegue e passa: o log aparece sob o caso “audits a malformed sign-in body…” e a execução termina 1 passada/2 ignoradas naquele probe (`event-relay-fix.txt:2404-2409`).

Há ocorrências similares em `event-relay-green.txt:489`, `:1193`, `:1823`, `:2453`, `:3083` e `:3713`.

**Classificação:** ruído incidental de background em fixture incompleto, não teste negativo explícito e não falha da suíte. A exceção subjacente é real (relação ausente), mas é capturada pelo relay e não invalida as asserções do caso em execução.

## 5. P2 — repetição do preflight

| Item | P2 observado | Comparação com P0 |
|---|---|---|
| HEAD | `9cb36df3570e1e4a56a704d8f0ad0baaaddf308c` | **IDÊNTICO ao P0**; permanece divergente do HEAD antigo em `STATE.md` |
| `git status --short` | ` M .speckit-wizard/state.json`; `?? .obsidian-vault/decisions/BRIEF-R6e.md`; `?? .obsidian-vault/project-log/artifacts/` | **NÃO IDÊNTICO ao P0**: o relatório foi criado, mas `BRIEF-R6e.md` também passou a aparecer entre P0/P2 sem ter sido escrito por este diagnóstico |
| `evidence/reports/coverage-report.json` | `C79C0C60065B1F5C66FD52DA42481F6E99BBD5EAB5D4223CA575C2CB5C789E72` | **IDÊNTICO** |
| `specs/001-platform-core-foundation/tasks.md` | `5EF8A0B8EC1CBFEEE072D71DD5C66E0AE2C288B2B8B3BCF00F0C1FFA4D0DE0BF` | **IDÊNTICO** |
| `specs/001-platform-core-foundation/spec.md` | `13DF2222B426E4D5267A55ADCEFE06FE08F926534EAABB3BE29B160A7EBB985A` | **IDÊNTICO** |
| `coverage/coverage-summary.json` | `2450576AF4A610BAB2EEB661AD098C6032D9BE9819059184BC528B4AEFF45F6E` | **IDÊNTICO** |
| Estado adicional permitido | este `R6d-3-report.md` | Única alteração causada pelo marco; está dentro da escrita autorizada ao vault |

Os quatro hashes protegidos e o estado previamente modificado de `.speckit-wizard/state.json` permaneceram idênticos. **A comparação integral do `git status` não é idêntica:** além do relatório autorizado, `BRIEF-R6e.md` apareceu entre P0 e P2 sem escrita por este agente. Por isso, a confirmação de identidade vale para HEAD, hashes e entrada preexistente do state, não para o conjunto completo de itens untracked.

## 6. Limites

- Nenhuma decisão de arquitetura foi tomada.
- Nenhum teste foi reexecutado; a distinção ruído/falha foi baseada nos logs existentes, nos testes e no código das linhas citadas.
- Não foram alterados `src/**`, `specs/**`, `evidence/**`, scripts ou estado protegido.
