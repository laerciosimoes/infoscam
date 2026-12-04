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
  introHumano: string;
  problemaHumano: string;
  consequenciaHumana: string;
}

const CASE_HUMAN_META: Record<string, CaseHumanMeta> = {
  'LAB-02': {
    shortTab: 'Ordens de terceiros',
    tituloHumano: 'Consulta mostrava ordens de outras pessoas',
    introHumano: 'Uma consulta mostrava ordens de outras pessoas. Veja o que mudou depois da correção.',
    problemaHumano:
      'O filtro de busca aceitava trechos que burlavam a regra da consulta e retornava registros de todos os investidores.',
    consequenciaHumana:
      'Qualquer pessoa autenticada conseguia listar ativos, valores e identificadores de terceiros em uma única requisição.',
  },
  'LAB-03': {
    shortTab: 'Emissão sem verificação',
    tituloHumano: 'Operação administrativa sem segundo fator de confirmação',
    introHumano: 'Uma ação sensível de emissão acontecia sem exigir código temporário e usava chave fixa no código.',
    problemaHumano:
      'A bridge permitia emitir cotas administrativas apenas com senha simples e guardava a chave de assinatura no código-fonte.',
    consequenciaHumana:
      'Uma senha vazada ou acesso ao código possibilitaria forjar sessões e emitir cotas sem autorização adicional.',
  },
  'LAB-01': {
    shortTab: 'Carteira de outro cliente',
    tituloHumano: 'Alteração de carteira usando identificador de outro cliente',
    introHumano: 'Um usuário conseguia informar o número da conta de outra pessoa e alterar a carteira de recebimento.',
    problemaHumano:
      'O servidor confiava no identificador enviado na requisição sem conferir se pertencia ao titular conectado.',
    consequenciaHumana:
      'Um atacante autenticado podia consultar dados alheios e redirecionar futuros resgates para sua própria carteira.',
  },
  'LAB-04': {
    shortTab: 'Sessão após logout',
    tituloHumano: 'Sessão encerrada continuava aceita pelo sistema',
    introHumano: 'Mesmo depois de sair da conta ou vencer o prazo, o acesso antigo continuava funcionando.',
    problemaHumano:
      'A validação conferia apenas a assinatura do acesso, sem checar o horário de vencimento nem a lista de saídas.',
    consequenciaHumana:
      'Tokens antigos ou capturados permaneciam válidos indefinidamente mesmo após o usuário encerrar a sessão.',
  },
  'LAB-06': {
    shortTab: 'Dados expostos em logs',
    tituloHumano: 'Senhas e CPFs apareciam sem proteção no histórico interno',
    introHumano: 'Registros operacionais gravavam dados pessoais e segredos em texto aberto e sem proteção contra edição.',
    problemaHumano:
      'O registrador salvava o conteúdo bruto recebido (com senha, token e CPF) sem mascarar campos nem encadear hashes.',
    consequenciaHumana:
      'Exposição de dados sensíveis para quem lesse os logs e impossibilidade de detectar alterações no histórico.',
  },
  'LAB-05': {
    shortTab: 'Tentativas ilimitadas',
    tituloHumano: 'Tentativas seguidas de senha sem bloqueio',
    introHumano: 'O formulário de entrada aceitava tentativas contínuas sem aplicar pausa ou limite por origem.',
    problemaHumano:
      'Não havia contagem de erros por endereço de origem nem por conta em janela de tempo.',
    consequenciaHumana:
      'Scripts automáticos podiam testar milhares de senhas por minuto sem encontrar bloqueio.',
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
  const { isSoc } = useViewMode();
  const [report, setReport] = useState<LabReport>(initial);
  const [selectedId, setSelectedId] = useState<LabFindingSpec['id']>(initial.cenarios[0]?.spec.id ?? 'LAB-02');
  const [singleResult, setSingleResult] = useState<LabSingleExecutionResult | null>(null);
  const [sessionRanAt, setSessionRanAt] = useState<Date | null>(null);
  const [sessionSuiteRanAt, setSessionSuiteRanAt] = useState<Date | null>(null);
  const [cb, setCb] = useState<CircuitBreakerSnapshot | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [erroSessao, setErroSessao] = useState<string | null>(null);
  const [erroCb, setErroCb] = useState<string | null>(null);
  const [evidenceOpen, setEvidenceOpen] = useState(isSoc);
  const [suiteOpen, setSuiteOpen] = useState(isSoc);

  useEffect(() => {
    setEvidenceOpen(isSoc || Boolean(singleResult));
    setSuiteOpen(isSoc);
  }, [isSoc, singleResult]);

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
      setErroSessao('Serviço do laboratório indisponível nesta sessão. Os dados exibidos acima são apenas de referência.');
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
        setErroSessao(typeof data?.erro === 'string' ? data.erro : 'Não foi possível executar o caso agora.');
        return;
      }
      setSingleResult(data as LabSingleExecutionResult);
      setSessionRanAt(new Date());
    } catch {
      setErroSessao('Não foi possível conectar ao ambiente de teste agora.');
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
      setCb(data as CircuitBreakerSnapshot);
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
        <p className="module-tag">
          {isSoc ? `Passo 03 · Laboratório Antes vs. Depois · ${report.alvo}` : 'Passo 03 · Laboratório · Comparação em ambiente isolado'}
        </p>
        <h1>Como a correção protege os dados?</h1>
      </div>

      {isSoc && (
        <div className="soc-status-strip" style={{ marginBottom: 14 }}>
          <span>AMBIENTE: Aurora Ledger Bridge (em memória)</span>
          <span>CONTROLES: OWASP ASVS 5.0 · CWE · CVSS</span>
          <span>ISOLAMENTO: sem exposição de sistema real</span>
        </div>
      )}

      {/* Lina apresentando o caso selecionado (sem declarar resultado desta sessão antes da execução) */}
      <section aria-live="polite" className="lina-stage">
        <div className={`card lina with-pose ${linaTone}`} style={{ marginTop: 0 }}>
          <LinaPose pose={linaPose} />
          <div>
            {!activeResult && !erroSessao && (
              <>
                <div className="row" style={{ marginBottom: 6 }}>
                  <span className="chip pending ref-badge">Resultado de referência · {readableRefDate}</span>
                  <span className="chip mod">Ambiente isolado · dados sintéticos</span>
                </div>
                <p className="lina-lead-title">{human?.introHumano ?? selecionado.spec.titulo}</p>
                <p className="muted" style={{ margin: '6px 0 0', fontSize: '0.92rem' }}>
                  Os quadros abaixo mostram o comportamento documentado antes e depois. Clique em{' '}
                  <strong>Conferir a correção</strong> para executar este teste nesta sessão.
                </p>
              </>
            )}

            {erroSessao && (
              <>
                <div className="row" style={{ marginBottom: 6 }}>
                  <span className="chip fail session-badge">Resultado desta sessão · Indisponível</span>
                </div>
                <p className="lina-lead-title">Não foi possível concluir a execução nesta sessão.</p>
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
                  {activeResult.explorado
                    ? 'Na versão vulnerável simulada, a falha permitiu expor os dados ou burlar o controle.'
                    : 'Neste cenário, o teste desta sessão confirmou a correção.'}
                </p>
                <p style={{ margin: '6px 0 0', fontSize: '0.92rem' }}>{activeResult.resumo}</p>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Seletor de 1 caso por vez com nomes humanos na frente */}
      <section className="card" aria-labelledby="lab-select-heading">
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
          <div>
            <h2 id="lab-select-heading" style={{ margin: 0, fontSize: '1.05rem' }}>
              Escolha um caso para comparar
            </h2>
            <p className="muted" style={{ margin: '2px 0 0', fontSize: '0.84rem' }}>
              Referência documentada em {readableRefDate} (simulação em memória, sem tocar dados reais)
            </p>
          </div>
        </div>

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
                {isSoc ? (
                  <>
                    <span className="mono">{c.spec.id}</span> · {meta?.shortTab ?? c.spec.titulo} (CVSS {c.spec.cvss.toFixed(1)})
                  </>
                ) : (
                  meta?.shortTab ?? c.spec.titulo
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Caso organizado em: Problema → Consequência → Comparação de referência → Execução nesta sessão */}
      <section className="card" aria-labelledby="case-title">
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
          <span className="chip pending ref-badge">Resultado de referência · {readableRefDate}</span>
          {isSoc && (
            <span className="row">
              <strong className="mono">{selecionado.spec.id}</strong>
              <span className={`cvss-badge${selecionado.spec.cvss < 8 ? ' med' : ''}`}>
                CVSS {selecionado.spec.cvss.toFixed(1)}
              </span>
              <span className="mono muted">{selecionado.spec.cwe} · {selecionado.spec.asvs}</span>
            </span>
          )}
        </div>

        <h2 id="case-title" style={{ margin: '0 0 10px', fontSize: '1.15rem' }}>
          {human?.tituloHumano ?? selecionado.spec.titulo}
        </h2>

        <div className="grid-cards" style={{ marginBottom: 14 }}>
          <div className="subpanel">
            <strong style={{ display: 'block', marginBottom: 4 }}>Problema</strong>
            <p className="muted" style={{ margin: 0, fontSize: '0.88rem' }}>
              {isSoc ? selecionado.spec.causaRaiz : human?.problemaHumano ?? selecionado.spec.causaRaiz}
            </p>
          </div>
          <div className="subpanel">
            <strong style={{ display: 'block', marginBottom: 4 }}>Consequência</strong>
            <p className="muted" style={{ margin: 0, fontSize: '0.88rem' }}>
              {isSoc ? selecionado.spec.impacto : human?.consequenciaHumana ?? selecionado.spec.impacto}
            </p>
          </div>
        </div>

        <h3 className="card-title" style={{ marginBottom: 8 }}>Comparação documentada (Antes / Depois)</h3>
        <div className="split-screen">
          <div className="subpanel" style={{ borderLeft: '3px solid var(--destructive)' }}>
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
              <strong>Antes (versão vulnerável)</strong>
              <span className="chip fail">Referência: exposta</span>
            </div>
            <p className="muted" style={{ margin: '0 0 10px', fontSize: '0.88rem' }}>
              {selecionado.antesVulneravel.resumo}
            </p>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void executarCenario(selecionado.spec.id, 'vulnerable')}
            >
              {busy === `${selecionado.spec.id}-vulnerable` ? 'Simulando…' : 'Simular cenário vulnerável'}
            </button>
          </div>

          <div className="subpanel" style={{ borderLeft: '3px solid var(--success)' }}>
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
              <strong>Depois (versão corrigida)</strong>
              <span className="chip ok">Referência: corrigida</span>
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
              {busy === `${selecionado.spec.id}-hardened` ? 'Executando…' : 'Conferir a correção'}
            </button>
          </div>
        </div>

        {/* Bloco exclusivo de Resultado desta sessão (só aparece após ação confirmada ou erro) */}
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
                  Executado ao vivo nesta sessão às {sessionRanAt ? sessionTimeFmt.format(sessionRanAt) : 'agora'} ·{' '}
                  {activeResult!.usoLegitimoPreservado ? 'Uso legítimo preservado' : 'Ação bloqueada conforme esperado'}.
                </p>
              </>
            )}
          </div>
        )}
      </section>

      {/* Ligação com Resposta em 30 min */}
      <section className="card" id="circuit-breaker" aria-labelledby="cb-heading">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div>
            <span className={`chip ${cb?.ativo ? 'fail' : 'ok'}`}>
              {cb?.ativo
                ? 'Contenção ativa · Código IS-482913 suspenso'
                : isSoc
                  ? 'Contenção automática · Circuit Breaker'
                  : 'Proteção contra excesso de pedidos'}
            </span>
            <h2 id="cb-heading" style={{ margin: '8px 0 4px', fontSize: '1.08rem' }}>
              Quando há rajada de tentativas suspeitas, o sistema suspende o código e aciona a resposta da equipe
            </h2>
            <p className="muted" style={{ margin: 0, fontSize: '0.9rem' }}>
              Uma sequência rápida de acessos bloqueados suspende preventivamente o código{' '}
              <span className="mono">IS-482913</span> e abre o acompanhamento no roteiro de 30 minutos.
            </p>
          </div>
        </div>
        {erroCb && <p className="error" style={{ margin: '8px 0 0' }}>{erroCb}</p>}
        <div className="row" style={{ marginTop: 14 }}>
          <button
            type="button"
            className="primary"
            disabled={busy !== null}
            onClick={() => void acionarDisjuntor('disparar_ddos')}
          >
            {busy === 'disparar_ddos' ? 'Simulando…' : isSoc ? 'Simular ataque DDoS (60 req)' : 'Simular bloqueio por rajada'}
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

      {/* Evidência técnica, código, logs e suíte completa (abertos automaticamente no modo SOC) */}
      <details
        className="card disclosure"
        open={evidenceOpen}
        onToggle={(e) => setEvidenceOpen(e.currentTarget.open)}
      >
        <summary>
          {isSoc
            ? `Evidência técnica, código e logs sanitizados (${selecionado.spec.id})`
            : 'Evidência da correção (código e registros)'}
        </summary>
        <div className="disclosure-body">
          {isSoc && (
            <p className="muted" style={{ marginTop: 0, fontSize: '0.84rem' }}>
              {selecionado.spec.componente} · Remediação: {selecionado.spec.remediacao}
            </p>
          )}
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

      <details
        className="card disclosure"
        open={suiteOpen}
        onToggle={(e) => setSuiteOpen(e.currentTarget.open)}
      >
        <summary>
          {sessionSuiteRanAt
            ? `Bateria completa executada nesta sessão (${report.corrigidasDepois}/${report.totalFalhas})`
            : `Suíte completa de referência (${report.totalFalhas} cenários)`}
        </summary>
        <div className="disclosure-body">
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
            <span className="muted" style={{ fontSize: '0.86rem' }}>
              {sessionSuiteRanAt
                ? `Executada nesta sessão às ${sessionTimeFmt.format(sessionSuiteRanAt)} · ${report.corrigidasDepois}/${report.totalFalhas} corrigidos.`
                : `Resultado de referência gerado em ${readableRefDate} (ISO: ${report.geradoEm}).`}
            </span>
            <button type="button" onClick={() => void executarBateria()} disabled={busy !== null}>
              {busy === 'suite' ? 'Executando 6 casos…' : 'Executar todos os 6 casos agora'}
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

      <aside className="journey-next" aria-label="Próximo passo da jornada">
        <div>
          <p className="journey-next-kicker">Próximo passo · 04 de 04</p>
          <p className="journey-next-desc">
            Quando um ataque acontece em produção, veja como a equipe suspende o canal em até 30 minutos.
          </p>
        </div>
        <Link href="/incidente?origem=laboratorio" className="button-link">
          Ir para Resposta em 30 min →
        </Link>
      </aside>
    </div>
  );
}
