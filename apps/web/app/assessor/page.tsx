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
    <>
      <p className="module-tag">InfoScam Shield · Antes de confiar</p>
      <p className="banner-demo">Demonstração do app oficial do assessor · dados fictícios</p>
      <p className="card lina atencao">{AVISO_DEMO}</p>
      <div className="hero">
        <LinaPose pose="ola" />
        <h1>Código de sessão do assessor</h1>
      </div>
      <p className="muted">
        No app oficial, o assessor da Aurora vê um código <span className="mono">IS-</span> de 6 dígitos que muda a cada
        5 minutos. Durante a ligação, ele lê o código e você confere em <Link href="/verificar">/verificar</Link>. Se o
        nome do assessor aparecer como OFICIAL, é ele mesmo. Isso funciona contra voz clonada quando o código vem do app
        oficial autenticado do assessor.
      </p>
      {!trusted ? (
        <p className="card">
          <span className="chip pending">INDISPONÍVEL</span> Não foi possível confirmar o registro oficial agora, então nenhum
          código pode ser mostrado.
        </p>
      ) : assessores.length === 0 ? (
        <p className="card">Nenhum assessor consta no registro oficial agora, então nenhum código pode ser mostrado.</p>
      ) : (
        <AppDemo assessores={assessores.map((a) => ({ id: a.id, nome: a.nome, cargo: a.cargo }))} />
      )}
      <h2>Como testar</h2>
      <ol>
        <li>Escolha um assessor e copie o código mostrado.</li>
        <li>Abra <Link href="/verificar">/verificar</Link>, cole o código e clique em Verificar.</li>
        <li>O resultado mostra OFICIAL com o nome do assessor e até quando o código vale.</li>
      </ol>
      <p className="muted" style={{ fontSize: '0.9rem' }}>
        Limites desta demonstração: o código vale na janela atual de 5 minutos e na anterior (até 10 minutos no total).
        Ele não é de uso único: o InfoScam não guarda estado, então o mesmo código pode ser conferido mais de uma vez
        enquanto vale. No produto, o código só aparece no app oficial autenticado do assessor (login + chave FIDO2).
      </p>
    </>
  );
}
