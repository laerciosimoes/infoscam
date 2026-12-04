import type { Metadata } from 'next';
import Link from 'next/link';
import type { EstadoVeredito, Risco } from '@infoscam/core';
import golpe from '../../../../fixtures/casos/investigacoes/1-golpe.json';
import legitimo from '../../../../fixtures/casos/investigacoes/2-legitimo.json';
import suspeito from '../../../../fixtures/casos/investigacoes/3-suspeito.json';
import { InvestigationPanel, type Cenario } from './panel';

export const metadata: Metadata = { title: 'InfoScam Shield · Investigação' };

/** Button tint from the expected verdict (OFICIAL reads as baixo). */
const TOM: Record<EstadoVeredito, Risco> = { OFICIAL: 'baixo', NAO_FOI_POSSIVEL_CONFIRMAR: 'atencao', baixo: 'baixo', atencao: 'atencao', perigo: 'perigo' };

/** The same fixtures packages/core/test/investigate.test.ts asserts (expected verdict and titularidade). */
const FICTICIOS: Cenario[] = [golpe, legitimo, suspeito].map((c) => {
  const estado = c.esperado.estado as EstadoVeredito;
  return { titulo: c.titulo, descricao: c.descricao, tom: TOM[estado] ?? 'atencao', entrada: c.entrada };
});

/** Real companies and addresses: answered live by RDAP and the Receita Federal, no demo data. */
const REAIS: Cenario[] = [
  {
    titulo: 'Empresa real: site e CNPJ do Nubank',
    descricao: 'Consulta ao vivo: idade do domínio no RDAP do registro.br e dados da empresa na Receita Federal.',
    tom: 'real',
    entrada: { url: 'https://www.nubank.com.br', cnpj: '18.236.120/0001-58' },
  },
  {
    titulo: 'Golpe com marca real',
    descricao: 'Site que usa o nome Nubank num domínio que não é dele, declarando o CNPJ verdadeiro do banco.',
    tom: 'real',
    entrada: { url: 'https://nubank-desbloqueio.com/regularizar', cnpj: '18.236.120/0001-58' },
  },
];

const CENARIOS: Cenario[] = [...REAIS, ...FICTICIOS];

export default function InvestigacaoPage() {
  return (
    <div className="wide">
      <p className="module-tag">InfoScam Shield · visão do analista</p>
      <h1>Investigar os dados de uma suspeita</h1>
      <p className="muted">
        Cruze o CNPJ informado em uma mensagem com o destinatário do Pix e a idade do domínio. Cada etapa aponta só o
        que foi observado e sua fonte (registro oficial da empresa, código Pix informado, RDAP do domínio ou Receita pela
        BrasilAPI). Este cruzamento ajuda a encontrar inconsistências de titularidade, mas não substitui confirmação pelo
        canal oficial nem garante a intenção de terceiros. Os domínios <span className="mono">.example</span> e os CNPJs
        da Aurora pertencem ao ambiente fictício da demo. Para uma conferência rápida, use{' '}
        <Link href="/verificar">Verificar</Link>.
      </p>
      <InvestigationPanel cenarios={CENARIOS} />
    </div>
  );
}
