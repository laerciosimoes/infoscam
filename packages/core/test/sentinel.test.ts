import { describe, expect, it } from 'vitest';
import {
  chainEvent,
  editDistanceAtMost,
  applyLimits,
  FixedWindowCounter,
  GENESIS_HASH,
  type RateLimitStore,
  hashEvent,
  LIMIARES,
  LIMITES,
  maskPii,
  retryAfterSeconds,
  safeDetalhe,
  Sentinel,
  verifyChain,
  verifyChainState,
  CENARIOS,
  isCenario,
  clientIpFrom,
  validWebhookUrl,
  IP_DESCONHECIDO,
  sentinelObservation,
  analyzeInput,
  createFixtureProvider,
  parseSessionSecret,
  sessionCode,
  currentWindow,
  type Ocorrencia,
} from '../src/index';
import { loadSigned, NOW } from './helpers';
import { canonicalize } from '../src/canonical';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';

const T0 = new Date('2026-12-01T12:00:00Z');
const at = (ms: number) => new Date(T0.getTime() + ms);
const IP_A = 'a1b2c3d4e5f60718';
const IP_B = '0f1e2d3c4b5a6978';
const ROTA = '/api/verificar';

const novos = (xs: Ocorrencia[]) => xs.filter((x) => x.novoIncidente);
/** 5 failed codes from IP_A over two requests (per-request additions are clamped to 4). */
const fail5 = (s: Sentinel, now: Date, sim = false) => [...s.observeCodeChecks(IP_A, ROTA, 3, now, sim), ...s.observeCodeChecks(IP_A, ROTA, 2, now, sim)];

describe('rate limit (pure fixed window)', () => {
  it('under limit: 5 requests/min are all allowed', () => {
    const c = new FixedWindowCounter();
    for (let i = 0; i < 5; i++) expect(c.hit('ip', 20, 60_000, T0.getTime() + i * 1000).success).toBe(true);
  });

  it('over limit: the 21st /api/verificar in 1 min is refused with a reset for Retry-After', () => {
    const c = new FixedWindowCounter();
    const lim = LIMITES['/api/verificar']!.porIp;
    expect(lim).toBe(20);
    for (let i = 0; i < lim; i++) expect(c.hit('ip', lim, 60_000, T0.getTime() + i).success).toBe(true);
    const d = c.hit('ip', lim, 60_000, T0.getTime() + 30_000);
    expect(d.success).toBe(false);
    expect(retryAfterSeconds(d.reset, T0.getTime() + 30_000)).toBe(30);
    // Another client is unaffected; next window is open again.
    expect(c.hit('other', lim, 60_000, T0.getTime() + 30_000).success).toBe(true);
    expect(c.hit('ip', lim, 60_000, T0.getTime() + 60_000).success).toBe(true);
  });

  it('limits table matches the spec', () => {
    expect(LIMITES['/api/transacao/decodificar']!.porIp).toBe(20);
    expect(LIMITES['/api/sessao']!.porIp).toBe(10);
    expect(LIMITES['/api/sentinel/simular']!.porIp).toBe(5);
    expect(LIMITES['/api/demo']!.porIp).toBe(30);
    for (const l of Object.values(LIMITES)) expect(l.global).toBe(600);
  });

  it('keeps a bounded number of keys', () => {
    const c = new FixedWindowCounter(3);
    for (let i = 0; i < 10; i++) c.hit(`k${i}`, 1, 60_000, T0.getTime());
    expect((c as unknown as { map: Map<string, unknown> }).map.size).toBeLessThanOrEqual(3);
  });
});

