import { stripAccents } from './brand';
import { makeSignal, type Signal } from './signal';
import type { SignalId } from '../risk/engine';

/**
 * Message-text signals (conteúdo group). Matching is accent- and case-insensitive and
 * per sentence; a sentence that negates the request ("nunca pedimos sua senha") does not count.
 */

interface TextRule {
  id: SignalId;
  motivo: string;
  pattern: RegExp;
  /** Skip matches governed by a negated request verb ("nunca peça…"). */
  negatable: boolean;
  /** Only count the match when a request verb appears shortly before it, in the same clause. */
  needsRequest?: boolean;
  /** Extra negation that, ending right before the match, cancels it ("não há taxa"). */
  negatedBy?: RegExp;
}

/** "não há / não existe / não tem / sem / isento de / zero de / nenhuma" right before "taxa". */
const NO_FEE = /\b(nao\s+(ha|existe|tem|cobramos|cobra|cobrara|cobraremos)|sem|isent[oa]s?\s+de|zero\s+de|nenhuma)\s+(\S+\s+){0,2}$/;

const RULES: TextRule[] = [
  {
    id: 'texto_pede_seed',
    motivo: 'pede suas palavras de recuperação da carteira (seed phrase)',
    pattern:
      /\b(seed(\s+phrase)?|frase\s+(de\s+recuperacao|secreta|semente|mnemonica)|palavras?\s+(de\s+recuperacao|secretas?|semente)|(12|24)\s+palavras|mnemonic[oa]?|recovery\s+phrase|secret\s+phrase|chave\s+privada|private\s+key)\b/,
    negatable: true,
    needsRequest: true,
  },
  {
    id: 'texto_pede_senha_carteira',
    motivo: 'pede a senha da sua carteira',
    pattern: /\b(senha\s+(da|de|do)\s+(sua\s+)?(carteira|wallet|metamask|conta\s+cripto)|wallet\s+password)\b/,
    negatable: true,
    needsRequest: true,
  },
  {
    // Account takeover: whoever has the SMS/verification code or the bank/app password gets in.
    // The assessor's session code (IS-/PF-) is NOT covered: there the investor checks the code.
    id: 'texto_pede_codigo',
    motivo: 'pede uma senha ou o código de verificação que chegou por SMS; com ele, outra pessoa entra na sua conta',
    pattern:
      /\b(codigo|cod|token|senha)\s+(\S+\s+){0,4}?(sms|whats\S*|e-?mail|torpedo)\b|\b(codigo|token)\s+de\s+(verificacao|seguranca|confirmacao|acesso|autenticacao|autorizacao|validacao)\b|\botp\b|\bsenha\s+(do|da|de)\s+(seu\s+|sua\s+)?(banco|conta|app|aplicativo|acesso|internet\s+banking|cartao)\b|\bsua\s+senha\b/,
    negatable: true,
    needsRequest: true,
  },
  {
    id: 'texto_pede_documento',
    motivo: 'pede foto de documento ou selfie; com eles, golpistas abrem contas e pedem empréstimos no seu nome',
    pattern:
      /\b(selfie|(foto|fotos|copia|imagem|scan)\s+(do|da|de|dos)\s+(seu\s+|sua\s+|seus\s+)?(rg|cnh|documentos?|identidade|cpf|rosto|cartao))\b/,
    negatable: true,
    needsRequest: true,
  },
  {
    id: 'texto_taxa_liberacao',
    motivo: 'cobra uma "taxa" para liberar dinheiro; empresas sérias descontam taxas do próprio valor',
    pattern:
      /\b(taxa|tarifa|imposto)\s+(de\s+|para\s+)?(liberacao|desbloqueio|resgate|saque|transferencia|liberar|desbloquear|sacar)\b|\bpag(ar|ue|amento\s+d[ae])\s+(uma\s+|a\s+)?(taxa|tarifa)\b.{0,40}\b(liberar|desbloquear|resgat|sac)|\b(liberar|desbloquear|resgatar|sacar|receber)\b.{0,60}\bpag(ar|ue|amento\s+d[ae])\s+(uma\s+|a\s+)?(taxa|tarifa|imposto)\b/,
    negatable: true,
    negatedBy: NO_FEE,
  },
  {
    id: 'texto_urgencia',
    motivo: 'cria pressa para você agir sem pensar',
    pattern: /\b(urgente|urgencia|imediatamente|ultim[ao]s?\s+(horas|minutos|chance)|so\s+hoje|ate\s+hoje|hoje|agora\s+mesmo|prazo|expira|bloquead[oa]|suspens[oa]|24\s?h)\b/,
    negatable: false,
  },
  {
    id: 'texto_ganho_garantido',
    motivo: 'promete ganho garantido',
    pattern: /\b(lucro|retorno|rendimento|ganho)s?\s+(garantid[oa]s?|certos?|sem\s+risco)\b|\bdobr(ar|amos|e)\s+(seu|o\s+seu)\s+(dinheiro|investimento)\b/,
    negatable: true,
  },
];

