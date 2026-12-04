import type { Metadata } from 'next';
import { IncidentTimeline } from './checklist';
import { AJUDA, ETAPAS, EVIDENCIAS, MODELOS, PAPEIS } from './roteiro';
import { SimuladorCrise } from './simulador-crise';

export const metadata: Metadata = { title: 'InfoScam · O que acontece quando um canal é comprometido?' };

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
        <p className="module-tag">Equipe de segurança · Resposta a incidentes</p>
        <h1>O que acontece quando um canal é comprometido?</h1>
        <p className="muted" style={{ margin: '8px 0 0', fontSize: '0.96rem' }}>
          Neste exercício, um código de atendimento está sob suspeita. Acompanhe como a equipe suspende o código e o que
          muda para quem tentar usá-lo.
        </p>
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
