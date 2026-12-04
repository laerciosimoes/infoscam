import type { Metadata } from 'next';
import Link from 'next/link';
import { ROTULO, SECOES, type Item, type Status } from './checklist';

export const metadata: Metadata = { title: 'InfoScam · Matriz de controles' };

const CHIP: Record<Status, string> = { feito: 'ok', parcial: 'pending', pendente: 'fail' };

const INDICE_BANCA: { requisito: string; onde: string; href: string; evidencia: string; versao: string }[] = [
  {
    requisito: 'Conferir canal, link, código ou mensagem no registro oficial',
    onde: 'Investidor · Verificar mensagem',
    href: '/verificar',
    evidencia: 'Parecer da Lina, comparação de domínio e detalhes assinados',
    versao: 'Registro v3 (Ed25519)',
  },
  {
    requisito: 'Simular saldo imediato vs. permissão futura antes de assinar',
    onde: 'Investidor · Simular assinatura',
    href: '/carteira',
    evidencia: 'Tabela Antes / Depois com saldo agora e permissão de gasto',
    versao: 'SafeSign · ABI / EIP-712',
  },
  {
    requisito: 'Comparar falha explorada vs. versão corrigida em memória',
    onde: 'Equipe de segurança · Laboratório',
    href: '/laboratorio',
    evidencia: '6 cenários Antes / Depois com referência documentada e sessão ao vivo',
    versao: 'Security Lab (6/6)',
  },
  {
    requisito: 'Suspender canal comprometido e conferir impacto na consulta',
    onde: 'Equipe de segurança · Resposta a incidentes',
    href: '/incidente',
    evidencia: 'Eventos confirmados pelo sistema + Ver o que aparece para o investidor',
    versao: 'Roteiro 30 min · IS-482913',
  },
];

function Destino({ href }: { href: string }) {
  const label = href.startsWith('/') ? href : href.replace(/^https:\/\//, '');
  return href.startsWith('/') ? (
    <Link href={href}>{label}</Link>
  ) : (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {label}
    </a>
  );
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
      <p className="module-tag">InfoScam · Índice para a banca e controles</p>
      <h1>Matriz de controles e requisitos</h1>

      <div className="card lina idle">
        <p className="module-tag" style={{ marginBottom: 4 }}>Sobre o InfoScam</p>
        <p style={{ margin: 0, fontWeight: 600 }}>
          “O InfoScam ajuda o investidor a conferir quem enviou uma mensagem e o que uma assinatura permitiria. Se um
          canal for comprometido, mostra como a equipe reage e como isso afeta a próxima consulta.”
        </p>
      </div>

      <h2>Índice rápido para a banca (onde experimentar)</h2>
      <div className="card table-wrap" style={{ padding: 0 }}>
        <table className="sim table-stack-mobile">
          <thead>
            <tr>
              <th>Requisito</th>
              <th>Onde experimentar</th>
              <th>Evidência</th>
              <th>Versão</th>
            </tr>
          </thead>
          <tbody>
            {INDICE_BANCA.map((row) => (
              <tr key={row.href}>
                <td className="stack-full" data-label="Requisito">{row.requisito}</td>
                <td className="nowrap-cell" data-label="Onde experimentar">
                  <Link href={row.href}>{row.onde} →</Link>
                </td>
                <td className="stack-full muted" data-label="Evidência">{row.evidencia}</td>
                <td className="mono nowrap-cell" data-label="Versão">{row.versao}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="muted">
        Rastreabilidade completa ({n('feito')} controles ativos e {n('parcial')} com integração externa plugável para
        produção). Métricas da base de testes em <Link href="/metricas">/metricas</Link>.
      </p>

      <section className="card" aria-label="Documentação e evidências">
        <h2 style={{ marginTop: 0 }}>Documentação e evidências (rotas de apoio)</h2>
        <div className="support-routes-grid">
          <div>
            <h3>Confiança e protocolo</h3>
            <ul>
              <li><Link href="/oficial">Registro oficial</Link></li>
              <li><Link href="/comunicados">Comunicados oficiais</Link></li>
              <li><Link href="/protocolo">Protocolo (3 passos)</Link></li>
              <li><Link href="/assessor">App do assessor</Link></li>
            </ul>
          </div>
          <div>
            <h3>Operação e monitoramento</h3>
            <ul>
              <li><Link href="/investigacao">Investigação</Link></li>
              <li><Link href="/sentinel">Monitoramento Sentinel</Link></li>
            </ul>
          </div>
          <div>
            <h3>Avaliação da banca</h3>
            <ul>
              <li><Link href="/checklist">Matriz de controles</Link></li>
              <li><Link href="/metricas">Métricas (81 casos)</Link></li>
            </ul>
          </div>
        </div>
      </section>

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
