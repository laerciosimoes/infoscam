import type { Metadata } from 'next';
import { Verifier } from './verifier';

export const metadata: Metadata = { title: 'Verificar · PegaFraude' };

export default function VerificarPage() {
  return (
    <>
      <h1>É oficial?</h1>
      <p className="muted">
        Cole um link, CNPJ, chave Pix, carteira, código de sessão ou a mensagem inteira que você recebeu.
      </p>
      <Verifier />
    </>
  );
}
