import { extractEntities, type Entity, type EntityType } from './detect/extract';
import { normalizeEvmAddress, normalizeLinkHost, normalizePixKey, normalizeSessionCode } from './detect/normalize';
import type { Comunicado, RegistryPayload, Revogado, SignedRegistry } from './registry/types';
import { verifyLiveCode } from './session/totp';
import { verifyRegistry, type VerifyReason, type VerifyResult } from './registry/verify';
import { deriveBrand, namesMatch } from './analyzers/brand';

export type Veredito = 'OFICIAL' | 'NAO_RECONHECIDO' | 'NAO_FOI_POSSIVEL_CONFIRMAR';

export interface ResultItem {
  tipo: EntityType;
  valor: string;
  veredito: Veredito;
  motivos: string[];
  /** Comunicado only, when OFICIAL: the official text from the signed registry. */
  comunicado?: Comunicado;
  /** Present when the value was official and was revoked in the signed registry. */
  revogado?: { em: string; motivo: string };
}

export interface OracleOptions {
  /**
   * Server secret for live session codes (PEGAFRAUDE_SESSION_SECRET, parsed with parseSessionSecret).
   * Missing → live codes are NAO_FOI_POSSIVEL_CONFIRMAR (static registry codes are still checked).
   */
  sessionSecret?: Uint8Array | null;
}

export interface OracleResult {
  itens: ResultItem[];
  registro: {
    versao: number | null;
    assinatura_valida: boolean;
    dentro_da_validade: boolean;
    /** valid_until of the registry that was checked (ISO), when its shape was readable. */
    valido_ate: string | null;
  };
  mensagem?: string;
}

export const MSG_NOTHING_FOUND = 'nenhum link, CNPJ, Pix, carteira ou código encontrado';
const NOT_IN_REGISTRY = 'não consta no registro oficial';
const IN_REGISTRY = 'consta no registro oficial assinado';
const BRCODE_MISMATCH = 'Pix copia-e-cola não confere com o registro oficial';
export const MSG_CODE_INVALID = 'código expirado ou inválido';
export const MSG_CODE_UNCHECKABLE = 'não foi possível conferir códigos do app do assessor agora';
export const MSG_TOO_MANY_CODES = 'muitos códigos na mesma consulta';
/** Session codes checked per request; more would let someone brute-force live codes. */
export const MAX_SESSION_CODES = 3;
export const MSG_COMUNICADO_UNKNOWN = 'comunicado não consta no registro oficial';

const hourFmt = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'America/Sao_Paulo',
});

/** "09:10" in Brasília time. */
export function formatHoraBrasilia(d: Date): string {
  return hourFmt.format(d);
}

function brandShort(reg: RegistryPayload): string {
  const t = deriveBrand(reg).tokens[0];
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : reg.company.name;
}

const dataFmt = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeZone: 'UTC' });

/** "2026-11-28" → "28 de novembro de 2026". */
export function formatDataComunicado(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso : dataFmt.format(d);
}

const UNTRUSTED_REASON: Record<Exclude<VerifyReason, 'ok'>, string> = {
  malformed: 'registro oficial ilegível',
  unknown_key: 'registro assinado por chave desconhecida',
  revoked_key: 'registro assinado por uma chave revogada',
  rollback: 'registro oficial mais antigo do que a versão já conferida',
  bad_signature: 'assinatura do registro oficial inválida',
  not_yet_valid: 'registro oficial ainda não está em vigor',
  expired: 'registro oficial fora da validade',
};

export const MSG_REVOGADO_ACAO = 'não use; confirme pelo canal oficial';

/** "2026-12-01T12:00:00Z" → "1 de dezembro de 2026" (Brasília). */
const revogadoFmt = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeZone: 'America/Sao_Paulo' });

/**
 * The revoked entry matching this entity, if any. Revoked values are normalized with the same
 * detector the investor's input goes through, so formatting differences ("12.345.678/0001-95" vs
 * "12345678000195", "https://x.example/a" vs "x.example") still match.
 */
export function findRevogado(entity: Entity, revogados: readonly Revogado[]): Revogado | undefined {
  return revogados.find((r) => {
    if (r.tipo !== entity.tipo) return false;
    const e = extractEntities(r.valor).find((x) => x.tipo === r.tipo);
    return !!e && e.value === entity.value;
  });
}

