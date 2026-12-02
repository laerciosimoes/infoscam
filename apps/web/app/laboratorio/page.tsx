import type { Metadata } from 'next';
import type { LabReport } from '@infoscam/security-lab';
import evidencias from './lab-evidencias.json';
import { LabPanel } from './lab-panel';

export const metadata: Metadata = { title: 'InfoScam Security Lab · Validação de Segurança' };

export default function LaboratorioPage() {
  return (
    <div className="wide">
      <p className="module-tag">InfoScam Security Lab · Antes de registrar</p>
      <h1>Laboratório de segurança: antes e depois das correções</h1>
      <p className="muted">
        Este laboratório executa em memória uma cópia isolada do serviço off-chain <strong>Aurora Ledger Bridge</strong>{' '}
        (dados 100% sintéticos, zero rede externa) em duas versões — <strong>vulnerável</strong> vs.{' '}
        <strong>corrigida</strong> — comprovando reprodução, impacto, causa raiz, remediação e teste automatizado de
        regressão mapeado a CWE e OWASP ASVS 5.0.
      </p>
      <LabPanel initial={evidencias as LabReport} />
    </div>
  );
}
