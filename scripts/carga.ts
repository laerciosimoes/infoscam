/**
 * PegaFraude Sentinel load test: `pnpm carga <url>`.
 *
 * Only targets localhost or this project's own Vercel deployments (checkLoadTarget refuses
 * anything else and exits 1). Runs autocannon (MIT) as one aggressive client hammering
 * /api/verificar and the home page while a "normal visitor" keeps checking a message at a human
 * pace, then writes docs/carga.md with p50/p95, 2xx/429/5xx counts. Exits 1 on any 5xx or network error.
 *
 * Options: --duracao <s> (default 20), --conexoes <n> (default 20).
 *
 * Accounts: every /api/* route except /api/registro and /api/demo needs a Clerk session, so anonymous traffic is
 * answered 401 by the proxy before reaching Sentinel. To load-test Sentinel itself, sign in in a
 * browser and pass the session cookies: CARGA_COOKIE='__session=…; __client_uat=…' pnpm carga <url>.
 * The cookie value is sent as the Cookie header and never printed or written to the report. Clerk's
 * __session token is short-lived (about 1 minute), so copy it right before running.
 */
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import autocannon from 'autocannon';
import { checkLoadTarget, parseExtraHosts } from '../packages/core/src/sentinel/target';

const args = process.argv.slice(2);
const OPTS_WITH_VALUE = new Set(['--duracao', '--conexoes']);
/** First positional argument: skips `--opt value` pairs wherever they appear. */
function firstPositional(xs: string[]): string | undefined {
  for (let i = 0; i < xs.length; i++) {
    const a = xs[i]!;
    if (OPTS_WITH_VALUE.has(a)) {
      i++;
      continue;
    }
    if (!a.startsWith('--')) return a;
  }
  return undefined;
}
const target = firstPositional(args);
const opt = (name: string, def: number) => {
  const i = args.indexOf(`--${name}`);
  const v = i >= 0 ? Number(args[i + 1]) : NaN;
  return Number.isFinite(v) && v > 0 ? v : def;
};
const DURACAO = Math.min(opt('duracao', 20), 120);
const CONEXOES = Math.min(opt('conexoes', 20), 100);

if (!target) {
  console.error('uso: pnpm carga http://localhost:3000 [--duracao 20] [--conexoes 20]');
  process.exit(1);
}
const check = checkLoadTarget(
  target,
  parseExtraHosts(process.env.INFOSCAM_CARGA_HOSTS ?? process.env.PEGAFRAUDE_CARGA_HOSTS),
);
if (!check.ok) {
  console.error(`carga: recusado. ${check.motivo}`);
  process.exit(1);
}
const base = check.url.origin;

/** Optional session cookie (CARGA_COOKIE) sent on every request; never logged. */
const COOKIE = (process.env.CARGA_COOKIE ?? '').trim();
const cookieHeader: Record<string, string> = COOKIE ? { Cookie: COOKIE } : {};

// Documentation-range IPs (RFC 5737). They become distinct clients only when the server trusts
// x-forwarded-for (PEGAFRAUDE_TRUST_PROXY=1 on a local `next start`). On Vercel the platform's own
// headers decide, so both flows share the runner's real IP.
const IP_ATACANTE = '203.0.113.66';
const IP_VISITANTE = '198.51.100.20';

const MENSAGEM = JSON.stringify({
  entrada: 'Olá, sou da Aurora. Pague a taxa de liberação em https://aurora-investimentos-resgate.example',
});

interface Tally {
  nome: string;
  latencias: number[];
  status: Map<number, number>;
  erros: number;
}

const tally = (nome: string): Tally => ({ nome, latencias: [], status: new Map(), erros: 0 });

function pct(xs: number[], p: number): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)]!;
}

function count(t: Tally, pred: (code: number) => boolean): number {
  let n = 0;
  for (const [code, c] of t.status) if (pred(code)) n += c;
  return n;
}

