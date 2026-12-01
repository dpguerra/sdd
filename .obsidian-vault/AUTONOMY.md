# Carta de autonomia — 001-platform-core-foundation
## N1 — o Coordinator decide e executa sozinho
Diagnósticos somente leitura; relatórios; registro no cofre; testes NOVOS em tests/unit/**;
correções de texto que não alterem ownership, ledger ou status; reexecução de suítes.
## N2 — decide e executa, dentro de um MARCO escrito pelo humano em STATE.md
Escrita em src/** ou scripts/** limitada aos paths do marco; sempre RED→GREEN e as suítes da baseline.
## N3 — SÓ O HUMANO (o Coordinator para e pergunta)
Ownership primary/reference no crosswalk (D1); alcance de T137 (D2); ratificar cláusulas e reclassificar o
registro de defeitos (D3); gates DEFERRED (D5); record-identity-audit opção B; marcar checkboxes;
baixar limiares de coverage; mudar contrato público; design v1.2; push; qualquer conflito com
Constitution/spec/P1/P3; segredo exposto; duas falhas consecutivas no mesmo fluxo.
git commit, merge, rebase, reset, checkout, stash, clean, restore e push: só o humano.
Scripts que contenham esses comandos também são proibidos, mesmo em %TEMP%.
## Parada obrigatória
HEAD_DRIFT fora de .obsidian-vault/; hash protegido alterado; suíte abaixo da baseline; subagente indisponível
(reporte o erro; não faça o trabalho dele); máximo de 8 iterações por /goal.