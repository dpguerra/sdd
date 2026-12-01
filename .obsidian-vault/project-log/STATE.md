# STATE — 001-platform-core-foundation
Atualizado: 2026-12-01
## Baseline
Branch 005-sync-module-data-sovereignty. HEAD = f9ef7ddcf8f1770e56ca7d844f5c539e23c21855. git status idêntico entre P0 e P2 (agents, copilot-instructions, vault, .speckit-wizard/state.json).
Contagem de tasks: 155 / 7 / 148.
Hashes protegidos inalterados: coverage-report.json C79C0C60065B1F5C66FD52DA42481F6E99BBD5EAB5D4223CA575C2CB5C789E72; tasks.md 5EF8A0B8EC1CBFEEE072D71DD5C66E0AE2C288B2B8B3BCF00F0C1FFA4D0DE0BF; spec.md 13DF2222B426E4D5267A55ADCEFE06FE08F926534EAABB3BE29B160A7EBB985A. coverage-summary.json permanece 2450576AF4A610BAB2EEB661AD098C6032D9BE9819059184BC528B4AEFF45F6E.
## Concluído
Outbox claim/lease, fencing, timeout e validação da política (ae8c216); docs v1.1.1; seis suítes do CI executáveis (8a1eed9); coverage com as 7 camadas PASS (467fd5c, relatório em 580eca0); R6d-1 (relatório somente leitura, hashes iguais); R6d-2 (entregue em 2026-12-01: somente leitura, P0 e P2 idênticos; cobertura Domain/Application e inventário de candidatos a "generated feature"; nenhum item classificado como "critical"; script `C:\Users\dpgue\AppData\Local\Temp\r6d2-readonly-report.mjs`).
## Resultados R6d-2
Domain: 593/593, 100% (>=85 e >=95). Contextos: api-publication 77/77, audit sem arquivos no summary, configuration 32/32, event-bus 135/135, identity-access 119/119, notification 165/165, tenant 65/65; todos os contextos com arquivos em 100%.

Application: 2374/2468, 96,19% (>=85 e >=95). Contextos: api-publication 376/384 (97,92%), audit 177/177 (100%), configuration 158/169 (93,49%; >=85, <95), event-bus 418/439 (95,22%), identity-access 508/534 (95,13%), notification 226/246 (91,87%; >=85, <95), tenant 511/519 (98,46%).

Os 7 contextos de coverage-report.json são api-publication, audit, configuration, event-bus, identity-access, notification e tenant; src/contexts tem 9. Nenhum candidato foi classificado como "critical".
## AGORA
- Aguardando decisão humana (N3) D6 + D1/D2/D3 — nenhum marco N1/N2 ativo
## DECISÃO HUMANA PENDENTE (N3)
DECISÃO HUMANA PENDENTE
D6 definição normativa de "critical" e "generated feature" (lacuna na Constituição; qualquer classificação seria decisão do humano); D1 owner T050–T053; D2 alcance de T137; D3 ratificar FR-121/SC-073.
## Humano, em paralelo
Push e CI remoto; visibilidade do repositório; Node 22 fora do cache do npx.

## MARCO R6e (N2, autorizado pelo humano em 2026-12-01)
Escrita permitida: scripts/check-coverage-thresholds.mjs; scripts/write-real-coverage-report.mjs; novo manifesto de escopos
(caminho definido pelo ADR-001, dentro de scripts/ ou .specify/); tests/unit/** e tests/governance/** (SÓ arquivos novos);
specs/001-platform-core-foundation/tasks.md SÓ nas linhas de crosswalk que o ADR-004 listar; evidence/reports/defect-register.md
SÓ as linhas e cláusulas de FR-121/SC-073; evidence/reports/task-row-ownership.json SÓ por gerador existente;
evidence/reports/coverage-report.json SÓ pela medição oficial (run-coverage-tests.ps1); .obsidian-vault/**.
Proibido: src/** (código de produção), package.json, .github/workflows/**, constitution.md, spec.md, contratos, commits.