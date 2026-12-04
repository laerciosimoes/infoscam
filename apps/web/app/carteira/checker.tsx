'use client';

import { useEffect, useRef, useState } from 'react';
import type { PublicTxAssessment, Risco, TxKind, WalletView } from '@infoscam/core';
import { MAX_TX_DATA_CHARS as MAX_CHARS } from '@infoscam/core/limits';
import { CopyButton } from '../copy-button';
import { LinaPose } from '../lina-pose';
import { ReportButton } from '../report-button';
import { useViewMode } from '../view-mode';

export interface Example {
  slug?: string;
  label: string;
  body: unknown;
}

type Mode = 'chamada' | 'assinatura';
type Fonte = 'demo' | 'rede';

const REDES: { id: string; nome: string }[] = [
  { id: 'ethereum', nome: 'Ethereum' },
  { id: 'base', nome: 'Base' },
  { id: 'polygon', nome: 'Polygon' },
  { id: 'arbitrum', nome: 'Arbitrum One' },
  { id: 'sepolia', nome: 'Sepolia (teste)' },
];
const REDE_NOME: Record<string, string> = Object.fromEntries(REDES.map((r) => [r.id, r.nome]));

const FAIL_CLOSED = 'Não foi possível analisar agora. Não assine nada e confirme pelo canal oficial.';

const RISK_LABEL: Record<Risco, string> = {
  baixo: 'Risco baixo',
  atencao: 'Atenção',
  perigo: 'Perigo',
};

const ROW_LABEL = {
  saldo: 'Saldo imediato',
  permissao: 'Permissão futura',
  operador: 'Operador de coleção',
} as const;

const KIND_FALLBACK: Partial<Record<TxKind, string>> = {
  vazia: 'sem dados',
  desconhecida: 'função não reconhecida',
  transferencia_nativa: 'transferência simples (sem função)',
};

const isRisco = (r: unknown): r is Risco => r === 'baixo' || r === 'atencao' || r === 'perigo';
const isStr = (x: unknown): x is string => typeof x === 'string';
const isStringArray = (x: unknown): x is string[] => Array.isArray(x) && x.every(isStr);
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

