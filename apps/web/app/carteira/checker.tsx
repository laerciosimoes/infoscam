'use client';

import { useEffect, useRef, useState } from 'react';
import type { PublicTxAssessment, Risco, TxKind, WalletView } from '@infoscam/core';
import { MAX_TX_DATA_CHARS as MAX_CHARS } from '@infoscam/core/limits';
import { LinaPose } from '../lina-pose';
import { ReportButton } from '../report-button';

export interface Example {
  slug?: string;
  label: string;
  body: unknown;
}

type Mode = 'chamada' | 'assinatura';
type Fonte = 'demo' | 'rede';
type NivelLina = 'iniciante' | 'avancado';

/** Networks the API can read (same list as REDES_REAIS in @infoscam/core). */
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
  baixo: 'RISCO BAIXO',
  atencao: 'ATENÇÃO',
  perigo: 'PERIGO',
};

const ROW_LABEL = { saldo: 'saldo', permissao: 'permissão', operador: 'operador' } as const;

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
  const [mode, setMode] = useState<Mode>('chamada');
  const [fonte, setFonte] = useState<Fonte>('demo');
  const [nivelLina, setNivelLina] = useState<NivelLina>('iniciante');
  const [carteira, setCarteira] = useState('');
  const [rede, setRede] = useState('ethereum');
  const [para, setPara] = useState('');
  const [data, setData] = useState('');
  const [valor, setValor] = useState('');
  const [typed, setTyped] = useState('');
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

  const semCarteira = fonte === 'rede' && !carteira.trim();
  const selectorHex = mode === 'chamada' && data.trim().startsWith('0x') && data.trim().length >= 10 ? data.trim().slice(0, 10) : null;

  return (
    <>
      <h2>Cenários prontos (1 clique)</h2>
      <div className="row examples" style={{ marginBottom: 10 }}>
        {examples.map((ex) => (
          <button
            key={ex.label}
            type="button"
            disabled={loading}
            onClick={() => {
              fill(ex.body);
              void submit(ex.body);
            }}
          >
            {ex.label}
          </button>
        ))}
      </div>
      {liveExamples.length > 0 && (
        <div className="row examples" style={{ marginBottom: 16 }}>
          <span className="muted" style={{ fontSize: '0.85rem' }}>Rede real (somente leitura):</span>
          {liveExamples.map((ex) => (
            <button
              key={ex.label}
              type="button"
              disabled={loading}
              onClick={() => {
                fill(ex.body);
                void submit(ex.body);
              }}
            >
              {ex.label}
            </button>
          ))}
        </div>
      )}

      <div className="split-screen">
        <div>
          <h2 style={{ marginTop: 0 }}>Lado Esquerdo · Payload Hexadecimal Bruto</h2>
          <div className="row" role="group" aria-label="Qual carteira analisar" style={{ marginBottom: 8 }}>
            <button type="button" aria-pressed={fonte === 'demo'} className={fonte === 'demo' ? 'tab active' : 'tab'} onClick={() => setFonte('demo')}>
              Carteira de teste (fictícia)
            </button>
            <button type="button" aria-pressed={fonte === 'rede'} className={fonte === 'rede' ? 'tab active' : 'tab'} onClick={() => setFonte('rede')}>
              Carteira real (só leitura)
            </button>
          </div>
          {fonte === 'rede' ? (
            <div className="card">
              <p className="muted" style={{ marginTop: 0, fontSize: '0.88rem' }}>
                Cole o endereço público da carteira: saldos e permissões são lidos via <span className="mono">eth_call</span>.
                Nada é conectado ou assinado.
              </p>
              <div className="fields">
                <label>
                  <span className="muted">Endereço da carteira</span>
                  <input value={carteira} onChange={(e) => setCarteira(e.target.value)} placeholder="0x…" spellCheck={false} maxLength={64} className="mono" />
                </label>
                <label>
                  <span className="muted">Rede</span>
                  <select value={rede} onChange={(e) => setRede(e.target.value)}>
                    {REDES.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.nome}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          ) : (
            <div className="card">
              <div className="row">
                <strong>{wallet.rotulo}</strong>
                <span className="chip pending">rede de teste {wallet.rede}</span>
              </div>
              <p className="mono" style={{ margin: '6px 0' }}>{wallet.endereco}</p>
              <dl className="kv">
                {wallet.saldos.map((s) => (
                  <div key={s.ativo} style={{ display: 'contents' }}>
                    <dt>{s.nome}</dt>
                    <dd>{s.valor}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}

          <div className="row" role="group" aria-label="Tipo de pedido" style={{ marginBottom: 8 }}>
            <button type="button" aria-pressed={mode === 'chamada'} className={mode === 'chamada' ? 'tab active' : 'tab'} onClick={() => setMode('chamada')}>
              Transação (para / data / valor)
            </button>
            <button type="button" aria-pressed={mode === 'assinatura'} className={mode === 'assinatura' ? 'tab active' : 'tab'} onClick={() => setMode('assinatura')}>
              Assinatura (typed data EIP-712)
            </button>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit(manualBody());
            }}
          >
            {mode === 'chamada' ? (
              <div className="fields">
                <label>
                  <span className="muted">Para (contrato ou carteira)</span>
                  <input value={para} onChange={(e) => setPara(e.target.value)} placeholder="0x…" spellCheck={false} maxLength={64} className="mono" />
                </label>
                <label>
                  <span className="muted">Data (hexadecimal bruto)</span>
                  <textarea value={data} onChange={(e) => setData(e.target.value)} placeholder="0x095ea7b3…" spellCheck={false} maxLength={MAX_CHARS} className="mono" />
                </label>
                <label>
                  <span className="muted">Valor em wei (opcional)</span>
                  <input value={valor} onChange={(e) => setValor(e.target.value)} placeholder="0" spellCheck={false} maxLength={80} />
                </label>
              </div>
            ) : (
              <label>
                <span className="muted">JSON da assinatura (domain, types, primaryType, message)</span>
                <textarea value={typed} onChange={(e) => setTyped(e.target.value)} placeholder='{"primaryType": "Permit", ...}' spellCheck={false} maxLength={MAX_CHARS} className="mono" style={{ minHeight: 200 }} />
              </label>
            )}
            <div className="row" style={{ justifyContent: 'flex-end', marginTop: 8 }}>
              <button className="primary" type="submit" disabled={loading || semCarteira || (mode === 'chamada' ? !para.trim() : !typed.trim())}>
                {loading ? 'Decodificando…' : 'Simular Antes de Assinar'}
              </button>
            </div>
          </form>
        </div>

        <section aria-live="polite">
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
            <h2 style={{ margin: 0 }}>Lado Direito · Firewall Cognitivo (Lina)</h2>
            <div className="row" role="group" aria-label="Nível de explicação da Lina" style={{ gap: 6 }}>
              <button
                type="button"
                className={nivelLina === 'iniciante' ? 'tab active' : 'tab'}
                onClick={() => setNivelLina('iniciante')}
              >
                Investidor Iniciante
              </button>
              <button
                type="button"
                className={nivelLina === 'avancado' ? 'tab active' : 'tab'}
                onClick={() => setNivelLina('avancado')}
              >
                Investidor Avançado
              </button>
            </div>
          </div>

          {!result && !erro && (
            <div className="card lina with-pose idle" style={{ marginTop: 0 }}>
              <LinaPose pose="explicando" />
              <div>
                <span className="module-tag inline">Lina · InfoScam Guardian</span>
                <p className="lina-text">
                  Escolha um cenário acima ou cole o pedido hexadecimal: eu traduzo a função, simulo o impacto no seu
                  saldo e cruzo o contrato com o Manifesto assinado.
                </p>
              </div>
            </div>
          )}
          {erro && <p className="error">{erro}</p>}
          {result && (
            <>
              <div className={`card lina with-pose ${result.risco}`} style={{ marginTop: 0 }}>
                <LinaPose risco={result.risco} />
                <div>
                  <div className="row">
                    <strong>Lina</strong>
                    <span className="module-tag inline">
                      {nivelLina === 'iniciante' ? 'Linguagem Clara' : 'Auditoria Técnica'}
                    </span>
                    <span className={`chip risk ${result.risco}`}>{RISK_LABEL[result.risco]}</span>
                  </div>
                  <p className="lina-text">{result.lina}</p>
                  {result.motivos.length > 0 && (
                    <ul className="plain motivos">
                      {result.motivos.map((m) => (
                        <li key={m}>{m}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {result.falharia && <p className="error">Esta transação falharia na rede: veja os motivos acima.</p>}
              {result.execucao?.recusada && !result.falharia && (
                <p className="error">Simulada agora na rede, esta transação seria recusada: {result.execucao.motivo ?? 'execução revertida'}.</p>
              )}

              <div className="card">
                <h3 className="card-title">
                  {result.fonte === 'rede'
                    ? `Simulação Antes → Depois (${REDE_NOME[result.rede] ?? result.rede})`
                    : 'Simulação Antes → Depois (Carteira de Teste)'}
                </h3>
                {result.efeitos.length === 0 ? (
                  <p className="muted">Nenhum saldo ou permissão da sua carteira muda.</p>
                ) : (
                  <div className="table-wrap">
                    <table className="sim">
                      <thead>
                        <tr>
                          <th>Ativo</th>
                          <th>Tipo</th>
                          <th>Antes</th>
                          <th>Depois</th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.efeitos.map((e, i) => (
                          <tr key={`${e.ativo}-${i}`} className={e.antes !== e.depois ? 'changed' : undefined}>
                            <td>{e.ativo}</td>
                            <td className="muted">{ROW_LABEL[e.tipo as keyof typeof ROW_LABEL] ?? e.tipo}</td>
                            <td>{e.antes}</td>
                            <td>
                              <strong>{e.depois}</strong>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {(nivelLina === 'avancado' || result.contrato) && (
                <div className="card">
                  <h3 className="card-title">
                    {nivelLina === 'avancado' ? 'Inspeção Técnica ABI & Manifesto' : 'Contrato / Destino'}
                  </h3>
                  <p className="mono" style={{ margin: '4px 0 8px' }}>
                    {result.funcao ?? KIND_FALLBACK[result.kind] ?? 'função não reconhecida'}
                    {nivelLina === 'avancado' && selectorHex ? ` · seletor ${selectorHex}` : ''}
                  </p>
                  {result.contrato && (
                    <p style={{ margin: '0 0 8px' }}>
                      Contrato: <strong>{result.contrato.nome}</strong>{' '}
                      <span className={`chip ${result.contrato.oficial ? 'OFICIAL' : 'NAO_RECONHECIDO'}`}>
                        {result.contrato.oficial ? 'STATUS: OFICIAL' : 'NÃO CONSTA NO REGISTRO'}
                      </span>
                      <br />
                      <span className="mono">{result.contrato.endereco}</span>
                    </p>
                  )}
                  {nivelLina === 'avancado' && result.parametros.length > 0 && (
                    <dl className="kv">
                      {result.parametros.map((p) => (
                        <div key={p.nome} style={{ display: 'contents' }}>
                          <dt>
                            {p.nome} <span className="muted" style={{ fontSize: '0.8rem' }}>({p.tipo})</span>
                          </dt>
                          <dd className={p.tipo === 'address' ? 'mono' : undefined}>{p.valor}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </div>
              )}

              <p className="muted" style={{ fontSize: '0.85rem' }}>
                Manifesto oficial v{result.registro.versao ?? '?'} ·{' '}
                {result.registro.assinatura_valida ? 'assinatura Ed25519 válida' : 'assinatura NÃO confere'}
                {result.registro.assinatura_valida && !result.registro.dentro_da_validade ? ' · fora da validade' : ''} ·{' '}
                {result.fonte === 'rede'
                  ? `lido da rede ${REDE_NOME[result.rede] ?? result.rede} no bloco ${result.bloco ?? '?'}`
                  : 'carteira sintética em memória (sem assinatura real)'}
              </p>
              {result.risco !== 'baixo' && (
                <ReportButton
                  origem="carteira"
                  item={result.contrato?.endereco ?? result.funcao ?? result.kind}
                  risco={result.risco}
                  resumo={result.motivos.join('; ') || result.lina}
                />
              )}
            </>
          )}
        </section>
      </div>
    </>
  );
}
