import type { Metadata } from 'next';
import { walletView } from '@infoscam/core';
import mintCota from '../../../../fixtures/casos/transacoes/legitimas/mint-cota-oficial.json';
import revogar from '../../../../fixtures/casos/transacoes/legitimas/revogar-permissao.json';
import aprovacaoIlimitada from '../../../../fixtures/casos/transacoes/maliciosas/aprovacao-ilimitada.json';
import funcaoDesconhecida from '../../../../fixtures/casos/transacoes/maliciosas/funcao-desconhecida.json';
import operadorNft from '../../../../fixtures/casos/transacoes/maliciosas/operador-nft.json';
import permit from '../../../../fixtures/casos/transacoes/maliciosas/permit-ilimitado.json';
import transferencia from '../../../../fixtures/casos/transacoes/maliciosas/transferencia-desconhecida.json';
import { WalletChecker, type Example } from './checker';

export const metadata: Metadata = { title: 'InfoScam · O que muda se eu assinar?' };

export interface WalletExample extends Example {
  slug: string;
}

const EXAMPLES: WalletExample[] = [
  {
    slug: 'mint-cota',
    label: 'Compra de cota',
    resumo: 'Solicitação para emitir 100 AURX na carteira da demo pelo contrato da Aurora.',
    origem: 'aurora',
    body: mintCota.entrada,
  },
  {
    slug: 'aprovacao-ilimitada',
    label: 'Autorização de gasto',
    resumo: 'Solicitação para autorizar um endereço externo a movimentar USDC sem limite definido.',
    origem: 'aurora',
    body: aprovacaoIlimitada.entrada,
  },
  {
    slug: 'transferencia',
    label: 'Transferência',
    resumo: 'Solicitação para enviar 500 USDC da carteira de teste para um endereço externo.',
    origem: 'aurora',
    body: transferencia.entrada,
  },
  {
    slug: 'operador-nft',
    label: 'Operador de coleção NFT (setApprovalForAll)',
    resumo: 'Permite que um operador movimente toda a coleção de itens.',
    origem: 'aurora',
    body: operadorNft.entrada,
  },
  {
    slug: 'permit',
    label: 'Assinatura Permit off-chain',
    resumo: 'Assinatura fora da rede autorizando gasto de USDC sem pagar taxa imediata.',
    origem: 'aurora',
    body: permit.entrada,
  },
  {
    slug: 'funcao-desconhecida',
    label: 'Função não reconhecida',
    resumo: 'Chamada com identificador hexadecimal sem correspondência no decodificador.',
    origem: 'aurora',
    body: funcaoDesconhecida.entrada,
  },
  {
    slug: 'revogar',
    label: 'Revogar permissão',
    resumo: 'Zera uma permissão de gasto concedida anteriormente.',
    origem: 'aurora',
    body: revogar.entrada,
  },
];

const CARTEIRA_PUBLICA = '0xA9D1e08C7793af67e9d92fe308d5697FB81d3E43';
const USDC_ETHEREUM = '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48';
const LIVE_EXAMPLES: Example[] = [
  {
    slug: 'live-usdc-approve',
    label: 'Aprovação ilimitada de USDC (Ethereum)',
    resumo: 'Consulta somente leitura em rede real sobre o contrato USDC na Ethereum.',
    origem: 'real',
    body: {
      rede: 'ethereum',
      carteira: CARTEIRA_PUBLICA,
      para: USDC_ETHEREUM,
      data: '0x095ea7b30000000000000000000000001234567890abcdef1234567890abcdef12345678ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff',
    },
  },
  {
    slug: 'live-usdc-transfer',
    label: 'Envio de 1.000 USDC (Ethereum)',
    resumo: 'Simulação somente leitura de transferência USDC na Ethereum.',
    origem: 'real',
    body: {
      rede: 'ethereum',
      carteira: CARTEIRA_PUBLICA,
      para: USDC_ETHEREUM,
      data: '0xa9059cbb0000000000000000000000001234567890abcdef1234567890abcdef12345678000000000000000000000000000000000000000000000000000000003b9aca00',
    },
  },
];

export default async function CarteiraPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { cenario } = await searchParams;
  const inicialCenario = typeof cenario === 'string' ? cenario : undefined;

  return (
    <WalletChecker
      wallet={walletView()}
      examples={EXAMPLES}
      liveExamples={LIVE_EXAMPLES}
      inicialCenario={inicialCenario}
    />
  );
}
