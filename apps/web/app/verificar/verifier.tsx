'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { CircuitBreakerSnapshot, Comunicado, EntityType, PublicAnalysis, Risco, Veredito } from '@infoscam/core';
import metricas from '../metricas/metricas.json';
import { LinaPose } from '../lina-pose';
import { ReportButton } from '../report-button';

const MAX_CHARS = 5000;
const FAIL_CLOSED = 'Não foi possível confirmar agora. Não pague nada e procure o canal oficial.';

interface QuickExample {
  id: string;
  label: string;
  value: string;
  simularRegistro?: 'expirado' | 'adulterado';
}

const FEATURED_EXAMPLES: QuickExample[] = [
  { id: 'oficial', label: 'Link oficial (.example)', value: 'https://www.aurora-investimentos.example/resgate' },
  { id: 'phishing', label: 'Golpe phishing (imitação)', value: 'https://aurora-investimentos-resgate.example' },
  { id: 'revogado', label: 'Domínio revogado', value: 'https://portal-antigo-aurora.example/resgate' },
  {
    id: 'adulterado',
    label: 'Assinatura adulterada',
    value: 'https://www.aurora-investimentos.example/resgate',
    simularRegistro: 'adulterado',
  },
];

const MANIFESTO_MORE_EXAMPLES: QuickExample[] = [
  { id: 'incerteza', label: 'Link parecido (Incerteza Honesta)', value: 'https://glina-investimentos.example' },
  { id: 'carteira-oficial', label: 'Carteira oficial', value: '0xE4B5A0590002BC1C9D0E5F4FD98749FFD51D5451' },
  { id: 'sessao', label: 'Código de sessão (IS-482913)', value: 'IS-482913' },
  { id: 'sessao-expirada', label: 'Código de sessão expirado (IS-105377)', value: 'IS-105377' },
  { id: 'comunicado-oficial', label: 'Comunicado oficial (IS-C-2026-001)', value: 'IS-C-2026-001' },
  { id: 'comunicado-falso', label: 'Comunicado falso (IS-C-2026-999)', value: 'IS-C-2026-999' },
  {
    id: 'manifesto-vencido',
    label: 'Manifesto vencido (simulação TTL)',
    value: 'https://www.aurora-investimentos.example/resgate',
    simularRegistro: 'expirado',
  },
  { id: 'cnpj-oficial', label: 'CNPJ oficial (.example)', value: '12.345.678/0001-95' },
  { id: 'cnpj-invalido', label: 'CNPJ inválido', value: '12.345.678/0001-00' },
  { id: 'pix-oficial', label: 'Chave Pix oficial', value: 'pix@aurora-investimentos.example' },
];

/** Real brands, domains and CNPJs: answered live by RDAP and the Receita Federal (BrasilAPI / OpenCNPJ). */
const REAL_EXAMPLES: QuickExample[] = [
  { id: 'real-nubank-site', label: 'Site real do Nubank', value: 'https://www.nubank.com.br' },
  { id: 'real-nubank-cnpj', label: 'CNPJ real (Nubank)', value: '18.236.120/0001-58' },
  { id: 'real-itau-phish', label: 'Link imitando o Itaú', value: 'https://itau-regulariza.xyz/login' },
  {
    id: 'real-nubank-golpe',
    label: 'Golpe usando marca real',
    value:
      'Nubank: seu cartão foi bloqueado por segurança. Regularize hoje em https://nubank-desbloqueio.com e pague a taxa ' +
      'de R$ 89,90 para o CNPJ 18.236.120/0001-58.',
  },
];

