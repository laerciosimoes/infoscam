/** InfoScam Sentinel: event and incident types, severities and the thresholds table. */

export type TipoEvento =
  | 'limite_excedido'
  | 'rajada_nao_reconhecido'
  | 'forca_bruta_codigo'
  | 'registro_nao_confiavel'
  | 'sondagem_limiar'
  | 'limiter_indisponivel'
  | 'acesso_nao_autorizado'
  | 'denuncia_investidor';

export type Severidade = 'alta' | 'media' | 'baixa';

/** One entry of the hash-chained log. `ipHash` is an HMAC of the IP, never the IP itself. */
export interface SentinelEvent {
  ts: string;
  tipo: TipoEvento;
  rota: string;
  ipHash: string;
  /** Server-written, PII-masked text. Never the raw input. */
  detalhe: string;
  /** Present (true) only on synthetic events injected by the attack simulation. */
  simulado?: true;
  prevHash: string;
  hash: string;
}

export interface Incidente {
  id: string;
  /** The event type that opened it, or 'acumulo_medio' for ≥ 3 medium events from one source. */
  regra: TipoEvento | 'acumulo_medio';
  titulo: string;
  severidade: 'alta' | 'media';
  ipHash: string;
  primeiroVisto: string;
  ultimoVisto: string;
  /** Events logged for this incident (repeats within 1 min are grouped and not counted). */
  contagem: number;
  runbook: '/incidente';
  simulado?: true;
}

export const SEVERIDADE: Record<TipoEvento, Severidade> = {
  forca_bruta_codigo: 'alta',
  registro_nao_confiavel: 'alta',
  acesso_nao_autorizado: 'alta',
  limite_excedido: 'media',
  rajada_nao_reconhecido: 'media',
  sondagem_limiar: 'media',
  denuncia_investidor: 'media',
  limiter_indisponivel: 'baixa',
};

export const DESCRICAO: Record<TipoEvento | 'acumulo_medio', string> = {
  limite_excedido: 'limite de requisições excedido',
  rajada_nao_reconhecido: 'rajada de consultas NÃO RECONHECIDO',
  forca_bruta_codigo: 'força bruta em códigos de sessão',
  registro_nao_confiavel: 'registro oficial não confiável (assinatura ou validade)',
  sondagem_limiar: 'sondagem do limiar com entradas quase idênticas',
  limiter_indisponivel: 'limitador indisponível (falha aberta)',
  acesso_nao_autorizado: 'tentativa de acesso sem permissão (RBAC)',
  denuncia_investidor: 'denúncia de suspeita enviada pelo investidor',
  acumulo_medio: 'vários eventos suspeitos da mesma origem',
};

const MIN = 60_000;

/** Every detection threshold in one place. */
export const LIMIARES = {
  /** ≥ 10 responses with NAO_RECONHECIDO from one IP in 1 min. */
  rajada: { min: 10, janelaMs: 1 * MIN },
  /** ≥ 5 failing session-code checks from one IP in 5 min (at most 50 kept per source). */
  forcaBruta: { min: 5, janelaMs: 5 * MIN, maxPorChave: 50, maxPorRequisicao: 4 },
  /**
   * ≥ 15 distinct near-identical inputs (edit distance ≤ 3) from one IP in 2 min. An identical
   * sample repeated within 10 s (double click, retry) is ignored.
   */
  sondagem: { min: 15, janelaMs: 2 * MIN, distanciaMax: 3, amostraChars: 256, repeticaoIgnoradaMs: 10_000 },
  /** ≥ 3 rate-limit store failures in 5 min open a media incident. */
  limiterFalhas: { min: 3, janelaMs: 5 * MIN },
  /** ≥ 3 medium events from the same ipHash in 5 min open an incident. */
  acumulo: { min: 3, janelaMs: 5 * MIN },
  /** An incident stays open (deduplicated) until 15 min after it was last seen. */
  incidenteAbertoMs: 15 * MIN,
  /** The same event (type + route + source) is logged at most once per minute. */
  supressaoMs: 1 * MIN,
  /** Ring buffers. */
  maxEventos: 500,
  maxIncidentes: 50,
  maxEventosSimulados: 50,
  maxIncidentesSimulados: 20,
  /** Distinct sources tracked per sliding window before the oldest is dropped. */
  maxChaves: 5000,
} as const;

/** Rate limits per route (requests per minute). */
export interface LimiteRota {
  rota: string;
  porIp: number;
  global: number;
}

export const LIMITE_GLOBAL_POR_ROTA = 600;

export const LIMITES = {
  '/api/verificar': { rota: '/api/verificar', porIp: 20, global: LIMITE_GLOBAL_POR_ROTA },
  '/api/investigar': { rota: '/api/investigar', porIp: 20, global: LIMITE_GLOBAL_POR_ROTA },
  '/api/transacao/decodificar': { rota: '/api/transacao/decodificar', porIp: 20, global: LIMITE_GLOBAL_POR_ROTA },
  '/api/sessao': { rota: '/api/sessao', porIp: 10, global: LIMITE_GLOBAL_POR_ROTA },
  '/api/sentinel/simular': { rota: '/api/sentinel/simular', porIp: 5, global: LIMITE_GLOBAL_POR_ROTA },
  '/api/sentinel/eventos': { rota: '/api/sentinel/eventos', porIp: 60, global: LIMITE_GLOBAL_POR_ROTA },
  '/api/demo': { rota: '/api/demo', porIp: 30, global: LIMITE_GLOBAL_POR_ROTA },
  '/api/denunciar': { rota: '/api/denunciar', porIp: 10, global: LIMITE_GLOBAL_POR_ROTA },
  '/api/laboratorio/executar': { rota: '/api/laboratorio/executar', porIp: 20, global: LIMITE_GLOBAL_POR_ROTA },
  '/api/circuit-breaker': { rota: '/api/circuit-breaker', porIp: 30, global: LIMITE_GLOBAL_POR_ROTA },
} as const satisfies Record<string, LimiteRota>;

/** Routes with a rate limit. `guard()` only accepts these, so a typo fails to compile. */
export type RotaLimitada = keyof typeof LIMITES;

export const JANELA_LIMITE_MS = MIN;

export const MSG_LIMITE = 'muitas consultas em pouco tempo; espere um minuto e tente de novo';
