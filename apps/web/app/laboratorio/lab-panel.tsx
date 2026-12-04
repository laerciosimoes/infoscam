'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { CircuitBreakerSnapshot } from '@infoscam/core';
import type { LabFindingSpec, LabReport, LabSingleExecutionResult } from '@infoscam/security-lab';
import { LinaPose } from '../lina-pose';
import { useViewMode } from '../view-mode';

interface CaseHumanMeta {
  shortTab: string;
  tituloHumano: string;
  consequenciaAntesDepois: string;
  problemaHumano: string;
  consequenciaHumana: string;
}

const REPO_LAB_DOC = 'https://github.com/laerciosimoes/infoscam/blob/main/docs/relatorio-laboratorio.md';

const CASE_HUMAN_META: Record<string, CaseHumanMeta> = {
  'LAB-02': {
    shortTab: 'Ordens de terceiros',
    tituloHumano: 'Consulta mostrava ordens de outras pessoas',
    consequenciaAntesDepois:
      'Antes, uma pessoa conseguia ver ordens de outros investidores. Depois da correção, ela só consegue consultar as próprias ordens.',
    problemaHumano:
      'O filtro de busca aceitava trechos que burlavam a regra da consulta e retornava registros de todos os investidores.',
    consequenciaHumana:
      'Qualquer pessoa autenticada conseguia listar ativos, valores e identificadores de terceiros em uma única requisição.',
  },
  'LAB-03': {
    shortTab: 'Emissão sem verificação',
    tituloHumano: 'Operação administrativa sem segundo fator de confirmação',
    consequenciaAntesDepois:
      'Antes, uma senha simples permitia emitir cotas administrativas sem segundo fator. Depois da correção, a operação exige confirmação adicional e chave protegida.',
    problemaHumano:
      'A bridge permitia emitir cotas administrativas apenas com senha simples e guardava a chave de assinatura no código-fonte.',
    consequenciaHumana:
      'Uma senha vazada ou acesso ao código possibilitaria forjar sessões e emitir cotas sem autorização adicional.',
  },
  'LAB-01': {
    shortTab: 'Carteira de outro cliente',
    tituloHumano: 'Alteração de carteira usando identificador de outro cliente',
    consequenciaAntesDepois:
      'Antes, era possível consultar e redirecionar resgates enviando o identificador de outro cliente. Depois da correção, o servidor exige que a carteira pertença ao titular conectado.',
    problemaHumano:
      'O servidor confiava no identificador enviado na requisição sem conferir se pertencia ao titular conectado.',
    consequenciaHumana:
      'Um atacante autenticado podia consultar dados alheios e redirecionar futuros resgates para sua própria carteira.',
  },
  'LAB-04': {
    shortTab: 'Sessão após sair',
    tituloHumano: 'Sessão encerrada continuava aceita pelo sistema',
    consequenciaAntesDepois:
      'Antes, tokens antigos continuavam válidos mesmo depois de o investidor sair da conta. Depois da correção, sessões expiradas ou encerradas são recusadas na hora.',
    problemaHumano:
      'A validação conferia apenas a assinatura do acesso, sem checar o horário de vencimento nem a lista de saídas.',
    consequenciaHumana:
      'Tokens antigos ou capturados permaneciam válidos indefinidamente mesmo após o usuário encerrar a sessão.',
  },
  'LAB-06': {
    shortTab: 'Dados em logs',
    tituloHumano: 'Senhas e CPFs apareciam sem proteção no histórico interno',
    consequenciaAntesDepois:
      'Antes, senhas e CPFs ficavam visíveis no histórico interno sem verificação de integridade. Depois da correção, campos sensíveis são mascarados e os registros usam cadeia verificável.',
    problemaHumano:
      'O registrador salvava o conteúdo bruto recebido (com senha, token e CPF) sem mascarar campos nem encadear hashes.',
    consequenciaHumana:
      'Exposição de dados sensíveis para quem lesse os logs e impossibilidade de detectar alterações no histórico.',
  },
  'LAB-05': {
    shortTab: 'Tentativas ilimitadas',
    tituloHumano: 'Tentativas seguidas de senha sem bloqueio',
    consequenciaAntesDepois:
      'Antes, scripts podiam testar milhares de senhas seguidas sem bloqueio. Depois da correção, excessos por origem e conta são bloqueados automaticamente.',
    problemaHumano: 'Não havia contagem de erros por endereço de origem nem por conta em janela de tempo.',
    consequenciaHumana: 'Scripts automáticos podiam testar milhares de senhas por minuto sem encontrar bloqueio.',
  },
};

