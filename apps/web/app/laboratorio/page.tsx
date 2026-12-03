import type { Metadata } from 'next';
import type { LabReport } from '@infoscam/security-lab';
import evidencias from './lab-evidencias.json';
import { LabPanel } from './lab-panel';

export const metadata: Metadata = { title: 'InfoScam · Aba 3: Laboratório CVSS & Disjuntor' };

export default function LaboratorioPage() {
  return (
    <div className="wide">
      <p className="module-tag">Aba 3 · InfoScam Security Lab &amp; Circuit Breaker · Web2 ↔ Web3</p>
      <h1>Laboratório de Segurança (Antes vs. Depois) &amp; Disjuntor</h1>
      <p className="muted">
        Escolha uma das 6 falhas ordenadas por <strong>CVSS</strong> na cópia isolada{' '}
        <strong>Aurora Ledger Bridge</strong> (dados 100% sintéticos em memória) e execute ao vivo o exploit no{' '}
        <strong>Modo Vulnerável</strong> vs. bloqueio no <strong>Modo Blindado</strong> com logs sanitizados OWASP.
        Abaixo, dispare o <strong>Circuit Breaker Autônomo</strong> contra rajada DDoS.
      </p>
      <LabPanel initial={evidencias as LabReport} />
    </div>
  );
}
