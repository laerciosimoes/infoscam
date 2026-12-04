import type { Metadata } from 'next';
import { normalizeComunicadoId } from '@infoscam/core';
import { Verifier } from './verifier';

export const metadata: Metadata = { title: 'InfoScam · Verificar canais e mensagens' };

export default async function VerificarPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { c, q } = await searchParams;
  const rawQ = typeof q === 'string' && q.trim() ? q.trim() : undefined;
  const rawC = typeof c === 'string' ? normalizeComunicadoId(c) : null;
  const inicial = rawQ ?? rawC ?? undefined;

  return (
    <div className="wide">
      <p className="module-tag">Verificador de canais e mensagens · Ed25519</p>
      <h1>Isto é oficial?</h1>
      <p className="muted" style={{ maxWidth: '68ch' }}>
        Conferência contra o manifesto JSON assinado em <span className="mono">Ed25519</span> com validade (TTL),
        proteção anti-rollback e revogação instantânea. O que não consta no manifesto permanece como{' '}
        <span className="mono">NÃO RECONHECIDO</span> (sem acusar golpe sem prova), e falhas de assinatura ou validade
        bloqueiam o selo oficial (<span className="mono">INDISPONÍVEL</span>).
      </p>
      <Verifier key={inicial ?? ''} inicial={inicial} />
    </div>
  );
}