/** Looks one entity up in an already verified registry payload. Exported for tests only. */
export function lookupEntity(entity: Entity, reg: RegistryPayload, now: Date, opts: OracleOptions): ResultItem {
  const base = { tipo: entity.tipo, valor: entity.display };
  // Revocation wins over every active list (fail-safe if a value was left there by mistake).
  const rev = findRevogado(entity, reg.revogados);
  if (rev) {
    const em = revogadoFmt.format(new Date(rev.revogado_em));
    return {
      ...base,
      veredito: 'NAO_RECONHECIDO',
      motivos: [`revogado do registro oficial em ${em}: ${rev.motivo}`, MSG_REVOGADO_ACAO],
      revogado: { em: rev.revogado_em, motivo: rev.motivo },
    };
  }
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
      // 1. Static codes listed in the signed registry (unchanged behavior).
      const hit = reg.session_codes.find((c) => normalizeSessionCode(c.code) === entity.value);
      const exp = hit ? Date.parse(hit.expires_at) : NaN;
      if (hit && !Number.isNaN(exp) && now.getTime() < exp) return ok();
      // 2. Live codes from the assessor's app: only for assessors in the signed registry.
      if (opts.sessionSecret) {
        const live = verifyLiveCode(entity.value, reg.assessores, opts.sessionSecret, now);
        if (live) {
          return ok(`código do assessor ${live.assessor.nome} (${brandShort(reg)}), válido até ${formatHoraBrasilia(live.validoAte)}`);
        }
      }
      if (hit) return no('código expirado');
      // Fail-closed: without the secret a live code cannot be told apart from a random one
      // (only when the registry lists assessores; otherwise no live code can exist).
      if (!opts.sessionSecret && reg.assessores.length > 0) {
        return { ...base, veredito: 'NAO_FOI_POSSIVEL_CONFIRMAR', motivos: [MSG_CODE_UNCHECKABLE] };
      }
      return no(MSG_CODE_INVALID);
    }
    case 'comunicado': {
      const c = reg.comunicados.find((x) => x.id.toUpperCase() === entity.value);
      if (!c) return no(MSG_COMUNICADO_UNKNOWN);
      return {
        ...base,
        veredito: 'OFICIAL',
        motivos: [IN_REGISTRY, `“${c.titulo}”, publicado em ${formatDataComunicado(c.data)} no canal oficial: ${c.canal}`],
        comunicado: { ...c },
      };
    }
  }
}

/**
 * The oracle. OFICIAL only when the entity is in the registry AND the signature is
 * valid against the pinned key AND the registry is within its validity window.
 * Anything else about the registry turns every item into NAO_FOI_POSSIVEL_CONFIRMAR.
 */
export function verifyInput(text: string, signedRegistry: SignedRegistry, now: Date, opts: OracleOptions = {}): OracleResult {
  return runOracle(text, signedRegistry, now, opts).result;
}

/** Internal: the oracle result plus the entities (same order as `itens`) and registry check it used. */
export interface OracleRun {
  result: OracleResult;
  entities: Entity[];
  check: VerifyResult;
}

export function runOracle(text: string, signedRegistry: SignedRegistry, now: Date, opts: OracleOptions = {}): OracleRun {
  const entities = extractEntities(text);
  const check = verifyRegistry(signedRegistry, now);
  const registro = {
    versao: check.payload?.version ?? null,
    assinatura_valida: check.signatureValid,
    dentro_da_validade: check.ok,
    valido_ate: check.payload?.valid_until ?? null,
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
    let codes = 0;
    itens = entities.map((e) => {
      if (e.tipo === 'codigo' && ++codes > MAX_SESSION_CODES) {
        return { tipo: e.tipo, valor: e.display, veredito: 'NAO_FOI_POSSIVEL_CONFIRMAR', motivos: [MSG_TOO_MANY_CODES] };
      }
      try {
        return lookupEntity(e, reg, now, opts);
      } catch {
        return { tipo: e.tipo, valor: e.display, veredito: 'NAO_FOI_POSSIVEL_CONFIRMAR', motivos: ['erro interno'] };
      }
    });
  }

  const result: OracleResult = itens.length ? { itens, registro } : { itens, registro, mensagem: MSG_NOTHING_FOUND };
  return { result, entities, check };
}
