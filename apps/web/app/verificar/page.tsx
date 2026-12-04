import type { Metadata } from 'next';
import { normalizeComunicadoId } from '@infoscam/core';
import { Verifier } from './verifier';

export const metadata: Metadata = { title: 'InfoScam · Aba 1: Isto é Oficial?' };

export default async function VerificarPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { c, q } = await searchParams;
  const rawQ = typeof q === 'string' && q.trim() ? q.trim() : undefined;
  const rawC = typeof c === 'string' ? normalizeComunicadoId(c) : null;
  const inicial = rawQ ?? rawC ?? undefined;

  return (
    <div className="wide">
      <p className="module-tag">Aba 1 · InfoScam Trust &amp; Shield · Verificador em 10s</p>
      <h1>Isto é oficial?</h1>
      <p className="muted">
        Conferência contra o Manifesto JSON assinado em <strong>Ed25519</strong> com validade (TTL), proteção
        anti-rollback e revogação instantânea. Aplicamos <strong>Incerteza Honesta</strong>: o que não consta no
        manifesto é <span className="mono">NÃO RECONHECIDO</span> (sem acusar golpe sem prova), e se a assinatura ou TTL
        falhar o selo verde é bloqueado (<span className="mono">INDISPONÍVEL</span>).
      </p>
      <Verifier key={inicial ?? ''} inicial={inicial} />
    </div>
  );
}
