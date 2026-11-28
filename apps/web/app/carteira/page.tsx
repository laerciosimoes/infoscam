import type { Metadata } from 'next';
import { walletView } from '@pegafraude/core';
import compraOficial from '../../../../fixtures/casos/transacoes/legitimas/compra-oficial.json';
import revogar from '../../../../fixtures/casos/transacoes/legitimas/revogar-permissao.json';
import aprovacaoIlimitada from '../../../../fixtures/casos/transacoes/maliciosas/aprovacao-ilimitada.json';
import funcaoDesconhecida from '../../../../fixtures/casos/transacoes/maliciosas/funcao-desconhecida.json';
import operadorNft from '../../../../fixtures/casos/transacoes/maliciosas/operador-nft.json';
import permit from '../../../../fixtures/casos/transacoes/maliciosas/permit-ilimitado.json';
import transferencia from '../../../../fixtures/casos/transacoes/maliciosas/transferencia-desconhecida.json';
import { WalletChecker, type Example } from './checker';

export const metadata: Metadata = { title: 'PegaFraude SafeSign · Antes de assinar' };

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

export default function CarteiraPage() {
  return (
    <>
      <p className="module-tag">PegaFraude SafeSign · Antes de autorizar</p>
      <h1>Antes de assinar</h1>
      <p className="muted">
        A carteira mostra hexadecimal; aqui você vê o que a transação faria de verdade: o que sai da carteira, para
        quem e que permissão fica concedida. Tudo roda sobre uma carteira de teste fictícia: nada é conectado,
        assinado ou enviado a nenhuma rede.
      </p>
      <WalletChecker wallet={walletView()} examples={EXAMPLES} />
    </>
  );
}
