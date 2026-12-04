'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Banknote,
  Building2,
  CircleCheck,
  CircleDashed,
  FileDown,
  Fingerprint,
  Globe,
  Info,
  Landmark,
  LoaderCircle,
  RotateCcw,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';
import type {
  EstadoVeredito,
  Etapa,
  EtapaId,
  Investigacao,
  InvestigacaoEntrada,
  Risco,
  SeveridadeEvidencia,
  StatusEtapa,
} from '@infoscam/core';
import {
  cnpjDigitosInvalidos,
  laudoCanonico,
  maskCnpjInput,
  maskTelefoneInput,
  MAX_CAMPO_CHARS,
  MSG_CAMPO_VAZIO,
  NOTA_TELEFONE,
} from '@infoscam/core/investigacao';
import { CopyButton } from '../copy-button';
import { LinaPose } from '../lina-pose';
import { ReportButton } from '../report-button';

export interface Cenario {
  titulo: string;
  descricao: string;
  tom: Risco | 'real';
  entrada: InvestigacaoEntrada;
}

type Form = Required<InvestigacaoEntrada>;
const VAZIO: Form = { url: '', cnpj: '', pix: '', telefone: '' };

const FAIL_CLOSED = 'Não foi possível confirmar agora. Não pague nada e procure o canal oficial.';
const TIMEOUT_MS = 15_000;
const MSG_TIMEOUT = 'A investigação demorou demais e foi cancelada. Tente de novo em instantes; até lá, não pague nada.';
/** Steps are revealed one by one after the answer arrives: 5 × 250 ms ≤ 1.5 s in total. */
const PASSO_MS = 250;

/** Only the icons live here: step titles, descriptions and order come from the server. */
const ICONE: Record<EtapaId, LucideIcon> = {
  registro: ShieldCheck,
  dominio: Globe,
  receita: Landmark,
  pix: Banknote,
  titularidade: ArrowLeftRight,
};

const SEV_CLASS: Record<SeveridadeEvidencia, string> = { Baixa: 'sev-baixa', Média: 'sev-media', Alta: 'sev-alta', Crítica: 'sev-critica' };

const STATUS_LABEL: Record<StatusEtapa, string> = { ok: 'confere', alerta: 'alerta', info: 'sem alerta forte', sem_dados: 'sem dados' };

const obj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const str = (x: unknown): x is string => typeof x === 'string';
const STATUS: StatusEtapa[] = ['ok', 'alerta', 'info', 'sem_dados'];

const isEtapa = (e: unknown): e is Etapa =>
  obj(e) &&
  str(e.id) &&
  e.id in ICONE &&
  str(e.titulo) &&
  str(e.descricao) &&
  STATUS.includes(e.status as StatusEtapa) &&
  Array.isArray(e.achados) &&
  e.achados.every((a) => obj(a) && str(a.texto) && str(a.fonte));

const isResult = (x: unknown): x is Investigacao => {
  if (!obj(x)) return false;
  const { veredito: v, titularidade: t, telefone: tel, auditoria: a } = x;
  return (
    obj(v) && str(v.estado) && str(v.risco) && str(v.rotulo) &&
    str(x.lina) &&
    Array.isArray(x.etapas) && x.etapas.length > 0 && x.etapas.every(isEtapa) &&
    Array.isArray(x.evidencias) &&
    obj(t) && str(t.estado) && str(t.titulo) && str(t.motivo) &&
    obj(tel) && typeof tel.informado === 'boolean' && str(tel.nota) &&
    obj(a) && str(a.sha256) && str(a.emitidoEm) && str(a.jobId) && obj(a.registro) &&
    typeof a.registro.assinaturaValida === 'boolean' && typeof a.registro.dentroDaValidade === 'boolean'
  );
};