function isAssessment(d: unknown): d is PublicTxAssessment {
  if (!isObj(d)) return false;
  return (
    isRisco(d.risco) &&
    isStr(d.lina) &&
    isStringArray(d.motivos) &&
    (d.funcao === null || isStr(d.funcao)) &&
    Array.isArray(d.parametros) &&
    d.parametros.every((p) => isObj(p) && isStr(p.nome) && isStr(p.tipo) && isStr(p.valor)) &&
    Array.isArray(d.efeitos) &&
    d.efeitos.every((e) => isObj(e) && isStr(e.ativo) && isStr(e.antes) && isStr(e.depois) && isStr(e.tipo)) &&
    (d.contrato === null || (isObj(d.contrato) && isStr(d.contrato.endereco) && isStr(d.contrato.nome))) &&
    typeof d.falharia === 'boolean' &&
    isObj(d.registro)
  );
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function WalletChecker({
  wallet,
  examples,
  liveExamples = [],
  inicialCenario,
}: {
  wallet: WalletView;
  examples: Example[];
  liveExamples?: Example[];
  inicialCenario?: string;
}) {
  const { isSoc } = useViewMode();
  const [mode, setMode] = useState<Mode>('chamada');
  const [fonte, setFonte] = useState<Fonte>('demo');
  const [carteira, setCarteira] = useState('');
  const [rede, setRede] = useState('ethereum');
  const [para, setPara] = useState('');
  const [data, setData] = useState('');
  const [valor, setValor] = useState('');
  const [typed, setTyped] = useState('');
  const [selectedSlug, setSelectedSlug] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PublicTxAssessment | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  async function submit(body: unknown) {
    setLoading(true);
    setErro(null);
    setResult(null);
    try {
      const res = await fetch('/api/transacao/decodificar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json: unknown = await res.json().catch(() => null);
      if (!res.ok || !isAssessment(json)) {
        setErro(isObj(json) && isStr(json.erro) ? capitalize(json.erro) : FAIL_CLOSED);
        return;
      }
      setResult(json);
    } catch {
      setErro(FAIL_CLOSED);
    } finally {
      setLoading(false);
    }
  }

  function fill(body: unknown) {
    if (isObj(body) && isStr(body.carteira)) {
      setFonte('rede');
      setCarteira(body.carteira);
      if (isStr(body.rede)) setRede(body.rede);
    } else {
      setFonte('demo');
    }
    if (isObj(body) && 'typedData' in body) {
      setMode('assinatura');
      setTyped(JSON.stringify(body.typedData, null, 2));
    } else if (isObj(body)) {
      setMode('chamada');
      setPara(isStr(body.para) ? body.para : '');
      setData(isStr(body.data) ? body.data : '');
      setValor(isStr(body.valor) ? body.valor : '');
    }
  }

  const autoRan = useRef<string | null>(null);
  useEffect(() => {
    if (!inicialCenario || autoRan.current === inicialCenario) return;
    const found = examples.find((e) => e.slug === inicialCenario);
    if (found) {
      autoRan.current = inicialCenario;
      setSelectedSlug(found.slug ?? '');
      fill(found.body);
      void submit(found.body);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inicialCenario]);

  function manualBody(): unknown {
    const alvo: Record<string, string> = fonte === 'rede' ? { rede, carteira: carteira.trim() } : { rede: 'sepolia' };
    if (mode === 'assinatura') return { ...alvo, typedData: typed };
    const b: Record<string, string> = { ...alvo, para: para.trim(), data: data.trim() || '0x' };
    if (valor.trim()) b.valor = valor.trim();
    return b;
  }

  const featuredSlugs = ['mint-cota', 'aprovacao-ilimitada', 'transferencia'];
  const featured = examples.filter((e) => e.slug && featuredSlugs.includes(e.slug));
  const extraExamples = [...examples.filter((e) => !e.slug || !featuredSlugs.includes(e.slug)), ...liveExamples];

  const semCarteira = fonte === 'rede' && !carteira.trim();
  const selectorHex = mode === 'chamada' && data.trim().startsWith('0x') && data.trim().length >= 10 ? data.trim().slice(0, 10) : null;

  const temPermissaoFutura = Boolean(result?.efeitos.some((e) => e.tipo === 'permissao' || e.tipo === 'operador'));
  const temMovimentoSaldo = Boolean(result?.efeitos.some((e) => e.tipo === 'saldo' && e.antes !== e.depois));
  const linaPose = result ? (result.risco === 'perigo' ? 'alerta' : 'comparando') : isSoc ? 'bracos-cruzados' : 'comparando';

  return (
    <div className="stage-narrow">
      <div className="page-head">
        <p className="module-tag">Assinatura Web3 · SafeSign</p>
        <h1>O que muda se eu assinar?</h1>
      </div>

      {/* 3 exemplos de um clique + seletor */}
      <section className="card" aria-labelledby="web3-exemplos">
        <div className="entrada-head">
          <div>
            <h2 id="web3-exemplos" style={{ margin: 0, fontSize: '1.05rem' }}>
              Testar com um exemplo
            </h2>
            <p className="muted" style={{ margin: '2px 0 0', fontSize: '0.84rem' }}>
              {wallet.rotulo} · dados fictícios em {wallet.rede}
            </p>
          </div>
          <select
            aria-label="Mais exemplos Web3"
            className="exemplo-select"
            value={selectedSlug}
            disabled={loading}
            onChange={(e) => {
              const slug = e.target.value;
              setSelectedSlug(slug);
              const found = extraExamples.find((ex) => (ex.slug ?? ex.label) === slug);
              if (!found) return;
              fill(found.body);
              void submit(found.body);
            }}
          >
            <option value="">Mais exemplos ({extraExamples.length})</option>
            {extraExamples.map((ex) => (
              <option key={ex.slug ?? ex.label} value={ex.slug ?? ex.label}>
                {ex.label}
              </option>
            ))}
          </select>
        </div>

        <div className="row examples" style={{ marginTop: 12 }}>
          {featured.map((ex) => (
            <button
              key={ex.label}
              type="button"
              disabled={loading}
              onClick={() => {
                setSelectedSlug('');
                fill(ex.body);
                void submit(ex.body);
              }}
            >
              {ex.label}
            </button>
          ))}
        </div>
      </section>

      {/* Parecer da Lina + Quadro Antes / Depois */}
      <section aria-live="polite" className="lina-stage">
        {!result && !erro && (
          <div className="card lina with-pose idle">
            <LinaPose pose={linaPose} />
            <div>
              <p className="lina-lead-title">
                Antes de assinar, eu comparo o estado atual da carteira com o que pode mudar depois.
              </p>
              <p className="muted" style={{ margin: '6px 0 0', fontSize: '0.92rem' }}>
                Escolha um dos três cenários acima para ver a diferença entre gasto imediato de saldo e autorização futura
                sobre seus tokens.
              </p>
            </div>
          </div>
        )}

        {loading && (
          <div className="card lina idle">
            <strong>Verificando…</strong>
            <p className="muted" style={{ margin: '4px 0 0' }}>Decodificando ABI e simulando saldos Antes → Depois.</p>
          </div>
        )}

        {erro && (
          <div className="card lina perigo">
            <p className="error" style={{ margin: 0 }}>{erro}</p>
          </div>
        )}

        {result && (
          <>
            <div className={`card lina with-pose ${result.risco}`}>
              <LinaPose pose={linaPose} />
              <div>
                <div className="row" style={{ marginBottom: 6 }}>
                  <span className={`chip risk ${result.risco}`}>{RISK_LABEL[result.risco]}</span>
                  {result.fonte === 'demo' && <span className="chip pending">Carteira fictícia da demo</span>}
                </div>
                <p className="lina-lead-title">{result.lina}</p>
                {temPermissaoFutura && !temMovimentoSaldo && (
                  <p style={{ margin: '6px 0 0', fontSize: '0.92rem' }}>
                    <strong>Saldo imediato vs. permissão futura:</strong> seu saldo continua igual agora. Essa autorização
                    permitiria que o endereço indicado movimentasse seus ativos depois.
                  </p>
                )}
                {result.motivos.length > 0 && (
                  <ul className="plain motivos" style={{ marginTop: 8 }}>
                    {result.motivos.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                )}
                {result.risco !== 'baixo' && (
                  <div style={{ marginTop: 12 }}>
                    <ReportButton
                      origem="carteira"
                      item={result.contrato?.endereco ?? result.funcao ?? result.kind}
                      risco={result.risco}
                      resumo={result.motivos.join('; ') || result.lina}
                    />
                  </div>
                )}
              </div>
            </div>

            {result.falharia && <p className="error">Esta transação falharia na rede pelos motivos acima.</p>}
            {result.execucao?.recusada && !result.falharia && (
              <p className="error">Simulada agora na rede, esta transação seria recusada: {result.execucao.motivo ?? 'execução revertida'}.</p>
            )}

            <div className="card">
              <div className="row" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
                <h2 className="card-title" style={{ margin: 0 }}>
                  Antes / Depois ({result.fonte === 'rede' ? REDE_NOME[result.rede] ?? result.rede : 'Carteira fictícia'})
                </h2>
                {result.contrato && (
                  <span className={`chip ${result.contrato.oficial ? 'OFICIAL' : 'NAO_RECONHECIDO'}`}>
                    {result.contrato.oficial ? 'Contrato oficial' : 'Contrato não reconhecido'}
                  </span>
                )}
              </div>
              {result.efeitos.length === 0 ? (
                <p className="muted" style={{ margin: 0 }}>Nenhum saldo ou permissão da sua carteira muda.</p>
              ) : (
                <div className="table-wrap subpanel" style={{ padding: 0 }}>
                  <table className="sim table-stack-mobile">
                    <thead>
                      <tr>
                        <th>Ativo</th>
                        <th>Efeito</th>
                        <th>Antes</th>
                        <th>Depois</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.efeitos.map((e, i) => (
                        <tr key={`${e.ativo}-${i}`} className={e.antes !== e.depois ? 'changed' : undefined}>
                          <td className="stack-full" data-label="Ativo">{e.ativo}</td>
                          <td className="muted nowrap-cell" data-label="Efeito">
                            {ROW_LABEL[e.tipo as keyof typeof ROW_LABEL] ?? e.tipo}
                          </td>
                          <td data-label="Antes">{e.antes}</td>
                          <td data-label="Depois">
                            <strong>{e.depois}</strong>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </section>

      {/* Detalhes técnicos + entrada hexadecimal manual (aberto automaticamente no modo SOC e Engenharia) */}
      <details className="card disclosure" open={isSoc}>
        <summary>Detalhes técnicos (ABI, parâmetros e entrada manual)</summary>
        <div className="disclosure-body">
          {result && (
            <div className="subpanel" style={{ marginBottom: 16 }}>
              <h3 className="card-title">Inspeção da chamada</h3>
              <p className="mono" style={{ margin: '4px 0 8px' }}>
                {result.funcao ?? KIND_FALLBACK[result.kind] ?? 'função não reconhecida'}
                {selectorHex ? ` · seletor ${selectorHex}` : ''}
              </p>
              {result.contrato && (
                <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                  <div>
                    <strong>{result.contrato.nome}</strong>
                    <div>
                      <span className="addr-hex">{result.contrato.endereco}</span>
                    </div>
                  </div>
                  <CopyButton text={result.contrato.endereco} label="Copiar contrato" />
                </div>
              )}
              {result.parametros.length > 0 && (
                <dl className="kv">
                  {result.parametros.map((p) => (
                    <div key={p.nome} style={{ display: 'contents' }}>
                      <dt>
                        {p.nome} <span className="muted">({p.tipo})</span>
                      </dt>
                      <dd className={p.tipo === 'address' ? 'mono' : undefined}>{p.valor}</dd>
                    </div>
                  ))}
                </dl>
              )}
              <p className="muted" style={{ margin: '10px 0 0', fontSize: '0.84rem' }}>
                Manifesto v{result.registro.versao ?? '?'} ·{' '}
                {result.registro.assinatura_valida ? 'assinatura Ed25519 válida' : 'assinatura inválida'} ·{' '}
                {result.fonte === 'rede' ? `bloco ${result.bloco ?? '?'}` : 'simulação em memória'}
              </p>
            </div>
          )}

          <div className="subpanel" style={{ marginBottom: 14 }}>
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
              <strong>Carteira padrão: {wallet.rotulo}</strong>
              <CopyButton text={wallet.endereco} label="Copiar endereço" />
            </div>
            <p style={{ margin: '0 0 10px' }}>
              <span className="addr-hex">{wallet.endereco}</span>
            </p>
            <div className="row" role="group" aria-label="Origem da carteira">
              <button
                type="button"
                aria-pressed={fonte === 'demo'}
                className={fonte === 'demo' ? 'tab active' : 'tab'}
                onClick={() => setFonte('demo')}
              >
                Usar carteira fictícia
              </button>
              <button
                type="button"
                aria-pressed={fonte === 'rede'}
                className={fonte === 'rede' ? 'tab active' : 'tab'}
                onClick={() => setFonte('rede')}
              >
                Consultar endereço real (somente leitura)
              </button>
            </div>
            {fonte === 'rede' && (
              <div className="fields" style={{ marginTop: 12 }}>
                <label>
                  <span className="muted">Endereço público da carteira</span>
                  <input value={carteira} onChange={(e) => setCarteira(e.target.value)} placeholder="0x…" spellCheck={false} maxLength={64} className="mono" />
                </label>
                <label>
                  <span className="muted">Rede EVM</span>
                  <select value={rede} onChange={(e) => setRede(e.target.value)}>
                    {REDES.map((r) => (
                      <option key={r.id} value={r.id}>{r.nome}</option>
                    ))}
                  </select>
                </label>
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit(manualBody());
            }}
          >
            <div className="row" role="group" aria-label="Formato do pedido" style={{ marginBottom: 10 }}>
              <button
                type="button"
                aria-pressed={mode === 'chamada'}
                className={mode === 'chamada' ? 'tab active' : 'tab'}
                onClick={() => setMode('chamada')}
              >
                Transação (para / data / valor)
              </button>
              <button
                type="button"
                aria-pressed={mode === 'assinatura'}
                className={mode === 'assinatura' ? 'tab active' : 'tab'}
                onClick={() => setMode('assinatura')}
              >
                Assinatura EIP-712
              </button>
            </div>
            {mode === 'chamada' ? (
              <div className="fields">
                <label>
                  <span className="muted">Para (contrato ou destinatário)</span>
                  <input value={para} onChange={(e) => setPara(e.target.value)} placeholder="0x…" spellCheck={false} maxLength={64} className="mono" />
                </label>
                <label>
                  <span className="muted">Data (hexadecimal)</span>
                  <textarea value={data} onChange={(e) => setData(e.target.value)} placeholder="0x095ea7b3…" spellCheck={false} maxLength={MAX_CHARS} className="mono" />
                </label>
                <label>
                  <span className="muted">Valor em wei (opcional)</span>
                  <input value={valor} onChange={(e) => setValor(e.target.value)} placeholder="0" spellCheck={false} maxLength={80} />
                </label>
              </div>
            ) : (
              <label>
                <span className="muted">JSON EIP-712</span>
                <textarea value={typed} onChange={(e) => setTyped(e.target.value)} placeholder='{"primaryType": "Permit", ...}' spellCheck={false} maxLength={MAX_CHARS} className="mono" style={{ minHeight: 160 }} />
              </label>
            )}
            <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
              <button
                className="primary"
                type="submit"
                disabled={loading || semCarteira || (mode === 'chamada' ? !para.trim() : !typed.trim())}
              >
                {loading ? 'Verificando…' : 'Simular antes de assinar'}
              </button>
            </div>
          </form>
        </div>
      </details>
    </div>
  );
}