const EXTRA_MESSAGES: QuickExample[] = [
  {
    id: 'msg-golpe',
    label: 'Mensagem completa de golpe',
    value:
      'Olá! Aqui é o suporte da Aurora Investimentos. Seu resgate foi bloqueado. Para liberar, acesse ' +
      'https://aurora-investimentos-resgate.example/liberar e pague a taxa de R$ 297,00 para o CNPJ ' +
      '12.345.678/0001-95 pelo Pix suporte@aurora-resgate.example. Prazo: hoje!',
  },
  {
    id: 'msg-seed',
    label: 'Pedido de seed phrase',
    value:
      'Aurora Investimentos: detectamos acesso suspeito. Para proteger seus tokens, informe suas 12 palavras de ' +
      'recuperação respondendo esta mensagem.',
  },
  {
    id: 'msg-pix-copia',
    label: 'Pix copia-e-cola com taxa',
    value:
      'Para desbloquear o saque, pague a taxa de liberação com este Pix copia e cola: ' +
      '00020126360014br.gov.bcb.pix0114+55119123456785204000053039865406297.005802BR5912JOAO P SILVA' +
      '6009SAO PAULO62070503***63047FB7',
  },
  { id: 'msg-pix-cpf', label: 'Pix em CPF para desbloqueio', value: 'Pague a taxa de desbloqueio no Pix 123.456.789-09 e receba hoje.' },
  { id: 'msg-homoglifo', label: 'Link com letra trocada (homóglifo)', value: 'https://аurora-investimentos.example/cadastro' },
  { id: 'msg-vazia', label: 'Texto comum sem risco', value: 'olá, tudo bem?' },
];

const ALL_SELECT_EXAMPLES = [...MANIFESTO_MORE_EXAMPLES, ...REAL_EXAMPLES, ...EXTRA_MESSAGES];

const horaFmt = new Intl.DateTimeFormat('pt-BR', { timeStyle: 'medium', timeZone: 'America/Sao_Paulo' });

type Consulta = { fonte: string; resumo: string };
const isConsulta = (c: unknown): c is Consulta =>
  typeof c === 'object' && c !== null && typeof (c as Consulta).fonte === 'string' && typeof (c as Consulta).resumo === 'string';

const RISK_LABEL: Record<Risco, string> = {
  baixo: 'risco baixo',
  atencao: 'atenção',
  perigo: 'perigo',
};

const RISK_SHORT_LABEL: Record<string, string> = {
  baixo: 'Baixo',
  atencao: 'Atenção',
  perigo: 'Perigo',
};

const isRisco = (r: unknown): r is Risco => r === 'baixo' || r === 'atencao' || r === 'perigo';
const isStringArray = (x: unknown): x is string[] => Array.isArray(x) && x.every((v) => typeof v === 'string');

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

function estadoBadge(veredito: Veredito, revogado?: boolean): { cls: string; texto: string } {
  if (revogado) return { cls: 'chip fail', texto: 'Revogado' };
  if (veredito === 'OFICIAL') return { cls: 'chip OFICIAL', texto: 'Oficial' };
  if (veredito === 'NAO_FOI_POSSIVEL_CONFIRMAR') return { cls: 'chip fail', texto: 'Indisponível' };
  return { cls: 'chip pending', texto: 'Não reconhecido' };
}

