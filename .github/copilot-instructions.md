1. Antes de qualquer ação, leia .obsidian-vault/project-log/STATE.md e .obsidian-vault/AUTONOMY.md.
   Consulte .obsidian-vault/CLAUDE.md por seção, só quando precisar de detalhe (arquivo grande).
2. O agente `coordinator` orquestra. Para trabalho do projeto, delegue pelo nome aos agentes de .github/agents.
3. Node 22 por caminho explícito, sem npm; nunca use $args do PowerShell com o vitest.
4. Regra Q82: todo gate que altere tasks.md ou arquivos lidos por testes de governance termina com o
   script test:governance = 79/79. Preserve citações FR/SC/T-id e os trailers "(reopened: …)".
5. Ao fim de cada iteração: reescrever STATE.md e acrescentar uma entrada em JOURNAL.md.