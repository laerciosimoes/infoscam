import { MAX_BODY_BYTES, MAX_INPUT_CHARS, parseVerifyRequest, verifyInput } from '@pegafraude/core';
import { getSignedRegistry } from '@/lib/registry';

export const dynamic = 'force-dynamic';

const TOO_LARGE = () =>
  Response.json({ erro: `a entrada pode ter no máximo ${MAX_INPUT_CHARS} caracteres` }, { status: 413 });

/** Reads the body as UTF-8 text, aborting once it exceeds maxBytes. Returns null when too large. */
async function readBodyCapped(request: Request, maxBytes: number): Promise<string | null> {
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const buf = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    buf.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder().decode(buf);
}

export async function POST(request: Request) {
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) return TOO_LARGE();

  let raw: string | null;
  try {
    raw = await readBodyCapped(request, MAX_BODY_BYTES);
  } catch {
    return Response.json({ erro: 'não foi possível ler a requisição' }, { status: 400 });
  }
  if (raw === null) return TOO_LARGE();

  const req = parseVerifyRequest(raw);
  if (!req.ok) return Response.json({ erro: req.erro }, { status: 400 });

  try {
    const result = verifyInput(req.entrada, getSignedRegistry(), new Date());
    if (!result.registro.dentro_da_validade) {
      console.error('[verificar] registry not trusted', result.registro);
    }
    return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    // Fail-closed without leaking internals; never OFICIAL.
    console.error('[verificar] oracle error', err);
    return Response.json(
      {
        itens: [],
        registro: { versao: null, assinatura_valida: false, dentro_da_validade: false },
        mensagem: 'não foi possível confirmar agora; não pague nada e procure o canal oficial',
      },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