function runCannon(t: Tally, opts: autocannon.Options): Promise<autocannon.Result> {
  return new Promise((resolveRun, reject) => {
    const inst = autocannon(opts, (err, res) => (err ? reject(err) : resolveRun(res)));
    inst.on('response', (_client: unknown, statusCode: number, _bytes: number, responseTime: number) => {
      t.latencias.push(responseTime);
      t.status.set(statusCode, (t.status.get(statusCode) ?? 0) + 1);
    });
    inst.on('reqError', () => {
      t.erros++;
    });
  });
}

/** One human-paced visitor: a check every 4 s (15/min, under the 20/min limit). */
async function visitante(t: Tally, ate: number): Promise<void> {
  while (Date.now() < ate) {
    const t0 = performance.now();
    try {
      const res = await fetch(`${base}/api/verificar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': IP_VISITANTE, ...cookieHeader },
        body: MENSAGEM,
        signal: AbortSignal.timeout(10_000),
      });
      await res.arrayBuffer();
      t.latencias.push(performance.now() - t0);
      t.status.set(res.status, (t.status.get(res.status) ?? 0) + 1);
    } catch {
      t.erros++;
    }
    await new Promise((r) => setTimeout(r, 4000));
  }
}

async function main() {
  console.log(`carga: alvo ${base}, ${DURACAO}s, ${CONEXOES} conexões, ${COOKIE ? 'com sessão (CARGA_COOKIE)' : 'sem sessão'}`);
  const api = tally('POST /api/verificar (cliente agressivo)');
  const home = tally('GET / (mesmo cliente agressivo)');
  const normal = tally('POST /api/verificar (visitante normal, 1 a cada 4 s)');
  const inicio = new Date();
  const ate = Date.now() + DURACAO * 1000;

  await Promise.all([
    runCannon(api, {
      url: `${base}/api/verificar`,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': IP_ATACANTE, ...cookieHeader },
      body: MENSAGEM,
      connections: CONEXOES,
      duration: DURACAO,
      timeout: 10,
    }),
    runCannon(home, {
      url: `${base}/`,
      headers: { 'x-forwarded-for': IP_ATACANTE, ...cookieHeader },
      connections: Math.max(1, Math.floor(CONEXOES / 4)),
      duration: DURACAO,
      timeout: 10,
    }),
    visitante(normal, ate),
  ]);

  const linhas = [api, home, normal].map((t) => {
    const total = count(t, () => true);
    return {
      nome: t.nome,
      total,
      ok: count(t, (c) => c >= 200 && c < 300),
      r401: count(t, (c) => c === 401),
      r429: count(t, (c) => c === 429),
      r5xx: count(t, (c) => c >= 500),
      outros: count(t, (c) => (c < 200 || c >= 300) && c !== 401 && c !== 429 && c < 500),
      erros: t.erros,
      p50: pct(t.latencias, 50),
      p95: pct(t.latencias, 95),
    };
  });
  const total5xx = linhas.reduce((n, l) => n + l.r5xx, 0);
  const totalErros = linhas.reduce((n, l) => n + l.erros, 0);
  const [agressivo, pagina, visit] = linhas as [(typeof linhas)[0], (typeof linhas)[0], (typeof linhas)[0]];

  const leitura: string[] = [];
  leitura.push(
    total5xx === 0 && totalErros === 0
      ? '- 5xx: **0**; erros de rede: **0**. O serviço respondeu a todas as requisições durante o teste.'
      : `- **Falhas:** ${total5xx} resposta(s) 5xx e ${totalErros} erro(s) de rede. Veja o log do servidor.`,
  );
  const total401 = agressivo.r401 + visit.r401;
  if (total401 > 0) {
    leitura.push(
      `- **${total401} resposta(s) 401** em \`/api/verificar\`: ${COOKIE ? 'a sessão de `CARGA_COOKIE` não foi aceita (expirou?)' : 'teste sem sessão'}. ` +
        'Sem login, o proxy de contas (`apps/web/proxy.ts`) responde 401 antes do Sentinel, então o limitador não chega a atuar. ' +
        'Para medir o Sentinel, rode de novo com `CARGA_COOKIE`.',
    );
  }
  leitura.push(
    agressivo.r429 > 0
      ? `- O cliente agressivo recebeu ${agressivo.r429} resposta(s) 429 (limite por IP de 20/min) e ${agressivo.ok} 2xx; p95 de ${agressivo.p95.toFixed(1)} ms.`
      : agressivo.r401 > 0
        ? `- O cliente agressivo não recebeu 429: as ${agressivo.r401} requisição(ões) sem sessão pararam no proxy com 401.`
        : `- **O cliente agressivo não recebeu nenhum 429**: o limitador não atuou (${agressivo.ok} 2xx). Confira a configuração.`,
  );
  if (visit.total === 0) {
    leitura.push('- **O visitante normal não recebeu resposta.**');
  } else if (visit.r429 > 0) {
    leitura.push(
      `- **Atenção:** o visitante normal recebeu ${visit.r429} resposta(s) 429 de ${visit.total}. Os dois fluxos caíram no mesmo balde ` +
        '(servidor sem `PEGAFRAUDE_TRUST_PROXY=1`, ou deploy na Vercel) ou o limite global da rota foi atingido.',
    );
  } else {
    leitura.push(
      `- O visitante normal teve ${visit.ok} de ${visit.total} resposta(s) 2xx, p95 de ${visit.p95.toFixed(1)} ms: o limite de um cliente não barrou o outro.`,
    );
  }
  leitura.push(`- Página inicial (estática, sem limite): ${pagina.ok} de ${pagina.total} 2xx, p95 de ${pagina.p95.toFixed(1)} ms.`);

  const md = [
    '# Teste de carga (PegaFraude Sentinel)',
    '',
    'Gerado por `pnpm carga <alvo>` (`scripts/carga.ts`, autocannon, MIT). O script recusa qualquer alvo que não seja',
    '`localhost`/`127.0.0.1`, `pegafraude.vercel.app`, um preview `pegafraude-*-laerciosimoes-projects.vercel.app` ou um host',
    'listado exatamente em `PEGAFRAUDE_CARGA_HOSTS`.',
    '',
    'Contas: toda rota de `/api/*` exige sessão do Clerk, menos `/api/registro` e `/api/demo`. Sem login, o tráfego para no proxy',
    '(`apps/web/proxy.ts`) com `401` antes de chegar ao Sentinel; a página inicial `/` continua pública. Para testar o',
    'Sentinel, entre no navegador e passe os cookies da sessão: `CARGA_COOKIE=\'__session=…; __client_uat=…\' pnpm carga <alvo>`',
    '(copie logo antes de rodar: o token `__session` do Clerk vale cerca de 1 minuto; o valor nunca é impresso nem gravado',
    'neste relatório).',
    '',
    `- Alvo: \`${base}\``,
    `- Início: ${inicio.toISOString()}`,
    `- Duração: ${DURACAO} s; ${CONEXOES} conexões em \`/api/verificar\` e ${Math.max(1, Math.floor(CONEXOES / 4))} em \`/\``,
    `- Sessão: ${COOKIE ? 'sim (`CARGA_COOKIE`)' : 'não (requisições anônimas)'}`,
    `- Cliente agressivo: \`x-forwarded-for: ${IP_ATACANTE}\`; visitante normal: \`${IP_VISITANTE}\` (faixas de documentação, RFC 5737; só contam como clientes distintos com \`PEGAFRAUDE_TRUST_PROXY=1\` no servidor)`,
    '',
    '| Fluxo | Respostas | 2xx | 401 | 429 | 5xx | Outros | Erros de rede | p50 (ms) | p95 (ms) |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
    ...linhas.map(
      (l) => `| ${l.nome} | ${l.total} | ${l.ok} | ${l.r401} | ${l.r429} | ${l.r5xx} | ${l.outros} | ${l.erros} | ${l.p50.toFixed(1)} | ${l.p95.toFixed(1)} |`,
    ),
    '',
    '## Leitura',
    '',
    ...leitura,
    '',
  ].join('\n');

  const out = resolve(dirname(fileURLToPath(import.meta.url)), '../docs/carga.md');
  writeFileSync(out, md);
  console.log(md);
  console.log(`carga: relatório em ${out}`);
  if (total5xx > 0 || totalErros > 0) process.exit(1);
}

main().catch((err) => {
  console.error('carga: falhou', err);
  process.exit(1);
});
