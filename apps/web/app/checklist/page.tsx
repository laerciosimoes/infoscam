import type { Metadata } from 'next';
import Link from 'next/link';
import { ROTULO, SECOES, type Item, type Status } from './checklist';

export const metadata: Metadata = { title: 'PegaFraude · Checklist do D-10' };

const CHIP: Record<Status, string> = { feito: 'ok', parcial: 'pending', pendente: 'fail' };

function Destino({ href }: { href: string }) {
  const label = href.startsWith('/') ? href : href.replace(/^https:\/\//, '');
  return href.startsWith('/') ? <Link href={href}>{label}</Link> : <a href={href}>{label}</a>;
}

function Linha({ i }: { i: Item }) {
  return (
    <li className="card" style={{ margin: '8px 0' }}>
      <div className="row">
        <span className={`chip ${CHIP[i.status]}`}>{ROTULO[i.status]}</span>
        <strong>{i.titulo}</strong>
      </div>
      {i.evidencia && <p style={{ margin: '6px 0 0' }}>{i.evidencia}</p>}
      {i.falta && (
        <p style={{ margin: '6px 0 0' }}>
          <strong>Falta:</strong> {i.falta}
        </p>
      )}
      {i.href && (
        <p className="muted" style={{ margin: '6px 0 0', fontSize: '0.9rem' }}>
          Ver: <Destino href={i.href} />
        </p>
      )}
    </li>
  );
}

export default function ChecklistPage() {
  const todos = SECOES.flatMap((s) => s.itens);
  const n = (st: Status) => todos.filter((i) => i.status === st).length;
  return (
    <>
      <p className="module-tag">PegaFraude · Entrega do Desafio 10</p>
      <h1>Checklist do D-10</h1>
      <p className="muted">
        Cada requisito do briefing e da entrega, com o estado real: <span className="chip ok">feito</span> traz o link
        onde ele funciona; <span className="chip pending">parcial</span> e <span className="chip fail">pendente</span> dizem
        o que falta. Hoje: {n('feito')} feitos, {n('parcial')} parciais e {n('pendente')} pendentes. Números do conjunto de
        casos em <Link href="/metricas">/metricas</Link>.
      </p>
      {SECOES.map((s) => (
        <section key={s.titulo}>
          <h2>{s.titulo}</h2>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {s.itens.map((i) => (
              <Linha key={i.id} i={i} />
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