describe('limiter (store interface)', () => {
  const memory = (): RateLimitStore => {
    const c = new FixedWindowCounter();
    return { kind: 'memoria', hit: async (k, l, w) => c.hit(k, l, w, T0.getTime()) };
  };
  const check = { rota: ROTA, ipHash: IP_A, porIp: 20, global: 600, windowMs: 60_000 };

  it('21st request from one IP → refused with Retry-After; others still served', async () => {
    const store = memory();
    for (let i = 0; i < 20; i++) expect((await applyLimits(store, check, () => T0.getTime())).allowed).toBe(true);
    const r = await applyLimits(store, check, () => T0.getTime());
    expect(r).toMatchObject({ allowed: false, escopo: 'ip' });
    expect(r.retryAfter).toBe(60);
    expect((await applyLimits(store, { ...check, ipHash: IP_B }, () => T0.getTime())).allowed).toBe(true);
  });

  it('global per-route limit applies across IPs', async () => {
    const store = memory();
    const g = { ...check, global: 3 };
    for (let i = 0; i < 3; i++) expect((await applyLimits(store, { ...g, ipHash: `ip${i}` })).allowed).toBe(true);
    expect(await applyLimits(store, { ...g, ipHash: 'ip9' })).toMatchObject({ allowed: false, escopo: 'global' });
  });

  it('store down → request allowed (fail-open) and flagged, without the error text', async () => {
    const broken: RateLimitStore = {
      kind: 'upstash',
      hit: async () => {
        throw new Error('connect ECONNREFUSED https://secret-host.upstash.io token=abc');
      },
    };
    const r = await applyLimits(broken, check);
    expect(r.allowed).toBe(true);
    expect(r.storeFailed).toBe('erro no armazenamento');
    const s = new Sentinel();
    const o = s.limiterDown(IP_A, ROTA, r.storeFailed!, T0);
    expect(o.evento!.tipo).toBe('limiter_indisponivel');
    expect(JSON.stringify(s.snapshot())).not.toContain('secret-host');
  });
});

describe('masking', () => {
  it('masks CPF, CNPJ and e-mail', () => {
    const m = maskPii('cpf 123.456.789-09, cnpj 12.345.678/0001-90, raw 12345678000190 e 12345678909, mail ana.souza@exemplo.com.br');
    expect(m).not.toMatch(/123\.456\.789/);
    expect(m).not.toMatch(/12\.345\.678/);
    expect(m).not.toContain('12345678000190');
    expect(m).not.toContain('12345678909');
    expect(m).not.toContain('ana.souza');
    expect(m).toContain('***.***.***-09');
    expect(m).toContain('12.***.***/****-90');
    expect(m).toContain('a***@exemplo.com.br');
  });

  it('bounds and flattens details', () => {
    const d = safeDetalhe(`linha\n${'x'.repeat(500)}`);
    expect(d).not.toContain('\n');
    expect(d.length).toBeLessThanOrEqual(160);
  });

  it('events store masked details', () => {
    const s = new Sentinel();
    const o = s.emit({ tipo: 'limiter_indisponivel', rota: ROTA, ipHash: IP_A, detalhe: 'erro para 123.456.789-09' }, T0);
    expect(o.evento!.detalhe).toContain('***.***.***-09');
    expect(o.evento!.detalhe).not.toContain('123.456');
  });
});

