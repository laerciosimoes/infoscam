import type { Entity } from '../detect/extract';
import { namesMatch, type Brand } from './brand';
import { sanitizeMerchantName } from './brcode';
import { findLookalike } from './domain';
import { makeSignal, type Signal } from './signal';
import { normalizeLinkHost } from '../detect/normalize';

export const MSG_PIX_PF = 'chave de pessoa física para pagamento em nome de empresa';
export const MSG_PIX_NOT_OFFICIAL = 'chave Pix de terceiros, que não pertence à empresa oficial';
export const MSG_BRCODE_CRC = 'código Pix adulterado (CRC inválido)';
export const MSG_BRCODE_NO_KEY = 'código Pix sem chave identificável';

/** Signals for a non-official Pix key, including one read from a BR Code. Pure. */
export function pixSignals(entity: Entity, brand: Brand): Signal[] {
  const out: Signal[] = [];
  const br = entity.brcode;
  if (br) {
    if (!br.crcValid) out.push(makeSignal('brcode_crc_invalido', MSG_BRCODE_CRC));
    if (!br.key && !br.locationUrl) out.push(makeSignal('brcode_sem_chave', MSG_BRCODE_NO_KEY));
    if (brand.normalizedName && br.merchantName && !namesMatch(br.merchantName, brand)) {
      out.push(
        makeSignal('brcode_favorecido_divergente', `favorecido diferente da empresa oficial ("${sanitizeMerchantName(br.merchantName)}")`),
      );
    }
  }

  switch (entity.pixKind) {
    case 'cpf':
      out.push(makeSignal('pix_chave_pessoa_fisica', MSG_PIX_PF));
      break;
    case 'email': {
      const host = normalizeLinkHost(entity.value.split('@')[1] ?? '');
      const look = host ? findLookalike(host, brand) : null;
      if (look) out.push(makeSignal('pix_email_imita_oficial', `e-mail da chave imita o domínio oficial (${look.official})`));
      out.push(makeSignal('pix_fora_do_registro', MSG_PIX_NOT_OFFICIAL));
      break;
    }
    case 'phone':
    case 'cnpj':
      out.push(makeSignal('pix_fora_do_registro', MSG_PIX_NOT_OFFICIAL));
      break;
    case 'evp':
      // A random key says nothing about who owns it; a BR Code already carries its own signals.
      break;
    case undefined:
      // A BR Code key of unrecognized kind is still a key outside the registry.
      if (br?.key) out.push(makeSignal('pix_fora_do_registro', MSG_PIX_NOT_OFFICIAL));
      break;
  }
  return out;
}
