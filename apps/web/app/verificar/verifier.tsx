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
  label: string;
  value: string;
  simularRegistro?: 'expirado' | 'adulterado';
}

const PRIMARY_EXAMPLES: QuickExample[] = [
  { label: 'Link Oficial (.example)', value: 'https://www.aurora-investimentos.example/resgate' },
  { label: 'Link Parecido (Incerteza Honesta)', value: 'https://glina-investimentos.example' },
  { label: 'Golpe Phishing + Imitação', value: 'https://aurora-investimentos-resgate.example' },
  { label: 'Carteira Oficial', value: '0xE4B5A0590002BC1C9D0E5F4FD98749FFD51D5451' },
  { label: 'Domínio Revogado', value: 'https://portal-antigo-aurora.example/resgate' },
  { label: 'Código de Sessão (IS-482913)', value: 'IS-482913' },
  { label: 'Manifesto Vencido (Simular)', value: 'https://www.aurora-investimentos.example/resgate', simularRegistro: 'expirado' },
  { label: 'Assinatura Adulterada (Simular)', value: 'https://www.aurora-investimentos.example/resgate', simularRegistro: 'adulterado' },
];

const EXTRA_EXAMPLES: QuickExample[] = [
  { label: 'CNPJ oficial', value: '12.345.678/0001-95' },
  { label: 'CNPJ inválido', value: '12.345.678/0001-00' },
  { label: 'Pix oficial', value: 'pix@aurora-investimentos.example' },
  { label: 'Código expirado', value: 'IS-105377' },
  { label: 'Comunicado oficial', value: 'IS-C-2026-001' },
  { label: 'Comunicado falso', value: 'IS-C-2026-999' },
  {
    label: 'Mensagem de golpe completa',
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
  { label: 'Link com letra trocada (homóglifo)', value: 'https://аurora-investimentos.example/cadastro' },
  { label: 'Sem nada', value: 'olá, tudo bem?' },
];

/** Real brands, domains and CNPJs: answered live by RDAP and the Receita Federal (BrasilAPI / OpenCNPJ). */
const REAL_EXAMPLES: QuickExample[] = [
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
  if (revogado) return { cls: 'chip fail', texto: 'STATUS: REVOGADO' };
  if (veredito === 'OFICIAL') return { cls: 'chip OFICIAL', texto: 'STATUS: OFICIAL' };
  if (veredito === 'NAO_FOI_POSSIVEL_CONFIRMAR') return { cls: 'chip fail', texto: 'STATUS: INDISPONÍVEL' };
  return { cls: 'chip pending', texto: 'STATUS: NÃO RECONHECIDO' };
}

export function Verifier({ inicial }: { inicial?: string } = {}) {
  const [entrada, setEntrada] = useState(inicial ?? '');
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

  // Opened with ?q=... or ?c=...: verify right away, once per value.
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
              <span className="chip fail">MODO DE CONTINGÊNCIA ATIVO · CIRCUIT BREAKER</span>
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

      <h2>Testes rápidos em 1 clique</h2>
      <div className="row examples" style={{ marginBottom: 10 }}>
        {PRIMARY_EXAMPLES.map((ex) => (
          <button
            key={ex.label}
            type="button"
            disabled={loading}
            onClick={() => {
              setEntrada(ex.value);
              void verify(ex.value, ex.simularRegistro);
            }}
          >
            {ex.label}
          </button>
        ))}
      </div>
      <details style={{ marginBottom: 14 }}>
        <summary className="muted" style={{ cursor: 'pointer', fontSize: '0.88rem' }}>
          Ver mais {EXTRA_EXAMPLES.length + REAL_EXAMPLES.length} casos de teste (dados reais RDAP/Receita, Pix, CNPJ, homóglifos, seed phrase…)
        </summary>
        <p className="muted" style={{ margin: '8px 0 4px', fontSize: '0.82rem' }}>
          <strong>Dados reais · consulta ao vivo (RDAP e BrasilAPI / OpenCNPJ):</strong>
        </p>
        <div className="row examples" style={{ marginBottom: 8 }}>
          {REAL_EXAMPLES.map((ex) => (
            <button
              key={ex.label}
              type="button"
              disabled={loading}
              onClick={() => {
                setEntrada(ex.value);
                void verify(ex.value);
              }}
            >
              {ex.label}
            </button>
          ))}
        </div>
        <p className="muted" style={{ margin: '8px 0 4px', fontSize: '0.82rem' }}>
          <strong>Empresa fictícia da demo (Aurora Investimentos · .example):</strong>
        </p>
        <div className="row examples">
          {EXTRA_EXAMPLES.map((ex) => (
            <button
              key={ex.label}
              type="button"
              disabled={loading}
              onClick={() => {
                setEntrada(ex.value);
                void verify(ex.value);
              }}
            >
              {ex.label}
            </button>
          ))}
        </div>
      </details>

      <div className="split-screen">
        <div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void verify(entrada);
            }}
          >
            <label htmlFor="entrada" className="muted" style={{ display: 'block', marginBottom: 4 }}>
              Cole um link, carteira, código, Pix, CNPJ ou mensagem completa
            </label>
            <textarea
              id="entrada"
              value={entrada}
              maxLength={MAX_CHARS}
              onChange={(e) => setEntrada(e.target.value)}
              placeholder="Ex.: https://www.aurora-investimentos.example/resgate"
            />
            <div className="row" style={{ justifyContent: 'space-between', marginTop: 8 }}>
              <span className="muted" style={{ fontSize: '0.85rem' }}>{entrada.length}/{MAX_CHARS}</span>
              <button className="primary" type="submit" disabled={loading || !entrada.trim()}>
                {loading ? 'Verificando…' : 'Verificar no Manifesto'}
              </button>
            </div>
          </form>

          <div className="card" style={{ marginTop: 18 }}>
            <h3 className="card-title">Matriz de Acurácia &amp; Falsos Positivos ({metricas.faixaExata.total} casos)</h3>
            <div className="row" style={{ margin: '8px 0' }}>
              <span className="chip ok">Detecção: {metricas.deteccaoPct}% (meta ≥ {metricas.meta.deteccaoMinPct}%)</span>
              <span className="chip pending">Falsos positivos: {metricas.falsosPositivosPct}% (meta ≤ {metricas.meta.falsosPositivosMaxPct}%)</span>
            </div>
            <div className="table-wrap">
              <table className="sim">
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
                      <td>{c.descricao}</td>
                      <td>
                        <span className={`chip risk ${c.esperado}`}>{RISK_LABEL[c.esperado as Risco] ?? c.esperado}</span>
                      </td>
                      <td>
                        <span className={`chip risk ${c.obtido}`}>{RISK_LABEL[c.obtido as Risco] ?? c.obtido}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="muted" style={{ margin: '8px 0 0', fontSize: '0.85rem' }}>
              <Link href="/metricas">Ver matriz completa ({metricas.faixaExata.total} casos + casos difíceis) →</Link>
            </p>
          </div>
        </div>

        <section aria-live="polite">
          {!result && !erro && (
            <div className="card lina with-pose idle" style={{ marginTop: 0 }}>
              <LinaPose pose="explicando" />
              <div>
                <span className="module-tag inline">Lina · InfoScam Guardian</span>
                <p className="lina-text">
                  Clique em qualquer cenário ao lado ou cole uma mensagem: eu confiro a assinatura Ed25519 e digo em
                  segundos se é OFICIAL, REVOGADO, NÃO RECONHECIDO ou INDISPONÍVEL.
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
                  fictícia criada para a demonstração, ou de um endereço <span className="mono">.example</span>. Para
                  uma consulta ao vivo, teste os exemplos de dados reais ou digite um site ou CNPJ de verdade.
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
                        Incerteza honesta: não reconhecido neste registro; confirme pelo canal oficial (não afirmamos que é
                        golpe sem prova).
                      </p>
                    )}
                    {item.veredito === 'NAO_FOI_POSSIVEL_CONFIRMAR' && (
                      <p className="error" style={{ fontSize: '0.85rem', margin: '6px 0 0' }}>
                        Não foi possível validar a assinatura ou validade do manifesto. Selo verde bloqueado — confirme no app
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
    </>
  );
}

const validadeFmt = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'America/Sao_Paulo' });

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
