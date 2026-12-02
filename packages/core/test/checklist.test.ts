import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEMO, REPO, SECOES } from '../../../apps/web/app/checklist/checklist';

const root = resolve(__dirname, '../../..');
const itens = SECOES.flatMap((s) => s.itens);

/** GitHub-style anchor of a markdown heading. */
const slug = (h: string) =>
  h
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s/g, '-');

/** true when `href` points to something that exists: an app page, the demo, the repo, or a file in it (with a real heading anchor). */
function resolvable(href: string): boolean {
  if (href === DEMO || href === REPO) return true;
  if (href.startsWith('/')) {
    const dir = resolve(root, 'apps/web/app', `.${href.split(/[?#]/)[0]}`);
    if (existsSync(resolve(dir, 'page.tsx'))) return true;
    // Optional catch-all route (e.g. /criar-conta → criar-conta/[[...criar-conta]]/page.tsx, the Clerk pages).
    return existsSync(dir) && readdirSync(dir).some((d) => /^\[\[\.\.\.[\w-]+\]\]$/.test(d) && existsSync(resolve(dir, d, 'page.tsx')));
  }
  const prefix = `${REPO}/blob/main/`;
  if (!href.startsWith(prefix)) return false;
  const [path, anchor] = href.slice(prefix.length).split('#');
  const file = resolve(root, path!);
  if (!existsSync(file)) return false;
  if (!anchor) return true;
  const headings = readFileSync(file, 'utf8')
    .split('\n')
    .filter((l) => /^#{1,6} /.test(l))
    .map((l) => slug(l.replace(/^#+ /, '')));
  return headings.includes(decodeURIComponent(anchor));
}

describe('/checklist', () => {
  it('every feito item has a working link', () => {
    for (const i of itens.filter((x) => x.status === 'feito')) {
      expect(i.href, i.id).toBeTruthy();
      expect(resolvable(i.href!), `${i.id}: ${i.href}`).toBe(true);
    }
  });

  it('every parcial or pendente item says what is missing', () => {
    for (const i of itens.filter((x) => x.status !== 'feito')) expect(i.falta?.trim(), i.id).toBeTruthy();
  });

  it('every link resolves, whatever the status', () => {
    for (const i of itens) if (i.href) expect(resolvable(i.href), `${i.id}: ${i.href}`).toBe(true);
  });

  it('covers the 5 phases, RF1 to RF8, the non-functional bullets and the submission checklist', () => {
    const ids = new Set(itens.map((i) => i.id));
    for (const id of ['fase-1', 'fase-2', 'fase-3', 'fase-4', 'fase-5']) expect(ids.has(id), id).toBe(true);
    for (let n = 1; n <= 8; n++) expect(ids.has(`RF${n}`), `RF${n}`).toBe(true);
    for (const id of ['nfr-desempenho', 'nfr-disponibilidade', 'nfr-integridade', 'nfr-entrada', 'nfr-acesso', 'nfr-privacidade', 'nfr-auditoria'])
      expect(ids.has(id), id).toBe(true);
    for (const id of ['entrega-repo', 'entrega-demo', 'entrega-video', 'entrega-licencas', 'entrega-ia']) expect(ids.has(id), id).toBe(true);
    expect(ids.size).toBe(itens.length);
  });

  it('Laboratório is done with the substitute lab documented; RF6 stays pending', () => {
    const lab = itens.find((i) => i.id === 'fase-3')!;
    expect(lab.status).toBe('feito');
    expect(lab.href).toMatch(/docs\/laboratorio\.md$/);
    expect(itens.find((i) => i.id === 'RF6')!.status).toBe('pendente');
  });
});
