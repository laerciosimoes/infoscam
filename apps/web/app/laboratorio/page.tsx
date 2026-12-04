import type { Metadata } from 'next';
import type { LabReport } from '@infoscam/security-lab';
import evidencias from './lab-evidencias.json';
import { LabPanel } from './lab-panel';

export const metadata: Metadata = { title: 'InfoScam · Laboratório CVSS & Disjuntor' };

export default function LaboratorioPage() {
  return (
    <div className="wide">
      <p className="module-tag">Laboratório de segurança e disjuntor · Web2 ↔ Web3</p>
      <h1>Laboratório Antes vs. Depois e Disjuntor</h1>
      <p className="muted" style={{ maxWidth: '68ch' }}>
        Execute ao vivo as 6 falhas ordenadas por <strong>CVSS</strong> na cópia isolada{' '}
        <strong>Aurora Ledger Bridge</strong> (dados sintéticos em memória) comparando o{' '}
        <strong>Modo Vulnerável</strong> e o <strong>Modo Blindado</strong> com logs sanitizados OWASP. Abaixo, dispare o{' '}
        <strong>Circuit Breaker</strong> contra rajada DDoS.
      </p>
      <LabPanel initial={evidencias as LabReport} />
    </div>
  );
}
