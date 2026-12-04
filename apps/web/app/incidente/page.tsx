import type { Metadata } from 'next';
import Link from 'next/link';
import { LinaPose } from '../lina-pose';
import { Checklist, ModeloCard } from './checklist';
import { AJUDA, ETAPAS, EVIDENCIAS, MODELOS, PAPEIS } from './roteiro';
import { SimuladorCrise } from './simulador-crise';

export const metadata: Metadata = { title: 'InfoScam · Aba 4: Resposta 30 min & SOC' };

export default function IncidentePage() {
  return (
    <div className="wide">
      <p className="module-tag">Aba 4 · InfoScam Sentinel · Resposta a Incidentes</p>
      <div className="hero">
        <LinaPose pose="alerta" />
        <h1>Golpe ou invasão em andamento: os primeiros 30 minutos</h1>
      </div>
      <p className="muted">
        Simulador automatizado conectado ao Circuit Breaker e roteiro passo a passo da equipe (quem assume, como
        preservar evidências na cadeia SHA-256, como revogar o manifesto assinado e como avisar investidores em até 30
        minutos). Versão em texto:{' '}
        <a href="https://github.com/laerciosimoes/infoscam/blob/main/docs/roteiro-30-min.md">docs/roteiro-30-min.md</a>.
      </p>

      <SimuladorCrise />

      <h2>Papéis na sala de crise</h2>
      <div className="grid-cards">
        {PAPEIS.map((p) => (
          <div className="card" key={p.nome} style={{ margin: 0 }}>
            <strong>{p.nome}</strong>
            <p style={{ margin: '4px 0 0' }}>{p.faz}</p>
          </div>
        ))}
      </div>

      <h2>Linha do tempo operacional (0 → 30 min)</h2>
      <Checklist etapas={ETAPAS} />

      <h2>Modelos prontos de comunicação e derrubada</h2>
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

      <h2>Como o InfoScam ajuda em cada passo</h2>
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
        Veja também: <Link href="/sentinel">Monitoramento Sentinel SOC</Link>,{' '}
        <Link href="/protocolo">protocolo “Isto é oficial?”</Link>,{' '}
        <Link href="/comunicados">comunicados oficiais</Link> e <Link href="/assessor">app do assessor</Link>.
      </p>
    </div>
  );
}
