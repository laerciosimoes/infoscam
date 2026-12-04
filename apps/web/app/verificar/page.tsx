import type { Metadata } from 'next';
import { normalizeComunicadoId } from '@infoscam/core';
import { Verifier } from './verifier';

export const metadata: Metadata = { title: 'InfoScam · Isto é oficial?' };

export default async function VerificarPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { c, q } = await searchParams;
  const rawQ = typeof q === 'string' && q.trim() ? q.trim() : undefined;
  const rawC = typeof c === 'string' ? normalizeComunicadoId(c) : null;
  const inicial = rawQ ?? rawC ?? undefined;

  return <Verifier key={inicial ?? ''} inicial={inicial} />;
}
