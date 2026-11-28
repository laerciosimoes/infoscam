import type { Metadata } from 'next';
import { RegistryView } from './registry-view';

export const metadata: Metadata = { title: 'PegaFraude Trust · Registro oficial' };

export default function OficialPage() {
  return (
    <>
      <p className="module-tag">PegaFraude Trust · Antes de confiar</p>
      <h1>Registro oficial</h1>
      <p className="muted">
        Esta página baixa o registro e confere a assinatura Ed25519 aqui, no seu navegador, com a chave pública
        fixada no código do PegaFraude. Uma chave enviada junto com o registro nunca é aceita.
      </p>
      <RegistryView />
    </>
  );
}
