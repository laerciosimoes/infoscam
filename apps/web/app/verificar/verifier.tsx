'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, HelpCircle, ShieldAlert } from 'lucide-react';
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
  origem: 'aurora' | 'real';
  simularRegistro?: 'expirado' | 'adulterado';
}

const FEATURED_EXAMPLES: QuickExample[] = [
  {
    id: 'oficial',
    label: 'Link de resgate oficial',
    value: 'https://www.aurora-investimentos.example/resgate',
    origem: 'aurora',
  },
  {
    id: 'parecido',
    label: 'Link de resgate recebido por mensagem',
    value: 'https://aurora-investimentos-resgate.example',
    origem: 'aurora',
  },
  {
    id: 'carteira-oficial',
    label: 'Carteira de tesouraria',
    value: '0xE4B5A0590002BC1C9D0E5F4FD98749FFD51D5451',
    origem: 'aurora',
  },
  {
    id: 'revogado',
    label: 'Link de portal desativado',
    value: 'https://portal-antigo-aurora.example/resgate',
    origem: 'aurora',
  },
  {
    id: 'vencido',
    label: 'Consulta com registro vencido (simulação)',
    value: 'https://www.aurora-investimentos.example/resgate',
    origem: 'aurora',
    simularRegistro: 'expirado',
  },
];

const EXTRA_MANIFESTO: QuickExample[] = [
  { id: 'sessao', label: 'Código de sessão de assessor (IS-482913)', value: 'IS-482913', origem: 'aurora' },
  { id: 'sessao-expirada', label: 'Código de sessão anterior (IS-105377)', value: 'IS-105377', origem: 'aurora' },
  { id: 'comunicado-oficial', label: 'Comunicado numerado (IS-C-2026-001)', value: 'IS-C-2026-001', origem: 'aurora' },
  { id: 'comunicado-falso', label: 'Comunicado sem registro (IS-C-2026-999)', value: 'IS-C-2026-999', origem: 'aurora' },
  {
    id: 'adulterado',
    label: 'Assinatura do registro adulterada (simulação)',
    value: 'https://www.aurora-investimentos.example/resgate',
    origem: 'aurora',
    simularRegistro: 'adulterado',
  },
  { id: 'incerteza', label: 'Domínio externo sem registro (glina-investimentos.example)', value: 'https://glina-investimentos.example', origem: 'aurora' },
  { id: 'cnpj-oficial', label: 'CNPJ da Aurora (12.345.678/0001-95)', value: '12.345.678/0001-95', origem: 'aurora' },
  { id: 'pix-oficial', label: 'Chave Pix da Aurora', value: 'pix@aurora-investimentos.example', origem: 'aurora' },
];

const REAL_EXAMPLES: QuickExample[] = [
  { id: 'real-nubank-site', label: 'Site real do Nubank (consulta RDAP ao vivo)', value: 'https://www.nubank.com.br', origem: 'real' },
  { id: 'real-nubank-cnpj', label: 'CNPJ real do Nubank (Receita ao vivo)', value: '18.236.120/0001-58', origem: 'real' },
  { id: 'real-itau-phish', label: 'Link em domínio .xyz citando Itaú', value: 'https://itau-regulariza.xyz/login', origem: 'real' },
  {
    id: 'real-nubank-golpe',
    label: 'Mensagem citando marca e CNPJ reais com link externo',
    value:
      'Nubank: seu cartão foi bloqueado por segurança. Regularize hoje em https://nubank-desbloqueio.com e pague a taxa ' +
      'de R$ 89,90 para o CNPJ 18.236.120/0001-58.',
    origem: 'real',
  },
];

