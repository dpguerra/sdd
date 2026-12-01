# Carta de autonomia — 001-platform-core-foundation
## DELEGAÇÃO DE DECISÃO (autorizada pelo humano em 2026-12-01)
Decisões de arquitetura e de interpretação de requisito (ownership no crosswalk, alcance de T137, definição de
"critical scope" e "generated feature", cláusulas do ledger de FR-121/SC-073, record-identity-audit A/B) são
decididas por protocolo, não pelo developer:
1. product-manager: brief com o texto LITERAL do requisito, opções e critérios de aceite.
2. architect: ADR em .obsidian-vault/decisions/ADR-NNN-*.md (contexto, opções, decisão, consequências,
   reversibilidade, impacto em tasks e gates, testes necessários).
3. reviewer: revisão independente do ADR. PASS ou PASS_WITH_FINDINGS sem BLOCKING aceita; FAIL volta ao architect
   (máx. 2 rodadas); persistindo, vira DECISÃO HUMANA PENDENTE.
4. coordinator: só registra ACCEPTED_UNDER_DELEGATION se 2 e 3 estiverem cumpridos e o product-manager confirmar
   que o ADR não contradiz o texto literal. O developer EXECUTA o que o ADR aceito autoriza; nunca decide.
Todo ADR é reversível e fica sujeito a veto humano no fechamento do marco.
## N1 — o Coordinator decide e executa sozinho
Diagnósticos somente leitura; relatórios; registro no cofre; testes NOVOS em tests/unit/**;
correções de texto que não alterem ownership, ledger ou status; reexecução de suítes.
## N2 — decide e executa, dentro de um MARCO escrito pelo humano em STATE.md
Escrita em src/** ou scripts/** limitada aos paths do marco; sempre RED→GREEN e as suítes da baseline.
## N3 — SÓ O HUMANO (permanece)
Emenda da Constituição; baixar, remover ou relativizar limiares; mudar contrato público; marcar checkboxes;
git commit, merge, rebase, reset, checkout, stash, clean, restore e push (inclusive dentro de scripts);
perfis dos gates DEFERRED (G-DEPLOY-001, G-RESILIENCE-001, G-OBS-001), que exigem responsável operacional;
conflito com Constitution/spec/P1/P3; segredo exposto; duas falhas seguidas no mesmo fluxo.
Reclassificar uma linha do registro de defeitos para PROVEN só com teste nomeado que afirme a cláusula.
## Parada obrigatória
HEAD_DRIFT fora de .obsidian-vault/; hash protegido alterado; suíte abaixo da baseline; subagente indisponível
(reporte o erro; não faça o trabalho dele); máximo de 8 iterações por /goal.