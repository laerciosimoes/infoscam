import type { Metadata } from 'next';
import Link from 'next/link';
import { LinaPose } from '../lina-pose';
import { Checklist, ModeloCard } from './checklist';
import { AJUDA, ETAPAS, EVIDENCIAS, MODELOS, PAPEIS } from './roteiro';

export const metadata: Metadata = { title: 'PegaFraude Sentinel · Roteiro de incidente' };

export default function IncidentePage() {
  return (
    <>
      <p className="module-tag">PegaFraude Sentinel · Antes de registrar</p>
      <div className="hero">
        <LinaPose pose="alerta" />
        <h1>Golpe em andamento: os primeiros 30 minutos</h1>
      </div>
      <p className="muted">
        Roteiro de resposta da empresa quando um golpe usa a sua marca. Os modelos estão prontos para copiar e completar.
        Nada é enviado por esta página: as marcações ficam só neste navegador. Versão em texto:{' '}
        <a href="https://github.com/laerciosimoes/pegafraude/blob/main/docs/roteiro-30-min.md">docs/roteiro-30-min.md</a>.
      </p>

      <h2>Papéis</h2>
      <div className="grid-cards">
        {PAPEIS.map((p) => (
          <div className="card" key={p.nome} style={{ margin: 0 }}>
            <strong>{p.nome}</strong>
            <p style={{ margin: '4px 0 0' }}>{p.faz}</p>
          </div>
        ))}
      </div>

      <h2>Linha do tempo</h2>
      <Checklist etapas={ETAPAS} />

      <h2>Modelos prontos</h2>
      <p className="muted">Troque o que está entre colchetes. Use só os canais oficiais para enviar.</p>
      {MODELOS.map((m) => (
        <ModeloCard key={m.id} modelo={m} />
      ))}

      <h2>Preservar evidências</h2>
      <ul className="card plain">
        {EVIDENCIAS.map((e) => (
          <li key={e}>{e}</li>
        ))}
      </ul>

      <h2>Como o PegaFraude ajuda em cada passo</h2>
      <div className="table-wrap card">
        <table className="sim">
          <thead>
            <tr>
              <th>Passo</th>
              <th>Como</th>
            </tr>
          </thead>
          <tbody>
            {AJUDA.map((a) => (
              <tr key={a.passo}>
                <td>{a.passo}</td>
                <td>{a.como}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        Veja também: <Link href="/protocolo">protocolo “Isto é oficial?”</Link>, <Link href="/comunicados">comunicados oficiais</Link>{' '}
        e <Link href="/assessor">app do assessor</Link>.
      </p>
    </>
  );
}
