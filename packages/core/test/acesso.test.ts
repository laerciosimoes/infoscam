import { describe, expect, it } from 'vitest';
import { decisaoSemSessao, DESTINO_DEMO_PADRAO, destinoSeguro, isRotaPublica, ROTAS_PUBLICAS } from '../src/acesso';

describe('isRotaPublica', () => {
  it('opens the home, the Clerk pages, the signed registry and static assets', () => {
    for (const p of [
      '/',
      '/entrar',
      '/entrar/',
      '/entrar/factor-one',
      '/entrar/sso-callback',
      '/criar-conta',
      '/criar-conta/verify-email-address',
      '/api/registro',
      '/api/demo',
      '/_next/static/chunks/app.js',
      '/lina/alerta.png',
      '/favicon.ico',
    ])
      expect(isRotaPublica(p), p).toBe(true);
  });

  it('protects every other page and API', () => {
    for (const p of [
      '/verificar',
      '/investigacao',
      '/carteira',
      '/checklist',
      '/comunicados',
      '/incidente',
      '/metricas',
      '/oficial',
      '/protocolo',
      '/sentinel',
      '/assessor',
      '/api/verificar',
      '/api/investigar',
      '/api/transacao/decodificar',
      '/api/sessao',
      '/api/sentinel/eventos',
      '/api/sentinel/simular',
      '',
    ])
      expect(isRotaPublica(p), p).toBe(false);
  });

  it('rejects path tricks (prefix without segment boundary, case, double slash, encoding)', () => {
    for (const p of [
      '/entrar-falso',
      '/entrarx',
      '/criar-contas',
      '/api/registro/x',
      '/api/registro/',
      '/api/registros',
      '/api/demo/x',
      '/API/demo',
      '/API/registro',
      '/Entrar',
      '//entrar',
      '/%65ntrar',
      '/%65ntrar/factor-one',
      '/api/%72egistro',
      '/_nextx/verificar',
      '/lina-falsa',
      'entrar',
    ])
      expect(isRotaPublica(p), p).toBe(false);
  });

  it('the allowlist stays small and starts at the root', () => {
    expect(ROTAS_PUBLICAS.length).toBeLessThanOrEqual(10);
    for (const r of ROTAS_PUBLICAS) expect(r.path.startsWith('/'), r.path).toBe(true);
  });
});

describe('destinoSeguro (demo return URL)', () => {
  const origem = 'https://pegafraude.vercel.app';

  it('defaults to /investigacao', () => {
    expect(DESTINO_DEMO_PADRAO).toBe('/investigacao');
    for (const v of [undefined, null, '']) expect(destinoSeguro(v, origem)).toBe('/investigacao');
  });

  it('keeps same-origin paths, with query and hash', () => {
    expect(destinoSeguro('/verificar?c=PF-C-2026-001', origem)).toBe('/verificar?c=PF-C-2026-001');
    expect(destinoSeguro('/carteira#topo', origem)).toBe('/carteira#topo');
    expect(destinoSeguro('/', origem)).toBe('/');
  });

  it('reduces a same-origin absolute URL to its path', () => {
    expect(destinoSeguro('https://pegafraude.vercel.app/oficial?x=1', origem)).toBe('/oficial?x=1');
    expect(destinoSeguro('http://localhost:3000/sentinel', 'http://localhost:3000')).toBe('/sentinel');
  });

  it('drops open redirects and tricks', () => {
    for (const v of [
      'https://evil.example',
      'https://evil.example/investigacao',
      '//evil.example',
      '//evil.example/x',
      '/\\evil.example',
      '\\\\evil.example',
      'https://pegafraude.vercel.app.evil.example/x',
      'https://pegafraude.vercel.app@evil.example/',
      'http://pegafraude.vercel.app/x',
      'javascript:alert(1)',
      'data:text/html,x',
      'evil.example',
      '/ver ificar',
      '/x\n/evil',
      '\t//evil.example',
      '/api/demo',
      '/API/demo?redirect_url=/x',
      '/api/verificar',
      `/${'a'.repeat(600)}`,
    ])
      expect(destinoSeguro(v, origem), v).toBe('/investigacao');
  });

  it('without a known origin, only relative paths are accepted', () => {
    expect(destinoSeguro('https://pegafraude.vercel.app/x')).toBe('/investigacao');
    expect(destinoSeguro('/x')).toBe('/x');
  });

  it('dot segments cannot climb out of the origin', () => {
    expect(destinoSeguro('/../../evil', origem)).toBe('/evil');
    expect(destinoSeguro('/./api/demo', origem)).toBe('/investigacao');
  });
});

describe('decisaoSemSessao (proxy, no session)', () => {
  it('APIs get 401 JSON, case-insensitive, never a redirect', () => {
    for (const p of ['/api/verificar', '/API/verificar', '/api', '/Api/investigar', '/api/registro/x']) expect(decisaoSemSessao(p), p).toBe('api401');
  });
  it('pages redirect to sign-in', () => {
    for (const p of ['/verificar', '/investigacao', '/entrar-falso', '/apix']) expect(decisaoSemSessao(p), p).toBe('redirect');
  });
  it('public routes pass', () => {
    for (const p of ['/', '/api/demo', '/api/registro', '/entrar', '/criar-conta/verify']) expect(decisaoSemSessao(p), p).toBe('publica');
  });
});
