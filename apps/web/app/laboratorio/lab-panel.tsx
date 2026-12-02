'use client';

import { useState } from 'react';
import type { LabReport } from '@pegafraude/security-lab';

export function LabPanel({ initial }: { initial: LabReport }) {
  const [report, setReport] = useState<LabReport>(initial);
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ultimaExecucao, setUltimaExecucao] = useState<string | null>(null);

  async function executarAgora() {
    setBusy(true);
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
      setBusy(false);
    }
  }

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
              {ultimaExecucao ? ` (atualizado ao vivo às ${ultimaExecucao})` : ' (referência gerada por pnpm gen-lab)'}
            </p>
          </div>
          <button type="button" className="primary" onClick={() => void executarAgora()} disabled={busy}>
            {busy ? 'Executando bateria Antes vs. Depois…' : 'Executar testes Antes vs. Depois ao vivo'}
          </button>
        </div>
        {erro && <p className="error" style={{ marginBottom: 0 }}>{erro}</p>}
      </div>

      <h2>Matriz de ameaças e resultados</h2>
      <div className="card table-wrap" style={{ padding: 0 }}>
        <table className="sim">
          <thead>
            <tr>
              <th>ID</th>
              <th>Vulnerabilidade</th>
              <th>CWE / ASVS</th>
              <th>Severidade</th>
              <th>Antes (Vulnerável)</th>
              <th>Depois (Corrigida)</th>
            </tr>
          </thead>
          <tbody>
            {report.cenarios.map((c) => (
              <tr key={c.spec.id}>
                <td className="mono">{c.spec.id}</td>
                <td>{c.spec.titulo}</td>
                <td className="mono">
                  {c.spec.cwe} · {c.spec.asvs}
                </td>
                <td>
                  <span className={`chip ${c.spec.severidade === 'Média' ? 'pending' : 'fail'}`}>{c.spec.severidade}</span>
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

      <h2>Evidências técnicas detalhadas (reprodução, causa, correção e regressão)</h2>
      {report.cenarios.map((c) => (
        <article className="card" key={c.spec.id}>
          <div className="row">
            <strong className="mono">{c.spec.id}</strong>
            <span className={`chip ${c.spec.severidade === 'Média' ? 'pending' : 'fail'}`}>{c.spec.severidade}</span>
            <span className="mono muted">{c.spec.cwe} · {c.spec.asvs}</span>
          </div>
          <h3 className="card-title" style={{ marginTop: 8 }}>{c.spec.titulo}</h3>
          <p className="muted" style={{ margin: '0 0 8px', fontSize: '0.9rem' }}>
            Componente: <span className="mono">{c.spec.componente}</span>
          </p>
          <dl className="kv">
            <dt>Causa raiz</dt>
            <dd>{c.spec.causaRaiz}</dd>
            <dt>Impacto</dt>
            <dd>{c.spec.impacto}</dd>
            <dt>Antes (vulnerável)</dt>
            <dd>
              <span className="chip fail">EXPLORADA</span> {c.antesVulneravel.resumo}
            </dd>
            <dt>Correção aplicada</dt>
            <dd>{c.spec.remediacao}</dd>
            <dt>Depois (corrigida)</dt>
            <dd>
              <span className="chip ok">BLOQUEADA</span> {c.depoisCorrigido.resumo}
            </dd>
          </dl>
          <details style={{ marginTop: 10 }}>
            <summary style={{ cursor: 'pointer', fontSize: '0.9rem', fontWeight: 600 }}>
              Comparar trecho vulnerável vs. corrigido
            </summary>
            <pre className="modelo-texto">
              {`// ANTES (vulnerável)\n${c.spec.trechoVulneravel}\n\n// DEPOIS (corrigida)\n${c.spec.trechoCorrigido}`}
            </pre>
          </details>
        </article>
      ))}
    </>
  );
}
