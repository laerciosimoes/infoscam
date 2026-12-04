'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, HelpCircle, ShieldAlert } from 'lucide-react';
import type { CircuitBreakerSnapshot, Comunicado, EntityType, PublicAnalysis, Risco, Veredito } from '@infoscam/core';
import { CopyButton } from '../copy-button';
import { LinaPose, type Pose } from '../lina-pose';
import metricas from '../metricas/metricas.json';
import { ReportButton } from '../report-button';
import { useViewMode } from '../view-mode';

const MAX_CHARS = 5000;
const FAIL_CLOSED = 'Não foi possível confirmar agora. Não pague nada e procure o canal oficial.';
const DOMINIO_OFICIAL = 'aurora-investimentos.example';

interface QuickExample {
  id: string;
  label: string;
  value: string;
  simularRegistro?: 'expirado' | 'adulterado';
}

const FEATURED_EXAMPLES: QuickExample[] = [
  { id: 'oficial', label: 'Link oficial', value: 'https://www.aurora-investimentos.example/resgate' },
  { id: 'parecido', label: 'Domínio parecido', value: 'https://aurora-investimentos-resgate.example' },
  { id: 'carteira-oficial', label: 'Carteira oficial', value: '0xE4B5A0590002BC1C9D0E5F4FD98749FFD51D5451' },
  { id: 'revogado', label: 'Canal revogado', value: 'https://portal-antigo-aurora.example/resgate' },
  {
    id: 'vencido',
    label: 'Registro vencido',
    value: 'https://www.aurora-investimentos.example/resgate',
    simularRegistro: 'expirado',
  },
];

const EXTRA_MANIFESTO: QuickExample[] = [
  { id: 'sessao', label: 'Código de sessão (IS-482913)', value: 'IS-482913' },
  { id: 'sessao-expirada', label: 'Código de sessão expirado (IS-105377)', value: 'IS-105377' },
  { id: 'comunicado-oficial', label: 'Comunicado oficial (IS-C-2026-001)', value: 'IS-C-2026-001' },
  { id: 'comunicado-falso', label: 'Comunicado falso (IS-C-2026-999)', value: 'IS-C-2026-999' },
  {
    id: 'adulterado',
    label: 'Assinatura do registro adulterada (simulação)',
    value: 'https://www.aurora-investimentos.example/resgate',
    simularRegistro: 'adulterado',
  },
  { id: 'incerteza', label: 'Outro domínio desconhecido (glina-investimentos.example)', value: 'https://glina-investimentos.example' },
  { id: 'cnpj-oficial', label: 'CNPJ oficial da Aurora', value: '12.345.678/0001-95' },
  { id: 'pix-oficial', label: 'Chave Pix oficial', value: 'pix@aurora-investimentos.example' },
];

const REAL_EXAMPLES: QuickExample[] = [
  { id: 'real-nubank-site', label: 'Site real do Nubank (RDAP ao vivo)', value: 'https://www.nubank.com.br' },
  { id: 'real-nubank-cnpj', label: 'CNPJ real do Nubank (Receita ao vivo)', value: '18.236.120/0001-58' },
  { id: 'real-itau-phish', label: 'Link imitando o Itaú (.xyz)', value: 'https://itau-regulariza.xyz/login' },
  {
    id: 'real-nubank-golpe',
    label: 'Golpe com marca e CNPJ reais',
    value:
      'Nubank: seu cartão foi bloqueado por segurança. Regularize hoje em https://nubank-desbloqueio.com e pague a taxa ' +
      'de R$ 89,90 para o CNPJ 18.236.120/0001-58.',
  },
];