describe('hash chain', () => {
  it('each hash = SHA-256(prevHash + canonical event)', () => {
    const s = new Sentinel();
    s.limitExceeded(IP_A, ROTA, 'ip', 20, T0);
    s.limitExceeded(IP_B, ROTA, 'ip', 20, at(1));
    s.limiterDown(IP_A, ROTA, 'timeout', at(2));
    const snap = s.snapshot();
    expect(snap.eventos).toHaveLength(3);
    expect(snap.eventos[0]!.prevHash).toBe(GENESIS_HASH);
    for (let i = 0; i < snap.eventos.length; i++) {
      const e = snap.eventos[i]!;
      const { prevHash, hash, ...body } = e;
      expect(hash).toBe(bytesToHex(sha256(utf8ToBytes(prevHash + canonicalize(body)))));
      if (i > 0) expect(prevHash).toBe(snap.eventos[i - 1]!.hash);
    }
    expect(snap.cadeiaValida).toBe(true);
    expect(verifyChain(snap.eventos)).toBe(true);
  });

  it('a tampered entry breaks the chain', () => {
    const s = new Sentinel();
    for (let i = 0; i < 4; i++) s.limitExceeded(`ip${i}`, ROTA, 'ip', 20, at(i));
    const evs = s.snapshot().eventos;
    expect(verifyChain(evs.map((e, i) => (i === 1 ? { ...e, detalhe: 'nada aconteceu' } : e)))).toBe(false);
    expect(verifyChain(evs.map((e, i) => (i === 2 ? { ...e, ipHash: 'ffffffffffffffff' } : e)))).toBe(false);
    expect(verifyChain(evs.filter((_, i) => i !== 1))).toBe(false); // deleted entry
    // Re-hashing the edited entry still breaks the next link.
    const forged = evs.map((e) => ({ ...e }));
    forged[1] = chainEvent(forged[1]!.prevHash, { ...forged[1]!, detalhe: 'forjado' });
    expect(verifyChain(forged)).toBe(false);
  });

  it('ring buffer keeps the last 500 and the trimmed slice still verifies', () => {
    const s = new Sentinel();
    for (let i = 0; i < 520; i++) s.limitExceeded(`ip${i}`, ROTA, 'ip', 20, at(i));
    const snap = s.snapshot();
    expect(snap.eventos).toHaveLength(LIMIARES.maxEventos);
    expect(snap.total).toBe(520);
    expect(snap.eventos[0]!.prevHash).not.toBe(GENESIS_HASH);
    expect(snap.cadeiaValida).toBe(true);
  });

  it('hashEvent ignores prevHash/hash fields in the body', () => {
    const e = chainEvent(GENESIS_HASH, { ts: T0.toISOString(), tipo: 'limite_excedido', rota: ROTA, ipHash: IP_A, detalhe: 'x' });
    expect(hashEvent(e.prevHash, e)).toBe(e.hash);
  });
});

