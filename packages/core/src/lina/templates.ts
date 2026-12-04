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
  /** The text asks for a password or a verification/SMS code (account takeover). */
  pedeCodigo?: boolean;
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

  if (i.pedeCodigo) {
    return 'Pare um instante: esta mensagem pede uma senha ou o código de verificação que chegou para você, e com ele outra pessoa entra na sua conta. Não passe esse código para ninguém, nem se o link da mensagem for oficial, e confirme pelo canal oficial.';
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

// --- Wallet pre-sign check ------------------------------------------------------------------

/** The main thing a transaction or signature does, already resolved to display strings. */
export type AcaoTransacao =
  /**
   * Unlimited (or ≥ balance) approval for a counterparty outside the registry (Regra 2).
   * `dono`: short address when the permission is over another wallet (neutral wording).
   */
  | { tipo: 'acesso_total'; quem: string; ativo: string; prazo: string; dono?: string }
  /** Unlimited approval for a counterparty that IS in the registry. */
  | { tipo: 'acesso_total_oficial'; quem: string; ativo: string }
  /** setApprovalForAll(true) for an operator outside the registry (Regra 2). */
  | { tipo: 'operador'; quem: string; colecao: string; itens: number }
  /** setApprovalForAll(true) for an operator in the registry. */
  | { tipo: 'operador_oficial'; quem: string; colecao: string }
  /** Bounded approval (or single-NFT approval). */
  | { tipo: 'permissao'; quem: string; quantia: string; oficial: boolean; dono?: string }
  /** Permit2 SignatureTransfer: the spender may pull `quantia` ("até 5 USDC", "todo o seu saldo de USDC") once, to whoever it wants. */
  | { tipo: 'saque'; quem: string; quantia: string; oficial: boolean }
  /** Tokens or ETH leave the wallet. */
  | { tipo: 'envio'; quem: string; quantia: string; oficial: boolean }
  /** Quota mint directly into the wallet via official/contract call. */
  | { tipo: 'emissao'; quem: string; quantia: string; oficial: boolean }
  /** transferFrom of another wallet's assets: the test wallet's balance does not change. */
  | { tipo: 'move_terceiros'; de: string; quem: string; quantia: string }
  /** Approval set to zero / operator removed. */
  | { tipo: 'revogacao'; quem: string; ativo: string }
  /** The deadline or expiration already passed. */
  | { tipo: 'expirada' }
  /** Unknown selector, undecodable data or unknown signature type. */
  | { tipo: 'desconhecida' }
  /** Nothing leaves and no permission changes. */
  | { tipo: 'nada' };

export interface LinaTransacaoInput {
  risco: Risco;
  acao: AcaoTransacao;
  /** Off-chain EIP-712 signature rather than an on-chain transaction. */
  assinatura: boolean;
  /** The simulation says the call would revert. */
  falharia?: boolean;
  /** The signed registry could not be trusted: nothing can be called official. */
  registroNaoConfirmado?: boolean;
  /** Why the band is above baixo even with official counterparties. */
  contexto?: { contratoDesconhecido?: boolean; outraRede?: boolean; semChainId?: boolean };
  /** Brand name from the verified registry. */
  empresa?: string;
}

function cuidado(c: LinaTransacaoInput['contexto']): string {
  if (c?.outraRede) return 'a assinatura é para outra rede';
  if (c?.semChainId) return 'a assinatura não diz a rede e valeria em qualquer uma';
  if (c?.contratoDesconhecido) return 'o contrato chamado não consta no registro oficial';
  return 'veja os motivos abaixo';
}

/**
 * Lina for the pre-sign check: 1–2 sentences saying what leaves, to whom, and the permission granted.
 * Example: "Pare um instante: esta transação daria a 0x9f3a…30c1 acesso a TODO o seu saldo de USDC,
 * até ser revogada. A Aurora Investimentos nunca pede isso; confirme pelo canal oficial antes de assinar."
 */
export function linaTransacao(i: LinaTransacaoInput): string {
  const oque = i.assinatura ? 'esta assinatura' : 'esta transação';
  const Oque = i.assinatura ? 'Esta assinatura' : 'Esta transação';
  // An off-chain signature costs no fee and shows no transaction: say so inside the same sentence.
  const oqueAviso = i.assinatura ? 'esta assinatura, que não custa taxa nem aparece como transação,' : 'esta transação';
  const OqueAviso = i.assinatura ? 'Esta assinatura, que não custa taxa nem aparece como transação,' : 'Esta transação';
  const nunca = i.empresa ? `A ${i.empresa} nunca pede isso` : 'Nenhuma empresa séria pede isso';
  const a = i.acao;
  const cautela = i.risco !== 'baixo';
  const masCuidado = `, mas há sinais que pedem cuidado: ${cuidado(i.contexto)}. Confirme pelo canal oficial antes de assinar.`;

  if (i.registroNaoConfirmado && i.risco !== 'perigo') {
    return 'Não consegui confirmar o registro oficial agora, então nenhum endereço pode ser tratado como oficial. Não assine nada antes de confirmar pelo canal oficial.';
  }

  if (i.falharia && a.tipo !== 'envio' && a.tipo !== 'nada' && a.tipo !== 'move_terceiros') {
    return `${Oque} falharia na rede e não teria efeito: você não tem o que ela tenta liberar. Não assine sem entender por que ela foi pedida.`;
  }

  switch (a.tipo) {
    case 'acesso_total':
      if (a.dono) {
        return `Pare um instante: ${oqueAviso} daria a ${a.quem} permissão ILIMITADA sobre o ${a.ativo} da carteira ${a.dono}, ${a.prazo}. ${nunca}; confirme pelo canal oficial antes de assinar.`;
      }
      return `Pare um instante: ${oqueAviso} daria a ${a.quem} acesso a TODO o seu saldo de ${a.ativo}, ${a.prazo}. ${nunca}; confirme pelo canal oficial antes de assinar.`;
    case 'saque':
      if (a.oficial && !cautela) {
        return `${Oque} permite que ${a.quem}, que consta no registro oficial, tire uma vez ${a.quantia} da sua carteira. Confira se é o valor que você esperava antes de assinar.`;
      }
      return `Pare um instante: ${oqueAviso} permitiria que ${a.quem} tirasse de uma vez ${a.quantia} da sua carteira, para quem quiser. ${a.oficial ? 'Há sinais que pedem cuidado' : nunca}; confirme pelo canal oficial antes de assinar.`;
    case 'operador':
      return `Pare um instante: esta transação deixaria ${a.quem} mover TODOS os seus ${a.itens > 1 ? `${a.itens} itens` : 'itens'} da ${a.colecao}, até você revogar. ${nunca}; confirme pelo canal oficial antes de assinar.`;
    case 'acesso_total_oficial':
      return `${Oque} daria a ${a.quem}, que consta no registro oficial, acesso a TODO o seu saldo de ${a.ativo}, sem limite. Prefira aprovar só o valor da operação e confirme pelo canal oficial.`;
    case 'operador_oficial':
      return `Esta transação deixaria ${a.quem}, que consta no registro oficial, mover todos os seus itens da ${a.colecao}. Só continue se você mesmo pediu isso pelo canal oficial.`;
    case 'permissao': {
      const deQuem = a.dono ? `da carteira ${a.dono}` : 'da sua carteira';
      if (a.oficial) {
        return cautela
          ? `${Oque} permite que ${a.quem}, que consta no registro oficial, use até ${a.quantia} ${deQuem}${masCuidado}`
          : `${Oque} permite que ${a.quem}, que consta no registro oficial, use até ${a.quantia} ${deQuem}. Confira se é o valor que você esperava antes de assinar.`;
      }
      return `${OqueAviso} permitiria que ${a.quem}, um endereço fora do registro oficial, use até ${a.quantia} ${deQuem}. Não assine sem confirmar pelo canal oficial.`;
    }
    case 'envio':
      if (i.falharia) {
        return `Esta transação tentaria enviar ${a.quantia} para ${a.quem}, mais do que você tem, e falharia. ${a.oficial ? 'Confira o valor antes de assinar.' : 'Esse endereço não consta no registro oficial; não assine sem confirmar pelo canal oficial.'}`;
      }
      if (a.oficial) {
        return cautela
          ? `Esta transação envia ${a.quantia} para ${a.quem}, que consta no registro oficial${masCuidado}`
          : `Esta transação envia ${a.quantia} para ${a.quem}, que consta no registro oficial. Confira se é o valor que você esperava antes de assinar.`;
      }
      return `Esta transação envia ${a.quantia} da sua carteira para ${a.quem}, um endereço que não consta no registro oficial. Se não foi você quem pediu, não assine e confirme pelo canal oficial.`;
    case 'emissao':
      if (a.oficial) {
        return cautela
          ? `Esta transação emite ${a.quantia} no contrato oficial (${a.quem})${masCuidado}`
          : `Esta transação emite ${a.quantia} diretamente no contrato oficial (${a.quem}) para a sua carteira, sem conceder permissão de gasto a terceiros. Confira se é o valor que você pediu antes de assinar.`;
      }
      return `Atenção: esta transação chama mintQuota (${a.quantia}) em ${a.quem}, um contrato que não consta no registro oficial. Não assine sem confirmar pelo canal oficial.`;
    case 'move_terceiros':
      return `Esta transação move ${a.quantia} de outra carteira (${a.de}) para ${a.quem}; o saldo da sua carteira não muda. Não assine sem entender por que pediram isso a você e confirme pelo canal oficial.`;
    case 'revogacao':
      return `${Oque} remove a permissão de ${a.quem} sobre ${a.ativo}; nada sai da sua carteira.`;
    case 'expirada':
      return `${Oque} já expirou e não teria efeito. Mesmo assim, desconfie de quem pediu e confirme pelo canal oficial.`;
    case 'desconhecida':
      return `Não foi possível entender ${oque}, então não dá para saber o que sai da sua carteira. Não assine sem confirmar pelo canal oficial.`;
    case 'nada':
      if (i.falharia) return `${Oque} falharia e não move nenhum ativo da sua carteira. Só assine o que você mesmo pediu pelo canal oficial.`;
      return cautela
        ? `${Oque} não move nenhum ativo da sua carteira, mas há sinais que pedem cuidado: ${cuidado(i.contexto)}. Só assine o que você mesmo pediu pelo canal oficial.`
        : `${Oque} não move nenhum ativo da sua carteira. Mesmo assim, só assine o que você mesmo pediu pelo canal oficial.`;
  }
}
