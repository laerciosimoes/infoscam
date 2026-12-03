import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderLabMarkdown, runSecurityLabSuite, runSingleLabScenario } from '../src/runner';

const root = resolve(__dirname, '../../..');

describe('InfoScam Security Lab (before/after regression)', () => {
  it('reproduces all 6 vulnerabilities on vulnerable bridge and blocks all 6 on hardened bridge', () => {
    const report = runSecurityLabSuite();
    expect(report.totalFalhas).toBe(6);
    expect(report.exploradasAntes).toBe(6);
    expect(report.corrigidasDepois).toBe(6);
    expect(report.regressaoAprovada).toBe(true);
    for (const c of report.cenarios) {
      expect(c.antesVulneravel.explorado, `${c.spec.id} vulnerable`).toBe(true);
      expect(c.depoisCorrigido.bloqueado, `${c.spec.id} blocked`).toBe(true);
      expect(c.depoisCorrigido.usoLegitimoPreservado, `${c.spec.id} legit flow`).toBe(true);
    }
  });

  it('apps/web/app/laboratorio/lab-evidencias.json and docs/relatorio-laboratorio.md match pnpm gen-lab', () => {
    const report = runSecurityLabSuite();
    const expectedJson = `${JSON.stringify(report, null, 2)}\n`;
    const expectedMd = renderLabMarkdown(report);
    const jsonDisk = readFileSync(resolve(root, 'apps/web/app/laboratorio/lab-evidencias.json'), 'utf8').replace(/\r\n/g, '\n');
    const mdDisk = readFileSync(resolve(root, 'docs/relatorio-laboratorio.md'), 'utf8').replace(/\r\n/g, '\n');
    expect(jsonDisk, 'run pnpm gen-lab').toBe(expectedJson);
    expect(mdDisk, 'run pnpm gen-lab').toBe(expectedMd);
  });

  it('orders findings by CVSS descending and executes single scenarios in both modes', () => {
    const report = runSecurityLabSuite();
    expect(report.cenarios[0]?.spec.cvss).toBe(9.8);
    expect(report.cenarios.at(-1)?.spec.cvss).toBe(7.5);
    for (const id of ['LAB-01', 'LAB-02', 'LAB-03', 'LAB-04', 'LAB-05', 'LAB-06'] as const) {
      const vuln = runSingleLabScenario(id, 'vulnerable');
      const hard = runSingleLabScenario(id, 'hardened');
      expect(vuln.explorado, `${id} vuln`).toBe(true);
      expect(hard.bloqueado, `${id} hard`).toBe(true);
      expect(hard.usoLegitimoPreservado, `${id} legit`).toBe(true);
      expect(hard.integridadeCadeia, `${id} chain`).toBe(true);
    }
  }, 15_000);
});