describe('detector', () => {
  it('code brute force: 6 failed codes in 5 min → one alta incident, alert once', () => {
    const s = new Sentinel();
    const all: Ocorrencia[] = [];
    for (let i = 0; i < 6; i++) all.push(...s.observeCodeChecks(IP_A, ROTA, 1, at(i * 30_000)));
    const evs = s.snapshot().eventos.filter((e) => e.tipo === 'forca_bruta_codigo');
    expect(evs.length).toBeGreaterThanOrEqual(1);
    expect(novos(all)).toHaveLength(1);
    const inc = s.snapshot().incidentes[0]!;
    expect(inc.regra).toBe('forca_bruta_codigo');
    expect(inc.severidade).toBe('alta');
    expect(inc.runbook).toBe('/incidente');
    expect(inc.id).toMatch(/^INC-\d{8}-[0-9a-z]{6}$/);
  });

  it('4 failed codes is not brute force; failures older than 5 min do not count', () => {
    const s = new Sentinel();
    expect(s.observeCodeChecks(IP_A, ROTA, 4, T0)).toHaveLength(0);
    expect(s.observeCodeChecks(IP_A, ROTA, 1, at(5 * 60_000 + 1))).toHaveLength(0);
  });

  it('rajada: ≥ 10 NAO_RECONHECIDO from one IP in 1 min', () => {
    const s = new Sentinel();
    const out: Ocorrencia[] = [];
    for (let i = 0; i < 9; i++) out.push(...s.observeVerification(IP_A, ROTA, { naoReconhecido: true, sample: `mensagem ${i * 1111}` }, at(i * 1000)));
    expect(out.filter((o) => o.evento?.tipo === 'rajada_nao_reconhecido')).toHaveLength(0);
    out.push(...s.observeVerification(IP_A, ROTA, { naoReconhecido: true, sample: 'outra' }, at(9500)));
    expect(out.filter((o) => o.evento?.tipo === 'rajada_nao_reconhecido')).toHaveLength(1);
  });

  it('probing: 16 near-identical inputs (edit distance ≤ 3) in 2 min → sondagem_limiar', () => {
    const s = new Sentinel();
    const out: Ocorrencia[] = [];
    for (let i = 0; i < 16; i++) {
      const sample = `Pague a taxa no Pix e acesse https://aurora-resgate${i % 10}${i % 3}.com`;
      out.push(...s.observeVerification(IP_A, ROTA, { naoReconhecido: false, sample }, at(i * 5000)));
    }
    const ev = out.find((o) => o.evento?.tipo === 'sondagem_limiar')?.evento;
    expect(ev).toBeTruthy();
    // The raw input never enters the log.
    expect(JSON.stringify(s.snapshot())).not.toContain('aurora-resgate');
  });

  it('different inputs are not probing', () => {
    const s = new Sentinel();
    const out: Ocorrencia[] = [];
    for (let i = 0; i < 20; i++) out.push(...s.observeVerification(IP_A, ROTA, { naoReconhecido: false, sample: `texto ${'abcdefghij'.repeat(i % 5)} ${i}` }, at(i * 1000)));
    expect(out.filter((o) => o.evento?.tipo === 'sondagem_limiar')).toHaveLength(0);
  });

  it('edit distance with cutoff', () => {
    expect(editDistanceAtMost('kitten', 'sitting', 3)).toBe(3);
    expect(editDistanceAtMost('abc', 'abcdefgh', 3)).toBe(4);
    expect(editDistanceAtMost('igual', 'igual', 3)).toBe(0);
  });

  it('untrusted registry → registro_nao_confiavel + alta incident, one per open window', () => {
    const s = new Sentinel();
    const a = s.registryUntrusted(IP_A, ROTA, 'bad_signature', T0);
    expect(a.evento!.tipo).toBe('registro_nao_confiavel');
    expect(a.incidente!.severidade).toBe('alta');
    expect(a.novoIncidente).toBe(true);
    // Another IP hitting the same broken registry joins the same incident.
    const b = s.registryUntrusted(IP_B, '/api/sessao', 'bad_signature', at(2 * 60_000));
    expect(b.novoIncidente).toBe(false);
    expect(b.incidente!.id).toBe(a.incidente!.id);
  });

  it('duplicate incident within 15 min: same id, count++, no new alert; after 15 min quiet a new one', () => {
    const s = new Sentinel();
    const first = fail5(s, T0);
    expect(novos(first)).toHaveLength(1);
    const id = novos(first)[0]!.incidente!.id;
    const again = fail5(s, at(10 * 60_000));
    expect(novos(again)).toHaveLength(0);
    const snap = s.snapshot();
    expect(snap.incidentes).toHaveLength(1);
    expect(snap.incidentes[0]!.id).toBe(id);
    expect(snap.incidentes[0]!.contagem).toBeGreaterThan(1);
    const later = fail5(s, at(10 * 60_000 + 16 * 60_000));
    expect(novos(later)).toHaveLength(1);
    expect(novos(later)[0]!.incidente!.id).not.toBe(id);
  });

  it('≥ 3 medium events from the same ipHash in 5 min open a media incident', () => {
    const s = new Sentinel();
    expect(s.limitExceeded(IP_A, '/api/verificar', 'ip', 20, T0).incidente).toBeNull();
    expect(s.limitExceeded(IP_A, '/api/sessao', 'ip', 10, at(1000)).incidente).toBeNull();
    const third = s.limitExceeded(IP_A, '/api/transacao/decodificar', 'ip', 20, at(2000));
    expect(third.novoIncidente).toBe(true);
    expect(third.incidente!.severidade).toBe('media');
    expect(third.incidente!.regra).toBe('acumulo_medio');
    // Other IP is separate.
    expect(s.limitExceeded(IP_B, '/api/verificar', 'ip', 20, at(3000)).incidente).toBeNull();
  });

  it('the same event within a minute is suppressed (log stays readable under flood)', () => {
    const s = new Sentinel();
    for (let i = 0; i < 100; i++) s.limitExceeded(IP_A, ROTA, 'ip', 20, at(i * 100));
    expect(s.snapshot().eventos).toHaveLength(1);
    s.limitExceeded(IP_A, ROTA, 'ip', 20, at(61_000));
    expect(s.snapshot().eventos).toHaveLength(2);
  });

  it('limiter store down → limiter_indisponivel, low severity, no incident', () => {
    const s = new Sentinel();
    const o = s.limiterDown(IP_A, ROTA, 'timeout', T0);
    expect(o.evento!.tipo).toBe('limiter_indisponivel');
    expect(o.incidente).toBeNull();
  });

  it('simulated events are isolated from the real chain buffer', () => {
    const s = new Sentinel();
    const real = novos(fail5(s, T0))[0]!;
    expect(real.evento!.simulado).toBeUndefined();
    const sim = novos(fail5(s, at(1000), true))[0]!;
    expect(sim.incidente!.id).not.toBe(real.incidente!.id);
    expect(sim.incidente!.simulado).toBe(true);
    expect(sim.evento!.simulado).toBe(true);
    // Hundreds of simulated events never evict real events from the 500-event ring buffer.
    for (let i = 0; i < 600; i++) {
      s.limitExceeded(`sim-${i}`, '/api/verificar', 'ip', 20, at(2000 + i), true);
    }
    const snap = s.snapshot();
    expect(snap.cadeiaValida).toBe(true);
    expect(snap.eventos.some((e) => e.hash === real.evento!.hash)).toBe(true);
    expect(snap.eventos.every((e) => !e.simulado)).toBe(true);
    expect((snap.eventosSimulados ?? []).length).toBeLessThanOrEqual(LIMIARES.maxEventosSimulados);
  });

  it('accessDenied and reportFraud log RBAC and fraud report events cleanly', () => {
    const s = new Sentinel();
    const denied = s.accessDenied(IP_A, '/api/sessao', 'investidor', 'assessor', T0);
    expect(denied.evento?.tipo).toBe('acesso_nao_autorizado');
    expect(denied.incidente?.severidade).toBe('alta');
    const rep = s.reportFraud(IP_B, '/api/denunciar', 'DEN-20261202-abc123', 'link suspeito', at(5000));
    expect(rep.evento?.tipo).toBe('denuncia_investidor');
    expect(rep.incidente?.id).toBe('DEN-20261202-abc123');
    expect(s.snapshot().cadeiaValida).toBe(true);
  });
});

