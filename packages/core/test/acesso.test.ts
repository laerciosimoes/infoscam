import { describe, expect, it } from 'vitest';
import {
  decisaoSemSessao,
  DESTINO_DEMO_PADRAO,
  destinoSeguro,
  isRotaDemoAberta,
  isRotaPublica,
  parsePapelDemo,
  podeAcessar,
  ROTAS_PUBLICAS,
} from '../src/acesso';

describe('isRotaPublica (strict login mode)', () => {
  it('opens the home, the auth pages, the signed registry and static assets', () => {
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

  it('protects operational pages and APIs when strict mode is requested', () => {
    for (const p of [
      '/verificar',
      '/investigacao',
      '/carteira',
      '/laboratorio',
      '/api/verificar',
      '/api/investigar',
      '/api/transacao/decodificar',
      '/api/sessao',
      '/api/sentinel/eventos',
      '/api/sentinel/simular',
      '/api/denunciar',
      '/api/laboratorio/executar',
      '',
    ]) {
      expect(isRotaPublica(p), p).toBe(false);
      expect(decisaoSemSessao(p, true), p).not.toBe('publica');
    }
  });

  it('opens all evaluation routes in open demo mode (Edital 9.2-A(d))', () => {
    for (const p of [
      '/',
      '/verificar',
      '/investigacao',
      '/carteira',
      '/oficial',
      '/comunicados',
      '/protocolo',
      '/assessor',
      '/sentinel',
      '/incidente',
      '/laboratorio',
      '/metricas',
      '/checklist',
      '/api/verificar',
      '/api/investigar',
      '/api/transacao/decodificar',
      '/api/sessao',
      '/api/sentinel/eventos',
      '/api/sentinel/simular',
      '/api/denunciar',
      '/api/laboratorio/executar',
    ]) {
      expect(isRotaDemoAberta(p), p).toBe(true);
      expect(decisaoSemSessao(p, false), p).toBe('publica');
    }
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
      '/entrar/../verificar',
    ]) {
      expect(isRotaPublica(p), p).toBe(false);
      expect(isRotaDemoAberta(p), p).toBe(false);
    }
    expect(ROTAS_PUBLICAS.length).toBeGreaterThan(0);
  });
});

describe('destinoSeguro', () => {
  const origem = 'https://infoscam.vercel.app';

  it('accepts same-origin relative paths and same-origin URLs', () => {
    expect(destinoSeguro('/verificar?c=IS-C-2026-001', origem)).toBe('/verificar?c=IS-C-2026-001');
    expect(destinoSeguro('https://infoscam.vercel.app/carteira#top', origem)).toBe('/carteira#top');
    expect(destinoSeguro(undefined, origem)).toBe(DESTINO_DEMO_PADRAO);
  });

  it('rejects open redirects, protocol tricks and API loops', () => {
    for (const v of [
      'https://evil.example/x',
      '//evil.example/x',
      '/\\evil.example',
      '\\\\evil.example',
      'https://infoscam.vercel.app.evil.example/x',
      'https://infoscam.vercel.app@evil.example/',
      'http://infoscam.vercel.app/x',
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
    expect(destinoSeguro('https://infoscam.vercel.app/x')).toBe('/investigacao');
    expect(destinoSeguro('/x')).toBe('/x');
  });

  it('dot segments cannot climb out of the origin', () => {
    expect(destinoSeguro('/../../evil', origem)).toBe('/evil');
    expect(destinoSeguro('/./api/demo', origem)).toBe('/investigacao');
  });
});

describe('decisaoSemSessao (proxy, strict vs open)', () => {
  it('in strict mode, unknown or protected APIs get 401 JSON and pages redirect', () => {
    for (const p of ['/api/verificar', '/API/verificar', '/api', '/Api/investigar', '/api/registro/x'])
      expect(decisaoSemSessao(p, true), p).toBe('api401');
    for (const p of ['/verificar', '/investigacao', '/entrar-falso', '/apix'])
      expect(decisaoSemSessao(p, true), p).toBe('redirect');
  });

  it('in open demo mode, non-demo APIs still return 401 JSON', () => {
    expect(decisaoSemSessao('/api/desconhecida', false)).toBe('api401');
    expect(decisaoSemSessao('/API/verificar', false)).toBe('api401');
  });
});

describe('Demo RBAC matrix (podeAcessar & parsePapelDemo)', () => {
  it('defaults unknown roles to investidor', () => {
    expect(parsePapelDemo(undefined)).toBe('investidor');
    expect(parsePapelDemo('admin')).toBe('investidor');
    expect(parsePapelDemo('ANALISTA')).toBe('analista');
    expect(parsePapelDemo('assessor')).toBe('assessor');
  });

  it('enforces separation of duties across investidor, assessor and analista', () => {
    expect(podeAcessar('investidor', 'verificar')).toBe(true);
    expect(podeAcessar('investidor', 'denunciar')).toBe(true);
    expect(podeAcessar('investidor', 'assessor')).toBe(false);
    expect(podeAcessar('investidor', 'investigacao')).toBe(false);
    expect(podeAcessar('investidor', 'sentinel')).toBe(false);

    expect(podeAcessar('assessor', 'assessor')).toBe(true);
    expect(podeAcessar('assessor', 'investigacao')).toBe(false);

    expect(podeAcessar('analista', 'investigacao')).toBe(true);
    expect(podeAcessar('analista', 'sentinel')).toBe(true);
    expect(podeAcessar('analista', 'incidente')).toBe(true);
  });
});
