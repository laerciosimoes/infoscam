import type { Risco } from '../risk/engine';

/**
 * Lina speaks through deterministic templates (no LLM): 1–2 sentences, calls attention
 * without scaring, never recommends investments, always points to the official channel.
 */

export type Situacao =
  /** Nothing recognizable was extracted. */
  | 'sem_itens'
  /** Every extracted item is OFICIAL. */
  | 'so_oficial'
  /** OFICIAL items next to items outside the registry. */
  | 'misto'
  /** Items exist and none is OFICIAL. */
  | 'nao_reconhecido'
  /** The registry could not be trusted (signature, validity, internal error). */
  | 'nao_confirmado';

export interface LinaInput {
  risco: Risco;
  situacao: Situacao;
  /** Regra 1 fired: the text asks for a seed phrase or wallet password. */
  pedeSeed: boolean;
  /** Most relevant reason, already in Portuguese; inserted as plain text. */
  motivoPrincipal?: string;
  /**
   * Brand name from the verified registry. Pass it only when the message presents itself as the
   * brand (or has OFICIAL items); otherwise Lina speaks about "a empresa" generically.
   */
  empresa?: string;
}

function quem(empresa?: string): string {
  return empresa ? `a ${empresa}` : 'a empresa';
}

function da(empresa?: string): string {
  return empresa ? `da ${empresa}` : 'da empresa';
}

/** " Motivo principal: <Reason>." — the reason framed as its own sentence; empty when there is none. */
function motivo(m: string | undefined): string {
  const r = m?.trim().replace(/[.;:,]+$/, '');
  return r ? ` Motivo principal: ${r.charAt(0).toUpperCase()}${r.slice(1)}.` : '';
}

export function linaMessage(i: LinaInput): string {
  const empresa = quem(i.empresa);

  if (i.pedeSeed) {
    const quemNuncaPede = i.empresa ? `a ${i.empresa} nunca pede isso` : 'nenhuma empresa séria pede isso';
    return `Pare um instante: esta mensagem pede suas palavras de recuperação ou a senha da carteira, e ${quemNuncaPede}. Não responda e confirme pelo canal oficial.`;
  }

  if (i.situacao === 'nao_confirmado') {
    return 'Não consegui confirmar nada com o registro oficial agora. Não pague nada e procure o canal oficial da empresa antes de continuar.';
  }

  if (i.situacao === 'sem_itens') {
    if (i.risco === 'baixo') {
      return 'Não encontrei link, CNPJ, Pix, carteira ou código nesta mensagem. Se alguém pedir pagamento ou dados, confirme antes pelo canal oficial.';
    }
    return `Não encontrei dados para conferir, mas o texto pede cuidado: não pague nada antes de confirmar pelo canal oficial.${motivo(i.motivoPrincipal)}`;
  }

  if (i.situacao === 'so_oficial') {
    if (i.risco === 'baixo') {
      return `Tudo o que encontrei consta no registro oficial assinado. Para pagamentos e resgates, continue usando só os canais oficiais ${da(i.empresa)}.`;
    }
    return `Os dados constam no registro oficial, mas o texto pede cuidado: confirme pelo canal oficial antes de pagar ou informar dados.${motivo(i.motivoPrincipal)}`;
  }

  if (i.situacao === 'misto') {
    if (i.risco === 'perigo') {
      return `Pare um instante: esta mensagem mistura dados oficiais com itens que não são ${da(i.empresa)}, um truque comum de golpe. Não pague nem assine nada e confirme pelo canal oficial.`;
    }
    return 'Atenção: esta mensagem mistura dados oficiais com itens que não constam no registro. Trate a mensagem inteira com cuidado e confirme pelo canal oficial antes de pagar.';
  }

  // nao_reconhecido
  switch (i.risco) {
    case 'perigo':
      return `Pare um instante: não pague, não assine e não informe dados antes de falar com ${empresa} pelo canal oficial.${motivo(i.motivoPrincipal)}`;
    case 'atencao':
      return `Isso não consta no registro oficial e tem sinais que pedem cuidado: confirme pelo canal oficial antes de continuar.${motivo(i.motivoPrincipal)}`;
    case 'baixo':
      return i.empresa
        ? `Não vi sinais fortes de golpe, mas isso não torna nada oficial: só é oficial o que consta no registro assinado. A ${i.empresa} confirma pagamentos e resgates pelo canal oficial.`
        : 'Não vi sinais fortes de golpe, mas isso não torna nada oficial: só é oficial o que consta no registro assinado. Na dúvida, confirme pagamentos pelo canal oficial de quem está cobrando.';
  }
}