describe('load-test target guard', () => {
  it('accepts localhost and our own deployments', async () => {
    const { checkLoadTarget } = await import('../src/index');
    for (const u of [
      'http://localhost:3000',
      'http://127.0.0.1:3000/',
      'https://infoscam.vercel.app',
      'https://infoscam-git-feat-x-laerciosimoes-projects.vercel.app',
      'https://infoscam-abc123-laerciosimoes-projects.vercel.app',
    ]) {
      expect(checkLoadTarget(u).ok, u).toBe(true);
    }
  });

  it('accepts exact extra hosts from INFOSCAM_CARGA_HOSTS only', async () => {
    const { checkLoadTarget, parseExtraHosts } = await import('../src/index');
    const extra = parseExtraHosts(' lab.nosso.example , outro.example ');
    expect(checkLoadTarget('https://lab.nosso.example', extra).ok).toBe(true);
    expect(checkLoadTarget('https://x.lab.nosso.example', extra).ok).toBe(false);
    expect(checkLoadTarget('https://lab.nosso.example').ok).toBe(false);
  });

  it('refuses anything else with an explanation (incl. other accounts on vercel.app)', async () => {
    const { checkLoadTarget } = await import('../src/index');
    for (const u of [
      'https://example.com',
      'https://outro-projeto.vercel.app',
      'https://infoscam-qualquer.vercel.app',
      'https://infoscam-x-outra-conta.vercel.app',
      'https://infoscam--laerciosimoes-projects.vercel.app',
      'https://outro-laerciosimoes-projects.vercel.app',
      'https://infoscam.vercel.app.evil.com',
      'http://infoscam.vercel.app',
      'https://user:pw@infoscam.vercel.app',
      'https://localhost.evil.com',
      'ftp://localhost',
      'não é url',
    ]) {
      const r = checkLoadTarget(u);
      expect(r.ok, u).toBe(false);
      if (!r.ok) expect(r.motivo.length).toBeGreaterThan(10);
    }
  });
});