const reduzMovimento = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function InvestigationPanel({ cenarios }: { cenarios: Cenario[] }) {
  const [form, setForm] = useState<Form>(VAZIO);
  const [estado, setEstado] = useState<'idle' | 'running' | 'result'>('idle');
  const [result, setResult] = useState<Investigacao | null>(null);
  const [revelados, setRevelados] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const pedido = useRef<AbortController | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const [cenario, setCenario] = useState('');
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(
    () => () => {
      clearInterval(timer.current);
      pedido.current?.abort();
    },
    [],
  );

  const set = (k: keyof Form, v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setCenario('');
  };

  async function investigar(valores: Form) {
    clearInterval(timer.current);
    const body: InvestigacaoEntrada = {};
    for (const k of ['url', 'cnpj', 'pix', 'telefone'] as const) if (valores[k].trim()) body[k] = valores[k].trim();
    if (Object.keys(body).length === 0) {
      setErro(MSG_CAMPO_VAZIO.charAt(0).toUpperCase() + MSG_CAMPO_VAZIO.slice(1) + '.');
      return;
    }
    setErro(null);
    setResult(null);
    setRevelados(0);
    setEstado('running');
    pedido.current?.abort();
    const ac = new AbortController();
    pedido.current = ac;
    let expirou = false;
    const limite = setTimeout(() => {
      expirou = true;
      ac.abort();
    }, TIMEOUT_MS);
    try {
      const res = await fetch('/api/investigar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: ac.signal,
      });
      const data: unknown = await res.json().catch(() => null);
      if (!res.ok || !isResult(data)) {
        const msg = typeof (data as { erro?: unknown })?.erro === 'string' ? (data as { erro: string }).erro : null;
        setErro(res.status >= 500 || !msg ? FAIL_CLOSED : msg.charAt(0).toUpperCase() + msg.slice(1) + '.');
        setEstado('idle');
        return;
      }
      setResult(data);
      const total = data.etapas.length;
      if (reduzMovimento()) {
        setRevelados(total);
        setEstado('result');
        return;
      }
      let n = 0;
      timer.current = setInterval(() => {
        n += 1;
        setRevelados(n);
        if (n >= total) {
          clearInterval(timer.current);
          setEstado('result');
        }
      }, PASSO_MS);
    } catch {
      // Aborted by a newer request or by unmount: say nothing; by the timeout: say so.
      if (ac.signal.aborted && !expirou) return;
      setErro(expirou ? MSG_TIMEOUT : FAIL_CLOSED);
      setEstado('idle');
    } finally {
      clearTimeout(limite);
    }
  }

  useEffect(() => {
    if (estado === 'result') resultRef.current?.scrollIntoView({ behavior: reduzMovimento() ? 'auto' : 'smooth', block: 'start' });
  }, [estado]);

  /** Fill only: the investigation runs when the person presses the button, like with their own data. */
  const usarCenario = (c: Cenario) => {
    clearInterval(timer.current);
    pedido.current?.abort();
    setForm({
      url: c.entrada.url ?? '',
      cnpj: c.entrada.cnpj ?? '',
      pix: c.entrada.pix ?? '',
      telefone: c.entrada.telefone ?? '',
    });
    setResult(null);
    setRevelados(0);
    setErro(null);
    setEstado('idle');
    requestAnimationFrame(() => submitRef.current?.focus());
  };

  const reais = cenarios.filter((c) => c.tom === 'real');
  const ficticios = cenarios.filter((c) => c.tom !== 'real');
  const escolhido = cenario === '' ? null : cenarios[Number(cenario)] ?? null;

  const nova = () => {
    clearInterval(timer.current);
    setResult(null);
    setRevelados(0);
    setEstado('idle');
    formRef.current?.scrollIntoView({ behavior: reduzMovimento() ? 'auto' : 'smooth', block: 'start' });
  };

  const cnpjInvalido = cnpjDigitosInvalidos(form.cnpj);
  const ocupado = estado === 'running';

  return (
    <>
      <form
        ref={formRef}
        className="inv-card no-print"
        aria-labelledby="form-titulo"
        onSubmit={(e) => {
          e.preventDefault();
          void investigar(form);
        }}
      >
        <div className="entrada-head">
          <h2 id="form-titulo" className="inv-h">Nova investigação</h2>
          <select
            className="exemplo-select"
            aria-label="Preencher com um cenário pronto"
            aria-describedby="cenario-nota"
            value={cenario}
            disabled={ocupado}
            onChange={(e) => {
              const v = e.target.value;
              setCenario(v);
              const c = v === '' ? null : cenarios[Number(v)];
              if (c) usarCenario(c);
            }}
          >
            <option value="">Usar um cenário pronto…</option>
            <optgroup label="Dados reais · consulta ao vivo (RDAP e Receita)">
              {reais.map((c) => (
                <option key={c.titulo} value={cenarios.indexOf(c)}>
                  {c.titulo}
                </option>
              ))}
            </optgroup>
            <optgroup label="Empresa fictícia da demo · Aurora Investimentos">
              {ficticios.map((c) => (
                <option key={c.titulo} value={cenarios.indexOf(c)}>
                  {c.titulo}
                </option>
              ))}
            </optgroup>
          </select>
        </div>
        <p className="muted" style={{ margin: 0 }}>Informe ao menos um dos 4 dados do site suspeito.</p>
        <p id="cenario-nota" className="exemplo-nota inv-cenario-nota" aria-live="polite">
          {escolhido && (
            <>
              {escolhido.descricao}{' '}
              {escolhido.tom !== 'real' && 'Empresa fictícia da demo: os endereços .example não existem na internet. '}
              Clique em Iniciar investigação.
            </>
          )}
        </p>
        <div className="inv-form">
          <label>
            <span>URL do site alvo</span>
            <input
              className="mono-input"
              value={form.url}
              maxLength={MAX_CAMPO_CHARS}
              placeholder="https://site-suspeito.example"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => set('url', e.target.value)}
            />
          </label>
          <label>
            <span>CNPJ anunciado</span>
            <input
              className="mono-input"
              value={form.cnpj}
              placeholder="00.000.000/0000-00"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={cnpjInvalido}
              aria-describedby={cnpjInvalido ? 'cnpj-erro' : undefined}
              onChange={(e) => set('cnpj', maskCnpjInput(e.target.value))}
            />
            {cnpjInvalido && (
              <span id="cnpj-erro" className="error inv-hint">
                Dígitos verificadores inválidos. Você ainda pode investigar.
              </span>
            )}
          </label>
          <label className="span-2">
            <span>Chave ou Pix Copia e Cola</span>
            <textarea
              className="mono"
              value={form.pix}
              maxLength={MAX_CAMPO_CHARS}
              placeholder="00020126...6304XXXX, e-mail, CPF, CNPJ, telefone ou chave aleatória"
              spellCheck={false}
              onChange={(e) => set('pix', e.target.value)}
            />
          </label>
          <label>
            <span>Telefone de contato</span>
            <input
              className="mono-input"
              value={form.telefone}
              placeholder="(00) 00000-0000"
              inputMode="tel"
              autoComplete="off"
              aria-describedby="tel-nota"
              onChange={(e) => set('telefone', maskTelefoneInput(e.target.value))}
            />
            <span id="tel-nota" className="muted inv-hint">{capitalize(NOTA_TELEFONE)}: não muda o risco.</span>
          </label>
          <div className="inv-submit">
            <button ref={submitRef} type="submit" className="primary" disabled={ocupado}>
              {ocupado ? 'Investigando…' : 'Iniciar investigação'} <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
        {erro && (
          <p className="error" role="alert">
            {erro}
          </p>
        )}
      </form>

      {(estado !== 'idle' || result) && <Progresso etapas={result?.etapas ?? null} revelados={revelados} running={estado === 'running'} />}

      <div ref={resultRef} aria-live="polite">
        {estado === 'result' && result && <Resultado r={result} onNova={nova} />}
      </div>
    </>
  );
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function Progresso({ etapas, revelados, running }: { etapas: Etapa[] | null; revelados: number; running: boolean }) {
  const total = etapas?.length ?? 0;
  const pct = total ? Math.round((revelados / total) * 100) : 0;
  return (
    <section className="inv-card" aria-labelledby="etapas-titulo">
      <div className="inv-progress-head">
        <div>
          <p className="eyebrow">{running ? 'Investigação em execução' : 'Investigação concluída'}</p>
          <h2 id="etapas-titulo" className="inv-h">Etapas do motor</h2>
        </div>
        {total > 0 && (
          <span className="mono inv-count" aria-hidden="true">
            {revelados}/{total}
          </span>
        )}
      </div>
      <div className="inv-bar" role="progressbar" aria-valuemin={0} aria-valuemax={total || 1} aria-valuenow={revelados} aria-label="Etapas reveladas">
        <span style={{ width: `${pct}%` }} />
      </div>
      {!etapas ? (
        <p className="muted inv-step-status" style={{ fontSize: '0.9rem' }}>
          <LoaderCircle size={16} className="spin" aria-hidden="true" /> Consultando o motor do InfoScam…
        </p>
      ) : (
        <ol className="inv-steps">
          {etapas.map((e, i) => {
            const visivel = i < revelados;
            const atual = running && i === revelados;
            const Icone = ICONE[e.id] ?? Info;
            const StatusIcone = !visivel ? (atual ? LoaderCircle : CircleDashed) : e.status === 'alerta' ? AlertTriangle : e.status === 'ok' ? CircleCheck : Info;
            return (
              <li key={e.id} className={`inv-step ${visivel ? `st-${e.status}` : atual ? 'st-atual' : 'st-pendente'}`}>
                <span className="inv-step-icon" aria-hidden="true">
                  <Icone size={20} />
                </span>
                <div className="inv-step-body">
                  <div className="inv-step-title">
                    <strong>
                      {i + 1}. {e.titulo}
                    </strong>
                    <span className="inv-step-status">
                      <StatusIcone size={16} className={atual && !visivel ? 'spin' : undefined} aria-hidden="true" />
                      {visivel ? STATUS_LABEL[e.status] : atual ? 'em andamento' : 'aguardando'}
                    </span>
                  </div>
                  <div className="muted inv-step-desc">{e.descricao}</div>
                  {visivel && e.achados.length > 0 && (
                    <ul className="inv-achados">
                      {e.achados.map((a, j) => (
                        <li key={j}>
                          <span className="inv-arrow" aria-hidden="true">›</span> <span>{a.texto}</span>
                          {a.severidade && <span className={`inv-sev ${SEV_CLASS[a.severidade]}`}>{a.severidade}</span>}
                          <span className="inv-fonte">fonte: {a.fonte}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {visivel && e.achados.length === 0 && <div className="muted inv-step-desc">Nenhum dado informado para esta etapa.</div>}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

const VEREDITO_CLASS: Record<EstadoVeredito, string> = {
  OFICIAL: 'v-oficial',
  NAO_FOI_POSSIVEL_CONFIRMAR: 'v-nao-confirmado',
  baixo: 'v-baixo',
  atencao: 'v-atencao',
  perigo: 'v-perigo',
};

const VEREDITO_DICA: Record<EstadoVeredito, string> = {
  OFICIAL: 'Tudo o que foi informado consta no registro oficial assinado.',
  NAO_FOI_POSSIVEL_CONFIRMAR: 'O registro oficial não pôde ser confirmado agora: nada é tratado como oficial.',
  baixo: 'Sem sinais fortes, mas fora do registro oficial: só é oficial o que consta nele.',
  atencao: 'Há sinais que pedem cuidado: confirme pelo canal oficial antes de pagar.',
  perigo: 'Sinais fortes de golpe: não pague e não informe dados.',
};

/** Semicircle with 3 segments (baixo, atenção, perigo); OFICIAL is a distinct full green arc. No number anywhere. */
function Gauge({ estado, risco }: { estado: EstadoVeredito; risco: Risco }) {
  const p = (deg: number) => {
    const t = (deg * Math.PI) / 180;
    return `${(100 + 80 * Math.cos(t)).toFixed(2)} ${(100 - 80 * Math.sin(t)).toFixed(2)}`;
  };
  const arc = (from: number, to: number) => `M ${p(from)} A 80 80 0 0 1 ${p(to)}`;
  const segs: { r: Risco; from: number; to: number; label: string }[] = [
    { r: 'baixo', from: 180, to: 122, label: 'baixo' },
    { r: 'atencao', from: 118, to: 62, label: 'atenção' },
    { r: 'perigo', from: 58, to: 0, label: 'perigo' },
  ];
  const oficial = estado === 'OFICIAL';
  const alvo = { baixo: 151, atencao: 90, perigo: 29 }[risco];
  return (
    <svg viewBox="-22 -14 244 136" className="inv-gauge" role="img" aria-label={oficial ? 'Veredito: OFICIAL' : `Faixa de risco: ${risco}`}>
      {oficial ? (
        <path d={arc(180, 0)} fill="none" className="g-oficial" strokeWidth={14} strokeLinecap="round" />
      ) : (
        segs.map((s) => (
          <path key={s.r} d={arc(s.from, s.to)} fill="none" className={s.r === risco ? `g-on g-${s.r}` : 'g-off'} strokeWidth={14} strokeLinecap="round" />
        ))
      )}
      {!oficial && (
        <line
          x1={100}
          y1={100}
          x2={(100 + 58 * Math.cos((alvo * Math.PI) / 180)).toFixed(2)}
          y2={(100 - 58 * Math.sin((alvo * Math.PI) / 180)).toFixed(2)}
          className="g-needle"
          strokeWidth={3}
          strokeLinecap="round"
        />
      )}
      {!oficial && <circle cx={100} cy={100} r={6} className="g-hub" />}
      {oficial && (
        <g transform="translate(76 52)" className="g-shield">
          <path d="M40 26c0 10-7 15-15.3 17.9a2 2 0 0 1-1.3 0C15 41 8 36 8 26V12a2 2 0 0 1 2-2c4 0 9-2.4 12.5-5.4a2.3 2.3 0 0 1 3 0C29 7.6 34 10 38 10a2 2 0 0 1 2 2z" fill="none" strokeWidth={3} />
          <path d="m17 24 4 4 8-8" fill="none" strokeWidth={3} />
        </g>
      )}
      {segs.map((s) => {
        const mid = (s.from + s.to) / 2;
        const t = (mid * Math.PI) / 180;
        return (
          <text key={s.r} x={(100 + 102 * Math.cos(t)).toFixed(1)} y={(103 - 100 * Math.sin(t)).toFixed(1)} textAnchor="middle" className="g-label">
            {s.label}
          </text>
        );
      })}
    </svg>
  );
}

function Resultado({ r, onNova }: { r: Investigacao; onNova: () => void }) {
  const t = r.titularidade;
  const d = r.declarado;
  const p = r.destinatario;
  // Exactly the bytes the fingerprint was computed over: SHA-256 of this text = auditoria.sha256.
  const json = laudoCanonico(r);
  const linaRisco: Risco = r.veredito.estado === 'OFICIAL' ? 'baixo' : r.veredito.risco;
  return (
    <div className="inv-result">
      <div className="inv-actions no-print">
        <span className="mono muted">
          JOB {r.auditoria.jobId} · {r.auditoria.emitidoEm.replace('T', ' ').replace(/\.\d+Z$/, ' UTC')}
        </span>
        <div className="row">
          <CopyButton text={json} label="Copiar JSON" />
          <button type="button" onClick={() => window.print()}>
            <FileDown size={16} aria-hidden="true" /> Exportar laudo (PDF)
          </button>
          <button type="button" onClick={onNova}>
            <RotateCcw size={16} aria-hidden="true" /> Nova investigação
          </button>
        </div>
      </div>

      {r.ficticio && (
        <p className="aviso-ficticio" role="note">
          <strong>Dados fictícios da demo.</strong> Parte deste resultado vem da Aurora Investimentos, empresa fictícia
          criada para a demonstração, ou de um endereço <span className="mono">.example</span>, que não existe na internet.
          Para uma consulta ao vivo no RDAP e na Receita, use o cenário “Empresa real” ou digite um site ou CNPJ de verdade.
        </p>
      )}

      <div className="inv-grid">
        <section className={`inv-card inv-verdict ${VEREDITO_CLASS[r.veredito.estado]}`} aria-labelledby="veredito-titulo">
          <p className="eyebrow" id="veredito-titulo">Veredito</p>
          <Gauge estado={r.veredito.estado} risco={r.veredito.risco} />
          <div className="inv-verdict-badge">{r.veredito.rotulo}</div>
          <p className="muted inv-verdict-tip">{VEREDITO_DICA[r.veredito.estado]}</p>
        </section>

        <section className="inv-side" aria-label="Titularidade">
          <div className={`inv-banner t-${t.estado}`} role="status">
            {t.estado === 'divergente' ? (
              <AlertTriangle size={24} aria-hidden="true" />
            ) : t.estado === 'consistente' ? (
              <CircleCheck size={24} aria-hidden="true" />
            ) : (
              <Info size={24} aria-hidden="true" />
            )}
            <div>
              <div className="inv-banner-title">{t.estado === 'nao_comparavel' ? capitalize(t.titulo) : t.titulo}</div>
              <p>{capitalize(t.motivo)}.</p>
              {t.estado === 'divergente' && <p className="muted">O dinheiro não vai para a empresa que o site declara ser.</p>}
            </div>
          </div>

          <div className="inv-compare">
            <div className="inv-card inv-party declarado">
              <h3 className="card-title">
                <Building2 size={18} aria-hidden="true" /> CNPJ declarado no site
              </h3>
              {d ? (
                <dl className="kv">
                  <dt>Razão social</dt>
                  <dd>{d.razaoSocial ?? 'não encontrada na Receita'}</dd>
                  <dt>CNPJ</dt>
                  <dd className="mono">
                    {d.cnpj} {d.oficial && <span className="chip OFICIAL">OFICIAL</span>}
                  </dd>
                  <dt>Situação</dt>
                  <dd>{d.situacao ?? 'não consultada'}</dd>
                  <dt>CNAE</dt>
                  <dd>{d.cnae ?? 'não consultado'}</dd>
                  <dt>Fonte</dt>
                  <dd className="muted">{d.fonte}</dd>
                </dl>
              ) : (
                <p className="muted">Nenhum CNPJ informado ou reconhecido.</p>
              )}
            </div>
            <div className={`inv-card inv-party destinatario ${t.estado === 'divergente' ? 'diverge' : t.estado === 'consistente' ? 'confere' : ''}`}>
              <h3 className="card-title">
                <Banknote size={18} aria-hidden="true" /> Destinatário real do Pix
              </h3>
              {p ? (
                <dl className="kv">
                  <dt>Nome</dt>
                  <dd>{p.nome ?? 'não identificado'}</dd>
                  <dt>Documento</dt>
                  <dd className="mono">{p.documento ?? 'não identificado'}</dd>
                  <dt>Tipo de chave</dt>
                  <dd>
                    {p.tipoChave}
                    {p.dominio ? ` (${p.dominio})` : ''} {p.oficial && <span className="chip OFICIAL">OFICIAL</span>}
                  </dd>
                  <dt>Pessoa</dt>
                  <dd>{p.pessoa === 'PF' ? 'pessoa física (PF)' : p.pessoa === 'PJ' ? 'pessoa jurídica (PJ)' : 'não identificada'}</dd>
                  <dt>Fonte</dt>
                  <dd className="muted">{p.fonte}</dd>
                </dl>
              ) : (
                <p className="muted">Nenhuma chave Pix ou BR Code informado ou reconhecido.</p>
              )}
            </div>
          </div>
          <p className="muted inv-phone">Telefone de contato: {r.telefone.informado ? r.telefone.nota : 'não informado'}.</p>
        </section>
      </div>

      <section className="inv-card" aria-labelledby="evid-titulo" style={{ padding: 0 }}>
        <div className="inv-section-head">
          <h3 id="evid-titulo" className="inv-h">Evidências explicáveis</h3>
          <p className="muted" style={{ margin: 0 }}>Cada linha é um sinal do motor, com a fonte e a severidade da faixa que ele força sozinho.</p>
        </div>
        {r.evidencias.length > 0 ? (
          <div className="table-wrap">
            <table className="sim inv-table">
              <thead>
                <tr>
                  <th>Categoria</th>
                  <th>Fonte</th>
                  <th>Severidade</th>
                  <th>Justificativa</th>
                </tr>
              </thead>
              <tbody>
                {r.evidencias.map((e, i) => (
                  <tr key={i}>
                    <td>{e.categoria}</td>
                    <td className="mono muted">{e.fonte}</td>
                    <td>
                      <span className={`inv-sev ${SEV_CLASS[e.severidade]}`}>{e.severidade}</span>
                    </td>
                    <td>{capitalize(e.justificativa)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted" style={{ padding: '0 16px 16px' }}>Nenhum sinal de risco encontrado.</p>
        )}
        <div className={`card lina with-pose ${linaRisco}`} style={{ margin: 16 }}>
          <LinaPose risco={linaRisco} />
          <div>
            <p className="module-tag">InfoScam Guardian · Lina</p>
            <p className="lina-text">{r.lina}</p>
          </div>
        </div>
      </section>

      {r.veredito.estado !== 'OFICIAL' && r.veredito.risco !== 'baixo' && (
        <ReportButton
          origem="investigacao"
          item={r.declarado?.cnpj ?? r.destinatario?.documento ?? r.auditoria.jobId}
          risco={r.veredito.risco}
          resumo={`${r.veredito.rotulo}: ${r.titularidade.motivo}`}
        />
      )}

      <section className="inv-card inv-audit" aria-labelledby="audit-titulo">
        <Fingerprint size={32} aria-hidden="true" className="inv-audit-icon" />
        <div style={{ minWidth: 0, flex: 1 }}>
          <h3 id="audit-titulo" className="inv-h">Trilha de auditoria</h3>
          <dl className="kv">
            <dt>Impressão digital do laudo (SHA-256)</dt>
            <dd className="mono">{r.auditoria.sha256}</dd>
            <dt>O que prova</dt>
            <dd className="muted">
              Mostra se o JSON foi alterado depois de emitido; não é uma assinatura. Calculada no servidor sobre o JSON
              canônico do laudo sem este campo, que é exatamente o texto de “Copiar JSON”.
            </dd>
            <dt>Emitido em (UTC)</dt>
            <dd className="mono">{r.auditoria.emitidoEm}</dd>
            <dt>Registro oficial</dt>
            <dd>
              versão {r.auditoria.registro.versao ?? 'desconhecida'} · chave <span className="mono">{r.auditoria.registro.kid ?? 'desconhecida'}</span> ·{' '}
              <span className={`chip ${r.auditoria.registro.assinaturaValida && r.auditoria.registro.dentroDaValidade ? 'ok' : 'fail'}`}>
                {r.auditoria.registro.assinaturaValida
                  ? r.auditoria.registro.dentroDaValidade
                    ? 'assinatura válida'
                    : 'assinatura válida, fora da validade'
                  : 'assinatura inválida'}
              </span>
            </dd>
            <dt>Job</dt>
            <dd className="mono">{r.auditoria.jobId}</dd>
          </dl>
        </div>
      </section>
    </div>
  );
}