const refDateFmt = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: 'America/Sao_Paulo',
});

const sessionTimeFmt = new Intl.DateTimeFormat('pt-BR', {
  timeStyle: 'medium',
  timeZone: 'America/Sao_Paulo',
});

function formatReadableDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : refDateFmt.format(d);
}

export function LabPanel({ initial }: { initial: LabReport }) {
  const { notifyContainmentChange, syncContainmentActive, demoTourActive, startDemoTour } = useViewMode();
  const [report, setReport] = useState<LabReport>(initial);
  const [selectedId, setSelectedId] = useState<LabFindingSpec['id']>(initial.cenarios[0]?.spec.id ?? 'LAB-02');
  const [singleResult, setSingleResult] = useState<LabSingleExecutionResult | null>(null);
  const [sessionRanAt, setSessionRanAt] = useState<Date | null>(null);
  const [sessionSuiteRanAt, setSessionSuiteRanAt] = useState<Date | null>(null);
  const [cb, setCb] = useState<CircuitBreakerSnapshot | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [erroSessao, setErroSessao] = useState<string | null>(null);
  const [erroCb, setErroCb] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/circuit-breaker', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((snap) => {
        if (snap && typeof snap.ativo === 'boolean') {
          const parsed = snap as CircuitBreakerSnapshot;
          setCb(parsed);
          syncContainmentActive(Boolean(parsed.ativo));
        }
      })
      .catch(() => {});
  }, [syncContainmentActive]);

  async function executarBateria() {
    setBusy('suite');
    setErroSessao(null);
    try {
      const res = await fetch('/api/laboratorio/executar', { method: 'POST', cache: 'no-store' });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || typeof data.totalFalhas !== 'number') {
        setErroSessao(typeof data?.erro === 'string' ? data.erro : 'Não foi possível executar a bateria nesta sessão.');
        return;
      }
      setReport(data as LabReport);
      setSessionSuiteRanAt(new Date());
    } catch {
      setErroSessao('O ambiente isolado não respondeu nesta sessão. Os quadros acima exibem apenas a referência documentada.');
    } finally {
      setBusy(null);
    }
  }

  async function executarCenario(id: LabFindingSpec['id'], modo: 'vulnerable' | 'hardened') {
    setBusy(`${id}-${modo}`);
    setErroSessao(null);
    try {
      const res = await fetch('/api/laboratorio/executar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ id, modo }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || typeof data.httpStatus !== 'number') {
        setErroSessao(typeof data?.erro === 'string' ? data.erro : 'Não foi possível executar este caso nesta sessão.');
        return;
      }
      setSingleResult(data as LabSingleExecutionResult);
      setSessionRanAt(new Date());
    } catch {
      setErroSessao('O ambiente de teste está indisponível agora. Tente novamente em instantes.');
    } finally {
      setBusy(null);
    }
  }

  async function acionarDisjuntor(acao: 'disparar_ddos' | 'restaurar') {
    setBusy(acao);
    setErroCb(null);
    try {
      const res = await fetch('/api/circuit-breaker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ acao }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || typeof data.ativo !== 'boolean') {
        setErroCb(typeof data?.erro === 'string' ? data.erro : 'Não foi possível atualizar o estado de contenção.');
        return;
      }
      const snap = data as CircuitBreakerSnapshot;
      setCb(snap);
      syncContainmentActive(Boolean(snap.ativo));
      notifyContainmentChange(snap.canalRevogado?.value ?? 'IS-482913');
    } catch {
      setErroCb('Não foi possível atualizar o estado de contenção.');
    } finally {
      setBusy(null);
    }
  }

  const selecionado = report.cenarios.find((c) => c.spec.id === selectedId) ?? report.cenarios[0]!;
  const human = CASE_HUMAN_META[selecionado.spec.id];
  const activeResult = singleResult && singleResult.id === selecionado.spec.id ? singleResult : null;
  const readableRefDate = formatReadableDate(report.geradoEm);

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
        <p className="module-tag">SOC e Engenharia · Laboratório</p>
        <h1>Como a correção protege os dados?</h1>
      </div>

      {/* Apresentação da Lina e resultado da sessão quando executado */}
      <section aria-live="polite" className="lina-stage">
        <div className={`card lina with-pose ${linaTone}`} style={{ marginTop: 0 }}>
          <LinaPose pose={linaPose} />
          <div>
            {!activeResult && !erroSessao && (
              <p className="lina-lead-title">
                <strong>Lina:</strong> Escolha um caso para comparar o que acontecia antes e depois da correção.
              </p>
            )}

            {erroSessao && (
              <>
                <div className="row" style={{ marginBottom: 6 }}>
                  <span className="chip fail session-badge">Resultado desta sessão · Indisponível</span>
                </div>
                <p className="lina-lead-title">
                  <strong>Lina:</strong> Não foi possível concluir a execução nesta sessão.
                </p>
                <p className="error" style={{ margin: '6px 0 0', fontSize: '0.92rem' }}>{erroSessao}</p>
              </>
            )}

            {activeResult && !erroSessao && (
              <>
                <div className="row" style={{ marginBottom: 6 }}>
                  <span className={`chip ${activeResult.explorado ? 'fail' : 'ok'} session-badge`}>
                    Resultado desta sessão · {sessionRanAt ? sessionTimeFmt.format(sessionRanAt) : 'agora'} · HTTP {activeResult.httpStatus}
                  </span>
                  {!activeResult.explorado && activeResult.usoLegitimoPreservado && (
                    <span className="chip ok">Uso legítimo preservado</span>
                  )}
                </div>
                <p className="lina-lead-title">
                  <strong>Lina:</strong>{' '}
                  {activeResult.explorado
                    ? 'Na simulação vulnerável desta sessão, a falha permitiu expor os dados ou burlar o controle.'
                    : 'Neste cenário, o teste desta sessão confirmou a correção. O detalhe completo aparece abaixo.'}
                </p>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Seletor de 1 caso por vez com nome cotidiano */}
      <section className="card" aria-labelledby="lab-select-heading">
        <h2 id="lab-select-heading" style={{ margin: '0 0 10px', fontSize: '1.05rem' }}>
          Escolha um caso
        </h2>

        <div className="row" role="tablist" aria-label="Casos do laboratório">
          {report.cenarios.map((c) => {
            const active = c.spec.id === selectedId;
            const meta = CASE_HUMAN_META[c.spec.id];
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
                  setErroSessao(null);
                }}
              >
                {meta?.shortTab ?? c.spec.titulo}
              </button>
            );
          })}
        </div>
      </section>

      {/* Caso selecionado: Problema → Consequência → Comparação documentada → Conferir correção */}
      <section className="card" aria-labelledby="case-title">
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
          <span className="chip pending ref-badge">Referência documentada · {readableRefDate}</span>
          <a href={REPO_LAB_DOC} target="_blank" rel="noopener noreferrer" style={{ fontSize: '0.84rem' }}>
            Ver evidência no GitHub ↗
          </a>
        </div>

        <h2 id="case-title" style={{ margin: '0 0 8px', fontSize: '1.15rem' }}>
          {human?.tituloHumano ?? selecionado.spec.titulo}
        </h2>
        <p style={{ margin: '0 0 14px', fontSize: '0.95rem' }}>
          {human?.consequenciaAntesDepois ?? selecionado.spec.impacto}
        </p>

        <div className="grid-cards" style={{ marginBottom: 14 }}>
          <div className="subpanel">
            <strong style={{ display: 'block', marginBottom: 4 }}>Problema</strong>
            <p className="muted" style={{ margin: 0, fontSize: '0.88rem' }}>
              {human?.problemaHumano ?? selecionado.spec.causaRaiz}
            </p>
          </div>
          <div className="subpanel">
            <strong style={{ display: 'block', marginBottom: 4 }}>Consequência</strong>
            <p className="muted" style={{ margin: 0, fontSize: '0.88rem' }}>
              {human?.consequenciaHumana ?? selecionado.spec.impacto}
            </p>
          </div>
        </div>

        <h3 className="card-title" style={{ marginBottom: 8 }}>Comparação documentada</h3>
        <div className="split-screen">
          <div className="subpanel" style={{ borderLeft: '3px solid var(--destructive)' }}>
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
              <strong>Antes (vulnerável)</strong>
              <span className="chip fail">Documentado: exposta</span>
            </div>
            <p className="muted" style={{ margin: '0 0 10px', fontSize: '0.88rem' }}>
              {selecionado.antesVulneravel.resumo}
            </p>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void executarCenario(selecionado.spec.id, 'vulnerable')}
            >
              {busy === `${selecionado.spec.id}-vulnerable` ? 'Simulando…' : 'Simular versão vulnerável'}
            </button>
          </div>

          <div className="subpanel" style={{ borderLeft: '3px solid var(--success)' }}>
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
              <strong>Depois (corrigida)</strong>
              <span className="chip ok">Documentado: corrigida</span>
            </div>
            <p className="muted" style={{ margin: '0 0 10px', fontSize: '0.88rem' }}>
              {selecionado.depoisCorrigido.resumo}
            </p>
            <button
              type="button"
              className="primary"
              disabled={busy !== null}
              onClick={() => void executarCenario(selecionado.spec.id, 'hardened')}
            >
              {busy === `${selecionado.spec.id}-hardened` ? 'Executando…' : 'Conferir correção'}
            </button>
          </div>
        </div>

        {(activeResult || erroSessao) && (
          <div
            className="subpanel"
            style={{
              marginTop: 14,
              borderLeft: `3px solid ${erroSessao ? 'var(--warning)' : activeResult?.explorado ? 'var(--destructive)' : 'var(--success)'}`,
            }}
            aria-live="polite"
          >
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
              <strong>Resultado desta sessão</strong>
              {erroSessao ? (
                <span className="chip fail">Falha na execução</span>
              ) : (
                <span className={`chip ${activeResult!.explorado ? 'fail' : 'ok'}`}>
                  {activeResult!.explorado ? 'Falha reproduzida' : 'Correção confirmada'} · HTTP {activeResult!.httpStatus}
                </span>
              )}
            </div>
            {erroSessao ? (
              <p className="error" style={{ margin: 0, fontSize: '0.88rem' }}>{erroSessao}</p>
            ) : (
              <>
                <p style={{ margin: '0 0 6px', fontSize: '0.9rem' }}>{activeResult!.resumo}</p>
                <p className="muted" style={{ margin: 0, fontSize: '0.82rem' }}>
                  Executado nesta sessão às {sessionRanAt ? sessionTimeFmt.format(sessionRanAt) : 'agora'} ·{' '}
                  {activeResult!.usoLegitimoPreservado ? 'Uso legítimo preservado' : 'Ação bloqueada conforme esperado'}.
                </p>
              </>
            )}
          </div>
        )}
      </section>

      {/* Caso de contenção com acesso ao incidente correspondente */}
      <section className="card" id="circuit-breaker" aria-labelledby="cb-heading">
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
          <span className={`chip ${cb?.ativo ? 'fail' : 'ok'}`}>
            {cb?.ativo ? 'Contenção ativa · Código IS-482913 suspenso' : 'Contenção automática · Código IS-482913'}
          </span>
        </div>
        <h2 id="cb-heading" style={{ margin: '4px 0 6px', fontSize: '1.08rem' }}>
          Contenção de incidente em canal comprometido
        </h2>
        <p className="muted" style={{ margin: 0, fontSize: '0.9rem' }}>
          Quando uma rajada suspeita é detectada, o sistema suspende preventivamente o código{' '}
          <span className="mono">IS-482913</span> e abre o acompanhamento na área de resposta a incidentes.
        </p>
        {erroCb && <p className="error" style={{ margin: '8px 0 0' }}>{erroCb}</p>}
        <div className="row" style={{ marginTop: 14 }}>
          <button
            type="button"
            className="primary"
            disabled={busy !== null}
            onClick={() => void acionarDisjuntor('disparar_ddos')}
          >
            {busy === 'disparar_ddos' ? 'Simulando…' : 'Simular bloqueio por rajada'}
          </button>
          {cb?.ativo && (
            <button type="button" disabled={busy !== null} onClick={() => void acionarDisjuntor('restaurar')}>
              Restaurar operação normal
            </button>
          )}
          <Link href="/incidente?origem=laboratorio" className="button-link">
            Abrir incidente correspondente →
          </Link>
        </div>
      </section>

      {/* Detalhes técnicos, código e suíte completa sob demanda */}
      <details className="card disclosure" open={Boolean(activeResult)}>
        <summary>Detalhes técnicos, código e registros ({selecionado.spec.id})</summary>
        <div className="disclosure-body">
          <p className="muted" style={{ margin: '0 0 8px', fontSize: '0.84rem' }}>
            <span className="mono">{selecionado.spec.id}</span> · CVSS {selecionado.spec.cvss.toFixed(1)} ·{' '}
            {selecionado.spec.cwe} · {selecionado.spec.asvs}
          </p>
          <p className="muted" style={{ marginTop: 0, fontSize: '0.84rem' }}>
            {selecionado.spec.componente} · Remediação: {selecionado.spec.remediacao}
          </p>
          {activeResult ? (
            <>
              <p className="mono" style={{ marginTop: 0 }}>{activeResult.payloadEnviado}</p>
              <p style={{ margin: '0 0 8px' }}>
                <strong>
                  Registros de auditoria ({activeResult.integridadeCadeia ? 'cadeia verificável íntegra' : 'sem proteção de cadeia / vazamento'}):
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
            <Link href="/sentinel">Abrir eventos no Monitoramento Sentinel →</Link>
          </div>
        </div>
      </details>

      <details className="card disclosure">
        <summary>
          {sessionSuiteRanAt
            ? `Bateria completa executada nesta sessão (${report.corrigidasDepois}/${report.totalFalhas})`
            : `Referência documentada da suíte completa (${report.totalFalhas} casos)`}
        </summary>
        <div className="disclosure-body">
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
            <span className="muted" style={{ fontSize: '0.86rem' }}>
              {sessionSuiteRanAt
                ? `Executada nesta sessão às ${sessionTimeFmt.format(sessionSuiteRanAt)} · ${report.corrigidasDepois}/${report.totalFalhas} corrigidos.`
                : `Referência gerada em ${readableRefDate} (versão ${selecionado.spec.id}..LAB-06 · ${report.alvo}).`}
            </span>
            <button type="button" onClick={() => void executarBateria()} disabled={busy !== null}>
              {busy === 'suite' ? 'Executando 6 casos…' : 'Executar todos os 6 casos nesta sessão'}
            </button>
          </div>

          <div className="table-wrap subpanel" style={{ padding: 0 }}>
            <table className="sim table-stack-mobile">
              <thead>
                <tr>
                  <th>Caso</th>
                  <th>Código / CVSS</th>
                  <th>CWE / ASVS</th>
                  <th>Antes</th>
                  <th>Depois</th>
                </tr>
              </thead>
              <tbody>
                {report.cenarios.map((c) => (
                  <tr key={c.spec.id}>
                    <td className="stack-full" data-label="Caso">
                      {CASE_HUMAN_META[c.spec.id]?.shortTab ?? c.spec.titulo}
                    </td>
                    <td className="mono nowrap-cell" data-label="Código / CVSS">
                      {c.spec.id} · {c.spec.cvss.toFixed(1)}
                    </td>
                    <td className="mono stack-full" data-label="CWE / ASVS">
                      {c.spec.cwe} · {c.spec.asvs}
                    </td>
                    <td className="nowrap-cell" data-label="Antes">
                      <span className={`chip ${c.antesVulneravel.explorado ? 'fail' : 'ok'}`}>
                        {c.antesVulneravel.explorado ? 'Exposta' : 'Não explorada'}
                      </span>
                    </td>
                    <td className="nowrap-cell" data-label="Depois">
                      <span
                        className={`chip ${c.depoisCorrigido.bloqueado && c.depoisCorrigido.usoLegitimoPreservado ? 'ok' : 'fail'}`}
                      >
                        {c.depoisCorrigido.bloqueado && c.depoisCorrigido.usoLegitimoPreservado ? 'Corrigida' : 'Falhou'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
