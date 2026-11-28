import { extractEntities, type Entity, type EntityType } from './detect/extract';
import { normalizeEvmAddress, normalizeLinkHost, normalizePixKey, normalizeSessionCode } from './detect/normalize';
import type { RegistryPayload, SignedRegistry } from './registry/types';
import { verifyRegistry, type VerifyReason, type VerifyResult } from './registry/verify';
import { deriveBrand, namesMatch } from './analyzers/brand';

export type Veredito = 'OFICIAL' | 'NAO_RECONHECIDO' | 'NAO_FOI_POSSIVEL_CONFIRMAR';

export interface ResultItem {
  tipo: EntityType;
  valor: string;
  veredito: Veredito;
  motivos: string[];
}

export interface OracleResult {
  itens: ResultItem[];
  registro: {
    versao: number | null;
    assinatura_valida: boolean;
    dentro_da_validade: boolean;
  };
  mensagem?: string;
}

export const MSG_NOTHING_FOUND = 'nenhum link, CNPJ, Pix, carteira ou código encontrado';
const NOT_IN_REGISTRY = 'não consta no registro oficial';
const IN_REGISTRY = 'consta no registro oficial assinado';
const BRCODE_MISMATCH = 'Pix copia-e-cola não confere com o registro oficial';

const UNTRUSTED_REASON: Record<Exclude<VerifyReason, 'ok'>, string> = {
  malformed: 'registro oficial ilegível',
  unknown_key: 'registro assinado por chave desconhecida',
  bad_signature: 'assinatura do registro oficial inválida',
  not_yet_valid: 'registro oficial ainda não está em vigor',
  expired: 'registro oficial fora da validade',
};

function lookup(entity: Entity, reg: RegistryPayload, now: Date): ResultItem {
  const base = { tipo: entity.tipo, valor: entity.display };
  const ok = (extra?: string): ResultItem => ({
    ...base,
    veredito: 'OFICIAL',
    motivos: extra ? [IN_REGISTRY, extra] : [IN_REGISTRY],
  });
  const no = (motivo = NOT_IN_REGISTRY): ResultItem => ({ ...base, veredito: 'NAO_RECONHECIDO', motivos: [motivo] });

  switch (entity.tipo) {
    case 'link': {
      const official = reg.domains.some((d) => normalizeLinkHost(d) === entity.value);
      return official ? ok() : no();
    }
    case 'cnpj': {
      if (!entity.valid) return no('CNPJ inválido');
      return reg.cnpjs.includes(entity.value) ? ok() : no();
    }
    case 'pix': {
      const br = entity.brcode;
      let label: string | undefined;
      let official = false;
      if (entity.pixKind === 'cnpj') {
        official = reg.cnpjs.includes(entity.value);
        label = 'CNPJ oficial como chave Pix';
      } else if (entity.pixKind) {
        const hit = reg.pix_keys.find((k) => k.type === entity.pixKind && normalizePixKey(k.type, k.key) === entity.value);
        official = !!hit;
        label = hit?.label;
      } else if (br && !br.key && br.locationUrl) {
        // Dynamic Pix: the payload is served by the location URL's host.
        const host = normalizeLinkHost(br.locationUrl);
        official = !!host && reg.domains.some((d) => normalizeLinkHost(d) === host);
        label = 'Pix dinâmico servido por domínio oficial';
      }
      if (!br) return official ? ok(label) : no();
      // A BR Code is OFICIAL only if the key (or location) is official AND the CRC is valid AND
      // the merchant name is the official company. Anything else is a doctored or third-party code.
      if (!official) return no();
      const merchantOk = !!br.merchantName && namesMatch(br.merchantName, deriveBrand(reg));
      return br.crcValid && merchantOk ? ok(label) : no(BRCODE_MISMATCH);
    }
    case 'carteira': {
      const hit = [...reg.wallets, ...reg.contracts].find((w) => normalizeEvmAddress(w.address) === entity.value);
      return hit ? ok(`${hit.label} (${hit.network})`) : no();
    }
    case 'codigo': {
      const hit = reg.session_codes.find((c) => normalizeSessionCode(c.code) === entity.value);
      if (!hit) return no();
      const exp = Date.parse(hit.expires_at);
      if (Number.isNaN(exp) || now.getTime() >= exp) return no('código expirado');
      return ok();
    }
  }
}

/**
 * The oracle. OFICIAL only when the entity is in the registry AND the signature is
 * valid against the pinned key AND the registry is within its validity window.
 * Anything else about the registry turns every item into NAO_FOI_POSSIVEL_CONFIRMAR.
 */
export function verifyInput(text: string, signedRegistry: SignedRegistry, now: Date): OracleResult {
  return runOracle(text, signedRegistry, now).result;
}

/** Internal: the oracle result plus the entities (same order as `itens`) and registry check it used. */
export interface OracleRun {
  result: OracleResult;
  entities: Entity[];
  check: VerifyResult;
}

export function runOracle(text: string, signedRegistry: SignedRegistry, now: Date): OracleRun {
  const entities = extractEntities(text);
  const check = verifyRegistry(signedRegistry, now);
  const registro = {
    versao: check.payload?.version ?? null,
    assinatura_valida: check.signatureValid,
    dentro_da_validade: check.ok,
  };

  let itens: ResultItem[];
  if (!check.ok || !check.payload) {
    const motivo = check.reason === 'ok' ? UNTRUSTED_REASON.malformed : UNTRUSTED_REASON[check.reason];
    itens = entities.map((e) => ({
      tipo: e.tipo,
      valor: e.display,
      veredito: 'NAO_FOI_POSSIVEL_CONFIRMAR',
      motivos: [motivo],
    }));
  } else {
    const reg = check.payload;
    itens = entities.map((e) => {
      try {
        return lookup(e, reg, now);
      } catch {
        return { tipo: e.tipo, valor: e.display, veredito: 'NAO_FOI_POSSIVEL_CONFIRMAR', motivos: ['erro interno'] };
      }
    });
  }

  const result: OracleResult = itens.length ? { itens, registro } : { itens, registro, mensagem: MSG_NOTHING_FOUND };
  return { result, entities, check };
}
