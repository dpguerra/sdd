# 2026-12-01 — R6d-1

Iteração concluída em modo somente leitura. P0 e P2 idênticos: HEAD f9ef7ddcf8f1770e56ca7d844f5c539e23c21855, branch 005-sync-module-data-sovereignty; git status idêntico (agents, copilot-instructions, vault, .speckit-wizard/state.json). Hashes antes/depois preservados: coverage-report.json (evidence\reports) C79C0C60065B1F5C66FD52DA42481F6E99BBD5EAB5D4223CA575C2CB5C789E72; tasks.md 5EF8A0B8EC1CBFEEE072D71DD5C66E0AE2C288B2B8B3BCF00F0C1FFA4D0DE0BF; spec.md 13DF2222B426E4D5267A55ADCEFE06FE08F926534EAABB3BE29B160A7EBB985A. Tasks: 155/7/148. Suítes não executadas: marco somente leitura; test:governance não necessário porque nada foi alterado.

Relatório do developer: FR-121 localizada em spec.md:796 e SC-073 em spec.md:964, com textos literais obtidos. T137 em tasks.md:441 está [ ] e sem trailer reopened; T005 em tasks.md:50 está [ ] com "(reopened: dod-item-5 FR-121, SC-073)". Na Constituição, "critical" NÃO DEFINIDO: há somente a tabela de limiares em .specify\memory\constitution.md:1614-1619, com coluna "Critical" em 95% para Domain e Application. "generated feature" NÃO DEFINIDO: há apenas "Every generated feature SHALL include:" em constitution.md:1947, seguido pela lista em 1949-1960.

Inventário determinístico de features geradas: IMPOSSÍVEL sem decisão adicional. Observação operacional: scripts/check-coverage-thresholds.mjs:35 e scripts/write-real-coverage-report.mjs:35 usam como predicado de "generated feature" um path que inclui /packages/extension-sdk/ ou 'fixture'; isso não é definição constitucional.

Proposta de ledger, em texto e não gravada: feature_id, feature_path, generator, generator_version, generation_timestamp, provenance_evidence, critical_classification, critical_authority, owner, unit_lines_covered, unit_lines_total, unit_coverage, required_threshold, threshold_result, blocking_suite, suite_result, FR_ids, SC_ids, task_ids, decision_gate, notes. Linhas por feature somente após identificador determinístico; linhas por suíte de T005; linhas consolidadas dos sete escopos de T137 sem agregação cruzada; falha de T005 não compensável por T137.

N3 identificados: D1 (owner T050–T053), D2 (alcance de T137), D3 (ratificar FR-121/SC-073) e novo D6: definição normativa de "critical" e "generated feature" (lacuna na Constituição; qualquer classificação seria decisão do humano).

Próxima ação: o humano decide D6/D1/D2/D3.

# 2026-12-01 — R6d-2

Marco R6d-2 entregue em modo somente leitura. P0 e P2 idênticos: HEAD f9ef7ddcf8f1770e56ca7d844f5c539e23c21855; git status porcelain igual. Hashes protegidos continuam inalterados: coverage-report C79C0C60065B1F5C66FD52DA42481F6E99BBD5EAB5D4223CA575C2CB5C789E72; tasks.md 5EF8A0B8EC1CBFEEE072D71DD5C66E0AE2C288B2B8B3BCF00F0C1FFA4D0DE0BF; spec.md 13DF2222B426E4D5267A55ADCEFE06FE08F926534EAABB3BE29B160A7EBB985A. coverage-summary.json também permanece inalterado: 2450576AF4A610BAB2EEB661AD098C6032D9BE9819059184BC528B4AEFF45F6E. Tasks: 155 total, 7 concluídas, 148 abertas. Script somente leitura: `C:\Users\dpgue\AppData\Local\Temp\r6d2-readonly-report.mjs`.

## Cobertura observada — 7 contextos

Os sete contextos vieram de coverage-report.json: api-publication, audit, configuration, event-bus, identity-access, notification e tenant. src/contexts contém 9 diretórios.

- Domain:
  - api-publication: 77/77, 100%;
  - audit: sem arquivos no summary;
  - configuration: 32/32, 100%;
  - event-bus: 135/135, 100%;
  - identity-access: 119/119, 100%;
  - notification: 165/165, 100%;
  - tenant: 65/65, 100%;
  - total Domain: 593/593, 100% (>=85 e >=95).
- Application:
  - api-publication: 376/384, 97,92%;
  - audit: 177/177, 100%;
  - configuration: 158/169, 93,49% (>=85, <95);
  - event-bus: 418/439, 95,22%;
  - identity-access: 508/534, 95,13%;
  - notification: 226/246, 91,87% (>=85, <95);
  - tenant: 511/519, 98,46%;
  - total Application: 2374/2468, 96,19%.

## Candidatos a "generated feature" — somente inventário

Busca limitada a imports diretos em `tests/unit/**`; não houve classificação.

- `.specify/templates`: 5 arquivos, sem teste unitário;
- `packages/`: 10 arquivos; apenas `tests/unit/module-catalog/catalog-discovery.test.ts` importa `packages/cli/src/commands/extension/extension-commands.ts`;
- `packages/cli`: 2 arquivos, cobertos por esse teste;
- `packages/extension-sdk`: 8 arquivos, nenhum importado;
- `packages/extension-sdk/src/scaffold`: 5 arquivos, nenhum importado;
- `packages/extension-sdk/src/templates`: 4 arquivos, nenhum importado;
- `scripts/`: 5 arquivos, nenhum importado;
- `src/contexts/module-catalog/infrastructure/templates`: 1 arquivo, nenhum importado;
- `tests/fixtures`: 5 arquivos, nenhum importado em `tests/unit`.

Nenhum item foi classificado como "critical". Essa classificação exige a decisão humana D6, pois "critical" e "generated feature" não possuem definição normativa suficiente. D6 permanece pendente (N3), assim como D1 (owner T050–T053), D2 (alcance de T137) e D3 (ratificação de FR-121/SC-073).

Roadmap: exatamente um item AGORA — aguardar decisão humana; nenhum marco N1 ou N2 está ativo. Próxima ação: aguardar a decisão humana consolidada, sem classificação ou avanço normativo automático.