describe('review fixes', () => {
  const memory = (): RateLimitStore => {
    const c = new FixedWindowCounter();
    return { kind: 'memoria', hit: async (k, l, w) => c.hit(k, l, w, T0.getTime()), undo: async (k, w) => c.undo(k, w, T0.getTime()) };
  };

  it('IP_A refused per IP 5 times with global 2 → IP_B still allowed', async () => {
    const store = memory();
    const c = { rota: ROTA, ipHash: IP_A, porIp: 1, global: 2, windowMs: 60_000 };
    expect((await applyLimits(store, c, () => T0.getTime())).allowed).toBe(true);
    for (let i = 0; i < 5; i++) expect(await applyLimits(store, c, () => T0.getTime())).toMatchObject({ allowed: false, escopo: 'ip' });
    expect((await applyLimits(store, { ...c, ipHash: IP_B }, () => T0.getTime())).allowed).toBe(true);
  });

  it('a global refusal gives the IP slot back', async () => {
    const store = memory();
    const c = { rota: ROTA, ipHash: IP_A, porIp: 2, global: 1, windowMs: 60_000 };
    expect((await applyLimits(store, { ...c, ipHash: IP_B }, () => T0.getTime())).allowed).toBe(true); // uses the global slot
    for (let i = 0; i < 4; i++) expect(await applyLimits(store, c, () => T0.getTime())).toMatchObject({ allowed: false, escopo: 'global' });
  });

  it('store error → fallback counters still enforce the limit', async () => {
    const broken: RateLimitStore = { kind: 'upstash', hit: async () => { throw new Error('down'); } };
    const fb = memory();
    const c = { rota: ROTA, ipHash: IP_A, porIp: 2, global: 600, windowMs: 60_000 };
    expect(await applyLimits(broken, c, () => T0.getTime(), fb)).toMatchObject({ allowed: true, storeFailed: 'erro no armazenamento' });
    expect((await applyLimits(broken, c, () => T0.getTime(), fb)).allowed).toBe(true);
    expect(await applyLimits(broken, c, () => T0.getTime(), fb)).toMatchObject({ allowed: false, escopo: 'ip', storeFailed: 'erro no armazenamento' });
  });

  it('global refusal is logged as limite_excedido (media)', () => {
    const s = new Sentinel();
    const o = s.limitExceeded(IP_A, ROTA, 'global', 600, T0);
    expect(o.evento!.tipo).toBe('limite_excedido');
    expect(o.evento!.detalhe).toContain('global');
  });

  it('≥ 3 store failures in 5 min → one media incident', () => {
    const s = new Sentinel();
    expect(s.limiterDown(IP_A, ROTA, 'x', T0).incidente).toBeNull();
    expect(s.limiterDown(IP_B, '/api/sessao', 'x', at(60_000)).incidente).toBeNull();
    const third = s.limiterDown(IP_A, ROTA, 'x', at(120_000));
    expect(third.novoIncidente).toBe(true);
    expect(third.incidente).toMatchObject({ regra: 'limiter_indisponivel', severidade: 'media' });
    expect(s.limiterDown(IP_A, ROTA, 'x', at(130_000)).novoIncidente).toBe(false);
  });

  it('chain state catches deletion of the newest and the oldest entry', () => {
    const s = new Sentinel();
    for (let i = 0; i < 4; i++) s.limitExceeded(`ip${i}`, ROTA, 'ip', 20, at(i));
    const snap = s.snapshot();
    const st = { lastHash: snap.ultimoHash, total: snap.total, maxLen: LIMIARES.maxEventos };
    expect(verifyChainState(snap.eventos, st)).toBe(true);
    expect(verifyChain(snap.eventos.slice(0, -1))).toBe(true); // links alone miss it
    expect(verifyChainState(snap.eventos.slice(0, -1), st)).toBe(false); // newest deleted
    expect(verifyChain(snap.eventos.slice(1))).toBe(true);
    expect(verifyChainState(snap.eventos.slice(1), st)).toBe(false); // oldest deleted
    expect(verifyChainState(snap.eventos.slice(1), { ...st, total: st.total - 1 })).toBe(false); // even with a matching count
    expect(verifyChainState([], { lastHash: GENESIS_HASH, total: 0, maxLen: 500 })).toBe(true);
  });

  it('probing ignores exact retries within 10 s and counts only distinct near-duplicates', () => {
    const s = new Sentinel();
    const out: Ocorrencia[] = [];
    for (let i = 0; i < 40; i++) out.push(...s.observeVerification(IP_A, ROTA, { naoReconhecido: false, sample: 'mesma mensagem' }, at(i * 200)));
    expect(out.filter((o) => o.evento?.tipo === 'sondagem_limiar')).toHaveLength(0);
    const s2 = new Sentinel();
    const out2: Ocorrencia[] = [];
    for (let i = 0; i < 16; i++) out2.push(...s2.observeVerification(IP_A, ROTA, { naoReconhecido: false, sample: 'mesma mensagem' }, at(i * 11_000)));
    expect(out2.filter((o) => o.evento?.tipo === 'sondagem_limiar')).toHaveLength(0);
  });

  it('code failures per request are clamped', () => {
    const s = new Sentinel();
    expect(s.observeCodeChecks(IP_A, ROTA, 1000, T0)).toHaveLength(0); // clamped to 4 < 5
    expect(novos(s.observeCodeChecks(IP_A, ROTA, 1, at(1)))).toHaveLength(1);
  });

  it('suppressed repeats do not inflate contagem', () => {
    const s = new Sentinel();
    s.observeCodeChecks(IP_A, ROTA, 4, T0);
    s.observeCodeChecks(IP_A, ROTA, 4, at(1000)); // fires, then repeats suppressed
    s.observeCodeChecks(IP_A, ROTA, 4, at(2000));
    expect(s.snapshot().incidentes[0]!.contagem).toBe(1);
    expect(s.snapshot().eventos.filter((e) => e.tipo === 'forca_bruta_codigo')).toHaveLength(1);
  });

  it('incident ids are random-suffixed', () => {
    const a = new Sentinel().registryUntrusted(IP_A, ROTA, 'x', T0).incidente!.id;
    const b = new Sentinel().registryUntrusted(IP_A, ROTA, 'x', T0).incidente!.id;
    expect(a).toMatch(/^INC-20261201-[0-9a-z]{6}$/);
    expect(a).not.toBe(b);
  });
});

