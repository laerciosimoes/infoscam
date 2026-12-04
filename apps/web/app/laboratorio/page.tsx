import type { Metadata } from 'next';
import type { LabReport } from '@infoscam/security-lab';
import evidencias from './lab-evidencias.json';
import { LabPanel } from './lab-panel';

export const metadata: Metadata = { title: 'InfoScam · Como a correção mudou o resultado?' };

export default function LaboratorioPage() {
  return <LabPanel initial={evidencias as LabReport} />;
}
