import type { Metadata } from 'next';
import { walletView } from '@infoscam/core';
import compraOficial from '../../../../fixtures/casos/transacoes/legitimas/compra-oficial.json';
import revogar from '../../../../fixtures/casos/transacoes/legitimas/revogar-permissao.json';
import aprovacaoIlimitada from '../../../../fixtures/casos/transacoes/maliciosas/aprovacao-ilimitada.json';
import funcaoDesconhecida from '../../../../fixtures/casos/transacoes/maliciosas/funcao-desconhecida.json';
import operadorNft from '../../../../fixtures/casos/transacoes/maliciosas/operador-nft.json';
import permit from '../../../../fixtures/casos/transacoes/maliciosas/permit-ilimitado.json';
import transferencia from '../../../../fixtures/casos/transacoes/maliciosas/transferencia-desconhecida.json';
import { WalletChecker, type Example } from './checker';

export const metadata: Metadata = { title: 'InfoScam SafeSign · Antes de assinar' };

/** Example buttons reuse the case-set fixtures, so the demo and the tests show the same transactions. */
const EXAMPLES: Example[] = [
  { label: 'Compra oficial', body: compraOficial.entrada },
  { label: 'Aprovação ilimitada', body: aprovacaoIlimitada.entrada },
  { label: 'Operador de NFT', body: operadorNft.entrada },
  { label: 'Assinatura permit', body: permit.entrada },
  { label: 'Envio para desconhecido', body: transferencia.entrada },
  { label: 'Função desconhecida', body: funcaoDesconhecida.entrada },
  { label: 'Revogar permissão', body: revogar.entrada },
];

/**
 * Real-chain examples: USDC on Ethereum, from a public exchange hot wallet (an organization's
 * address, public on any block explorer), to an address that is not in the registry.
 */
const CARTEIRA_PUBLICA = '0xA9D1e08C7793af67e9d92fe308d5697FB81d3E43';
const USDC_ETHEREUM = '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48';
const LIVE_EXAMPLES: Example[] = [
  {
    label: 'Aprovação ilimitada de USDC (Ethereum)',
    body: {
      rede: 'ethereum',
      carteira: CARTEIRA_PUBLICA,
      para: USDC_ETHEREUM,
      data: '0x095ea7b30000000000000000000000001234567890abcdef1234567890abcdef12345678ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff',
    },
  },
  {
    label: 'Envio de 1.000 USDC (Ethereum)',
    body: {
      rede: 'ethereum',
      carteira: CARTEIRA_PUBLICA,
      para: USDC_ETHEREUM,
      data: '0xa9059cbb0000000000000000000000001234567890abcdef1234567890abcdef12345678000000000000000000000000000000000000000000000000000000003b9aca00',
    },
  },
];

export default function CarteiraPage() {
  return (
    <>
      <p className="module-tag">InfoScam SafeSign · Antes de autorizar</p>
      <h1>Antes de assinar</h1>
      <p className="muted">
        A carteira mostra hexadecimal; aqui você vê o que a transação faria de verdade: o que sai da carteira, para
        quem e que permissão fica concedida. Use a carteira de teste fictícia ou cole o endereço público da sua
        carteira: aí os saldos e permissões são lidos da rede de verdade (Ethereum, Base, Polygon, Arbitrum ou
        Sepolia). Em nenhum caso algo é conectado, assinado ou enviado.
      </p>
      <WalletChecker wallet={walletView()} examples={EXAMPLES} liveExamples={LIVE_EXAMPLES} />
    </>
  );
}
