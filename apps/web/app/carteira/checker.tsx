'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { PublicTxAssessment, Risco, SimRow, TxKind, WalletView } from '@infoscam/core';
import { MAX_TX_DATA_CHARS as MAX_CHARS } from '@infoscam/core/limits';
import { CopyButton } from '../copy-button';
import { LinaPose } from '../lina-pose';
import { ReportButton } from '../report-button';
import { useViewMode } from '../view-mode';

export interface Example {
  slug?: string;
  label: string;
  resumo?: string;
  origem?: 'aurora' | 'real';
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

const ROW_LABEL: Record<SimRow['tipo'], string> = {
  saldo: 'Saldo agora',
  permissao: 'Permissão de gasto',
  operador: 'Permissão sobre coleção',
};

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

function shortAddr(addr: string) {
  return addr.length > 12 ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : addr;
}

/**
 * Ensures permission-only simulations also display an explicit "Saldo agora" comparison row
 * before the "Permissão de gasto" row, matching the UX audit.
 */
function buildDisplayRows(result: PublicTxAssessment, wallet: WalletView): { ativo: string; efeito: string; antes: string; depois: string; changed: boolean }[] {
  const rows: { ativo: string; efeito: string; antes: string; depois: string; changed: boolean }[] = [];
  const hasBalanceRow = result.efeitos.some((e) => e.tipo === 'saldo');
  const firstPerm = result.efeitos.find((e) => e.tipo === 'permissao');

  if (!hasBalanceRow && firstPerm) {
    const tokenSym = firstPerm.ativo.split(/\s+/)[0] ?? '';
    const matchSaldo = wallet.saldos.find((s) => s.ativo.toUpperCase() === tokenSym.toUpperCase());
    const saldoTxt = result.fonte === 'demo' && matchSaldo ? matchSaldo.valor : 'Sem alteração imediata';
    rows.push({
      ativo: tokenSym || 'Saldo da carteira',
      efeito: 'Saldo agora',
      antes: saldoTxt,
      depois: saldoTxt,
      changed: false,
    });
  }

  for (const e of result.efeitos) {
    rows.push({
      ativo: e.ativo,
      efeito: ROW_LABEL[e.tipo] ?? e.tipo,
      antes: e.antes,
      depois: e.depois,
      changed: e.antes !== e.depois,
    });
  }
  return rows;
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
  const featuredSlugs = ['mint-cota', 'aprovacao-ilimitada', 'transferencia'];
  const featured = examples.filter((e) => e.slug && featuredSlugs.includes(e.slug));
  const extraExamples = [...examples.filter((e) => !e.slug || !featuredSlugs.includes(e.slug)), ...liveExamples];
  const allExamples = [...examples, ...liveExamples];

  const initialExample =
    (inicialCenario ? allExamples.find((e) => e.slug === inicialCenario) : undefined) ?? featured[1] ?? featured[0];

  const [selectedKey, setSelectedKey] = useState<string>(initialExample?.slug ?? initialExample?.label ?? '');
  const [selectedLabel, setSelectedLabel] = useState<string>(initialExample?.label ?? '');
  const [selectedResumo, setSelectedResumo] = useState<string>(initialExample?.resumo ?? '');
  const [selectedOrigem, setSelectedOrigem] = useState<'aurora' | 'real'>(initialExample?.origem ?? 'aurora');
  const [selectedBody, setSelectedBody] = useState<unknown>(initialExample?.body ?? null);
  const [isManualEdited, setIsManualEdited] = useState(false);

  const [mode, setMode] = useState<Mode>('chamada');
  const [fonte, setFonte] = useState<Fonte>('demo');
  const [carteira, setCarteira] = useState('');
  const [rede, setRede] = useState('ethereum');
  const [para, setPara] = useState('');
  const [data, setData] = useState('');
  const [valor, setValor] = useState('');
  const [typed, setTyped] = useState('');
  const [selectedSlug, setSelectedSlug] = useState(
    initialExample && !featuredSlugs.includes(initialExample.slug ?? '') ? (initialExample.slug ?? '') : '',
  );
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PublicTxAssessment | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [techOpen, setTechOpen] = useState(isSoc);

  const requestIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const resultSectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setTechOpen(isSoc);
  }, [isSoc]);

  function scrollToResult() {
    requestAnimationFrame(() => {
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      resultSectionRef.current?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
    });
  }

  function invalidateResult() {
    requestIdRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setLoading(false);
    setResult(null);
    setErro(null);
  }

  function fillFields(body: unknown) {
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

  // Initialize form fields from the prepared scenario on mount (never auto-submits).
  const initializedRef = useRef(false);
  useEffect(() => {
    if (!initializedRef.current && initialExample) {
      initializedRef.current = true;
      fillFields(initialExample.body);
    }
    return () => {
      abortRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function selectScenario(ex: Example, fromSelect: boolean) {
    invalidateResult();
    setIsManualEdited(false);
    setSelectedKey(ex.slug ?? ex.label);
    setSelectedLabel(ex.label);
    setSelectedResumo(ex.resumo ?? '');
    setSelectedOrigem(ex.origem ?? 'aurora');
    setSelectedBody(ex.body);
    setSelectedSlug(fromSelect ? (ex.slug ?? ex.label) : '');
    fillFields(ex.body);
  }

  async function submit(body: unknown) {
    const reqId = ++requestIdRef.current;
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;

    setLoading(true);
    setErro(null);
    setResult(null);
    try {
      const res = await fetch('/api/transacao/decodificar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: ac.signal,
        body: JSON.stringify(body),
      });
      const json: unknown = await res.json().catch(() => null);
      if (reqId !== requestIdRef.current) return;
      if (!res.ok || !isAssessment(json)) {
        setErro(isObj(json) && isStr(json.erro) ? capitalize(json.erro) : FAIL_CLOSED);
        scrollToResult();
        return;
      }
      setResult(json);
      scrollToResult();
    } catch {
      if (ac.signal.aborted || reqId !== requestIdRef.current) return;
      setErro(FAIL_CLOSED);
      scrollToResult();
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
        if (abortRef.current === ac) abortRef.current = null;
      }
    }
  }

  function manualBody(): unknown {
    const alvo: Record<string, string> = fonte === 'rede' ? { rede, carteira: carteira.trim() } : { rede: 'sepolia' };
    if (mode === 'assinatura') return { ...alvo, typedData: typed };
    const b: Record<string, string> = { ...alvo, para: para.trim(), data: data.trim() || '0x' };
    if (valor.trim()) b.valor = valor.trim();
    return b;
  }

  const semCarteira = fonte === 'rede' && !carteira.trim();
  const selectorHex = mode === 'chamada' && data.trim().startsWith('0x') && data.trim().length >= 10 ? data.trim().slice(0, 10) : null;
  const displayRows = result ? buildDisplayRows(result, wallet) : [];
  const temPermissaoFutura = Boolean(result?.efeitos.some((e) => e.tipo === 'permissao' || e.tipo === 'operador'));
  const temMovimentoSaldo = Boolean(result?.efeitos.some((e) => e.tipo === 'saldo' && e.antes !== e.depois));
  const linaPose = result ? (result.risco === 'perigo' ? 'alerta' : 'comparando') : isSoc ? 'bracos-cruzados' : 'comparando';

  const preparedPayload = !isManualEdited && selectedBody ? selectedBody : manualBody();
  const canSimulate = !loading && !semCarteira && (mode === 'chamada' ? Boolean(para.trim()) : Boolean(typed.trim()));

  return (
    <div className="stage-narrow">
      <div className="page-head">
        <p className="module-tag">{isSoc ? 'Passo 02 · Assinatura Web3 · SafeSign' : 'Passo 02 · Assinatura Web3'}</p>
        <h1>O que muda se eu assinar?</h1>
      </div>

      {/* Superfície única de preparação: carteira em 1 linha + escolha de cenário + resumo + Simular assinatura */}
      <section className="card work-surface" aria-labelledby="web3-exemplos">
        {isSoc && (
          <div className="soc-status-strip">
            <span>DECODIFICADOR: viem ABI + EIP-712 / Permit2</span>
            <span>SIMULAÇÃO: determinística em memória</span>
            <span>REDE REAL: somente leitura (eth_call)</span>
          </div>
        )}
        <div className="wallet-strip">
          <div className="row" style={{ gap: 8 }}>
            <strong>{wallet.rotulo}</strong>
            <span className="mono muted">{shortAddr(wallet.endereco)}</span>
            <span className="chip pending">Dados fictícios da Aurora</span>
          </div>
          <CopyButton text={wallet.endereco} label="Copiar carteira" />
        </div>

        <div className="entrada-head" style={{ marginTop: 14 }}>
          <div>
            <h2 id="web3-exemplos" style={{ margin: 0, fontSize: '1.05rem' }}>
              Escolha uma solicitação para simular
            </h2>
            <p className="muted" style={{ margin: '2px 0 0', fontSize: '0.84rem' }}>
              Selecionar prepara o pedido abaixo. Clique em <strong>Simular assinatura</strong> para conferir o efeito.
            </p>
          </div>
          <select
            aria-label="Mais exemplos Web3"
            className="exemplo-select"
            value={selectedSlug}
            onChange={(e) => {
              const slug = e.target.value;
              const found = extraExamples.find((ex) => (ex.slug ?? ex.label) === slug);
              if (!found) {
                setSelectedSlug('');
                return;
              }
              selectScenario(found, true);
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

        <div className="row examples" style={{ marginTop: 10 }}>
          {featured.map((ex) => {
            const active = !isManualEdited && selectedKey === (ex.slug ?? ex.label);
            return (
              <button
                key={ex.label}
                type="button"
                className={active ? 'tab active' : 'tab'}
                aria-pressed={active}
                onClick={() => selectScenario(ex, false)}
              >
                {ex.label}
              </button>
            );
          })}
        </div>

        <div className="subpanel" style={{ marginTop: 14 }}>
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
            <strong>{isManualEdited ? 'Solicitação editada manualmente' : `Resumo da solicitação · ${selectedLabel}`}</strong>
            <span className={`chip ${selectedOrigem === 'real' ? 'ok' : 'pending'}`}>
              {selectedOrigem === 'real' ? 'Consulta em rede real' : 'Exemplo fictício da Aurora'}
            </span>
          </div>
          <p className="muted" style={{ margin: '0 0 12px', fontSize: '0.9rem' }}>
            {isManualEdited
              ? 'Os dados hexadecimais ou EIP-712 foram alterados na entrada manual.'
              : selectedResumo || 'Revise os dados da solicitação e clique em Simular assinatura.'}
          </p>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="muted" style={{ fontSize: '0.84rem' }}>
              {fonte === 'rede'
                ? `Rede selecionada: ${REDE_NOME[rede] ?? rede}`
                : isSoc
                  ? `Simulação determinística em ${wallet.rede}`
                  : 'Simulação segura antes de assinar'}
            </span>
            <button
              type="button"
              className="primary"
              disabled={!canSimulate}
              onClick={() => void submit(preparedPayload)}
            >
              {loading ? 'Simulando…' : 'Simular assinatura'}
            </button>
          </div>
        </div>
      </section>

      {/* Parecer da Lina + Tabela Antes / Depois PRIMEIRO + Destino e Reportar DEPOIS */}
      <section ref={resultSectionRef} aria-live="polite" className="lina-stage">
        {!result && !erro && !loading && (
          <div className="card lina with-pose idle">
            <LinaPose pose={linaPose} />
            <div>
              <p className="lina-lead-title">
                Antes de assinar, eu comparo seu saldo atual com o que pode mudar depois.
              </p>
              <p className="muted" style={{ margin: '6px 0 0', fontSize: '0.92rem' }}>
                Clique em <strong>Simular assinatura</strong> acima para ver o quadro Antes / Depois entre saldo agora e
                permissão futura.
              </p>
            </div>
          </div>
        )}

        {loading && (
          <div className="card lina idle">
            <strong>Simulando assinatura…</strong>
            <p className="muted" style={{ margin: '4px 0 0' }}>
              {isSoc
                ? 'Decodificando ABI e simulando saldos e permissões Antes → Depois.'
                : 'Comparando saldo atual e permissões futuras desta solicitação.'}
            </p>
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
                {temPermissaoFutura && !temMovimentoSaldo && result.risco === 'perigo' ? (
                  <>
                    <p className="lina-lead-title">
                      Seu saldo continua igual agora. Essa permissão permitiria que o endereço indicado movimentasse seus
                      ativos depois.
                    </p>
                    <p style={{ margin: '6px 0 0', fontSize: '0.92rem' }}>{result.lina}</p>
                  </>
                ) : (
                  <p className="lina-lead-title">{result.lina}</p>
                )}
                {result.motivos.length > 0 && (
                  <ul className="plain motivos" style={{ marginTop: 8 }}>
                    {result.motivos.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {result.falharia && <p className="error">Esta transação falharia na rede pelos motivos acima.</p>}
            {result.execucao?.recusada && !result.falharia && (
              <p className="error">
                Simulada agora na rede, esta transação seria recusada: {result.execucao.motivo ?? 'execução revertida'}.
              </p>
            )}

            {/* Evidência principal primeiro: Tabela Antes / Depois */}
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
              {displayRows.length === 0 ? (
                <p className="muted" style={{ margin: 0 }}>Nenhum saldo ou permissão da sua carteira muda.</p>
              ) : (
                <div className="table-wrap subpanel" style={{ padding: 0 }}>
                  <table className="sim table-stack-mobile">
                    <thead>
                      <tr>
                        <th>Ativo / Permissão</th>
                        <th>Efeito</th>
                        <th>Antes</th>
                        <th>Depois</th>
                      </tr>
                    </thead>
                    <tbody>
                      {displayRows.map((row, i) => (
                        <tr key={`${row.ativo}-${row.efeito}-${i}`} className={row.changed ? 'changed' : undefined}>
                          <td className="stack-full" data-label="Ativo / Permissão">{row.ativo}</td>
                          <td className="muted nowrap-cell" data-label="Efeito">{row.efeito}</td>
                          <td data-label="Antes">{row.antes}</td>
                          <td data-label="Depois">
                            <strong>{row.depois}</strong>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Destino, endereço completo sob demanda e ação de reportar DEPOIS da comparação */}
            {(result.contrato || result.risco !== 'baixo') && (
              <div className="card">
                {result.contrato && (
                  <div style={{ marginBottom: result.risco !== 'baixo' ? 14 : 0 }}>
                    <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                      <strong>Destino / Contrato: {result.contrato.nome}</strong>
                      <CopyButton text={result.contrato.endereco} label="Copiar endereço" />
                    </div>
                    <details>
                      <summary className="muted" style={{ cursor: 'pointer', fontSize: '0.88rem' }}>
                        Ver endereço completo ({shortAddr(result.contrato.endereco)})
                      </summary>
                      <p style={{ margin: '8px 0 0' }}>
                        <span className="addr-hex">{result.contrato.endereco}</span>
                      </p>
                    </details>
                  </div>
                )}

                {result.risco !== 'baixo' && (
                  <ReportButton
                    origem="carteira"
                    item={result.contrato?.endereco ?? result.funcao ?? result.kind}
                    risco={result.risco}
                    resumo={result.motivos.join('; ') || result.lina}
                  />
                )}
              </div>
            )}
          </>
        )}
      </section>

      {/* Entrada manual e dados técnicos acessíveis por expansão (abertos no modo SOC) */}
      <details
        className="card disclosure"
        open={techOpen}
        onToggle={(e) => setTechOpen(e.currentTarget.open)}
      >
        <summary>{isSoc ? 'Detalhes técnicos (ABI, parâmetros e entrada manual)' : 'Entrada manual e detalhes técnicos'}</summary>
        <div className="disclosure-body">
          {result && (
            <div className="subpanel" style={{ marginBottom: 16 }}>
              <h3 className="card-title">Inspeção da chamada</h3>
              <p className="mono" style={{ margin: '4px 0 8px' }}>
                {result.funcao ?? KIND_FALLBACK[result.kind] ?? 'função não reconhecida'}
                {selectorHex ? ` · seletor ${selectorHex}` : ''}
              </p>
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
                Registro v{result.registro.versao ?? '?'} ·{' '}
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
                onClick={() => {
                  invalidateResult();
                  setFonte('demo');
                  setIsManualEdited(true);
                }}
              >
                Usar carteira fictícia
              </button>
              <button
                type="button"
                aria-pressed={fonte === 'rede'}
                className={fonte === 'rede' ? 'tab active' : 'tab'}
                onClick={() => {
                  invalidateResult();
                  setFonte('rede');
                  setIsManualEdited(true);
                }}
              >
                Consultar endereço real (somente leitura)
              </button>
            </div>
            {fonte === 'rede' && (
              <div className="fields" style={{ marginTop: 12 }}>
                <label>
                  <span className="muted">Endereço público da carteira</span>
                  <input
                    value={carteira}
                    onChange={(e) => {
                      invalidateResult();
                      setIsManualEdited(true);
                      setCarteira(e.target.value);
                    }}
                    placeholder="0x…"
                    spellCheck={false}
                    maxLength={64}
                    className="mono"
                  />
                </label>
                <label>
                  <span className="muted">Rede EVM</span>
                  <select
                    value={rede}
                    onChange={(e) => {
                      invalidateResult();
                      setIsManualEdited(true);
                      setRede(e.target.value);
                    }}
                  >
                    {REDES.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.nome}
                      </option>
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
                onClick={() => {
                  invalidateResult();
                  setIsManualEdited(true);
                  setMode('chamada');
                }}
              >
                Transação (para / data / valor)
              </button>
              <button
                type="button"
                aria-pressed={mode === 'assinatura'}
                className={mode === 'assinatura' ? 'tab active' : 'tab'}
                onClick={() => {
                  invalidateResult();
                  setIsManualEdited(true);
                  setMode('assinatura');
                }}
              >
                Assinatura EIP-712
              </button>
            </div>
            {mode === 'chamada' ? (
              <div className="fields">
                <label>
                  <span className="muted">Para (contrato ou destinatário)</span>
                  <input
                    value={para}
                    onChange={(e) => {
                      invalidateResult();
                      setIsManualEdited(true);
                      setPara(e.target.value);
                    }}
                    placeholder="0x…"
                    spellCheck={false}
                    maxLength={64}
                    className="mono"
                  />
                </label>
                <label>
                  <span className="muted">Data (hexadecimal)</span>
                  <textarea
                    value={data}
                    onChange={(e) => {
                      invalidateResult();
                      setIsManualEdited(true);
                      setData(e.target.value);
                    }}
                    placeholder="0x095ea7b3…"
                    spellCheck={false}
                    maxLength={MAX_CHARS}
                    className="mono"
                  />
                </label>
                <label>
                  <span className="muted">Valor em wei (opcional)</span>
                  <input
                    value={valor}
                    onChange={(e) => {
                      invalidateResult();
                      setIsManualEdited(true);
                      setValor(e.target.value);
                    }}
                    placeholder="0"
                    spellCheck={false}
                    maxLength={80}
                  />
                </label>
              </div>
            ) : (
              <label>
                <span className="muted">JSON EIP-712</span>
                <textarea
                  value={typed}
                  onChange={(e) => {
                    invalidateResult();
                    setIsManualEdited(true);
                    setTyped(e.target.value);
                  }}
                  placeholder='{"primaryType": "Permit", ...}'
                  spellCheck={false}
                  maxLength={MAX_CHARS}
                  className="mono"
                  style={{ minHeight: 160 }}
                />
              </label>
            )}
            <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
              <button
                className="primary"
                type="submit"
                disabled={loading || semCarteira || (mode === 'chamada' ? !para.trim() : !typed.trim())}
              >
                {loading ? 'Simulando…' : 'Simular assinatura'}
              </button>
            </div>
          </form>
        </div>
      </details>

      <aside className="journey-next" aria-label="Próximo passo da jornada">
        <div>
          <p className="journey-next-kicker">Próximo passo · 03 de 04</p>
          <p className="journey-next-desc">
            Depois de proteger quem assina, veja como a correção impede que falhas no servidor exponham dados.
          </p>
        </div>
        <Link href="/laboratorio" className="button-link">
          Ir para Laboratório →
        </Link>
      </aside>
    </div>
  );
}