describe('simulation scenarios', () => {
  it('forca_bruta → new alta incident, simulated', () => {
    const o = CENARIOS.forca_bruta(new Sentinel(), T0);
    const n = novos(o);
    expect(n).toHaveLength(1);
    expect(n[0]!.incidente).toMatchObject({ severidade: 'alta', regra: 'forca_bruta_codigo', simulado: true });
    expect(n[0]!.incidente!.id).toMatch(/-SIM$/);
  });

  it('rajada → new incident', () => {
    const o = CENARIOS.rajada(new Sentinel(), T0);
    expect(o.some((x) => x.evento?.tipo === 'rajada_nao_reconhecido')).toBe(true);
    expect(novos(o)).toHaveLength(1);
  });

  it('sondagem → sondagem_limiar event', () => {
    const o = CENARIOS.sondagem(new Sentinel(), T0);
    expect(o.some((x) => x.evento?.tipo === 'sondagem_limiar' && x.evento.simulado)).toBe(true);
  });

  it('isCenario', () => {
    expect(isCenario('rajada')).toBe(true);
    expect(isCenario('toString')).toBe(false);
  });
});

describe('net helpers', () => {
  const h = (o: Record<string, string>) => (n: string) => o[n] ?? null;
  it('trusts x-forwarded-for (first hop, trimmed) only behind a trusted proxy', () => {
    const xff = h({ 'x-forwarded-for': ' 203.0.113.9 , 10.0.0.1' });
    expect(clientIpFrom(xff, { vercel: false, trustProxy: true })).toBe('203.0.113.9');
    expect(clientIpFrom(xff, { vercel: false, trustProxy: false })).toBe(IP_DESCONHECIDO);
    expect(clientIpFrom(xff, { vercel: true, trustProxy: false })).toBe(IP_DESCONHECIDO);
  });
  it('on Vercel uses the platform headers', () => {
    const v = h({ 'x-vercel-forwarded-for': '198.51.100.1', 'x-forwarded-for': '1.2.3.4', 'x-real-ip': '198.51.100.2' });
    expect(clientIpFrom(v, { vercel: true, trustProxy: false })).toBe('198.51.100.1');
    expect(clientIpFrom(h({ 'x-real-ip': ' 198.51.100.2 ' }), { vercel: true, trustProxy: false })).toBe('198.51.100.2');
  });
  it('falls back to "desconhecido"', () => {
    expect(clientIpFrom(h({}), { vercel: true, trustProxy: true })).toBe(IP_DESCONHECIDO);
    expect(clientIpFrom(h({ 'x-forwarded-for': ' , ' }), { vercel: false, trustProxy: true })).toBe(IP_DESCONHECIDO);
  });
  it('webhook URL must be https without credentials', () => {
    expect(validWebhookUrl('https://discord.com/api/webhooks/1/abc')).toBe('https://discord.com/api/webhooks/1/abc');
    expect(validWebhookUrl('http://discord.com/api/webhooks/1/abc')).toBeNull();
    expect(validWebhookUrl('https://u:p@hooks.slack.com/x')).toBeNull();
    expect(validWebhookUrl('não')).toBeNull();
    expect(validWebhookUrl('  ')).toBeNull();
    expect(validWebhookUrl(undefined)).toBeNull();
  });
});

