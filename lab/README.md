# lab/

Laboratório da fase 3: OWASP Juice Shop v19.2.1 (MIT) como aplicação de treino substituta, só em 127.0.0.1.

- `patches/`: uma correção por falha (F1 a F4), aplicada sobre o código da v19.2.1.
- `Dockerfile.corrigido`: a versão corrigida, a partir do mesmo digest da imagem original.
- `transpilar.cjs`: recompila só os arquivos corrigidos.
- `.juice-shop/` e `.segredos/`: cópia local do código e chaves descartáveis (fora do git).

Documentação: [`docs/laboratorio.md`](../docs/laboratorio.md). Rodar: `pnpm lab`.
