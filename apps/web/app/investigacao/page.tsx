import type { Metadata } from 'next';
import Link from 'next/link';
import type { EstadoVeredito, Risco } from '@pegafraude/core';
import golpe from '../../../../fixtures/casos/investigacoes/1-golpe.json';
import legitimo from '../../../../fixtures/casos/investigacoes/2-legitimo.json';
import suspeito from '../../../../fixtures/casos/investigacoes/3-suspeito.json';
import { InvestigationPanel, type Cenario } from './panel';

export const metadata: Metadata = { title: 'PegaFraude Shield · Investigação' };

/** Button tint from the expected verdict (OFICIAL reads as baixo). */
const TOM: Record<EstadoVeredito, Risco> = { OFICIAL: 'baixo', NAO_FOI_POSSIVEL_CONFIRMAR: 'atencao', baixo: 'baixo', atencao: 'atencao', perigo: 'perigo' };

/** The same fixtures packages/core/test/investigate.test.ts asserts (expected verdict and titularidade). */
const CENARIOS: Cenario[] = [golpe, legitimo, suspeito].map((c) => {
  const estado = c.esperado.estado as EstadoVeredito;
  return { titulo: c.titulo, descricao: c.descricao, tom: TOM[estado] ?? 'atencao', entrada: c.entrada };
});

export default function InvestigacaoPage() {
  return (
    <div className="wide">
      <p className="module-tag">PegaFraude Shield · visão do analista</p>
      <h1>Para onde o dinheiro vai não se falsifica</h1>
      <p className="muted">
        Cruze o CNPJ que um site declara com o destinatário real do Pix. Cada etapa mostra só o que o motor do
        PegaFraude encontrou, com a fonte de cada achado: o registro oficial assinado, o próprio BR Code ou o mundo
        fictício da demo (Receita, idade de domínio, TLS e DMARC simulados). Conta própria ou acesso demo em 1 clique, sem instalar nada. Para o investidor, a visão
        simples continua em <Link href="/verificar">Verificar</Link>.
      </p>
      <InvestigationPanel cenarios={CENARIOS} />
    </div>
  );
}