export function Verifier({ inicial }: { inicial?: string } = {}) {
  const [entrada, setEntrada] = useState(inicial ?? '');
  const [selectedExtra, setSelectedExtra] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<(PublicAnalysis & { contingencia?: CircuitBreakerSnapshot }) | null>(null);
  const [contingencia, setContingencia] = useState<CircuitBreakerSnapshot | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [feito, setFeito] = useState<{ em: Date; ms: number } | null>(null);

  useEffect(() => {
    fetch('/api/circuit-breaker', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((snap) => {
        if (snap && typeof snap.ativo === 'boolean') setContingencia(snap as CircuitBreakerSnapshot);
      })
      .catch(() => {});
  }, []);

  async function verify(text: string, simularRegistro?: 'expirado' | 'adulterado') {
    setLoading(true);
    setErro(null);
    setResult(null);
    setFeito(null);
    const t0 = performance.now();
    try {
      const res = await fetch('/api/verificar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(simularRegistro ? { entrada: text, simularRegistro } : { entrada: text }),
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
      if (data.contingencia && typeof data.contingencia.ativo === 'boolean') {
        setContingencia(data.contingencia as CircuitBreakerSnapshot);
      }
      setResult(data as PublicAnalysis & { contingencia?: CircuitBreakerSnapshot });
      setFeito({ em: new Date(), ms: Math.round(performance.now() - t0) });
    } catch {
      setErro(FAIL_CLOSED);
    } finally {
      setLoading(false);
    }
  }

  async function restaurarContingencia() {
    const res = await fetch('/api/circuit-breaker', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ acao: 'restaurar' }),
    });
    const snap = await res.json().catch(() => null);
    if (res.ok && snap && typeof snap.ativo === 'boolean') {
      setContingencia(snap as CircuitBreakerSnapshot);
      if (entrada.trim()) void verify(entrada);
    }
  }

  const autoRan = useRef<string | null>(null);
  useEffect(() => {
    if (inicial && autoRan.current !== inicial) {
      autoRan.current = inicial;
      setEntrada(inicial);
      void verify(inicial);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inicial]);

  const destaqueCasos = metricas.casos.slice(0, 6);

  return (
    <>
      {contingencia?.ativo && (
        <div className="contingency-banner" role="alert">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <div>
              <span className="chip fail">Modo de contingência ativo · Circuit Breaker</span>
              <p style={{ margin: '6px 0 0' }}>
                {contingencia.motivo}. Código <span className="mono">{contingencia.canalRevogado?.value ?? 'IS-482913'}</span>{' '}
                revogado preventivamente até confirmação no <Link href="/incidente">Roteiro de 30 min</Link>.
              </p>
            </div>
            <button type="button" onClick={() => void restaurarContingencia()}>
              Restaurar operação normal
            </button>
          </div>
        </div>
      )}

      <div className="quick-toolbar" aria-label="Cenários rápidos de verificação">
        <div className="quick-toolbar-buttons">
          {FEATURED_EXAMPLES.map((ex) => (
            <button
              key={ex.id}
              type="button"
              disabled={loading}
              onClick={() => {
                setSelectedExtra('');
                setEntrada(ex.value);
                void verify(ex.value, ex.simularRegistro);
              }}
            >
              {ex.label}
            </button>
          ))}
        </div>

        <select
          aria-label="Outros cenários e consultas reais"
          className="exemplo-select"
          value={selectedExtra}
          disabled={loading}
          onChange={(e) => {
            const id = e.target.value;
            setSelectedExtra(id);
            const found = ALL_SELECT_EXAMPLES.find((ex) => ex.id === id);
            if (!found) return;
            setEntrada(found.value);
            void verify(found.value, found.simularRegistro);
          }}
        >
          <option value="">Outros cenários ({ALL_SELECT_EXAMPLES.length})</option>
          <optgroup label="Consultas reais ao vivo (RDAP e Receita Federal)">
            {REAL_EXAMPLES.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.label}
              </option>
            ))}
          </optgroup>
          <optgroup label="Cenários do manifesto (.example)">
            {MANIFESTO_MORE_EXAMPLES.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.label}
              </option>
            ))}
          </optgroup>
          <optgroup label="Mensagens completas, Pix e homóglifos">
            {EXTRA_MESSAGES.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.label}
              </option>
            ))}
          </optgroup>
        </select>
      </div>

      <div className="split-screen">
        <div>
          <form
            className="card"
            style={{ marginTop: 0 }}
            onSubmit={(e) => {
              e.preventDefault();
              void verify(entrada);
            }}
          >
            <label htmlFor="entrada" className="muted" style={{ display: 'block', marginBottom: 8 }}>
              Cole um link, carteira, código, Pix, CNPJ ou mensagem completa
            </label>
            <textarea
              id="entrada"
              value={entrada}
              maxLength={MAX_CHARS}
              onChange={(e) => setEntrada(e.target.value)}
              placeholder="Ex.: https://www.aurora-investimentos.example/resgate"
            />
            <div className="row" style={{ justifyContent: 'space-between', marginTop: 12 }}>
              <span className="muted" style={{ fontSize: '0.84rem', fontVariantNumeric: 'tabular-nums' }}>
                {entrada.length}/{MAX_CHARS}
              </span>
              <button className="primary" type="submit" disabled={loading || !entrada.trim()}>
                {loading ? 'Verificando…' : 'Verificar no manifesto'}
              </button>
            </div>
          </form>
        </div>

        <section aria-live="polite">
          {!result && !erro && (
            <div className="card lina with-pose idle" style={{ marginTop: 0 }}>
              <LinaPose pose="explicando" />
              <div>
                <span className="module-tag inline">Lina · InfoScam Guardian</span>
                <p className="lina-text">
                  Escolha um cenário acima ou cole qualquer link ou mensagem: eu confiro a assinatura Ed25519 e retorno se o
                  item é oficial, revogado, não reconhecido ou indisponível.
                </p>
              </div>
            </div>
          )}
          {erro && <p className="error">{erro}</p>}
          {result && (
            <>
              <div className={`card lina with-pose ${result.geral.risco}`} style={{ marginTop: 0 }}>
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
                  fictícia criada para demonstração, ou de endereço <span className="mono">.example</span>.
                </p>
              )}
              {result.mensagem && <p className="muted">{capitalize(result.mensagem)}.</p>}
              {result.itens.map((item, i) => {
                const badge = estadoBadge(item.veredito, item.revogado);
                return (
                  <div className="card item" key={`${item.tipo}-${item.valor}-${i}`}>
                    <div className="row">
                      <span className={badge.cls}>{badge.texto}</span>
                      {item.veredito !== 'OFICIAL' && !item.revogado && isRisco(item.risco) && (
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
                        Incerteza honesta: não reconhecido neste registro; confirme pelo canal oficial (não afirmamos golpe sem
                        prova).
                      </p>
                    )}
                    {item.veredito === 'NAO_FOI_POSSIVEL_CONFIRMAR' && (
                      <p className="error" style={{ fontSize: '0.85rem', margin: '6px 0 0' }}>
                        Não foi possível validar a assinatura ou validade do manifesto. Selo oficial bloqueado — confirme no app
                        oficial.
                      </p>
                    )}
                  </div>
                );
              })}
              <p className="muted" style={{ fontSize: '0.85rem' }}>
                {feito && <>Verificado às {horaFmt.format(feito.em)} ({feito.ms} ms). </>}
                Manifesto oficial v{result.registro.versao ?? '?'} ·{' '}
                {result.registro.assinatura_valida ? 'assinatura Ed25519 válida' : 'assinatura NÃO confere'}
                {result.registro.assinatura_valida && !result.registro.dentro_da_validade ? ' · fora da validade (TTL)' : ''}
                {result.registro.valido_ate ? ` · válido até ${validadeFmt.format(new Date(result.registro.valido_ate))}` : ''}.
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
      </div>

      <section className="home-section" aria-labelledby="matriz-verificar-title">
        <div className="section-head">
          <div>
            <h2 id="matriz-verificar-title" style={{ margin: 0 }}>
              Matriz de acurácia e falsos positivos ({metricas.faixaExata.total} casos)
            </h2>
            <p style={{ marginTop: 4 }}>Amostra dos cenários calibrados no conjunto de avaliação automática.</p>
          </div>
          <div className="row">
            <span className="chip ok">Detecção: {metricas.deteccaoPct}% (meta ≥ {metricas.meta.deteccaoMinPct}%)</span>
            <span className="chip pending">
              Falsos positivos: {metricas.falsosPositivosPct}% (meta ≤ {metricas.meta.falsosPositivosMaxPct}%)
            </span>
          </div>
        </div>
        <div className="card table-wrap" style={{ padding: 0, marginTop: 0 }}>
          <table className="sim table-stack-mobile">
            <thead>
              <tr>
                <th>Caso testado</th>
                <th>Esperado</th>
                <th>Obtido</th>
              </tr>
            </thead>
            <tbody>
              {destaqueCasos.map((c) => (
                <tr key={c.id}>
                  <td className="stack-full" data-label="Caso testado">{c.descricao}</td>
                  <td className="nowrap-cell" data-label="Esperado">
                    <span className={`chip risk ${c.esperado}`}>{RISK_SHORT_LABEL[c.esperado] ?? c.esperado}</span>
                  </td>
                  <td className="nowrap-cell" data-label="Obtido">
                    <span className={`chip risk ${c.obtido}`}>{RISK_SHORT_LABEL[c.obtido] ?? c.obtido}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted" style={{ marginTop: 10, fontSize: '0.875rem' }}>
          <Link href="/metricas">Ver matriz completa ({metricas.faixaExata.total} casos + casos-limite) →</Link>
        </p>
      </section>
    </>
  );
}

const validadeFmt = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'America/Sao_Paulo' });

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
