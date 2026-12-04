'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { CircuitBreakerSnapshot } from '@infoscam/core';
import type { LabFindingSpec, LabReport, LabSingleExecutionResult } from '@infoscam/security-lab';
import { LinaPose } from '../lina-pose';
import { useViewMode } from '../view-mode';

export function LabPanel({ initial }: { initial: LabReport }) {
  const { isSoc } = useViewMode();
  const [report, setReport] = useState<LabReport>(initial);
  const [selectedId, setSelectedId] = useState<LabFindingSpec['id']>(initial.cenarios[0]?.spec.id ?? 'LAB-02');
  const [singleResult, setSingleResult] = useState<LabSingleExecutionResult | null>(null);
  const [cb, setCb] = useState<CircuitBreakerSnapshot | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ultimaExecucao, setUltimaExecucao] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/circuit-breaker', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((snap) => {
        if (snap && typeof snap.ativo === 'boolean') setCb(snap as CircuitBreakerSnapshot);
      })
      .catch(() => {});
  }, []);

  async function executarBateria() {
    setBusy('suite');
    setErro(null);
    try {
      const res = await fetch('/api/laboratorio/executar', { method: 'POST', cache: 'no-store' });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || typeof data.totalFalhas !== 'number') {
        setErro(typeof data?.erro === 'string' ? data.erro : 'não foi possível executar o laboratório agora');
        return;
      }
      setReport(data as LabReport);
      setUltimaExecucao(new Date().toLocaleTimeString('pt-BR'));
    } catch {
      setErro('não foi possível executar o laboratório agora');
    } finally {
      setBusy(null);
    }
  }

  async function executarCenario(id: LabFindingSpec['id'], modo: 'vulnerable' | 'hardened') {
    setBusy(`${id}-${modo}`);
    setErro(null);
    try {
      const res = await fetch('/api/laboratorio/executar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ id, modo }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || typeof data.httpStatus !== 'number') {
        setErro(typeof data?.erro === 'string' ? data.erro : 'não foi possível executar o cenário agora');
        return;
      }
      setSingleResult(data as LabSingleExecutionResult);
    } catch {
      setErro('não foi possível executar o cenário agora');
    } finally {
      setBusy(null);
    }
  }

  async function acionarDisjuntor(acao: 'disparar_ddos' | 'restaurar') {
    setBusy(acao);
    setErro(null);
    try {
      const res = await fetch('/api/circuit-breaker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ acao }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || typeof data.ativo !== 'boolean') {
        setErro(typeof data?.erro === 'string' ? data.erro : 'não foi possível atualizar o Circuit Breaker');
        return;
      }
      setCb(data as CircuitBreakerSnapshot);
    } catch {
      setErro('não foi possível atualizar o Circuit Breaker');
    } finally {
      setBusy(null);
    }
  }

  const selecionado = report.cenarios.find((c) => c.spec.id === selectedId) ?? report.cenarios[0]!;
  const activeResult = singleResult && singleResult.id === selecionado.spec.id ? singleResult : null;

  const linaPose = !activeResult
    ? 'comparando'
    : activeResult.explorado
      ? 'alerta'
      : activeResult.usoLegitimoPreservado
        ? 'comemorando'
        : 'pensando';

  const linaTone = !activeResult
    ? 'idle'
    : activeResult.explorado
      ? 'perigo'
      : activeResult.usoLegitimoPreservado
        ? 'baixo'
        : 'atencao';

  return (
    <div className="stage-narrow">
      <div className="page-head">
        <p className="module-tag">Laboratório Antes vs. Depois · {report.alvo}</p>
        <h1>Como a correção mudou o resultado?</h1>
      </div>

      {/* Lina acompanhando o teste de laboratório */}
      <section aria-live="polite" className="lina-stage">
        <div className={`card lina with-pose ${linaTone}`} style={{ marginTop: 0 }}>
          <LinaPose pose={linaPose} />
          <div>
            {!activeResult ? (
              <>
                <div className="row" style={{ marginBottom: 6 }}>
                  <span className="chip pending">
                    {ultimaExecucao ? `Executado ao vivo (${ultimaExecucao})` : 'Evidência de referência · pnpm gen-lab'}
                  </span>
                  <span className="chip ok">Regressão 6/6</span>
                </div>
                <p className="lina-lead-title">
                  Escolha um caso abaixo para comparar a resposta vulnerável com a versão corrigida.
                </p>
                <p className="muted" style={{ margin: '6px 0 0', fontSize: '0.92rem' }}>
                  Em ambiente isolado em memória, você pode disparar o ataque na versão vulnerável ou confirmar o bloqueio no
                  teste de regressão.
                </p>
              </>
            ) : activeResult.explorado ? (
              <>
                <div className="row" style={{ marginBottom: 6 }}>
                  <span className="chip fail">Teste ao vivo · Modo vulnerável · HTTP {activeResult.httpStatus}</span>
                </div>
                <p className="lina-lead-title">
                  A falha {activeResult.id} foi reproduzida na versão vulnerável.
                </p>
                <p style={{ margin: '6px 0 0', fontSize: '0.92rem' }}>{activeResult.resumo}</p>
              </>
            ) : (
              <>
                <div className="row" style={{ marginBottom: 6 }}>
                  <span className="chip ok">Teste ao vivo · Modo blindado · HTTP {activeResult.httpStatus}</span>
                  {activeResult.usoLegitimoPreservado && <span className="chip ok">Uso legítimo preservado</span>}
                </div>
                <p className="lina-lead-title">Neste cenário, o teste confirmou a correção.</p>
                <p style={{ margin: '6px 0 0', fontSize: '0.92rem' }}>{activeResult.resumo}</p>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Seletor de 1 caso por vez */}
      <section className="card" aria-labelledby="lab-select-heading">
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
          <div>
            <h2 id="lab-select-heading" style={{ margin: 0, fontSize: '1.05rem' }}>
              Selecionar falha (ordenadas por CVSS)
            </h2>
            <p className="muted" style={{ margin: '2px 0 0', fontSize: '0.84rem' }}>
              Versão de referência gerada em <span className="mono">{report.geradoEm}</span>
            </p>
          </div>
          <button type="button" onClick={() => void executarBateria()} disabled={busy !== null}>
            {busy === 'suite' ? 'Executando 6/6…' : 'Executar bateria completa (6/6)'}
          </button>
        </div>

        <div className="row" role="tablist" aria-label="Falhas do laboratório">
          {report.cenarios.map((c) => {
            const active = c.spec.id === selectedId;
            return (
              <button
                key={c.spec.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={active ? 'tab active' : 'tab'}
                onClick={() => {
                  setSelectedId(c.spec.id);
                  setSingleResult(null);
                }}
              >
                <span className="mono">{c.spec.id}</span> · CVSS {c.spec.cvss.toFixed(1)}
              </button>
            );
          })}
        </div>
        {erro && <p className="error" style={{ marginBottom: 0 }}>{erro}</p>}
      </section>

      {/* Caso selecionado: Antes vs. Depois lado a lado no desktop, empilhado no celular */}
      <section className="card" aria-labelledby="case-title">
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
          <span className="row">
            <strong className="mono">{selecionado.spec.id}</strong>
            <span className={`cvss-badge${selecionado.spec.cvss < 8 ? ' med' : ''}`}>
              CVSS {selecionado.spec.cvss.toFixed(1)}
            </span>
          </span>
          <span className="mono muted">{selecionado.spec.cwe} · {selecionado.spec.asvs}</span>
        </div>
        <h2 id="case-title" style={{ margin: '0 0 6px', fontSize: '1.15rem' }}>{selecionado.spec.titulo}</h2>
        <p className="muted" style={{ margin: '0 0 14px', fontSize: '0.9rem' }}>
          <strong>Causa raiz:</strong> {selecionado.spec.causaRaiz}
        </p>

        <div className="split-screen">
          <div className="subpanel" style={{ borderLeft: '3px solid var(--destructive)' }}>
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
              <strong>Antes (vulnerável)</strong>
              <span className="chip fail">Explorada</span>
            </div>
            <p className="muted" style={{ margin: '0 0 8px', fontSize: '0.86rem' }}>
              {selecionado.antesVulneravel.resumo}
            </p>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void executarCenario(selecionado.spec.id, 'vulnerable')}
            >
              {busy === `${selecionado.spec.id}-vulnerable` ? 'Atacando…' : 'Reproduzir ataque agora'}
            </button>
          </div>

          <div className="subpanel" style={{ borderLeft: '3px solid var(--success)' }}>
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
              <strong>Depois (corrigida)</strong>
              <span className="chip ok">Bloqueada · OK</span>
            </div>
            <p className="muted" style={{ margin: '0 0 8px', fontSize: '0.86rem' }}>
              {selecionado.depoisCorrigido.resumo}
            </p>
            <button
              type="button"
              className="primary"
              disabled={busy !== null}
              onClick={() => void executarCenario(selecionado.spec.id, 'hardened')}
            >
              {busy === `${selecionado.spec.id}-hardened` ? 'Verificando…' : 'Confirmar correção agora'}
            </button>
          </div>
        </div>
      </section>

      {/* Circuit Breaker conectado ao fluxo Resposta em 30 min */}
      <section className="card" id="circuit-breaker" aria-labelledby="cb-heading">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div>
            <span className={`chip ${cb?.ativo ? 'fail' : 'ok'}`}>
              {cb?.ativo ? 'Disjuntor acionado · Contingência ativa' : 'Contenção automática · Circuit Breaker'}
            </span>
            <h2 id="cb-heading" style={{ margin: '8px 0 4px', fontSize: '1.08rem' }}>
              Quando um ataque em rajada é detectado, o sistema revoga o canal suspeito e abre o roteiro de crise
            </h2>
            <p className="muted" style={{ margin: 0, fontSize: '0.9rem' }}>
              Uma rajada HTTP 429 suspende preventivamente o código de sessão <span className="mono">IS-482913</span> e
              registra um incidente no Sentinel.
            </p>
          </div>
        </div>
        <div className="row" style={{ marginTop: 14 }}>
          <button
            type="button"
            className="primary"
            disabled={busy !== null}
            onClick={() => void acionarDisjuntor('disparar_ddos')}
          >
            {busy === 'disparar_ddos' ? 'Acionando…' : 'Simular ataque DDoS (60 req)'}
          </button>
          {cb?.ativo && (
            <button type="button" disabled={busy !== null} onClick={() => void acionarDisjuntor('restaurar')}>
              Restaurar operação normal
            </button>
          )}
          <Link href="/incidente?origem=laboratorio" className="button-link">
            Ver resposta ao incidente →
          </Link>
        </div>
      </section>

      {/* Evidências técnicas, logs sanitizados e matriz completa (aberto no modo SOC) */}
      <details className="card disclosure" open={isSoc || Boolean(activeResult)}>
        <summary>Evidência técnica, código e logs sanitizados ({selecionado.spec.id})</summary>
        <div className="disclosure-body">
          {activeResult ? (
            <>
              <p className="mono" style={{ marginTop: 0 }}>{activeResult.payloadEnviado}</p>
              <p style={{ margin: '0 0 8px' }}>
                <strong>
                  Logs OWASP ({activeResult.integridadeCadeia ? 'cadeia SHA-256 íntegra' : 'sem cadeia SHA-256 / vazamento'}):
                </strong>
              </p>
              <pre className="modelo-texto">
                {activeResult.logs.length === 0
                  ? '(nenhum evento de auditoria registrado)'
                  : activeResult.logs
                      .slice(-6)
                      .map((l) => `[${l.action}] ${l.detail}${l.hash ? ` · sha256=${l.hash.slice(0, 14)}…` : ''}`)
                      .join('\n')}
              </pre>
            </>
          ) : (
            <pre className="modelo-texto" style={{ marginTop: 0 }}>
              {`// ANTES (vulnerável)\n${selecionado.spec.trechoVulneravel}\n\n// DEPOIS (corrigida)\n${selecionado.spec.trechoCorrigido}`}
            </pre>
          )}
          <div className="row" style={{ marginTop: 10 }}>
            <Link href="/sentinel">Abrir logs no Monitoramento Sentinel →</Link>
          </div>
        </div>
      </details>

      <details className="card disclosure" open={isSoc}>
        <summary>Matriz completa de regressão (6/6 falhas)</summary>
        <div className="disclosure-body">
          <div className="table-wrap subpanel" style={{ padding: 0 }}>
            <table className="sim table-stack-mobile">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>CVSS</th>
                  <th>Vulnerabilidade</th>
                  <th>CWE / ASVS</th>
                  <th>Antes</th>
                  <th>Depois</th>
                </tr>
              </thead>
              <tbody>
                {report.cenarios.map((c) => (
                  <tr key={c.spec.id}>
                    <td className="mono nowrap-cell" data-label="ID">{c.spec.id}</td>
                    <td className="mono nowrap-cell" data-label="CVSS">{c.spec.cvss.toFixed(1)}</td>
                    <td className="stack-full" data-label="Vulnerabilidade">{c.spec.titulo}</td>
                    <td className="mono stack-full" data-label="CWE / ASVS">
                      {c.spec.cwe} · {c.spec.asvs}
                    </td>
                    <td className="nowrap-cell" data-label="Antes">
                      <span className={`chip ${c.antesVulneravel.explorado ? 'fail' : 'ok'}`}>
                        {c.antesVulneravel.explorado ? 'Explorada' : 'Não explorada'}
                      </span>
                    </td>
                    <td className="nowrap-cell" data-label="Depois">
                      <span className={`chip ${c.depoisCorrigido.bloqueado && c.depoisCorrigido.usoLegitimoPreservado ? 'ok' : 'fail'}`}>
                        {c.depoisCorrigido.bloqueado && c.depoisCorrigido.usoLegitimoPreservado ? 'Bloqueada · OK' : 'Falhou'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </details>
    </div>
  );
}
