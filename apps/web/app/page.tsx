import { normalizeComunicadoId } from '@infoscam/core';
import { Verifier } from './verificar/verifier';

export default async function Home({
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
