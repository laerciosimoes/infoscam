import type { CnpjInfo } from '../providers/types';
import { namesMatch, type Brand } from './brand';
import { daysSince, makeSignal, plural, type Signal } from './signal';

export const CNPJ_RECENT_DAYS = 90;
/** CNAE section K (64, 65, 66): financial activities, insurance and related services. */
const FINANCIAL_CNAE = /^6[456]/;

export const MSG_CNPJ_INVALID = 'CNPJ inválido';
export const MSG_CNPJ_UNAVAILABLE = 'não foi possível consultar os dados do CNPJ na Receita';

/**
 * Signals for a non-official CNPJ. `valid` = check digits; `info` = Receita data, or null
 * when the lookup timed out, failed or the CNPJ is unknown (informational signal only).
 * `brandClaimed`: the message presents itself as the brand (mentions it or uses a lookalike);
 * only then are the CNAE and the name compared with the brand, so a third party's receipt is not flagged.
 */
export function cnpjSignals(valid: boolean, info: CnpjInfo | null, brand: Brand, now: Date, brandClaimed: boolean): Signal[] {
  if (!valid) return [makeSignal('cnpj_invalido', MSG_CNPJ_INVALID)];
  if (!info) return [makeSignal('cnpj_sem_consulta', MSG_CNPJ_UNAVAILABLE)];

  const out: Signal[] = [];
  if (info.situacao === 'BAIXADA') out.push(makeSignal('cnpj_baixado', 'CNPJ baixado na Receita'));
  else if (info.situacao !== 'ATIVA') {
    out.push(makeSignal('cnpj_situacao_irregular', `CNPJ com situação ${info.situacao.toLowerCase()} na Receita`));
  }

  const age = daysSince(info.abertura, now);
  if (age !== null && age < CNPJ_RECENT_DAYS) out.push(makeSignal('cnpj_recente', `empresa aberta há ${plural(age, 'dia', 'dias')}`));

  if (!brandClaimed) return out;

  if (!FINANCIAL_CNAE.test(info.cnae.codigo.replace(/\D/g, ''))) {
    out.push(makeSignal('cnpj_cnae_nao_financeiro', `atividade registrada não é financeira (${info.cnae.descricao})`));
  }

  if (brand.normalizedName && !namesMatch(info.razaoSocial, brand) && !(info.nomeFantasia && namesMatch(info.nomeFantasia, brand))) {
    out.push(makeSignal('cnpj_nome_divergente', `nome na Receita (${info.razaoSocial}) é diferente de ${brand.displayName}`));
  }
  return out;
}
