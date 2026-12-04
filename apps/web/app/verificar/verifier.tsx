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
    label: 'Mensagem com link oficial pedindo senha',
    value:
      'Aurora Investimentos: acesse https://www.aurora-investimentos.example/resgate e responda aqui com sua senha ou suas 12 palavras de recuperação.',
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
  if (veredito === 'OFICIAL') return { cls: 'chip OFICIAL', texto: 'Reconhecido' };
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
function highlightHostDiff(
  received: string,
  officialHost: string,
  hostOnly = false,
): { text: string; diff: boolean }[] {
  const lower = received.toLowerCase();
  const offLower = officialHost.toLowerCase();
  const hostMatch = lower.match(/^(https?:\/\/)?([^/?#]+)(.*)$/i);
  if (!hostMatch) return [{ text: received, diff: false }];
  const prefix = received.slice(0, hostMatch[1]?.length ?? 0);
  const host = received.slice(prefix.length, prefix.length + hostMatch[2]!.length);
  const rest = received.slice(prefix.length + host.length);

  const normHost = host.toLowerCase().replace(/^www\./, '');
  const hostCmp = host.toLowerCase().startsWith('www.') ? host.slice(4) : host;
  const hostPrefix = host.toLowerCase().startsWith('www.') ? host.slice(0, 4) : '';
  if (normHost === offLower) {
    return [{ text: hostOnly ? hostCmp : received, diff: false }];
  }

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
  if (!hostOnly && prefix + hostPrefix) parts.push({ text: prefix + hostPrefix, diff: false });
  if (start > 0) parts.push({ text: hostCmp.slice(0, start), diff: false });
  if (endRec > start) parts.push({ text: hostCmp.slice(start, endRec), diff: true });
  else if (hostCmp.toLowerCase() !== offLower) {
    return [
      ...(!hostOnly && prefix + hostPrefix ? [{ text: prefix + hostPrefix, diff: false }] : []),
      { text: hostCmp, diff: true },
      ...(!hostOnly && rest ? [{ text: rest, diff: false }] : []),
    ];
  }
  if (endRec < hostCmp.length) parts.push({ text: hostCmp.slice(endRec), diff: false });
  if (!hostOnly && rest) parts.push({ text: rest, diff: false });
  return parts;
}

function summarizeSources(result: PublicAnalysis): { fontes: string[]; usaCadastroPublico: boolean } {
  const fontes = new Set<string>(['Registro assinado da demonstração (Aurora)']);
  let usaCadastroPublico = false;

  for (const item of result.itens) {
    if (isConsulta(item.consulta)) {
      const f = item.consulta.fonte.toLowerCase();
      if (f.includes('rdap')) {
        fontes.add(`Dados públicos do domínio (${item.consulta.fonte})`);
        usaCadastroPublico = true;
      } else if (f.includes('receita') || f.includes('brasilapi') || f.includes('opencnpj')) {
        fontes.add(`Cadastro público de CNPJ (${item.consulta.fonte})`);
        usaCadastroPublico = true;
      } else {
        fontes.add(item.consulta.fonte);
      }
    }
  }
  return { fontes: [...fontes], usaCadastroPublico };
}

function uniqueReasons(list: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const clean = raw.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

interface VerifierGuidance {
  pose: Pose;
  tone: 'baixo' | 'atencao' | 'perigo';
  canalResumo: string;
  tituloEstado: string;
  indicio: string;
  proximoPasso: string;
  imitationLink?: string;
  showReport: boolean;
  showOfficialChannelsLink?: boolean;
}

function clarifySignalOrigin(reason: string, result: PublicAnalysis): string {
  if (/CIRCUIT BREAKER/i.test(reason)) {
    return 'código suspenso preventivamente pela equipe de resposta durante um incidente';
  }
  if (/recém[- ]criado/i.test(reason)) {
    const liveRdap = result.itens.find(
      (i) => isConsulta(i.consulta) && i.consulta.fonte.toLowerCase().includes('rdap'),
    );
    if (liveRdap && isConsulta(liveRdap.consulta)) {
      return `${reason} (Via ${liveRdap.consulta.fonte}: ${liveRdap.consulta.resumo})`;
    }
    if (result.ficticio) {
      return 'Neste exemplo, o domínio simula um endereço recém-criado';
    }
  }
  return reason;
}

function buildGuidance(result: PublicAnalysis): VerifierGuidance {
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

  const motivosUnicos = uniqueReasons(
    result.geral.motivos.map((m) => clarifySignalOrigin(m, result)),
  );
  const motivosItens = uniqueReasons(
    result.itens.flatMap((i) => i.motivos.map((m) => clarifySignalOrigin(m, result))),
  );

  const pedeSenhaOuSeed =
    motivosUnicos.some((m) => /senha|palavras de recuperação|seed/i.test(m)) ||
    /senha|palavras de recuperação|seed/i.test(result.geral.lina);

  let causaIndisponivel = 'o registro não respondeu ou não pôde validar o item agora.';
  if (!result.registro.assinatura_valida) {
    causaIndisponivel = 'a assinatura digital Ed25519 do registro não confere.';
  } else if (!result.registro.dentro_da_validade) {
    causaIndisponivel = 'o prazo de validade do registro assinado venceu.';
  }

  // 1. Revogado
  if (temRevogado) {
    return {
      pose: 'alerta',
      tone: 'perigo',
      canalResumo: 'Canal revogado',
      tituloEstado: 'Este canal foi desativado. Consulte os canais ativos.',
      indicio:
        motivosItens.length > 0
          ? capitalize(motivosItens[0]!) + '.'
          : 'Este item consta na lista de revogações do registro assinado.',
      proximoPasso: 'Não interaja nem envie valores. Consulte os canais ativos no registro oficial.',
      imitationLink: imitation?.valor,
      showReport: true,
      showOfficialChannelsLink: true,
    };
  }

  // 2. Link reconhecido + pedido suspeito de senha/seed
  if (temOficial && !temNaoReconhecido && !temIndisponivel && pedeSenhaOuSeed) {
    return {
      pose: 'alerta',
      tone: 'perigo',
      canalResumo: 'Link reconhecido · Pedido suspeito',
      tituloEstado: 'O endereço consta no registro, mas a mensagem pede sua senha. Não envie a senha.',
      indicio:
        motivosUnicos.length > 0
          ? capitalize(motivosUnicos.join('; ')) + '.'
          : 'Instituições não solicitam senha nem palavras de recuperação por mensagem.',
      proximoPasso: 'Não responda à mensagem e acesse diretamente o canal oficial digitando o endereço no navegador.',
      showReport: true,
    };
  }

  // 3. Registro vencido, inválido ou indisponível
  if (temIndisponivel) {
    return {
      pose: 'pensando',
      tone: 'atencao',
      canalResumo: 'Consulta indisponível',
      tituloEstado: 'Não consegui confirmar este canal.',
      indicio: `Causa observada: ${causaIndisponivel}`,
      proximoPasso:
        'Confirme por um canal que você já conhece (aplicativo oficial ou telefone já salvo) antes de fazer pagamentos ou enviar dados.',
      showReport: pedeSenhaOuSeed,
    };
  }

  // 4. Desconhecido (inclui domínio parecido / golpe com link desconhecido)
  if (temNaoReconhecido) {
    const ind =
      motivosUnicos.length > 0
        ? capitalize(motivosUnicos.join('; ')) + '.'
        : 'O item informado não está na lista oficial assinada.';
    if (imitation) {
      const hasHomoglyph = imitation.motivos.some((m) => /homóglifo/i.test(m));
      const diffParts = highlightHostDiff(imitation.valor, DOMINIO_OFICIAL, true);
      const fullCmp = diffParts.map((p) => p.text).join('');
      const diffText = diffParts.filter((p) => p.diff).map((p) => p.text).join('');
      const tituloImitacao = hasHomoglyph
        ? 'O endereço recebido usa caracteres parecidos com o domínio oficial e não consta no registro da Aurora. Evite usar esse link e procure a instituição por um canal que você já conhece.'
        : diffText && diffText !== fullCmp
          ? `O endereço recebido inclui “${diffText}” e não consta no registro da Aurora. Evite usar esse link e procure a instituição por um canal que você já conhece.`
          : 'O endereço recebido não consta no registro da Aurora. Evite usar esse link e procure a instituição por um canal que você já conhece.';
      return {
        pose: result.geral.risco === 'perigo' ? 'alerta' : 'pensando',
        tone: result.geral.risco === 'perigo' ? 'perigo' : 'atencao',
        canalResumo: result.geral.risco === 'perigo' ? 'Não reconhecido · Indício de risco' : 'Não reconhecido no registro',
        tituloEstado: tituloImitacao,
        indicio: ind,
        proximoPasso: 'Procure a instituição por um aplicativo ou endereço que você já utiliza, sem clicar no link recebido.',
        imitationLink: imitation.valor,
        showReport: result.geral.risco !== 'baixo',
      };
    }

    return {
      pose: result.geral.risco === 'perigo' ? 'alerta' : 'pensando',
      tone: result.geral.risco === 'perigo' ? 'perigo' : 'atencao',
      canalResumo: result.geral.risco === 'perigo' ? 'Não reconhecido · Indício de risco' : 'Não reconhecido no registro',
      tituloEstado: 'Não encontrei este endereço no registro consultado. Confirme pelo canal oficial antes de continuar.',
      indicio: ind,
      proximoPasso: 'Não estar no registro impede confirmação automática; confirme pelo canal oficial antes de responder ou pagar.',
      showReport: result.geral.risco !== 'baixo',
    };
  }

  // 5. Reconhecido (sem pedido de senha, mas verifica outros alertas se houver)
  if (temOficial) {
    if (result.geral.risco !== 'baixo') {
      return {
        pose: 'alerta',
        tone: 'atencao',
        canalResumo: 'Reconhecido com alerta no texto',
        tituloEstado: 'Este endereço consta no registro da Aurora usado na demonstração.',
        indicio: capitalize(motivosUnicos.join('; ') || result.geral.lina) + '.',
        proximoPasso: 'Valide o pedido diretamente dentro do canal oficial antes de agir.',
        showReport: true,
      };
    }

    return {
      pose: 'explicando',
      tone: 'baixo',
      canalResumo: 'Reconhecido no registro',
      tituloEstado: 'Este endereço consta no registro da Aurora usado na demonstração.',
      indicio: 'Assinatura digital do registro conferida sem sinais de pedido suspeito na mensagem.',
      proximoPasso: 'Mesmo em canais reconhecidos, nunca compartilhe senha nem palavras de recuperação.',
      showReport: false,
    };
  }

  return {
    pose: 'pensando',
    tone: result.geral.risco,
    canalResumo: 'Sem identificador verificável',
    tituloEstado: 'Não consegui confirmar este canal.',
    indicio: 'Nenhum link, carteira, chave Pix, CNPJ ou código verificável foi encontrado na mensagem.',
    proximoPasso: 'Cole a mensagem completa com o endereço ou código recebido e clique em Verificar.',
    showReport: false,
  };
}

function StatusIcon({ tone }: { tone: 'baixo' | 'atencao' | 'perigo' }) {
  if (tone === 'baixo') return <CheckCircle2 size={18} aria-hidden="true" />;
  if (tone === 'perigo') return <ShieldAlert size={18} aria-hidden="true" />;
  return <AlertTriangle size={18} aria-hidden="true" />;
}

export function Verifier({ inicial }: { inicial?: string } = {}) {
  const { verifierDraft, setVerifierDraft, containmentEpoch, demoTourActive, demoTourStage, completeDemoTour, startDemoTour } = useViewMode();

  // If `inicial` (?q= or ?c=) is passed (e.g. from "Ver o que aparece para o investidor"), it takes priority.
  const hasInitialParam = Boolean(inicial);
  const restoredResult =
    !hasInitialParam &&
    verifierDraft.result &&
    verifierDraft.resultForEntrada === verifierDraft.entrada
      ? verifierDraft.result
      : null;

  const [entrada, setEntrada] = useState(inicial ?? verifierDraft.entrada);
  const [selectedExtra, setSelectedExtra] = useState(hasInitialParam ? '' : verifierDraft.selectedExtra);
  const [selectedExampleLabel, setSelectedExampleLabel] = useState<string | null>(
    hasInitialParam ? null : verifierDraft.selectedExampleLabel,
  );
  const [simularRegistro, setSimularRegistro] = useState<'expirado' | 'adulterado' | undefined>(
    hasInitialParam ? undefined : verifierDraft.simularRegistro,
  );
  const [origemExemplo, setOrigemExemplo] = useState<'aurora' | 'real' | null>(
    hasInitialParam ? (inicial!.startsWith('IS-') ? 'aurora' : null) : verifierDraft.origemExemplo,
  );
  const [examplesOpen, setExamplesOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<(PublicAnalysis & { contingencia?: CircuitBreakerSnapshot }) | null>(restoredResult);
  const [contingencia, setContingencia] = useState<CircuitBreakerSnapshot | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [feito, setFeito] = useState<{ em: Date; ms: number } | null>(
    !hasInitialParam && restoredResult && verifierDraft.feito
      ? { em: new Date(verifierDraft.feito.emIso), ms: verifierDraft.feito.ms }
      : null,
  );

  const requestIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const resultSectionRef = useRef<HTMLElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Sync context draft whenever `inicial` overrides on mount (no auto-query).
  useEffect(() => {
    if (!inicial) return;
    setVerifierDraft({
      entrada: inicial,
      selectedExtra: '',
      selectedExampleLabel: null,
      origemExemplo: inicial.startsWith('IS-') ? 'aurora' : null,
      simularRegistro: undefined,
      result: null,
      resultForEntrada: null,
      feito: null,
    });
  }, [inicial, setVerifierDraft]);

  // If containment epoch advances for a channel in the active draft, ensure local result is cleared too.
  useEffect(() => {
    if (containmentEpoch > 0 && !verifierDraft.result) {
      setResult(null);
      setFeito(null);
    }
  }, [containmentEpoch, verifierDraft.result]);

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

  function invalidateResult(nextDraftFields?: Partial<typeof verifierDraft>) {
    requestIdRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setLoading(false);
    setResult(null);
    setErro(null);
    setFeito(null);
    setVerifierDraft((prev) => ({
      ...prev,
      ...nextDraftFields,
      result: null,
      resultForEntrada: null,
      feito: null,
    }));
  }

  function applyExample(ex: QuickExample, fromSelect: boolean) {
    const nextExtra = fromSelect ? ex.id : '';
    invalidateResult({
      entrada: ex.value,
      selectedExtra: nextExtra,
      selectedExampleLabel: ex.label,
      origemExemplo: ex.origem,
      simularRegistro: ex.simularRegistro,
    });
    setEntrada(ex.value);
    setSimularRegistro(ex.simularRegistro);
    setOrigemExemplo(ex.origem);
    setSelectedExtra(nextExtra);
    setSelectedExampleLabel(ex.label);
    setExamplesOpen(false);
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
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
      const typedResult = data as PublicAnalysis & { contingencia?: CircuitBreakerSnapshot };
      const doneAt = new Date();
      const ms = Math.round(performance.now() - t0);
      setResult(typedResult);
      setFeito({ em: doneAt, ms });
      if (demoTourStage === 'final_check') {
        completeDemoTour();
      }
      setVerifierDraft((prev) => ({
        ...prev,
        entrada: text,
        result: typedResult,
        resultForEntrada: text,
        feito: { emIso: doneAt.toISOString(), ms },
      }));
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

  const guidance = result ? buildGuidance(result) : null;
  const sourceSummary = result ? summarizeSources(result) : null;
  const officialComunicado = result?.itens.find((i) => i.veredito === 'OFICIAL' && isComunicado(i.comunicado))?.comunicado;

  return (
    <div className="stage-narrow">
      <div className="page-head">
        <p className="module-tag">Investidor · Verificar mensagem</p>
        <h1>Recebeu uma mensagem suspeita?</h1>
      </div>

      {contingencia?.ativo && (
        <div className="contingency-banner" role="alert">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <div>
              <span className="chip fail">Canal suspenso em exercício de contenção</span>
              <p style={{ margin: '6px 0 0' }}>
                O código <span className="mono">{contingencia.canalRevogado?.value ?? 'IS-482913'}</span> está marcado como
                desativado pela equipe de segurança.
              </p>
            </div>
            <button type="button" onClick={() => void restaurarContingencia()}>
              Restaurar operação normal
            </button>
          </div>
        </div>
      )}

      <form
        className="card work-surface"
        onSubmit={(e) => {
          e.preventDefault();
          void verify(entrada, simularRegistro);
        }}
      >
        {!result && !erro && !loading && (
          <div className="with-pose work-surface-intro">
            <LinaPose pose="ola" />
            <div>
              <p className="lina-lead-title">
                <strong>Lina:</strong> Oi! Eu sou a Lina, sua assistente virtual no InfoScam. Cole a mensagem que você
                recebeu ou escolha um exemplo. Vou conferir os links e códigos que aparecem nela e explicar o que encontrei.
              </p>
            </div>
          </div>
        )}

        <div className="work-surface-field" style={!result && !erro && !loading ? undefined : { borderTop: 'none', paddingTop: 0 }}>
          <div className="field-toolbar-stable">
            <label htmlFor="entrada" style={{ fontWeight: 600 }}>
              Mensagem, link ou código
            </label>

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

          <p className="muted" style={{ margin: '0 0 10px', fontSize: '0.84rem' }}>
            Os exemplos da Aurora usam uma instituição fictícia.
          </p>
          {(selectedExampleLabel || simularRegistro) && (
            <p className="selected-example-line" style={{ marginBottom: 10 }}>
              Exemplo selecionado: {selectedExampleLabel ?? 'simulação de registro'}
              {origemExemplo === 'real' ? ' (consulta a dados públicos)' : ''}
              {simularRegistro
                ? ` · Simulação: ${simularRegistro === 'expirado' ? 'registro vencido' : 'assinatura adulterada'}`
                : ''}
              .
            </p>
          )}

          {examplesOpen && (
            <div id="exemplos-painel" className="example-picker" role="region" aria-label="Exemplos prontos para preencher o campo">
              <div className="example-picker-group">
                <div className="entrada-head" style={{ marginBottom: 2 }}>
                  <p className="example-picker-title">Cenários da demonstração (Aurora Investimentos, fictícia)</p>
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
                    <optgroup label="Cenários da demonstração">
                      {EXTRA_MANIFESTO.map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {ex.label}
                        </option>
                      ))}
                      {EXTRA_MESSAGES.map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {ex.label}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Consultas a dados públicos">
                      {REAL_EXAMPLES.map((ex) => (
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

              <div className="example-picker-group">
                <p className="example-picker-title">Consultas a dados públicos (RDAP e CNPJ ao vivo)</p>
                <div className="row examples">
                  {REAL_EXAMPLES.map((ex) => (
                    <button key={ex.id} type="button" onClick={() => applyExample(ex, false)}>
                      {ex.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          <textarea
            ref={textareaRef}
            id="entrada"
            value={entrada}
            maxLength={MAX_CHARS}
            onChange={(e) => {
              const val = e.target.value;
              invalidateResult({
                entrada: val,
                selectedExtra: '',
                selectedExampleLabel: null,
                simularRegistro: undefined,
                ...(val.trim() ? {} : { origemExemplo: null }),
              });
              setEntrada(val);
              setSelectedExtra('');
              setSelectedExampleLabel(null);
              setSimularRegistro(undefined);
              if (!val.trim()) setOrigemExemplo(null);
            }}
            placeholder="Cole aqui a mensagem, link, código, carteira, Pix ou CNPJ…"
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
          <summary>Como funciona a verificação</summary>
          <ol className="inline-help-list">
            <li>Não clique em links da mensagem: confira primeiro o endereço aqui no InfoScam.</li>
            <li>Você pode colar o texto inteiro da mensagem, um link, código de atendimento, carteira Web3, chave Pix ou CNPJ.</li>
            <li>Uma consulta cadastral pública sozinha não confirma que uma instituição enviou uma mensagem.</li>
          </ol>
          <p className="muted" style={{ margin: '8px 0 0', fontSize: '0.84rem' }}>
            <Link href="/protocolo">Ver guia completo em 3 passos →</Link>
          </p>
        </details>
      </form>

      {/* Parecer abaixo do formulário somente após envio explícito */}
      <section ref={resultSectionRef} aria-live="polite" className="lina-stage result-stage">
        {loading && (
          <div className="card lina idle">
            <div className="row">
              <HelpCircle size={18} aria-hidden="true" />
              <strong>Verificando…</strong>
              <span className="muted">Conferindo registro assinado da demo, revogações e dados da mensagem.</span>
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
                <p className="lina-lead-title">
                  <strong>Lina:</strong> {guidance.tituloEstado}
                </p>
                <dl className="lina-steps-dl">
                  <div>
                    <dt>Indício encontrado</dt>
                    <dd>{guidance.indicio}</dd>
                  </div>
                  <div>
                    <dt>Próximo passo</dt>
                    <dd>{guidance.proximoPasso}</dd>
                  </div>
                  {sourceSummary && (
                    <div>
                      <dt>Fontes consultadas</dt>
                      <dd>
                        {sourceSummary.fontes.join(' · ')}
                        {sourceSummary.usaCadastroPublico && (
                          <span className="muted" style={{ display: 'block', fontSize: '0.84rem', marginTop: 2 }}>
                            Uma consulta cadastral sozinha não confirma que uma instituição enviou uma mensagem.
                          </span>
                        )}
                      </dd>
                    </div>
                  )}
                </dl>

                {guidance.imitationLink && (
                  <div className="diff-compare">
                    <div className="diff-compare-row">
                      <span className="diff-label fail">Recebido</span>
                      <code className="mono">
                        {highlightHostDiff(guidance.imitationLink, DOMINIO_OFICIAL, true).map((seg, idx) =>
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
                      <code className="mono">{DOMINIO_OFICIAL}</code>
                      <CopyButton text={`https://www.${DOMINIO_OFICIAL}`} label="Copiar" />
                    </div>
                  </div>
                )}

                {officialComunicado && (
                  <div className="comunicado-oficial" style={{ marginTop: 12 }}>
                    <strong>{officialComunicado.titulo}</strong>
                    <p style={{ margin: '4px 0', fontSize: '0.9rem' }}>{officialComunicado.resumo}</p>
                    <p className="muted" style={{ margin: 0, fontSize: '0.84rem' }}>
                      Fonte: registro assinado da demo · publicado em {officialComunicado.canal} ·{' '}
                      <Link href="/comunicados">Ver comunicados oficiais →</Link>
                    </p>
                  </div>
                )}

                {guidance.showOfficialChannelsLink && (
                  <div className="row" style={{ marginTop: 12 }}>
                    <Link href="/oficial" className="button-link">
                      Consultar canais ativos →
                    </Link>
                  </div>
                )}

                {!guidance.showReport &&
                  result.itens.some((i) => !i.revogado && i.veredito === 'NAO_FOI_POSSIVEL_CONFIRMAR') && (
                    <div className="subpanel" style={{ marginTop: 12, borderLeft: '3px solid var(--warning)' }}>
                      <strong>Confirme por um canal que você já conhece</strong>
                      <p className="muted" style={{ margin: '4px 0 0', fontSize: '0.88rem' }}>
                        A indisponibilidade ou o vencimento do registro impede a confirmação automática, mas por si só não indica
                        fraude na mensagem.
                      </p>
                    </div>
                  )}

                {guidance.showReport && (
                  <div style={{ marginTop: 12 }}>
                    <ReportButton
                      origem="verificar"
                      item={result.itens.map((i) => i.valor).join(', ') || 'mensagem suspeita'}
                      risco={result.geral.risco}
                      resumo={result.geral.motivos.join('; ') || result.geral.lina}
                    />
                  </div>
                )}

                <div className="row" style={{ marginTop: 12 }}>
                  <Link href="/incidente" className="muted" style={{ fontSize: '0.88rem' }}>
                    Ver como a equipe responde →
                  </Link>
                </div>
              </div>
            </div>

            <details className="card disclosure">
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
                              {uniqueReasons(item.motivos).map((m) => (
                                <li key={m}>{clarifySignalOrigin(m, result)}</li>
                              ))}
                            </ul>
                          )}
                          {isConsulta(item.consulta) && (
                            <p className="consulta" style={{ margin: 0 }}>
                              <span className="consulta-fonte">Via {item.consulta.fonte}:</span> {item.consulta.resumo}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <dl className="kv" style={{ marginTop: 14 }}>
                  <dt>Versão do registro</dt>
                  <dd className="mono">v{result.registro.versao ?? '?'}</dd>
                  <dt>Assinatura Ed25519</dt>
                  <dd>{result.registro.assinatura_valida ? 'Válida' : 'Inválida / adulterada'}</dd>
                  <dt>Validade</dt>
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

                <p className="muted" style={{ margin: '12px 0 0', fontSize: '0.86rem' }}>
                  <Link href="/metricas">Como foi avaliado ({metricas.faixaExata.total} casos) →</Link>
                </p>
              </div>
            </details>
          </>
        )}
      </section>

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
