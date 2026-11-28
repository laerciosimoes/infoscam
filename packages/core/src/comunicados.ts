import type { Comunicado } from './registry/types';

/** Path of the verify page pre-filled with a communication id. */
export function sealPath(id: string): string {
  return `/verificar?c=${encodeURIComponent(id)}`;
}

/**
 * The seal printed at the end of an official communication. It carries no host on purpose:
 * the investor types the PegaFraude address themselves and opens /verificar?c=<id>. A seal
 * (text or image) proves nothing by itself; only the check against the signed registry does.
 */
export function sealText(c: Pick<Comunicado, 'id'>, empresa: string): string {
  return `Selo de comunicado oficial ${empresa} · ${c.id} · Confira digitando o endereço do PegaFraude e abrindo ${sealPath(c.id)}`;
}
