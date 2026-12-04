import type { Metadata } from 'next';
import Link from 'next/link';
import { PINNED_MIN_VERSION, verifyRegistry } from '@infoscam/core';
import { getSignedRegistry } from '@/lib/registry';
import { LinaPose } from '../lina-pose';
import { AppDemo } from './app-demo';

export const metadata: Metadata = { title: 'InfoScam Shield · App do assessor (demonstração)' };
export const dynamic = 'force-dynamic';

const AVISO_DEMO =
  'Neste ambiente de demonstração, o painel do assessor está aberto para simulação. Em produção, o código só aparece no app oficial ' +
  'autenticado do assessor (login + chave FIDO2) e nunca é exposto em endpoint público.';

export default function AssessorPage() {
  const check = verifyRegistry(getSignedRegistry(), new Date(), { minVersion: PINNED_MIN_VERSION });
  const trusted = check.ok && !!check.payload;
  const assessores = trusted ? (check.payload?.assessores ?? []) : [];

  return (
    <div className="stage-narrow">
      <div className="page-head">
        <p className="module-tag">InfoScam Shield · Antes de confiar</p>
        <div>
          <span className="banner-demo">Demonstração do app oficial do assessor · dados fictícios da Aurora</span>
        </div>
        <h1>Código de sessão do assessor</h1>
      </div>

      <div className="card lina with-pose atencao">
        <LinaPose pose="ola" />
        <div>
          <p className="lina-lead-title">Confirme quem está na ligação pelo código temporário</p>
          <p className="muted" style={{ margin: '6px 0 0', fontSize: '0.92rem' }}>
            {AVISO_DEMO}
          </p>
        </div>
      </div>

      <p className="muted">
        No app oficial, o assessor da Aurora (instituição fictícia da demo) vê um código <span className="mono">IS-</span>{' '}
        de 6 dígitos que muda a cada 5 minutos. Durante a ligação, ele lê o código e você confere no{' '}
        <Link href="/verificar">Verificador de mensagens</Link>. O código corresponde a uma sessão registrada para este assessor.
      </p>

      {!trusted ? (
        <div className="card">
          <span className="chip pending">INDISPONÍVEL</span> Não foi possível confirmar o registro oficial agora, então nenhum
          código pode ser mostrado.
        </div>
      ) : assessores.length === 0 ? (
        <div className="card">Nenhum assessor consta no registro oficial agora, então nenhum código pode ser mostrado.</div>
      ) : (
        <AppDemo assessores={assessores.map((a) => ({ id: a.id, nome: a.nome, cargo: a.cargo }))} />
      )}

      <h2>Como testar</h2>
      <ol>
        <li>Escolha um assessor fictício e copie o código mostrado (identificado como demonstração da Aurora).</li>
        <li>
          Abra o <Link href="/verificar">Verificador de mensagens</Link>, cole o código no campo e clique em <strong>Verificar</strong>.
        </li>
        <li>O resultado mostra o canal oficial com o nome do assessor e até quando o código vale.</li>
      </ol>
      <p className="muted" style={{ fontSize: '0.9rem' }}>
        Limites desta demonstração: o código vale na janela atual de 5 minutos e na anterior (até 10 minutos no total).
        No produto em produção, o código só aparece no app oficial autenticado do assessor (login + chave FIDO2).
      </p>
    </div>
  );
}
