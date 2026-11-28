import type { Metadata } from 'next';
import { normalizeComunicadoId } from '@pegafraude/core';
import { Verifier } from './verifier';

export const metadata: Metadata = { title: 'PegaFraude Shield · Verificar' };

export default async function VerificarPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { c } = await searchParams;
  // /verificar?c=PF-C-2026-001 (from a communication seal): pre-fill and verify right away.
  const inicial = (typeof c === 'string' && normalizeComunicadoId(c)) || undefined;
  return (
    <>
      <p className="module-tag">PegaFraude Shield · Antes de confiar</p>
      <h1>É oficial?</h1>
      <p className="muted">
        Cole um link, CNPJ, chave Pix, carteira, código de sessão, número de comunicado ou a mensagem inteira que você
        recebeu.
      </p>
      {/* Keyed so a new ?c= on the same route remounts and verifies again. */}
      <Verifier key={inicial ?? ''} inicial={inicial} />
    </>
  );
}
