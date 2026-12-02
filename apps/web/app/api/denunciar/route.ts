import { z } from 'zod';
import { maskPii } from '@pegafraude/core';
import { readBodyCapped } from '@/lib/body';
import { dispatchNow, getSentinel, guard } from '@/lib/sentinel/limiter';

export const dynamic = 'force-dynamic';

const ROTA = '/api/denunciar';
const NO_STORE = { 'Cache-Control': 'no-store' };
const MAX_BODY = 4096;

const reportSchema = z.object({
  origem: z.enum(['verificar', 'investigacao', 'carteira']),
  item: z.string().trim().min(1).max(300),
  risco: z.enum(['baixo', 'atencao', 'perigo']).default('atencao'),
  resumo: z.string().trim().min(1).max(600),
});

function newProtocolId(now: Date): string {
  const bytes = new Uint8Array(4);
  globalThis.crypto.getRandomValues(bytes);
  const suf = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 6);
  return `DEN-${now.toISOString().slice(0, 10).replace(/-/g, '')}-${suf}`;
}

/**
 * RF6: Investor report endpoint. Accepts a suspicious finding from /verificar, /investigacao
 * or /carteira, masks PII before logging, opens a traceable incident case in Sentinel and
 * returns a protocol number linked to the 30-minute runbook.
 */
export async function POST(request: Request) {
  const { ipHash, blocked } = await guard(request, ROTA);
  if (blocked) return blocked;

  let raw: string | null;
  try {
    raw = await readBodyCapped(request, MAX_BODY);
  } catch {
    return Response.json({ erro: 'não foi possível ler a denúncia' }, { status: 400, headers: NO_STORE });
  }
  if (raw === null) {
    return Response.json({ erro: 'denúncia muito longa' }, { status: 413, headers: NO_STORE });
  }

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return Response.json({ erro: 'envie um JSON válido' }, { status: 400, headers: NO_STORE });
  }

  const parsed = reportSchema.safeParse(json);
  if (!parsed.success) {
    return Response.json({ erro: 'preencha o item suspeito e o resumo da ocorrência' }, { status: 400, headers: NO_STORE });
  }

  const now = new Date();
  const protocolo = newProtocolId(now);
  const resumoSeguro = maskPii(
    `[${parsed.data.origem}] risco=${parsed.data.risco} · alvo=${parsed.data.item} · ${parsed.data.resumo}`,
  );
  const ocorrencia = getSentinel().reportFraud(ipHash, ROTA, protocolo, resumoSeguro, now);
  await dispatchNow([ocorrencia]);

  return Response.json(
    {
      protocolo,
      recebidoEm: now.toISOString(),
      incidenteId: ocorrencia.incidente?.id ?? protocolo,
      roteiro: '/incidente',
      painel: '/sentinel',
      mensagem:
        'Denúncia registrada com dados pessoais mascarados (LGPD). Não pague, não assine e acompanhe o protocolo no Sentinel.',
    },
    { status: 201, headers: NO_STORE },
  );
}