const EXTRA_MESSAGES: QuickExample[] = [
  {
    id: 'msg-canal-oficial-pedido-suspeito',
    label: 'Link oficial com pedido suspeito de senha',
    value:
      'Aurora Investimentos: acesse https://www.aurora-investimentos.example/resgate e responda aqui com suas 12 palavras de recuperação.',
  },
  {
    id: 'msg-golpe',
    label: 'Mensagem completa de golpe com taxa e Pix',
    value:
      'Olá! Aqui é o suporte da Aurora Investimentos. Seu resgate foi bloqueado. Para liberar, acesse ' +
      'https://aurora-investimentos-resgate.example/liberar e pague a taxa de R$ 297,00 para o CNPJ ' +
      '12.345.678/0001-95 pelo Pix suporte@aurora-resgate.example. Prazo: hoje!',
  },
  {
    id: 'msg-pix-copia',
    label: 'Pix copia-e-cola com taxa de liberação',
    value:
      'Para desbloquear o saque, pague a taxa de liberação com este Pix copia e cola: ' +
      '00020126360014br.gov.bcb.pix0114+55119123456785204000053039865406297.005802BR5912JOAO P SILVA' +
      '6009SAO PAULO62070503***63047FB7',
  },
  { id: 'msg-homoglifo', label: 'Link com letra trocada (homóglifo)', value: 'https://аurora-investimentos.example/cadastro' },
  { id: 'msg-vazia', label: 'Texto comum sem risco', value: 'olá, tudo bem?' },
];

const ALL_SELECT_EXAMPLES = [...EXTRA_MANIFESTO, ...REAL_EXAMPLES, ...EXTRA_MESSAGES];

const horaFmt = new Intl.DateTimeFormat('pt-BR', { timeStyle: 'medium', timeZone: 'America/Sao_Paulo' });
const validadeFmt = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'America/Sao_Paulo' });

type Consulta = { fonte: string; resumo: string };
const isConsulta = (c: unknown): c is Consulta =>
  typeof c === 'object' && c !== null && typeof (c as Consulta).fonte === 'string' && typeof (c as Consulta).resumo === 'string';