/**
 * "nunca pedimos", "não compartilhe", "ninguém da Aurora vai pedir": a negation directly
 * governing a request/share verb. "Não perca o prazo: informe suas 12 palavras" is NOT negated.
 */
const NEGATED_REQUEST =
  /\b(nunca|jamais|nao|nem|ninguem(\s+d[aoe]\s+\S+)?)\s+(\S+\s+){0,2}?(ped\S*|solicit\S*|compartilh\S*|inform\S*|envi\S*|pass\S*|digit\S*|forne\S*|divulg\S*|revel\S*|mand\S*|cobr\S*|promet\S*)/g;
const NEGATION_REACH = 40;

/** Verbs that turn a mention ("guarde suas 12 palavras") into a request ("informe suas 12 palavras"). */
const REQUEST_VERB =
  /\b(inform|envi|digit|confirm|preench|compartilh|mand|pass|valid|insir|inser|forne|cole|colar|respond|escrev|cadastr|sincroniz|import|ped|solicit|precisamos|verifiq|verific)\S*/g;
const REQUEST_REACH = 40;

/** A clause break between the negation and the match ends the negation's scope. */
const CLAUSE_BREAK = /[,:]|\b(mas|porem|entao|contudo|agora)\b/;

function isNegated(prefix: string): boolean {
  for (const m of prefix.matchAll(NEGATED_REQUEST)) {
    const end = m.index + m[0].length;
    if (end >= prefix.length - NEGATION_REACH && !CLAUSE_BREAK.test(prefix.slice(end))) return true;
  }
  return false;
}

function hasRequest(prefix: string): boolean {
  for (const m of prefix.matchAll(REQUEST_VERB)) {
    const end = m.index + m[0].length;
    if (end >= prefix.length - REQUEST_REACH && !CLAUSE_BREAK.test(prefix.slice(end))) return true;
  }
  return false;
}

/** Splits on ! ? ; newlines and on dots that are not between letters/digits ("R$ 8.000", "S.A", domains stay whole). */
function sentences(text: string): string[] {
  return stripAccents(text.toLowerCase())
    .split(/[!?;\n]+|\.(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])\./u)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function textSignals(text: string): Signal[] {
  const parts = sentences(text);
  const out: Signal[] = [];
  for (const rule of RULES) {
    const global = new RegExp(rule.pattern.source, 'g');
    // Any one non-negated occurrence counts ("nunca compartilhe a seed… mas informe as 12 palavras").
    const hit = parts.some((s) =>
      [...s.matchAll(global)].some((m) => {
        const prefix = s.slice(0, m.index);
        if (rule.negatable && isNegated(prefix)) return false;
        if (rule.negatedBy?.test(prefix)) return false;
        return !rule.needsRequest || hasRequest(prefix);
      }),
    );
    if (hit) out.push(makeSignal(rule.id, rule.motivo));
  }
  return out;
}
