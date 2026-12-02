import type { Metadata } from 'next';
import type { LabReport } from '@pegafraude/security-lab';
import evidencias from './lab-evidencias.json';
import { LabPanel } from './lab-panel';

export const metadata: Metadata = { title: 'InfoScam Security Lab · Fase 3 (D-10)' };

export default function LaboratorioPage() {
  return (
    <div className="wide">
      <p className="module-tag">InfoScam Security Lab · Antes de registrar (Fase 3)</p>
      <h1>Laboratório de segurança: antes e depois das correções</h1>
      <p className="muted">
        Em conformidade com o item 4.5 do Edital e o comunicado oficial da Organização do Desafio 10, este laboratório
        executa em memória uma cópia isolada do sistema off-chain <strong>Aurora Ledger Bridge</strong> (dados 100%
        sintéticos, zero rede externa) em duas versões — <strong>vulnerável</strong> vs. <strong>corrigida</strong> —
        comprovando reprodução, impacto, causa raiz, remediação e teste automatizado de regressão mapeado ao OWASP ASVS
        5.0.
      </p>
      <LabPanel initial={evidencias as LabReport} />
    </div>
  );
}