const RISK_SHORT_LABEL: Record<string, string> = {
  baixo: 'Baixo',
  atencao: 'Atenção',
  perigo: 'Perigo',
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
  if (revogado) return { cls: 'chip fail', texto: 'Revogado' };
  if (veredito === 'OFICIAL') return { cls: 'chip OFICIAL', texto: 'Oficial' };
  if (veredito === 'NAO_FOI_POSSIVEL_CONFIRMAR') return { cls: 'chip fail', texto: 'Indisponível' };
  return { cls: 'chip pending', texto: 'Não reconhecido' };
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

interface VerifierGuidance {
  pose: Pose;
  tone: 'baixo' | 'atencao' | 'perigo';
  canalResumo: string;
  tituloEstado: string;
  observado: string;
  significado: string;
  proximoPasso: string;
  imitationLink?: string;
}

function buildGuidance(result: PublicAnalysis): VerifierGuidance {
  const temRevogado = result.itens.some((i) => i.revogado);
  const temIndisponivel = result.itens.some((i) => !i.revogado && i.veredito === 'NAO_FOI_POSSIVEL_CONFIRMAR');
  const temOficial = result.itens.some((i) => !i.revogado && i.veredito === 'OFICIAL');
  const temNaoReconhecido = result.itens.some((i) => !i.revogado && i.veredito === 'NAO_RECONHECIDO');
  const imitation = result.itens.find(
    (i) => i.tipo === 'link' && !i.revogado && i.veredito !== 'OFICIAL' && i.motivos.some((m) => m.toLowerCase().includes('imita')),
  );

  const versaoTxt = result.registro.versao != null ? `v${result.registro.versao}` : 'atual';
  const validadeTxt = result.registro.valido_ate ? validadeFmt.format(new Date(result.registro.valido_ate)) : 'não informada';

  let causaIndisponivel = 'o registro não respondeu ou não pôde validar o item agora.';
  if (!result.registro.assinatura_valida) {
    causaIndisponivel = 'a assinatura Ed25519 do manifesto não confere.';
  } else if (!result.registro.dentro_da_validade) {
    causaIndisponivel = 'o prazo de validade (TTL) do manifesto assinado venceu.';
  }

  // Prioridade máxima para canal revogado ou risco de perigo, mesmo que outro item da mensagem seja oficial.
  if (temRevogado) {
    return {
      pose: 'alerta',
      tone: 'perigo',
      canalResumo: 'Canal revogado',
      tituloEstado: 'A Aurora revogou este canal. Consulte os canais ativos.',
      observado: 'Este item consta na lista de revogações do manifesto assinado.',
      significado:
        result.itens.some((i) => i.motivos.length > 0)
          ? capitalize(result.itens.flatMap((i) => i.motivos).join('; ')) + '.'
          : 'Canais revogados foram desativados e não devem receber pagamentos ou dados.',
      proximoPasso: 'Não interaja nem pague. Procure os canais ativos publicados no registro oficial.',
      imitationLink: imitation?.valor,
    };
  }

  if (result.geral.risco === 'perigo') {
    const canalTxt = temOficial
      ? 'Um endereço citado pertence ao registro oficial, mas a mensagem traz sinais fortes de golpe.'
      : temIndisponivel
        ? `Não foi possível confirmar o canal (${causaIndisponivel})`
        : 'Este endereço não consta no registro da Aurora e há indícios concretos de risco.';

    return {
      pose: 'alerta',
      tone: 'perigo',
      canalResumo: temOficial ? 'Canal oficial na mensagem · Risco alto' : 'Alerta de risco · Não confirmado',
      tituloEstado: temOficial
        ? 'Atenção: mesmo citando um canal oficial, esta mensagem contém indícios de golpe.'
        : 'Este endereço não consta no registro e apresenta sinais de risco.',
      observado: canalTxt,
      significado:
        result.geral.motivos.length > 0
          ? capitalize(result.geral.motivos.join('; ')) + '.'
          : result.geral.lina,
      proximoPasso: 'Não clique, não pague taxas e nunca informe senhas ou palavras de recuperação.',
      imitationLink: imitation?.valor,
    };
  }

  if (temIndisponivel) {
    return {
      pose: 'pensando',
      tone: 'atencao',
      canalResumo: 'Consulta indisponível',
      tituloEstado: 'Não foi possível confirmar este canal agora.',
      observado: `Falha de verificação: ${causaIndisponivel}`,
      significado: 'Em modo de segurança (fail-closed), o selo oficial fica bloqueado sempre que a assinatura ou validade falhar.',
      proximoPasso: 'Não realize transferências com base nesta consulta. Confirme diretamente pelo aplicativo ou telefone oficial.',
    };
  }

  if (temNaoReconhecido) {
    return {
      pose: 'pensando',
      tone: 'atencao',
      canalResumo: 'Não reconhecido no registro',
      tituloEstado: 'Este endereço não consta no registro. Confirme pelo canal oficial antes de continuar.',
      observado: imitation
        ? 'O endereço informado não está assinado pela Aurora e se parece com o domínio oficial.'
        : 'O conteúdo analisado não foi encontrado na lista oficial assinada em Ed25519.',
      significado:
        result.geral.motivos.length > 0
          ? capitalize(result.geral.motivos.join('; ')) + '.'
          : 'Não estar na lista não prova por si só que é fraude, mas impede confirmação automática.',
      proximoPasso: 'Compare o endereço letra por letra e confirme pelos canais oficiais antes de responder ou pagar.',
      imitationLink: imitation?.valor,
    };
  }

  if (temOficial) {
    const alertaAdicional = result.geral.risco !== 'baixo';
    if (alertaAdicional) {
      return {
        pose: 'alerta',
        tone: 'atencao',
        canalResumo: 'Canal oficial · Risco na mensagem',
        tituloEstado: 'O endereço é oficial, mas há alertas no restante da mensagem.',
        observado: `Canal presente no manifesto ${versaoTxt} (válido até ${validadeTxt}).`,
        significado: capitalize(result.geral.motivos.join('; ') || result.geral.lina) + '.',
        proximoPasso: 'Valide o pedido diretamente dentro da área autenticada oficial antes de agir.',
      };
    }

    return {
      pose: 'explicando',
      tone: 'baixo',
      canalResumo: `Oficial · Manifesto ${versaoTxt}`,
      tituloEstado: 'Este canal consta no registro assinado da Aurora.',
      observado: `Confirmação válida apenas para o item consultado (manifesto ${versaoTxt}, válido até ${validadeTxt}).`,
      significado: 'Assinatura Ed25519 conferida sem alertas de golpe no conteúdo informado.',
      proximoPasso: 'Mesmo em canais oficiais, nunca compartilhe senha nem palavras de recuperação.',
    };
  }

  return {
    pose: 'pensando',
    tone: result.geral.risco,
    canalResumo: 'Nenhum identificador encontrado',
    tituloEstado: 'Não encontramos links, carteiras, chaves Pix ou códigos nesta mensagem.',
    observado: result.geral.lina,
    significado: 'Sem um identificador verificável, não é possível validar a origem da mensagem.',
    proximoPasso: 'Cole a mensagem inteira com o link, CNPJ, chave Pix ou código de sessão recebido.',
  };
}

function StatusIcon({ tone }: { tone: 'baixo' | 'atencao' | 'perigo' }) {
  if (tone === 'baixo') return <CheckCircle2 size={18} aria-hidden="true" />;
  if (tone === 'perigo') return <ShieldAlert size={18} aria-hidden="true" />;
  return <AlertTriangle size={18} aria-hidden="true" />;
}

export function Verifier({ inicial }: { inicial?: string } = {}) {
  const { isSoc } = useViewMode();
  const [entrada, setEntrada] = useState(inicial ?? '');
  const [selectedExtra, setSelectedExtra] = useState('');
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
  const guidance = result ? buildGuidance(result) : null;

  return (
    <div className="stage-narrow">
      <div className="page-head">
        <p className="module-tag">Verificar canal ou mensagem</p>
        <h1>Isto é oficial?</h1>
      </div>

      {contingencia?.ativo && (
        <div className="contingency-banner" role="alert">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <div>
              <span className="chip fail">Modo de contingência ativo · Circuit Breaker</span>
              <p style={{ margin: '6px 0 0' }}>
                {contingencia.motivo}. Código <span className="mono">{contingencia.canalRevogado?.value ?? 'IS-482913'}</span>{' '}
                revogado preventivamente.
              </p>
            </div>
            <button type="button" onClick={() => void restaurarContingencia()}>
              Restaurar operação normal
            </button>
          </div>
        </div>
      )}

      {/* Abertura ou Parecer da Lina: sempre uma única imagem visível por estado */}
      <section aria-live="polite" className="lina-stage">
        {!result && !erro && (
          <div className="card lina with-pose idle" style={{ marginTop: 0 }}>
            <LinaPose pose={isSoc ? 'bracos-cruzados' : 'ola'} />
            <div>
              <p className="lina-lead-title">
                Sou a Lina. Cole a mensagem que você recebeu e eu te ajudo a conferir o canal.
              </p>
              <p className="muted" style={{ margin: '6px 0 0', fontSize: '0.92rem' }}>
                {isSoc
                  ? 'Modo SOC e Engenharia ativo: assinatura Ed25519, motivos técnicos e matriz de avaliação aparecem expandidos após a consulta.'
                  : 'Eu comparo links, carteiras, chaves Pix, CNPJs e códigos IS-* com o manifesto assinado e explico o próximo passo.'}
              </p>
            </div>
          </div>
        )}

        {loading && (
          <div className="card lina idle" style={{ marginTop: 12 }}>
            <div className="row">
              <HelpCircle size={18} aria-hidden="true" />
              <strong>Verificando…</strong>
              <span className="muted">Conferindo assinatura Ed25519, revogações e sinais da mensagem.</span>
            </div>
          </div>
        )}

        {erro && (
          <div className="card lina perigo" style={{ marginTop: 0 }}>
            <p className="error" style={{ margin: 0 }}>{erro}</p>
          </div>
        )}

        {result && guidance && (
          <div className={`card lina with-pose ${guidance.tone}`} style={{ marginTop: 0 }}>
            <LinaPose pose={guidance.pose} />
            <div>
              <div className="row" style={{ marginBottom: 6 }}>
                <span className={`chip risk ${guidance.tone}`}>
                  <StatusIcon tone={guidance.tone} />
                  {guidance.canalResumo}
                </span>
                {result.ficticio && <span className="chip pending">Dados fictícios da demo</span>}
              </div>
              <p className="lina-lead-title">{guidance.tituloEstado}</p>
              <dl className="lina-steps-dl">
                <div>
                  <dt>O que foi observado</dt>
                  <dd>{guidance.observado}</dd>
                </div>
                <div>
                  <dt>O que significa</dt>
                  <dd>{guidance.significado}</dd>
                </div>
                <div>
                  <dt>Próximo passo</dt>
                  <dd>{guidance.proximoPasso}</dd>
                </div>
              </dl>

              {guidance.imitationLink && (
                <div className="diff-compare">
                  <div className="diff-compare-row">
                    <span className="diff-label fail">Recebido na consulta</span>
                    <code className="mono">{guidance.imitationLink}</code>
                    <CopyButton text={guidance.imitationLink} label="Copiar" />
                  </div>
                  <div className="diff-compare-row">
                    <span className="diff-label ok">Domínio oficial da Aurora</span>
                    <code className="mono">https://www.{DOMINIO_OFICIAL}</code>
                    <CopyButton text={`https://www.${DOMINIO_OFICIAL}`} label="Copiar" />
                  </div>
                </div>
              )}

              {result.geral.risco !== 'baixo' && (
                <div style={{ marginTop: 12 }}>
                  <ReportButton
                    origem="verificar"
                    item={result.itens.map((i) => i.valor).join(', ') || 'mensagem suspeita'}
                    risco={result.geral.risco}
                    resumo={result.geral.motivos.join('; ') || result.geral.lina}
                  />
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Campo e ação principal */}
      <form
        className="card"
        onSubmit={(e) => {
          e.preventDefault();
          void verify(entrada);
        }}
      >
        <label htmlFor="entrada" style={{ display: 'block', fontWeight: 600, marginBottom: 8 }}>
          Link, carteira, código ou mensagem
        </label>
        <textarea
          id="entrada"
          value={entrada}
          maxLength={MAX_CHARS}
          onChange={(e) => setEntrada(e.target.value)}
          placeholder="Cole aqui o link, carteira Web3, código IS-*, chave Pix ou a mensagem inteira…"
        />
        <div className="row" style={{ justifyContent: 'space-between', marginTop: 12 }}>
          <span className="muted" style={{ fontSize: '0.84rem', fontVariantNumeric: 'tabular-nums' }}>
            {entrada.length}/{MAX_CHARS}
          </span>
          <button className="primary" type="submit" disabled={loading || !entrada.trim()}>
            {loading ? 'Verificando…' : 'Verificar'}
          </button>
        </div>
      </form>

      {/* Exemplos de 1 clique */}
      <section className="card" aria-labelledby="exemplos-heading">
        <div className="entrada-head">
          <div>
            <h2 id="exemplos-heading" style={{ margin: 0, fontSize: '1.05rem' }}>
              Testar com um exemplo
            </h2>
            <p className="muted" style={{ margin: '2px 0 0', fontSize: '0.84rem' }}>
              Aurora Investimentos · instituição fictícia da demo
            </p>
          </div>
          <select
            aria-label="Mais exemplos"
            className="exemplo-select"
            value={selectedExtra}
            disabled={loading}
            onChange={(e) => {
              const id = e.target.value;
              setSelectedExtra(id);
              const found = ALL_SELECT_EXAMPLES.find((ex) => ex.id === id);
              if (!found) return;
              setEntrada(found.value);
              void verify(found.value, found.simularRegistro);
            }}
          >
            <option value="">Mais exemplos ({ALL_SELECT_EXAMPLES.length})</option>
            <optgroup label="Consultas reais ao vivo (RDAP e Receita)">
              {REAL_EXAMPLES.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="Outros cenários do manifesto">
              {EXTRA_MANIFESTO.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="Mensagens completas, Pix e homóglifos">
              {EXTRA_MESSAGES.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.label}
                </option>
              ))}
            </optgroup>
          </select>
        </div>

        <div className="row examples" style={{ marginTop: 12 }}>
          {FEATURED_EXAMPLES.map((ex) => (
            <button
              key={ex.id}
              type="button"
              disabled={loading}
              onClick={() => {
                setSelectedExtra('');
                setEntrada(ex.value);
                void verify(ex.value, ex.simularRegistro);
              }}
            >
              {ex.label}
            </button>
          ))}
        </div>
      </section>

      {/* Detalhes técnicos expandíveis (abertos por padrão no modo SOC e Engenharia) */}
      {result && (
        <details className="card disclosure" open={isSoc}>
          <summary>Detalhes da verificação</summary>
          <div className="disclosure-body">
            {result.itens.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>
                Nenhum link, carteira, código, CNPJ ou chave Pix estruturada foi extraído do texto.
              </p>
            ) : (
              <div className="fields">
                {result.itens.map((item, i) => {
                  const badge = estadoBadge(item.veredito, item.revogado);
                  return (
                    <div className="subpanel item" key={`${item.tipo}-${item.valor}-${i}`}>
                      <div className="row" style={{ justifyContent: 'space-between' }}>
                        <div className="row">
                          <span className={badge.cls}>{badge.texto}</span>
                          {item.veredito !== 'OFICIAL' && !item.revogado && isRisco(item.risco) && (
                            <span className={`chip risk ${item.risco}`}>{RISK_SHORT_LABEL[item.risco] ?? item.risco}</span>
                          )}
                          <span className="muted">{TYPE_LABEL[item.tipo] ?? String(item.tipo)}</span>
                        </div>
                        <CopyButton text={item.valor} label="Copiar" />
                      </div>
                      <span className="valor">{item.valor}</span>
                      {item.veredito === 'OFICIAL' && isComunicado(item.comunicado) && (
                        <div className="comunicado-oficial">
                          <strong>{item.comunicado.titulo}</strong>
                          <p style={{ margin: '4px 0' }}>{item.comunicado.resumo}</p>
                          <span className="muted" style={{ fontSize: '0.84rem' }}>Publicado em: {item.comunicado.canal}</span>
                        </div>
                      )}
                      {item.motivos.length > 0 && (
                        <ul className="plain motivos" style={{ margin: 0 }}>
                          {item.motivos.map((m) => (
                            <li key={m}>{m}</li>
                          ))}
                        </ul>
                      )}
                      {isConsulta(item.consulta) && (
                        <p className="consulta" style={{ margin: 0 }}>
                          <span className="consulta-fonte">Consultado em {item.consulta.fonte}:</span> {item.consulta.resumo}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <dl className="kv" style={{ marginTop: 14 }}>
              <dt>Versão do manifesto</dt>
              <dd className="mono">v{result.registro.versao ?? '?'}</dd>
              <dt>Assinatura Ed25519</dt>
              <dd>{result.registro.assinatura_valida ? 'Válida' : 'Inválida / adulterada'}</dd>
              <dt>Validade (TTL)</dt>
              <dd>
                {result.registro.dentro_da_validade ? 'Dentro do prazo' : 'Expirado'}
                {result.registro.valido_ate ? ` · até ${validadeFmt.format(new Date(result.registro.valido_ate))}` : ''}
              </dd>
              {feito && (
                <>
                  <dt>Horário</dt>
                  <dd className="mono">{horaFmt.format(feito.em)} ({feito.ms} ms)</dd>
                </>
              )}
            </dl>
          </div>
        </details>
      )}

      {/* Como foi avaliado: matriz de acurácia e falsos positivos associada à aba Verificar */}
      <details className="card disclosure" open={isSoc}>
        <summary>Como foi avaliado ({metricas.faixaExata.total} casos)</summary>
        <div className="disclosure-body">
          <div className="row" style={{ marginBottom: 12 }}>
            <span className="chip ok">Detecção: {metricas.deteccaoPct}% (meta ≥ {metricas.meta.deteccaoMinPct}%)</span>
            <span className="chip pending">
              Falsos positivos: {metricas.falsosPositivosPct}% (meta ≤ {metricas.meta.falsosPositivosMaxPct}%)
            </span>
          </div>
          <div className="table-wrap subpanel" style={{ padding: 0 }}>
            <table className="sim table-stack-mobile">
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
                    <td className="stack-full" data-label="Caso testado">{c.descricao}</td>
                    <td className="nowrap-cell" data-label="Esperado">
                      <span className={`chip risk ${c.esperado}`}>{RISK_SHORT_LABEL[c.esperado] ?? c.esperado}</span>
                    </td>
                    <td className="nowrap-cell" data-label="Obtido">
                      <span className={`chip risk ${c.obtido}`}>{RISK_SHORT_LABEL[c.obtido] ?? c.obtido}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted" style={{ margin: '10px 0 0', fontSize: '0.86rem' }}>
            <Link href="/metricas">Ver matriz completa ({metricas.faixaExata.total} casos + casos-limite) →</Link>
          </p>
        </div>
      </details>
    </div>
  );
}
