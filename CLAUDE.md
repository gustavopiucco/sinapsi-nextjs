@AGENTS.md

## Fluxo de commit

- Ao concluir qualquer feature nova ou modificação feita em uma sessão, proponha um commit: mostre os arquivos alterados e uma mensagem de commit sugerida, e pergunte se pode commitar.
- Inclua no commit apenas os arquivos relacionados à mudança da sessão; não adicione alterações não relacionadas que já estavam pendentes no working tree.
- Se eu autorizar o commit, faça o commit e em seguida o `git push` para o branch atual automaticamente, sem pedir uma segunda confirmação.
- Se eu não autorizar, não commite nem faça push.

## data/db.json

- O `data/db.json` é versionado no git. Sempre que ele tiver alterações, commite-o sozinho, em um commit separado com a mensagem exata `DB Updated`, e faça o `git push` automaticamente, sem pedir autorização.
- Nunca inclua o `data/db.json` nos commits de feature/modificação, e nunca inclua outros arquivos no commit `DB Updated`.
