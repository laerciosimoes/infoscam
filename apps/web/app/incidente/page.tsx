import type { Metadata } from 'next';
import { IncidentTimeline } from './checklist';
import { AJUDA, ETAPAS, EVIDENCIAS, MODELOS, PAPEIS } from './roteiro';
import { SimuladorCrise } from './simulador-crise';

export const metadata: Metadata = { title: 'InfoScam · O que a equipe faz quando um canal é comprometido?' };

export default async function IncidentePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { origem } = await searchParams;
  const origemParam = typeof origem === 'string' ? origem : undefined;

  return (
    <div className="stage-narrow">
      <div className="page-head">
        <p className="module-tag">Passo 04 · Resposta em 30 min · Playbook operacional</p>
        <h1>O que a equipe faz quando um canal é comprometido?</h1>
      </div>

      <SimuladorCrise origem={origemParam} />

      <IncidentTimeline
        etapas={ETAPAS}
        papeis={PAPEIS}
        modelos={MODELOS}
        evidencias={EVIDENCIAS}
        ajuda={AJUDA}
      />
    </div>
  );
}
