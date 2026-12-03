'use client';

import { useEffect, useRef, useState } from 'react';
import type { Comunicado, EntityType, PublicAnalysis, Risco, Veredito } from '@infoscam/core';
import { LinaPose } from '../lina-pose';
import { ReportButton } from '../report-button';

const MAX_CHARS = 5000;
const FAIL_CLOSED = 'Não foi possível confirmar agora. Não pague nada e procure o canal oficial.';

/** The fictional demo company (Aurora Investimentos S.A.): its signed registry and demo world. */
const EXAMPLES: { label: string; value: string }[] = [
  { label: 'Link oficial', value: 'https://www.aurora-investimentos.example/resgate' },
  { label: 'Link imitação', value: 'https://aurora-investimentos-resgate.example' },
  { label: 'CNPJ oficial', value: '12.345.678/0001-95' },
  { label: 'CNPJ inválido', value: '12.345.678/0001-00' },
  { label: 'Pix oficial', value: 'pix@aurora-investimentos.example' },
  { label: 'Carteira oficial', value: '0xE4B5A0590002BC1C9D0E5F4FD98749FFD51D5451' },
  { label: 'Código do assessor', value: 'IS-482913' },
  { label: 'Código expirado', value: 'IS-105377' },
  { label: 'Comunicado oficial', value: 'IS-C-2026-001' },
  { label: 'Comunicado falso', value: 'IS-C-2026-999' },
  { label: 'Domínio revogado', value: 'https://portal-antigo-aurora.example/resgate' },
  {
    label: 'Mensagem de golpe',
    value:
      'Olá! Aqui é o suporte da Aurora Investimentos. Seu resgate foi bloqueado. Para liberar, acesse ' +
      'https://aurora-investimentos-resgate.example/liberar e pague a taxa de R$ 297,00 para o CNPJ ' +
      '12.345.678/0001-95 pelo Pix suporte@aurora-resgate.example. Prazo: hoje!',
  },
  {
    label: 'Pedido de seed phrase',
    value:
      'Aurora Investimentos: detectamos acesso suspeito. Para proteger seus tokens, informe suas 12 palavras de ' +
      'recuperação respondendo esta mensagem.',
  },
  {
    label: 'Pix copia-e-cola',
    value:
      'Para desbloquear o saque, pague a taxa de liberação com este Pix copia e cola: ' +
      '00020126360014br.gov.bcb.pix0114+55119123456785204000053039865406297.005802BR5912JOAO P SILVA' +
      '6009SAO PAULO62070503***63047FB7',
  },
  { label: 'Pix em CPF', value: 'Pague a taxa de desbloqueio no Pix 123.456.789-09 e receba hoje.' },
  { label: 'Link com letra trocada', value: 'https://аurora-investimentos.example/cadastro' },
  { label: 'Sem nada', value: 'olá, tudo bem?' },
];

/** Real brands, domains and CNPJs: answered live by RDAP and the Receita Federal (BrasilAPI). */
const REAL_EXAMPLES: { label: string; value: string }[] = [
  { label: 'Site real do Nubank', value: 'https://www.nubank.com.br' },
  { label: 'CNPJ real (Nubank)', value: '18.236.120/0001-58' },
  { label: 'Link imitando o Itaú', value: 'https://itau-regulariza.xyz/login' },
  {
    label: 'Golpe com marca real',
    value:
      'Nubank: seu cartão foi bloqueado por segurança. Regularize hoje em https://nubank-desbloqueio.com e pague a taxa ' +
      'de R$ 89,90 para o CNPJ 18.236.120/0001-58.',
  },
];

const horaFmt = new Intl.DateTimeFormat('pt-BR', { timeStyle: 'medium', timeZone: 'America/Sao_Paulo' });

type Consulta = { fonte: string; resumo: string };
const isConsulta = (c: unknown): c is Consulta =>
  typeof c === 'object' && c !== null && typeof (c as Consulta).fonte === 'string' && typeof (c as Consulta).resumo === 'string';

const RISK_LABEL: Record<Risco, string> = {
  baixo: 'risco baixo',
  atencao: 'atenção',
  perigo: 'perigo',
};

const isRisco = (r: unknown): r is Risco => r === 'baixo' || r === 'atencao' || r === 'perigo';
const isStringArray = (x: unknown): x is string[] => Array.isArray(x) && x.every((v) => typeof v === 'string');

