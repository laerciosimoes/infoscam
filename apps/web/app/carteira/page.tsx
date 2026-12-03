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

export const metadata: Metadata = { title: 'InfoScam · Aba 2: Tradutor & Simulador Web3 (Lina)' };

export interface WalletExample extends Example {
  slug: string;
}

const EXAMPLES: WalletExample[] = [
  { slug: 'mint-cota', label: 'Compra de Cota Oficial (mintQuota)', body: mintCota.entrada },
  { slug: 'aprovacao-ilimitada', label: 'Phishing: Aprovação Ilimitada', body: aprovacaoIlimitada.entrada },
  { slug: 'transferencia', label: 'Transferência para Desconhecida', body: transferencia.entrada },
  { slug: 'operador-nft', label: 'Operador de NFT (setApprovalForAll)', body: operadorNft.entrada },
  { slug: 'permit', label: 'Assinatura Permit Off-Chain', body: permit.entrada },
  { slug: 'funcao-desconhecida', label: 'Função Desconhecida', body: funcaoDesconhecida.entrada },
  { slug: 'revogar', label: 'Revogar Permissão', body: revogar.entrada },
];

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

export default async function CarteiraPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { cenario } = await searchParams;
  const inicialCenario = typeof cenario === 'string' ? cenario : undefined;

  return (
    <div className="wide">
      <p className="module-tag">Aba 2 · InfoScam SafeSign &amp; Guardian · Firewall Cognitivo Pré-Assinatura</p>
      <h1>Tradutor &amp; Simulador Web3 com a Lina</h1>
      <p className="muted">
        Intercepta o payload hexadecimal ou assinatura EIP-712 antes da assinatura, decodifica a ABI (
        <span className="mono">approve</span>, <span className="mono">transfer</span>,{' '}
        <span className="mono">setApprovalForAll</span>, <span className="mono">permit</span>,{' '}
        <span className="mono">Permit2</span> e <span className="mono">mintQuota</span>), cruza o destinatário com o
        Manifesto Ed25519 e simula o <strong>Antes vs. Depois</strong> de saldos e permissões.
      </p>
      <WalletChecker
        wallet={walletView()}
        examples={EXAMPLES}
        liveExamples={LIVE_EXAMPLES}
        inicialCenario={inicialCenario}
      />
    </div>
  );
}