const EXTRA_MESSAGES: QuickExample[] = [
  {
    id: 'msg-canal-oficial-pedido-suspeito',
    label: 'Mensagem com link oficial pedindo palavras de recuperação',
    value:
      'Aurora Investimentos: acesse https://www.aurora-investimentos.example/resgate e responda aqui com suas 12 palavras de recuperação.',
    origem: 'aurora',
  },
  {
    id: 'msg-golpe',
    label: 'Mensagem de resgate com taxa e Pix externo',
    value:
      'Olá! Aqui é o suporte da Aurora Investimentos. Seu resgate foi bloqueado. Para liberar, acesse ' +
      'https://aurora-investimentos-resgate.example/liberar e pague a taxa de R$ 297,00 para o CNPJ ' +
      '12.345.678/0001-95 pelo Pix suporte@aurora-resgate.example. Prazo: hoje!',
    origem: 'aurora',
  },
  {
    id: 'msg-pix-copia',
    label: 'Pix copia-e-cola com pedido de taxa de liberação',
    value:
      'Para desbloquear o saque, pague a taxa de liberação com este Pix copia e cola: ' +
      '00020126360014br.gov.bcb.pix0114+55119123456785204000053039865406297.005802BR5912JOAO P SILVA' +
      '6009SAO PAULO62070503***63047FB7',
    origem: 'aurora',
  },
  { id: 'msg-homoglifo', label: 'Link com caractere parecido (homóglifo)', value: 'https://аurora-investimentos.example/cadastro', origem: 'aurora' },
  { id: 'msg-vazia', label: 'Texto comum sem link ou pedido', value: 'olá, tudo bem?', origem: 'aurora' },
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

/**
 * Splits `received` into normal and highlighted segments compared against the official host,
 * so differences like `-resgate`, swapped TLDs, or Cyrillic homoglyphs stand out cleanly.
 */
function highlightHostDiff(received: string, officialHost: string): { text: string; diff: boolean }[] {
  const lower = received.toLowerCase();
  const offLower = officialHost.toLowerCase();
  const hostMatch = lower.match(/^(https?:\/\/)?([^/?#]+)(.*)$/i);
  if (!hostMatch) return [{ text: received, diff: false }];
  const prefix = received.slice(0, hostMatch[1]?.length ?? 0);
  const host = received.slice(prefix.length, prefix.length + hostMatch[2]!.length);
  const rest = received.slice(prefix.length + host.length);

  const normHost = host.toLowerCase().replace(/^www\./, '');
  if (normHost === offLower) return [{ text: received, diff: false }];

  const hostCmp = host.startsWith('www.') ? host.slice(4) : host;
  const hostPrefix = host.startsWith('www.') ? 'www.' : '';
  let start = 0;
  while (
    start < hostCmp.length &&
    start < offLower.length &&
    hostCmp.charAt(start).toLowerCase() === offLower.charAt(start) &&
    hostCmp.codePointAt(start) === offLower.codePointAt(start)
  ) {
    start++;
  }
  let endRec = hostCmp.length;
  let endOff = offLower.length;
  while (
    endRec > start &&
    endOff > start &&
    hostCmp.charAt(endRec - 1).toLowerCase() === offLower.charAt(endOff - 1) &&
    hostCmp.codePointAt(endRec - 1) === offLower.codePointAt(endOff - 1)
  ) {
    endRec--;
    endOff--;
  }

  const parts: { text: string; diff: boolean }[] = [];
  if (prefix + hostPrefix) parts.push({ text: prefix + hostPrefix, diff: false });
  if (start > 0) parts.push({ text: hostCmp.slice(0, start), diff: false });
  if (endRec > start) parts.push({ text: hostCmp.slice(start, endRec), diff: true });
  else if (hostCmp !== offLower) {
    return [
      ...(prefix + hostPrefix ? [{ text: prefix + hostPrefix, diff: false }] : []),
      { text: hostCmp, diff: true },
      ...(rest ? [{ text: rest, diff: false }] : []),
    ];
  }
  if (endRec < hostCmp.length) parts.push({ text: hostCmp.slice(endRec), diff: false });
  if (rest) parts.push({ text: rest, diff: false });
  return parts;
}

function formatMotivoParaInvestidor(motivo: string): string {
  if (/CIRCUIT BREAKER/i.test(motivo)) {
    return 'este código foi suspenso preventivamente pela equipe de resposta durante um incidente';
  }
  return motivo;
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

function buildGuidance(result: PublicAnalysis, isSoc: boolean): VerifierGuidance {
  const temRevogado = result.itens.some((i) => i.revogado);
  const temIndisponivel = result.itens.some((i) => !i.revogado && i.veredito === 'NAO_FOI_POSSIVEL_CONFIRMAR');
  const temOficial = result.itens.some((i) => !i.revogado && i.veredito === 'OFICIAL');
  const temNaoReconhecido = result.itens.some((i) => !i.revogado && i.veredito === 'NAO_RECONHECIDO');
  const imitation = result.itens.find(
    (i) =>
      i.tipo === 'link' &&
      !i.revogado &&
      i.veredito !== 'OFICIAL' &&
      i.motivos.some((m) => m.toLowerCase().includes('imita') || m.toLowerCase().includes('parecid') || m.toLowerCase().includes('homóglifo')),
  );

  const versaoTxt = result.registro.versao != null ? `v${result.registro.versao}` : 'atual';
  const validadeTxt = result.registro.valido_ate ? validadeFmt.format(new Date(result.registro.valido_ate)) : 'não informada';

  let causaIndisponivel = 'o registro não respondeu ou não pôde validar o item agora.';
  if (!result.registro.assinatura_valida) {
    causaIndisponivel = isSoc
      ? 'a assinatura Ed25519 do manifesto não confere.'
      : 'a assinatura digital do registro oficial não pôde ser validada.';
  } else if (!result.registro.dentro_da_validade) {
    causaIndisponivel = isSoc
      ? 'o prazo de validade (TTL) do manifesto assinado venceu.'
      : 'a lista oficial está fora do prazo de validade.';
  }

  if (temRevogado) {
    const rawMotivos = result.itens.flatMap((i) => i.motivos);
    const motivosFmt = isSoc ? rawMotivos : rawMotivos.map(formatMotivoParaInvestidor);
    return {
      pose: 'alerta',
      tone: 'perigo',
      canalResumo: 'Canal revogado',
      tituloEstado: 'A Aurora revogou este canal. Consulte os canais ativos.',
      observado: isSoc
        ? 'Este item consta na lista de revogações do manifesto assinado.'
        : 'Este endereço ou código foi desativado no registro oficial da Aurora.',
      significado:
        motivosFmt.length > 0
          ? capitalize(motivosFmt.join('; ')) + '.'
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
        : imitation
          ? 'O link recebido se parece com o canal da Aurora e está fora do registro.'
          : 'Este endereço não consta no registro da Aurora e há indícios concretos de risco.';

    return {
      pose: 'alerta',
      tone: 'perigo',
      canalResumo: temOficial ? 'Canal oficial na mensagem · Pedido suspeito' : 'Mensagem suspeita · Fora do registro',
      tituloEstado: temOficial
        ? 'Atenção: mesmo citando um canal oficial, esta mensagem contém pedido suspeito.'
        : imitation
          ? 'Confirme o endereço antes de continuar. O link recebido se parece com o canal da Aurora e está fora do registro.'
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
      canalResumo: 'Registro indisponível',
      tituloEstado: 'Não foi possível confirmar este canal agora.',
      observado: `Motivo: ${causaIndisponivel}`,
      significado: isSoc
        ? 'Em modo fail-closed, o selo oficial fica bloqueado sempre que a assinatura Ed25519 ou o TTL falhar.'
        : 'Quando a verificação do registro falha ou vence, nenhum canal recebe confirmação oficial.',
      proximoPasso: 'Não realize transferências com base nesta consulta. Confirme diretamente pelo aplicativo ou telefone oficial.',
    };
  }

  if (temNaoReconhecido) {
    return {
      pose: 'pensando',
      tone: 'atencao',
      canalResumo: 'Não reconhecido no registro',
      tituloEstado: imitation
        ? 'Confirme o endereço antes de continuar. O link recebido se parece com o canal da Aurora e está fora do registro.'
        : 'Este endereço não consta no registro. Confirme pelo canal oficial antes de continuar.',
      observado: imitation
        ? 'O endereço informado não está no registro da Aurora e imita o domínio oficial.'
        : isSoc
          ? 'O conteúdo analisado não foi encontrado no manifesto assinado em Ed25519.'
          : 'O conteúdo analisado não foi encontrado na lista oficial da empresa.',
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
        canalResumo: 'Canal oficial · Pedido suspeito na mensagem',
        tituloEstado: 'O endereço consta no registro, mas há alertas no restante da mensagem.',
        observado: `Canal presente no registro ${versaoTxt} (válido até ${validadeTxt}).`,
        significado: capitalize(result.geral.motivos.join('; ') || result.geral.lina) + '.',
        proximoPasso: 'Valide o pedido diretamente dentro da área autenticada oficial antes de agir.',
      };
    }

    return {
      pose: 'explicando',
      tone: 'baixo',
      canalResumo: isSoc ? `Canal reconhecido · Manifesto ${versaoTxt}` : `Canal reconhecido (${versaoTxt})`,
      tituloEstado: 'Este canal consta no registro assinado da Aurora.',
      observado: `Confirmação válida apenas para o item consultado (registro ${versaoTxt}, válido até ${validadeTxt}).`,
      significado: isSoc
        ? 'Assinatura Ed25519 conferida sem alertas de golpe no conteúdo informado.'
        : 'Assinatura digital conferida e nenhum sinal de pedido suspeito encontrado.',
      proximoPasso: 'Mesmo em canais reconhecidos, nunca compartilhe senha nem palavras de recuperação.',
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
  const [selectedExampleLabel, setSelectedExampleLabel] = useState<string | null>(null);
  const [simularRegistro, setSimularRegistro] = useState<'expirado' | 'adulterado' | undefined>(undefined);
  const [origemExemplo, setOrigemExemplo] = useState<'aurora' | 'real' | null>(
    inicial ? (inicial.startsWith('IS-') ? 'aurora' : null) : null,
  );
  const [examplesOpen, setExamplesOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(isSoc);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<(PublicAnalysis & { contingencia?: CircuitBreakerSnapshot }) | null>(null);
  const [contingencia, setContingencia] = useState<CircuitBreakerSnapshot | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [feito, setFeito] = useState<{ em: Date; ms: number } | null>(null);

  const requestIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const resultSectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setDetailsOpen(isSoc);
  }, [isSoc]);

  useEffect(() => {
    fetch('/api/circuit-breaker', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((snap) => {
        if (snap && typeof snap.ativo === 'boolean') setContingencia(snap as CircuitBreakerSnapshot);
      })
      .catch(() => {});

    return () => {
      abortRef.current?.abort();
    };
  }, []);

  function scrollToResult() {
    requestAnimationFrame(() => {
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      resultSectionRef.current?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
    });
  }

  /** Invalidates any in-flight or previous verdict whenever the input or example changes. */
  function invalidateResult() {
    requestIdRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setLoading(false);
    setResult(null);
    setErro(null);
    setFeito(null);
  }

  function applyExample(ex: QuickExample, fromSelect: boolean) {
    invalidateResult();
    setEntrada(ex.value);
    setSimularRegistro(ex.simularRegistro);
    setOrigemExemplo(ex.origem);
    setSelectedExtra(fromSelect ? ex.id : '');
    setSelectedExampleLabel(ex.label);
    setExamplesOpen(false);
  }

  async function verify(text: string, sim?: 'expirado' | 'adulterado') {
    const reqId = ++requestIdRef.current;
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;

    setLoading(true);
    setErro(null);
    setResult(null);
    setFeito(null);
    const t0 = performance.now();

    try {
      const res = await fetch('/api/verificar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: ac.signal,
        body: JSON.stringify(sim ? { entrada: text, simularRegistro: sim } : { entrada: text }),
      });
      const data = await res.json().catch(() => null);
      if (reqId !== requestIdRef.current) return;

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
        scrollToResult();
        return;
      }
      if (data.contingencia && typeof data.contingencia.ativo === 'boolean') {
        setContingencia(data.contingencia as CircuitBreakerSnapshot);
      }
      setResult(data as PublicAnalysis & { contingencia?: CircuitBreakerSnapshot });
      setFeito({ em: new Date(), ms: Math.round(performance.now() - t0) });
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

  async function restaurarContingencia() {
    const res = await fetch('/api/circuit-breaker', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ acao: 'restaurar' }),
    });
    const snap = await res.json().catch(() => null);
    if (res.ok && snap && typeof snap.ativo === 'boolean') {
      setContingencia(snap as CircuitBreakerSnapshot);
      invalidateResult();
    }
  }

  const guidance = result ? buildGuidance(result, isSoc) : null;
  const officialComunicado = result?.itens.find((i) => i.veredito === 'OFICIAL' && isComunicado(i.comunicado))?.comunicado;

  return (
    <div className="stage-narrow">
      <div className="page-head">
        <p className="module-tag">Passo 01 · Verificar canal ou mensagem</p>
        <h1>Isto é oficial?</h1>
      </div>

      {contingencia?.ativo && (
        <div className="contingency-banner" role="alert">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <div>
              <span className="chip fail">
                {isSoc ? 'Modo de contingência ativo · Circuit Breaker' : 'Canal suspenso preventivamente pela equipe'}
              </span>
              <p style={{ margin: '6px 0 0' }}>
                {isSoc
                  ? contingencia.motivo
                  : 'Simulação de contenção ativa: este código foi suspenso temporariamente para proteger investidores.'}{' '}
                Código <span className="mono">{contingencia.canalRevogado?.value ?? 'IS-482913'}</span> revogado.
              </p>
            </div>
            <button type="button" onClick={() => void restaurarContingencia()}>
              Restaurar operação normal
            </button>
          </div>
        </div>
      )}

      {/* Superfície única de trabalho: orientação da Lina + entrada + seletor sob demanda */}
      <form
        className="card work-surface"
        onSubmit={(e) => {
          e.preventDefault();
          void verify(entrada, simularRegistro);
        }}
      >
        <div className="with-pose work-surface-intro">
          <LinaPose pose={isSoc ? 'bracos-cruzados' : 'ola'} />
          <div>
            <p className="lina-lead-title">
              Cole a mensagem que você recebeu ou escolha um exemplo para conferir o canal.
            </p>
            <p className="muted" style={{ margin: '6px 0 0', fontSize: '0.92rem' }}>
              {isSoc
                ? 'Modo SOC e Engenharia ativo: detalhes criptográficos (Ed25519), motivos técnicos e matriz de avaliação aparecem expandidos no parecer.'
                : 'Eu comparo links, carteiras, chaves Pix, CNPJs e códigos de atendimento com o registro oficial da Aurora e mostro o que fazer.'}
            </p>
          </div>
        </div>

        {isSoc && (
          <div className="soc-status-strip">
            <span>ENGINE: determinístico</span>
            <span>REGISTRO: Ed25519 v3 (anti-rollback)</span>
            <span>POLÍTICA: fail-closed</span>
            <span>LOOKUPS: RDAP + Receita/BrasilAPI (timeout 3 s)</span>
          </div>
        )}

        <div className="work-surface-field">
          <div className="entrada-head" style={{ marginBottom: 8 }}>
            <div className="row" style={{ gap: 8 }}>
              <label htmlFor="entrada" style={{ fontWeight: 600 }}>
                Link, código ou mensagem
              </label>
              {origemExemplo === 'aurora' && <span className="chip pending">Exemplo fictício da Aurora</span>}
              {origemExemplo === 'real' && <span className="chip ok">Consulta real ao vivo</span>}
              {selectedExampleLabel && (
                <span className="selected-example-pill">Selecionado: {selectedExampleLabel}</span>
              )}
              {simularRegistro && (
                <span className="chip fail">
                  Simulação: {simularRegistro === 'expirado' ? 'registro vencido' : 'assinatura adulterada'}
                </span>
              )}
            </div>

            <button
              type="button"
              className={`example-toggle${examplesOpen ? ' is-open' : ''}`}
              aria-expanded={examplesOpen}
              aria-controls="exemplos-painel"
              onClick={() => setExamplesOpen((v) => !v)}
            >
              Usar um exemplo
              <ChevronDown size={15} aria-hidden="true" className={examplesOpen ? 'rot-180' : undefined} />
            </button>
          </div>

          {examplesOpen && (
            <div id="exemplos-painel" className="example-picker" role="region" aria-label="Exemplos prontos para preencher o campo">
              <div className="entrada-head" style={{ marginBottom: 8 }}>
                <span className="muted" style={{ fontSize: '0.84rem' }}>
                  Escolher um exemplo preenche o campo abaixo e fecha este painel para você clicar em <strong>Verificar</strong>.
                </span>
                <select
                  aria-label="Mais exemplos"
                  className="exemplo-select"
                  value={selectedExtra}
                  onChange={(e) => {
                    const id = e.target.value;
                    const found = ALL_SELECT_EXAMPLES.find((ex) => ex.id === id);
                    if (!found) {
                      setSelectedExtra('');
                      return;
                    }
                    applyExample(found, true);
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
                  <optgroup label="Outros cenários fictícios da Aurora">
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

              <div className="row examples">
                {FEATURED_EXAMPLES.map((ex) => (
                  <button key={ex.id} type="button" onClick={() => applyExample(ex, false)}>
                    {ex.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <textarea
            id="entrada"
            value={entrada}
            maxLength={MAX_CHARS}
            onChange={(e) => {
              const val = e.target.value;
              invalidateResult();
              setEntrada(val);
              setSelectedExtra('');
              setSelectedExampleLabel(null);
              setSimularRegistro(undefined);
              if (!val.trim()) setOrigemExemplo(null);
            }}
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
        </div>

        <details className="inline-help">
          <summary>Como verificar em 3 passos</summary>
          <ol className="inline-help-list">
            <li>Não clique em links da mensagem: digite o endereço do InfoScam diretamente no navegador.</li>
            <li>Cole o link, CNPJ, chave Pix, carteira ou comunicado no campo acima e clique em <strong>Verificar</strong>.</li>
            <li>Em ligação telefônica, peça o código <span className="mono">IS-</span> de 6 dígitos do assessor e confira aqui.</li>
          </ol>
          <p className="muted" style={{ margin: '8px 0 0', fontSize: '0.84rem' }}>
            <Link href="/protocolo">Ver guia completo de 3 passos →</Link>
          </p>
        </details>
      </form>

      {/* Resultado abaixo do formulário */}
      <section ref={resultSectionRef} aria-live="polite" className="lina-stage result-stage">
        {loading && (
          <div className="card lina idle">
            <div className="row">
              <HelpCircle size={18} aria-hidden="true" />
              <strong>Verificando…</strong>
              <span className="muted">
                {isSoc
                  ? 'Conferindo assinatura Ed25519, revogações e sinais da mensagem.'
                  : 'Conferindo registro oficial, revogações e sinais da mensagem.'}
              </span>
            </div>
          </div>
        )}

        {erro && (
          <div className="card lina perigo">
            <p className="error" style={{ margin: 0 }}>{erro}</p>
          </div>
        )}

        {result && guidance && (
          <>
            <div className={`card lina with-pose ${guidance.tone}`}>
              <LinaPose pose={guidance.pose} />
              <div>
                <div className="row" style={{ marginBottom: 6 }}>
                  <span className={`chip risk ${guidance.tone}`}>
                    <StatusIcon tone={guidance.tone} />
                    {guidance.canalResumo}
                  </span>
                  {result.ficticio && <span className="chip pending">Exemplo fictício da Aurora</span>}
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
                      <span className="diff-label fail">Recebido</span>
                      <code className="mono">
                        {highlightHostDiff(guidance.imitationLink, DOMINIO_OFICIAL).map((seg, idx) =>
                          seg.diff ? (
                            <mark className="diff-highlight" key={idx}>
                              {seg.text}
                            </mark>
                          ) : (
                            <span key={idx}>{seg.text}</span>
                          ),
                        )}
                      </code>
                      <CopyButton text={guidance.imitationLink} label="Copiar" />
                    </div>
                    <div className="diff-compare-row">
                      <span className="diff-label ok">Registrado</span>
                      <code className="mono">https://www.{DOMINIO_OFICIAL}</code>
                      <CopyButton text={`https://www.${DOMINIO_OFICIAL}`} label="Copiar" />
                    </div>
                  </div>
                )}

                {officialComunicado && (
                  <div className="comunicado-oficial" style={{ marginTop: 12 }}>
                    <strong>{officialComunicado.titulo}</strong>
                    <p style={{ margin: '4px 0', fontSize: '0.9rem' }}>{officialComunicado.resumo}</p>
                    <p className="muted" style={{ margin: 0, fontSize: '0.84rem' }}>
                      Origem: registro oficial da Aurora · publicado em {officialComunicado.canal} ·{' '}
                      <Link href="/comunicados">Ver comunicados oficiais →</Link>
                    </p>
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

            <details
              className="card disclosure"
              open={detailsOpen}
              onToggle={(e) => setDetailsOpen(e.currentTarget.open)}
            >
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
                  <dt>{isSoc ? 'Assinatura Ed25519' : 'Assinatura digital'}</dt>
                  <dd>{result.registro.assinatura_valida ? 'Válida' : 'Inválida / adulterada'}</dd>
                  <dt>{isSoc ? 'Validade (TTL)' : 'Validade'}</dt>
                  <dd>
                    {result.registro.dentro_da_validade ? 'Dentro do prazo' : 'Expirado'}
                    {result.registro.valido_ate ? ` · até ${validadeFmt.format(new Date(result.registro.valido_ate))}` : ''}
                  </dd>
                  <dt>{isSoc ? 'Versão do manifesto' : 'Versão do registro'}</dt>
                  <dd className="mono">v{result.registro.versao ?? '?'}</dd>
                  {feito && (
                    <>
                      <dt>Horário</dt>
                      <dd className="mono">{horaFmt.format(feito.em)} ({feito.ms} ms)</dd>
                    </>
                  )}
                </dl>

                <p className="muted" style={{ margin: '12px 0 0', fontSize: '0.86rem' }}>
                  <Link href="/metricas">Como foi avaliado ({metricas.faixaExata.total} casos) →</Link>
                </p>
              </div>
            </details>
          </>
        )}
      </section>

      <aside className="journey-next" aria-label="Próximo passo da jornada">
        <div>
          <p className="journey-next-kicker">Próximo passo · 02 de 04</p>
          <p className="journey-next-desc">
            Entendeu como conferir links e mensagens? Agora simule o que muda na carteira antes de assinar um pedido Web3.
          </p>
        </div>
        <Link href="/carteira" className="button-link">
          Ir para Assinatura Web3 →
        </Link>
      </aside>
    </div>
  );
}
