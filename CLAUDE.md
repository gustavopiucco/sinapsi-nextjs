@AGENTS.md

## Documentação da arquitetura

- `docs/architecture.md` explica toda a arquitetura do projeto. Leia-o antes de mudanças estruturais.
- Sempre que uma mudança alterar algo descrito nele (modelo de dados, banco, rotas de API, stores, sincronização, histórico, editor/canvas, IA, exportação/importação, i18n, tema, estrutura de pastas ou stack), atualize o `docs/architecture.md` na mesma sessão e inclua-o no mesmo commit da mudança.

## Fluxo de commit

- Ao concluir qualquer feature nova ou modificação feita em uma sessão, proponha um commit: mostre os arquivos alterados e uma mensagem de commit sugerida, e pergunte se pode commitar.
- Inclua no commit apenas os arquivos relacionados à mudança da sessão; não adicione alterações não relacionadas que já estavam pendentes no working tree.
- Se eu autorizar o commit, faça o commit e em seguida o `git push` para o branch atual automaticamente, sem pedir uma segunda confirmação.
- Se eu não autorizar, não commite nem faça push.
- Depois de cada commit (de feature/modificação ou `DB Updated`), rode `docker compose up --build -d` para recriar o container com as novas alterações.

## data/db.json

- O `data/db.json` é versionado no git. Sempre que ele tiver alterações, commite-o sozinho, em um commit separado com a mensagem exata `DB Updated`, e faça o `git push` automaticamente, sem pedir autorização.
- Nunca inclua o `data/db.json` nos commits de feature/modificação, e nunca inclua outros arquivos no commit `DB Updated`.

## Testes

- Nunca teste por conta própria (navegador, servidor de dev, screenshots, scripts de teste). Os testes são feitos por mim, ou eu peço explicitamente para você testar.
