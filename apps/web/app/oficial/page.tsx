import type { Metadata } from 'next';
import { RegistryView } from './registry-view';

export const metadata: Metadata = { title: 'InfoScam Trust · Registro oficial' };

export default function OficialPage() {
  return (
    <>
      <p className="module-tag">InfoScam Trust · Antes de confiar</p>
      <h1>Registro oficial</h1>
      <p className="muted">
        Esta página baixa o registro e confere a assinatura Ed25519 aqui, no seu navegador, com a chave pública e a
        versão mínima fixadas no código do InfoScam. Uma chave enviada junto com o registro nunca é aceita, e canais
        revogados são bloqueados imediatamente (sem cache).
      </p>
      <RegistryView />
    </>
  );
}