describe('sentinelObservation (from analyzeInput)', () => {
  const SECRET = parseSessionSecret('00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff')!;
  const world = createFixtureProvider({ now: () => NOW });
  const run = (t: string) => analyzeInput(t, loadSigned(), NOW, world, { sessionSecret: SECRET });
  const wrong = (n: number) => Array.from({ length: n }, (_, i) => `IS-${String(100001 + i * 7919).padStart(6, '0')}`).join(' ');

  it('2 wrong codes → 2 failures', async () => {
    const o = sentinelObservation(await run(wrong(2)));
    expect(o).toMatchObject({ tipo: 'verificacao', codeFailures: 2 });
  });

  it('8 codes in one paste → at most 4 (below the brute-force threshold)', async () => {
    const o = sentinelObservation(await run(wrong(8)));
    expect(o.tipo).toBe('verificacao');
    if (o.tipo === 'verificacao') expect(o.codeFailures).toBeLessThanOrEqual(4);
  });

  it('valid live code → 0 failures', async () => {
    const code = sessionCode(SECRET, 'marina-duarte', currentWindow(NOW));
    const r = await run(code);
    expect(r.itens[0]!.veredito).toBe('OFICIAL');
    expect(sentinelObservation(r)).toMatchObject({ tipo: 'verificacao', codeFailures: 0, naoReconhecido: false });
  });

  it('NAO_RECONHECIDO link → naoReconhecido', async () => {
    expect(sentinelObservation(await run('https://aurora-investimentos-resgate.example'))).toMatchObject({ naoReconhecido: true });
  });

  it('tampered registry → registro_nao_confiavel', async () => {
    const signed = loadSigned();
    signed.payload.company.name = 'Outra';
    const r = await analyzeInput('https://x.example', signed, NOW, world);
    expect(sentinelObservation(r)).toEqual({ tipo: 'registro_nao_confiavel', motivo: 'assinatura inválida' });
  });
});

describe('CircuitBreaker (Web2 <-> Web3)', () => {
  it('blocks burst requests with 429, revokes IS-482913, creates 30-min steps, and resets cleanly', async () => {
    const { CircuitBreaker, CODIGO_CONTINGENCIA_PADRAO } = await import('../src/index');
    const cb = new CircuitBreaker();
    expect(cb.snapshot().ativo).toBe(false);

    const snap = cb.triggerDdosBurst(IP_A, T0, 60, 20);
    expect(snap.ativo).toBe(true);
    expect(snap.ultimaRajada).toMatchObject({ totalRequisicoes: 60, aceitas200: 20, bloqueadas429: 40 });
    expect(snap.canalRevogado).toMatchObject({ kind: 'session_code', value: CODIGO_CONTINGENCIA_PADRAO });
    expect(snap.etapas30Min).toHaveLength(3);

    const clean = cb.reset();
    expect(clean.ativo).toBe(false);
    expect(clean.canalRevogado).toBeNull();
    expect(clean.etapas30Min).toEqual([]);
  });
});
