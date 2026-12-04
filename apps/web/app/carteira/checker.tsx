'use client';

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
 * before the "Permissão de gasto" row, reading values from the active scenario.
 */
function normalizePermissionText(value: string): string {
  return value.replace(/\bilimitado\b/gi, (m) => (m.charAt(0) === 'I' ? 'Ilimitada' : 'ilimitada'));
}

function buildDisplayRows(
  result: PublicTxAssessment,
  wallet: WalletView,
): { ativo: string; efeito: string; antes: string; depois: string; changed: boolean }[] {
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
    const antes = normalizePermissionText(e.antes);
    const depois = normalizePermissionText(e.depois);
    rows.push({
      ativo: e.ativo,
      efeito: ROW_LABEL[e.tipo] ?? e.tipo,
      antes,
      depois,
      changed: antes !== depois,
    });
  }
  return rows;
}

function buildWalletLinaSummary(
  result: PublicTxAssessment,
  displayRows: { ativo: string; efeito: string; antes: string; depois: string; changed: boolean }[],
): string {
  const permEffect = result.efeitos.find((e) => e.tipo === 'permissao' || e.tipo === 'operador');
  const hasBalanceEffect = result.efeitos.some((e) => e.tipo === 'saldo');
  const isUnlimited = permEffect ? /ilimitad/i.test(permEffect.depois) : false;

  if (permEffect && isUnlimited && !hasBalanceEffect) {
    const saldoRow = displayRows.find((r) => r.efeito === 'Saldo agora');
    const saldoTxt = saldoRow && saldoRow.depois !== 'Sem alteração imediata' ? saldoRow.depois : null;
    const tokenSym = permEffect.ativo.split(/\s+/)[0] || 'ativos';
    if (saldoTxt) {
      return `Seu saldo continuaria em ${saldoTxt}. Se você assinar, este endereço poderá movimentar seus ${tokenSym} até você cancelar a permissão.`;
    }
    return `Seu saldo não mudaria agora. Se você assinar, este endereço poderá movimentar seus ${tokenSym} até você cancelar a permissão.`;
  }

  return result.lina;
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
  const { walletDraft, setWalletDraft, demoTourActive, startDemoTour } = useViewMode();
  const featuredSlugs = ['mint-cota', 'aprovacao-ilimitada', 'transferencia'];
  const featured = examples.filter((e) => e.slug && featuredSlugs.includes(e.slug));
  const extraExamples = [...examples.filter((e) => !e.slug || !featuredSlugs.includes(e.slug)), ...liveExamples];
  const allExamples = [...examples, ...liveExamples];

  const paramExample = inicialCenario ? allExamples.find((e) => e.slug === inicialCenario) : undefined;
  const fallbackExample = paramExample ?? featured[1] ?? featured[0];
  const useRestored = !paramExample && walletDraft !== null;

  const [selectedKey, setSelectedKey] = useState<string>(
    useRestored ? walletDraft.selectedKey : (fallbackExample?.slug ?? fallbackExample?.label ?? ''),
  );
  const [selectedLabel, setSelectedLabel] = useState<string>(
    useRestored ? walletDraft.selectedLabel : (fallbackExample?.label ?? ''),
  );
  const [selectedResumo, setSelectedResumo] = useState<string>(
    useRestored ? walletDraft.selectedResumo : (fallbackExample?.resumo ?? ''),
  );
  const [selectedOrigem, setSelectedOrigem] = useState<'aurora' | 'real'>(
    useRestored ? walletDraft.selectedOrigem : (fallbackExample?.origem ?? 'aurora'),
  );
  const [selectedBody, setSelectedBody] = useState<unknown>(
    useRestored ? walletDraft.selectedBody : (fallbackExample?.body ?? null),
  );
  const [isManualEdited, setIsManualEdited] = useState(useRestored ? walletDraft.isManualEdited : false);

  const [mode, setMode] = useState<Mode>(useRestored ? walletDraft.mode : 'chamada');
  const [fonte, setFonte] = useState<Fonte>(useRestored ? walletDraft.fonte : 'demo');
  const [carteira, setCarteira] = useState(useRestored ? walletDraft.carteira : '');
  const [rede, setRede] = useState(useRestored ? walletDraft.rede : 'ethereum');
  const [para, setPara] = useState(useRestored ? walletDraft.para : '');
  const [data, setData] = useState(useRestored ? walletDraft.data : '');
  const [valor, setValor] = useState(useRestored ? walletDraft.valor : '');
  const [typed, setTyped] = useState(useRestored ? walletDraft.typed : '');
  const [selectedSlug, setSelectedSlug] = useState(
    useRestored
      ? walletDraft.selectedSlug
      : fallbackExample && !featuredSlugs.includes(fallbackExample.slug ?? '')
        ? (fallbackExample.slug ?? '')
        : '',
  );
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PublicTxAssessment | null>(useRestored ? walletDraft.result : null);
  const [erro, setErro] = useState<string | null>(null);

  const requestIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const resultSectionRef = useRef<HTMLElement>(null);

  function scrollToResult() {
    requestAnimationFrame(() => {
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      resultSectionRef.current?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
    });
  }

  function computeFields(body: unknown) {
    const next: {
      fonte: Fonte;
      carteira: string;
      rede: string;
      mode: Mode;
      typed: string;
      para: string;
      data: string;
      valor: string;
    } = {
      fonte: 'demo',
      carteira: '',
      rede: 'ethereum',
      mode: 'chamada',
      typed: '',
      para: '',
      data: '',
      valor: '',
    };
    if (isObj(body) && isStr(body.carteira)) {
      next.fonte = 'rede';
      next.carteira = body.carteira;
      if (isStr(body.rede)) next.rede = body.rede;
    }
    if (isObj(body) && 'typedData' in body) {
      next.mode = 'assinatura';
      next.typed = JSON.stringify(body.typedData, null, 2);
    } else if (isObj(body)) {
      next.mode = 'chamada';
      next.para = isStr(body.para) ? body.para : '';
      next.data = isStr(body.data) ? body.data : '';
      next.valor = isStr(body.valor) ? body.valor : '';
    }
    return next;
  }

  function applyComputedFields(f: ReturnType<typeof computeFields>) {
    setFonte(f.fonte);
    setCarteira(f.carteira);
    setRede(f.rede);
    setMode(f.mode);
    setTyped(f.typed);
    setPara(f.para);
    setData(f.data);
    setValor(f.valor);
  }

  // Initialize form fields from prepared scenario on first load (never auto-submits).
  const initializedRef = useRef(false);
  useEffect(() => {
    if (!initializedRef.current) {
      initializedRef.current = true;
      if (!useRestored && fallbackExample) {
        const f = computeFields(fallbackExample.body);
        applyComputedFields(f);
        setWalletDraft({
          selectedKey: fallbackExample.slug ?? fallbackExample.label,
          selectedLabel: fallbackExample.label,
          selectedResumo: fallbackExample.resumo ?? '',
          selectedOrigem: fallbackExample.origem ?? 'aurora',
          selectedBody: fallbackExample.body,
          isManualEdited: false,
          selectedSlug: !featuredSlugs.includes(fallbackExample.slug ?? '') ? (fallbackExample.slug ?? '') : '',
          ...f,
          result: null,
        });
      }
    }
    return () => {
      abortRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist draft edits in memory across area switches.
  useEffect(() => {
    if (!initializedRef.current) return;
    setWalletDraft({
      selectedKey,
      selectedLabel,
      selectedResumo,
      selectedOrigem,
      selectedBody,
      isManualEdited,
      mode,
      fonte,
      carteira,
      rede,
      para,
      data,
      valor,
      typed,
      selectedSlug,
      result,
    });
  }, [
    selectedKey,
    selectedLabel,
    selectedResumo,
    selectedOrigem,
    selectedBody,
    isManualEdited,
    mode,
    fonte,
    carteira,
    rede,
    para,
    data,
    valor,
    typed,
    selectedSlug,
    result,
    setWalletDraft,
  ]);

  function invalidateResult() {
    requestIdRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setLoading(false);
    setResult(null);
    setErro(null);
  }

  function selectScenario(ex: Example, fromSelect: boolean) {
    invalidateResult();
    setIsManualEdited(false);
    setSelectedKey(ex.slug ?? ex.label);
    setSelectedLabel(ex.label);
    setSelectedResumo(ex.resumo ?? '');
    setSelectedOrigem(ex.origem ?? 'aurora');
    setSelectedBody(ex.body);
    setSelectedSlug(fromSelect ? (ex.slug ?? ex.label) : '');
    applyComputedFields(computeFields(ex.body));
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
  const linaSummary = result ? buildWalletLinaSummary(result, displayRows) : null;
  const permParam = result?.parametros.find((p) => p.nome === 'spender' || p.nome === 'operator');
  const transferParam = result?.parametros.find((p) => p.nome === 'to' || p.nome === 'recipient' || p.nome === 'destino');
  const receiverAddr = permParam?.valor ?? transferParam?.valor ?? null;
  const receiverTitle = permParam ? 'Quem recebe a permissão' : 'Destinatário';
  const linaPose = result ? (result.risco === 'perigo' ? 'alerta' : 'comparando') : 'comparando';

  const preparedPayload = !isManualEdited && selectedBody ? selectedBody : manualBody();
  const canSimulate = !loading && !semCarteira && (mode === 'chamada' ? Boolean(para.trim()) : Boolean(typed.trim()));

  return (
    <div className="stage-narrow">
      <div className="page-head">
        <p className="module-tag">Investidor · Simular assinatura</p>
        <h1>O que muda se eu assinar?</h1>
      </div>

      {/* Superfície de preparação: carteira fictícia em 1 linha + escolha de pedido + Simular assinatura */}
      <section className="card work-surface" aria-labelledby="web3-exemplos">
        <div className="wallet-strip">
          <div className="row" style={{ gap: 8 }}>
            <strong>{wallet.rotulo}</strong>
            <span className="mono muted">{shortAddr(wallet.endereco)}</span>
            <span className="chip pending">Carteira fictícia da demonstração</span>
          </div>
          <CopyButton text={wallet.endereco} label="Copiar carteira" />
        </div>

        <div className="entrada-head" style={{ marginTop: 14 }}>
          <div>
            <h2 id="web3-exemplos" style={{ margin: 0, fontSize: '1.05rem' }}>
              Escolha uma solicitação para preparar
            </h2>
            <p className="muted" style={{ margin: '2px 0 0', fontSize: '0.84rem' }}>
              Selecionar prepara o pedido. Clique em <strong>Simular assinatura</strong> para conferir os efeitos.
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
              ? 'Os dados hexadecimais ou EIP-712 foram editados manualmente abaixo.'
              : selectedResumo || 'Revise os dados da solicitação e clique em Simular assinatura.'}
          </p>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="muted" style={{ fontSize: '0.84rem' }}>
              {fonte === 'rede' ? `Rede selecionada: ${REDE_NOME[rede] ?? rede}` : 'Simulação segura antes de assinar'}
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

      {/* Fala da Lina + Tabela Antes / Depois ANTES do destino e da ação de reporte */}
      <section ref={resultSectionRef} aria-live="polite" className="lina-stage">
        {!result && !erro && !loading && (
          <div className="card lina with-pose idle">
            <LinaPose pose={linaPose} />
            <div>
              <p className="lina-lead-title">
                <strong>Lina:</strong> Antes de assinar, eu comparo o saldo atual da carteira com o que pode mudar depois.
              </p>
              <p className="muted" style={{ margin: '6px 0 0', fontSize: '0.92rem' }}>
                Clique em <strong>Simular assinatura</strong> acima para distinguir gasto imediato de permissão futura.
              </p>
            </div>
          </div>
        )}

        {loading && (
          <div className="card lina idle">
            <strong>Simulando assinatura…</strong>
            <p className="muted" style={{ margin: '4px 0 0' }}>
              Comparando saldo agora e permissões futuras desta solicitação.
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
                <p className="lina-lead-title">
                  <strong>Lina:</strong> {linaSummary}
                </p>
              </div>
            </div>

            {result.falharia && <p className="error">Esta transação falharia na rede pelos motivos acima.</p>}
            {result.execucao?.recusada && !result.falharia && (
              <p className="error">
                Simulada agora na rede, esta transação seria recusada: {result.execucao.motivo ?? 'execução revertida'}.
              </p>
            )}

            {/* Tabela Antes / Depois ANTES da ação de reporte */}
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

            {(receiverAddr || result.contrato || result.risco !== 'baixo') && (
              <div className="card">
                {receiverAddr && (
                  <div style={{ marginBottom: result.contrato || result.risco !== 'baixo' ? 14 : 0 }}>
                    <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                      <strong>{receiverTitle}</strong>
                      <CopyButton text={receiverAddr} label="Copiar endereço" />
                    </div>
                    <details>
                      <summary className="muted" style={{ cursor: 'pointer', fontSize: '0.88rem' }}>
                        Ver endereço completo ({shortAddr(receiverAddr)})
                      </summary>
                      <p style={{ margin: '8px 0 0' }}>
                        <span className="addr-hex">{receiverAddr}</span>
                      </p>
                    </details>
                  </div>
                )}

                {result.contrato && (
                  <div style={{ marginBottom: result.risco !== 'baixo' ? 14 : 0 }}>
                    <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                      <strong>Contrato do ativo: {result.contrato.nome}</strong>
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
                    item={receiverAddr ?? result.contrato?.endereco ?? result.funcao ?? result.kind}
                    risco={result.risco}
                    resumo={result.motivos.join('; ') || result.lina}
                  />
                )}
              </div>
            )}
          </>
        )}
      </section>

      {/* Dados brutos e entrada manual sob demanda */}
      <details className="card disclosure">
        <summary>Dados técnicos e entrada manual</summary>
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
              {result.motivos.length > 0 && (
                <ul className="plain motivos" style={{ margin: '8px 0 10px' }}>
                  {result.motivos.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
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

      {!demoTourActive && (
        <div className="tour-offer">
          <span className="muted">Percorrer o projeto completo em 4 passos</span>
          <button type="button" onClick={startDemoTour}>
            Iniciar demonstração
          </button>
        </div>
      )}
    </div>
  );
}
