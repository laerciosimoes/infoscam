'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { CircuitBreakerSnapshot } from '@infoscam/core';
import type { LabFindingSpec, LabReport, LabSingleExecutionResult } from '@infoscam/security-lab';

export function LabPanel({ initial }: { initial: LabReport }) {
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

  return (
    <>
      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div>
            <span className={`chip ${report.regressaoAprovada ? 'ok' : 'fail'}`}>
              {report.regressaoAprovada ? '6/6 FALHAS REPRODUZIDAS E CORRIGIDAS' : 'PENDÊNCIA NA REGRESSÃO'}
            </span>
            <p style={{ margin: '8px 0 0' }}>
              <strong>Alvo isolado:</strong> {report.alvo}
            </p>
            <p className="muted" style={{ margin: '4px 0 0', fontSize: '0.88rem' }}>
              Executado em <span className="mono">{report.geradoEm}</span>
              {ultimaExecucao ? ` (atualizado às ${ultimaExecucao})` : ' (referência gerada por pnpm gen-lab)'}
            </p>
          </div>
          <button type="button" onClick={() => void executarBateria()} disabled={busy !== null}>
            {busy === 'suite' ? 'Executando 6/6…' : 'Executar Bateria Completa (6/6)'}
          </button>
        </div>
        {erro && <p className="error" style={{ marginBottom: 0 }}>{erro}</p>}
      </div>

      <h2>Auditoria Interativa por Falha (Ordenadas por CVSS)</h2>
      <div className="split-screen">
        <div>
          <p className="muted" style={{ marginTop: 0, fontSize: '0.88rem' }}>
            1. Selecione uma vulnerabilidade e dispare o ataque no <strong>Modo Vulnerável</strong> vs.{' '}
            <strong>Modo Blindado</strong>:
          </p>
          <div className="fields">
            {report.cenarios.map((c) => {
              const active = c.spec.id === selectedId;
              return (
                <button
                  key={c.spec.id}
                  type="button"
                  className={`lab-item-btn${active ? ' selected' : ''}`}
                  onClick={() => {
                    setSelectedId(c.spec.id);
                    setSingleResult(null);
                  }}
                >
                  <div className="row" style={{ justifyContent: 'space-between', width: '100%' }}>
                    <span className="row" style={{ gap: 6 }}>
                      <strong className="mono">{c.spec.id}</strong>
                      <span className={`cvss-badge${c.spec.cvss < 8 ? ' med' : ''}`}>CVSS {c.spec.cvss.toFixed(1)}</span>
                    </span>
                    <span className="mono muted" style={{ fontSize: '0.75rem' }}>{c.spec.cwe}</span>
                  </div>
                  <span style={{ fontWeight: 600 }}>{c.spec.titulo}</span>
                  <span className="muted" style={{ fontSize: '0.8rem' }}>{c.spec.asvs}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div aria-live="polite">
          <div className="card" style={{ marginTop: 0 }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span className="row" style={{ gap: 6 }}>
                <strong className="mono">{selecionado.spec.id}</strong>
                <span className={`cvss-badge${selecionado.spec.cvss < 8 ? ' med' : ''}`}>
                  CVSS {selecionado.spec.cvss.toFixed(1)}
                </span>
              </span>
              <span className="mono muted">{selecionado.spec.cwe} · {selecionado.spec.asvs}</span>
            </div>
            <h3 className="card-title" style={{ marginTop: 8 }}>{selecionado.spec.titulo}</h3>
            <p className="muted" style={{ margin: '0 0 10px', fontSize: '0.88rem' }}>
              <strong>Causa raiz:</strong> {selecionado.spec.causaRaiz}
            </p>
            <div className="row examples">
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void executarCenario(selecionado.spec.id, 'vulnerable')}
              >
                {busy === `${selecionado.spec.id}-vulnerable` ? 'Atacando…' : 'Executar Exploit no Modo Vulnerável'}
              </button>
              <button
                type="button"
                className="primary"
                disabled={busy !== null}
                onClick={() => void executarCenario(selecionado.spec.id, 'hardened')}
              >
                {busy === `${selecionado.spec.id}-hardened` ? 'Testando Blindagem…' : 'Executar no Modo Blindado (Hardened)'}
              </button>
            </div>
          </div>

          {singleResult && singleResult.id === selecionado.spec.id ? (
            <div className="card">
              <div className="row">
                <span className={`chip ${singleResult.modo === 'vulnerable' ? 'fail' : 'ok'}`}>
                  {singleResult.modo === 'vulnerable' ? 'MODO VULNERÁVEL' : 'MODO BLINDADO'}
                </span>
                <span className={`chip ${singleResult.explorado ? 'fail' : 'ok'}`}>
                  {singleResult.explorado ? `EXPLORADO (HTTP ${singleResult.httpStatus})` : `BLOQUEADO (HTTP ${singleResult.httpStatus})`}
                </span>
                {singleResult.usoLegitimoPreservado && (
                  <span className="chip ok">Uso legítimo preservado</span>
                )}
              </div>
              <p className="mono" style={{ margin: '8px 0 4px' }}>{singleResult.payloadEnviado}</p>
              <p style={{ margin: '0 0 10px' }}>{singleResult.resumo}</p>

              <strong>
                Console de Logs OWASP ({singleResult.integridadeCadeia ? 'cadeia SHA-256 íntegra' : 'SEM cadeia SHA-256 / vazamento'}):
              </strong>
              <pre className="modelo-texto" style={{ maxHeight: 210, overflowY: 'auto' }}>
                {singleResult.logs.length === 0
                  ? '(nenhum evento de auditoria registrado)'
                  : singleResult.logs
                      .slice(-6)
                      .map((l) => `[${l.action}] ${l.detail}${l.hash ? ` · sha256=${l.hash.slice(0, 14)}…` : ''}`)
                      .join('\n')}
              </pre>
            </div>
          ) : (
            <div className="card">
              <p className="muted" style={{ marginTop: 0 }}>
                Clique em um dos botões acima para executar <strong>{selecionado.spec.id}</strong> ao vivo e inspecionar os
                logs sanitizados.
              </p>
              <pre className="modelo-texto" style={{ marginBottom: 0 }}>
                {`// ANTES (vulnerável)\n${selecionado.spec.trechoVulneravel}\n\n// DEPOIS (corrigida)\n${selecionado.spec.trechoCorrigido}`}
              </pre>
            </div>
          )}
        </div>
      </div>

      <h2 id="circuit-breaker">Defesa Ativa Autônoma: Disjuntor (Circuit Breaker) Web2 ↔ Web3</h2>
      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div>
            <span className={`chip ${cb?.ativo ? 'fail' : 'ok'}`}>
              {cb?.ativo ? 'DISJUNTOR ACIONADO · MODO DE CONTINGÊNCIA' : 'OPERAÇÃO NORMAL · PRONTO PARA TESTE'}
            </span>
            <p style={{ margin: '8px 0 0' }}>
              Conecta o rate limiting off-chain (Web2) ao Manifesto assinado (Web3) e ao Playbook de 30 minutos:
              uma rajada anômala barra o IP (HTTP 429), revoga preventivamente o código de sessão{' '}
              <span className="mono">IS-482913</span> e abre incidente no Sentinel.
            </p>
          </div>
          <div className="row">
            <button
              type="button"
              className="primary"
              disabled={busy !== null}
              onClick={() => void acionarDisjuntor('disparar_ddos')}
            >
              {busy === 'disparar_ddos' ? 'Disparando rajada…' : 'Simular Ataque DDoS / Rajada (60 req)'}
            </button>
            {cb?.ativo && (
              <button type="button" disabled={busy !== null} onClick={() => void acionarDisjuntor('restaurar')}>
                Restaurar Estado Normal
              </button>
            )}
          </div>
        </div>

        {cb?.ativo && cb.ultimaRajada && (
          <div style={{ marginTop: 14 }}>
            <div className="grid-cards">
              <div className="card" style={{ margin: 0 }}>
                <strong>1. Contenção Web2 (HTTP 429)</strong>
                <p style={{ margin: '6px 0 0' }}>
                  {cb.ultimaRajada.aceitas200} aceitas ·{' '}
                  <strong className="error">{cb.ultimaRajada.bloqueadas429} bloqueadas com 429</strong> (limite{' '}
                  {cb.ultimaRajada.limitePorMin}/min em <span className="mono">{cb.ultimaRajada.rota}</span>).
                </p>
              </div>
              <div className="card" style={{ margin: 0 }}>
                <strong>2. Revogação no Manifesto</strong>
                <p style={{ margin: '6px 0 6px' }}>
                  Código <span className="mono">{cb.canalRevogado?.value}</span> suspenso automaticamente.
                </p>
                <Link href="/verificar?q=IS-482913">Conferir IS-482913 no Verificador →</Link>
              </div>
              <div className="card" style={{ margin: 0 }}>
                <strong>3. Protocolo de 30 Minutos</strong>
                <p style={{ margin: '6px 0 6px' }}>
                  Incidente <span className="mono">{cb.incidenteId ?? 'CB-CONTINGENCIA'}</span> aberto no Sentinel.
                </p>
                <Link href="/incidente">Abrir Linha do Tempo (30 min) →</Link>
              </div>
            </div>
          </div>
        )}
      </div>

      <h2>Matriz de ameaças e resultados completos (6/6)</h2>
      <div className="card table-wrap" style={{ padding: 0 }}>
        <table className="sim">
          <thead>
            <tr>
              <th>ID</th>
              <th>CVSS</th>
              <th>Vulnerabilidade</th>
              <th>CWE / ASVS</th>
              <th>Antes (Vulnerável)</th>
              <th>Depois (Corrigida)</th>
            </tr>
          </thead>
          <tbody>
            {report.cenarios.map((c) => (
              <tr key={c.spec.id}>
                <td className="mono">{c.spec.id}</td>
                <td className="mono">{c.spec.cvss.toFixed(1)}</td>
                <td>{c.spec.titulo}</td>
                <td className="mono">
                  {c.spec.cwe} · {c.spec.asvs}
                </td>
                <td>
                  <span className={`chip ${c.antesVulneravel.explorado ? 'fail' : 'ok'}`}>
                    {c.antesVulneravel.explorado ? 'EXPLORADA' : 'NÃO EXPLORADA'}
                  </span>
                </td>
                <td>
                  <span className={`chip ${c.depoisCorrigido.bloqueado && c.depoisCorrigido.usoLegitimoPreservado ? 'ok' : 'fail'}`}>
                    {c.depoisCorrigido.bloqueado && c.depoisCorrigido.usoLegitimoPreservado ? 'BLOQUEADA + OK' : 'FALHOU'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
