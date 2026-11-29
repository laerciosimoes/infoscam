# Teste de carga (PegaFraude Sentinel)

Gerado por `pnpm carga <alvo>` (`scripts/carga.ts`, autocannon, MIT). O script recusa qualquer alvo que não seja
`localhost`/`127.0.0.1`, `pegafraude.vercel.app`, um preview `pegafraude-*-laerciosimoes-projects.vercel.app` ou um host
listado exatamente em `PEGAFRAUDE_CARGA_HOSTS`.

Contas: toda rota de `/api/*` exige sessão do Clerk, menos `/api/registro` e `/api/demo`. Sem login, o tráfego para no proxy
(`apps/web/proxy.ts`) com `401` antes de chegar ao Sentinel; a página inicial `/` continua pública. Para testar o
Sentinel, entre no navegador e passe os cookies da sessão: `CARGA_COOKIE='__session=…; __client_uat=…' pnpm carga <alvo>`
(copie logo antes de rodar: o token `__session` do Clerk vale cerca de 1 minuto; o valor nunca é impresso nem gravado
neste relatório).

> A medição abaixo é de 28/11/2026, **antes** do controle de acesso: as requisições anônimas ainda chegavam ao
> Sentinel. Uma nova rodada sem `CARGA_COOKIE` mostraria `401` em `/api/verificar`; com `CARGA_COOKIE`, as
> requisições voltam a chegar ao Sentinel.

- Alvo: `http://localhost:3123`
- Início: 2026-11-28T20:05:19.428Z
- Duração: 20 s; 20 conexões em `/api/verificar` e 5 em `/`
- Cliente agressivo: `x-forwarded-for: 203.0.113.66`; visitante normal: `198.51.100.20` (faixas de documentação, RFC 5737; só contam como clientes distintos com `PEGAFRAUDE_TRUST_PROXY=1` no servidor)

| Fluxo | Respostas | 2xx | 429 | 5xx | Outros | Erros de rede | p50 (ms) | p95 (ms) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| POST /api/verificar (cliente agressivo) | 134846 | 20 | 134826 | 0 | 0 | 0 | 2.7 | 4.4 |
| GET / (mesmo cliente agressivo) | 31193 | 31193 | 0 | 0 | 0 | 0 | 2.7 | 5.4 |
| POST /api/verificar (visitante normal, 1 a cada 4 s) | 5 | 5 | 0 | 0 | 0 | 0 | 25.5 | 74.8 |

## Leitura

- 5xx: **0**; erros de rede: **0**. O serviço respondeu a todas as requisições durante o teste.
- O cliente agressivo recebeu 134826 resposta(s) 429 (limite por IP de 20/min) e 20 2xx; p95 de 4.4 ms.
- O visitante normal teve 5 de 5 resposta(s) 2xx, p95 de 74.8 ms: o limite de um cliente não barrou o outro.
- Página inicial (estática, sem limite): 31193 de 31193 2xx, p95 de 5.4 ms.