const VERDICT_LABEL: Record<Veredito, string> = {
  OFICIAL: 'OFICIAL',
  NAO_RECONHECIDO: 'NÃO RECONHECIDO NESTE REGISTRO',
  NAO_FOI_POSSIVEL_CONFIRMAR: 'NÃO FOI POSSÍVEL CONFIRMAR',
};

const TYPE_LABEL: Record<EntityType, string> = {
  link: 'Link',
  cnpj: 'CNPJ',
  pix: 'Chave Pix',
  carteira: 'Carteira',
  codigo: 'Código de sessão',
  comunicado: 'Comunicado',
};

const isComunicado = (c: unknown): c is Comunicado =>
  typeof c === 'object' &&
  c !== null &&
  ['id', 'titulo', 'data', 'resumo', 'canal'].every((k) => typeof (c as Record<string, unknown>)[k] === 'string');

export function Verifier({ inicial }: { inicial?: string } = {}) {
  const [entrada, setEntrada] = useState(inicial ?? '');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PublicAnalysis | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [feito, setFeito] = useState<{ em: Date; ms: number } | null>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const [exemplo, setExemplo] = useState('');

  function pickExample(value: string) {
    // Fill only: the check runs when the person presses Verificar, like with their own text.
    setEntrada(value);
    setResult(null);
    setErro(null);
    setFeito(null);
    // After the re-render: the button is disabled while the field is empty.
    requestAnimationFrame(() => submitRef.current?.focus());
  }

  async function verify(text: string) {
    setLoading(true);
    setErro(null);
    setResult(null);
    setFeito(null);
    const t0 = performance.now();
    try {
      const res = await fetch('/api/verificar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entrada: text }),
      });
      const data = await res.json().catch(() => null);
      const valid =
        res.ok &&
        Array.isArray(data?.itens) &&
        typeof data?.registro === 'object' &&
        data.registro !== null &&
        isRisco(data?.geral?.risco) &&
        typeof data?.geral?.lina === 'string' &&
        isStringArray(data?.geral?.motivos) &&
        data.itens.every((i: unknown) => isStringArray((i as { motivos?: unknown } | null)?.motivos));
      if (!valid) {
        setErro(typeof data?.erro === 'string' ? capitalize(data.erro) : FAIL_CLOSED);
        return;
      }
      setResult(data as PublicAnalysis);
      setFeito({ em: new Date(), ms: Math.round(performance.now() - t0) });
    } catch {
      setErro(FAIL_CLOSED);
    } finally {
      setLoading(false);
    }
  }

  // Opened from a seal (/verificar?c=ID): verify right away, once per id.
  const autoRan = useRef<string | null>(null);
  useEffect(() => {
    if (inicial && autoRan.current !== inicial) {
      autoRan.current = inicial;
      setEntrada(inicial);
      void verify(inicial);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inicial]);

  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void verify(entrada);
        }}
      >
        <div className="entrada-head">
          <label htmlFor="entrada" className="muted">
            O que você recebeu
          </label>
          <select
            className="exemplo-select"
            aria-label="Preencher com um exemplo"
            aria-describedby="exemplo-nota"
            value={exemplo}
            disabled={loading}
            onChange={(e) => {
              const v = e.target.value;
              setExemplo(v);
              if (v) pickExample(v);
            }}
          >
            <option value="">Usar um exemplo…</option>
            <optgroup label="Dados reais · consulta ao vivo (RDAP e Receita)">
              {REAL_EXAMPLES.map((ex) => (
                <option key={ex.label} value={ex.value}>
                  {ex.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="Empresa fictícia da demo · Aurora Investimentos">
              {EXAMPLES.map((ex) => (
                <option key={ex.label} value={ex.value}>
                  {ex.label}
                </option>
              ))}
            </optgroup>
          </select>
        </div>
        <textarea
          id="entrada"
          value={entrada}
          maxLength={MAX_CHARS}
          onChange={(e) => {
            setEntrada(e.target.value);
            setExemplo('');
          }}
          placeholder="Ex.: https://www.aurora-investimentos.example/resgate"
        />
        <div className="row" style={{ justifyContent: 'space-between', marginTop: 8 }}>
          <span className="muted" style={{ fontSize: '0.85rem' }}>{entrada.length}/{MAX_CHARS}</span>
          <button ref={submitRef} className="primary" type="submit" disabled={loading || !entrada.trim()}>
            {loading ? 'Verificando…' : 'Verificar'}
          </button>
        </div>
        <p id="exemplo-nota" className="muted exemplo-nota" aria-live="polite">
          {exemplo
            ? EXAMPLES.some((ex) => ex.value === exemplo)
              ? 'Exemplo da empresa fictícia (Aurora): os endereços .example não existem na internet. Clique em Verificar.'
              : 'Exemplo com dados reais: consultado ao vivo no RDAP e na Receita Federal. Clique em Verificar.'
            : ''}
        </p>
      </form>

      <section aria-live="polite">
        {erro && <p className="error">{erro}</p>}
        {result && (
          <>
            <h2>Resultado</h2>
            <div className={`card lina with-pose ${result.geral.risco}`}>
              <LinaPose risco={result.geral.risco} />
              <div>
                <div className="row">
                  <strong>Lina</strong>
                  <span className="module-tag inline">InfoScam Guardian</span>
                  <span className={`chip risk ${result.geral.risco}`}>Mensagem: {RISK_LABEL[result.geral.risco]}</span>
                </div>
                <p className="lina-text">{result.geral.lina}</p>
                {result.geral.motivos.length > 0 && (
                  <ul className="plain motivos">
                    {result.geral.motivos.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            {result.ficticio && (
              <p className="aviso-ficticio" role="note">
                <strong>Dados fictícios da demo.</strong> Parte deste resultado vem da Aurora Investimentos, empresa
                fictícia criada para a demonstração, ou de um endereço <span className="mono">.example</span>, que não
                existe na internet. Para uma consulta ao vivo, use os exemplos de dados reais ou digite um site ou CNPJ de
                verdade.
              </p>
            )}
            {result.mensagem && <p className="muted">{capitalize(result.mensagem)}.</p>}
            {result.itens.map((item, i) => (
              <div className="card item" key={`${item.tipo}-${item.valor}-${i}`}>
                <div className="row">
                  <span className={`chip ${item.veredito}`}>{VERDICT_LABEL[item.veredito]}</span>
                  {item.revogado && <span className="chip risk atencao">REVOGADO</span>}
                  {item.veredito !== 'OFICIAL' && isRisco(item.risco) && (
                    <span className={`chip risk ${item.risco}`}>{RISK_LABEL[item.risco]}</span>
                  )}
                  <span className="muted">{TYPE_LABEL[item.tipo] ?? String(item.tipo)}</span>
                </div>
                <span className="valor">{item.valor}</span>
                {item.veredito === 'OFICIAL' && isComunicado(item.comunicado) && (
                  <div className="comunicado-oficial">
                    <strong>{item.comunicado.titulo}</strong>
                    <p style={{ margin: '4px 0' }}>{item.comunicado.resumo}</p>
                    <span className="muted" style={{ fontSize: '0.85rem' }}>Publicado em: {item.comunicado.canal}</span>
                  </div>
                )}
                <ul className="plain motivos">
                  {item.motivos.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
                {isConsulta(item.consulta) && (
                  <p className="consulta">
                    <span className="consulta-fonte">Consultado em {item.consulta.fonte}:</span> {item.consulta.resumo}
                  </p>
                )}
                {item.veredito === 'NAO_RECONHECIDO' && !item.revogado && (
                  <p className="muted" style={{ fontSize: '0.85rem', margin: '6px 0 0' }}>
                    Não reconhecido neste registro; confirme pelo canal oficial. Isso não prova que é golpe.
                  </p>
                )}
              </div>
            ))}
            <p className="muted" style={{ fontSize: '0.85rem' }}>
              {feito && <>Verificado às {horaFmt.format(feito.em)} ({feito.ms} ms). </>}
              Registro oficial v{result.registro.versao ?? '?'} ·{' '}
              {result.registro.assinatura_valida ? 'assinatura válida' : 'assinatura NÃO confere'}
              {result.registro.assinatura_valida && !result.registro.dentro_da_validade ? ' · fora da validade' : ''}
              {result.registro.valido_ate ? ` · válido até ${validadeFmt.format(new Date(result.registro.valido_ate))}` : ''}
              . Estar no registro prova correspondência com a lista oficial, não que um investimento seja seguro.
            </p>
            {result.geral.risco !== 'baixo' && (
              <ReportButton
                origem="verificar"
                item={result.itens.map((i) => i.valor).join(', ') || 'mensagem suspeita'}
                risco={result.geral.risco}
                resumo={result.geral.motivos.join('; ') || result.geral.lina}
              />
            )}
          </>
        )}
      </section>
    </>
  );
}

const validadeFmt = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'America/Sao_Paulo' });

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
