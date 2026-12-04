export { canonicalize, canonicalBytes } from './canonical';
export { isValidCnpj, formatCnpj } from './detect/cnpj';
export * from './detect/normalize';
export { extractEntities, type Entity, type EntityType } from './detect/extract';
export * from './registry/types';
export { PINNED_KID, PINNED_MIN_VERSION, PINNED_PUBLIC_KEY_HEX, REVOKED_KIDS } from './registry/public-key';
export { verifyRegistry, type VerifyOptions, type VerifyReason, type VerifyResult } from './registry/verify';
export { parseVerifyRequest, MAX_INPUT_CHARS, MAX_BODY_BYTES, type ParsedRequest } from './request';
export {
  verifyInput,
  findRevoked,
  MSG_NOTHING_FOUND,
  MSG_CODE_INVALID,
  MSG_CODE_UNCHECKABLE,
  MSG_COMUNICADO_UNKNOWN,
  MSG_TOO_MANY_CODES,
  MAX_SESSION_CODES,
  formatHoraBrasilia,
  formatDataComunicado,
  type OracleOptions,
  type OracleResult,
  type ResultItem,
  type Veredito,
} from './oracle';
export {
  sessionCode,
  currentWindow,
  windowStart,
  verifyLiveCode,
  liveCodeFor,
  parseSessionSecret,
  SESSION_WINDOW_SECONDS,
  SESSION_SECRET_MIN_BYTES,
  type LiveCode,
  type LiveCodeMatch,
} from './session/totp';
export { sealText, sealPath } from './comunicados';
export { type PixKind } from './detect/extract';
export {
  analyzeInput,
  publicAnalysis,
  LOOKUP_TIMEOUT_MS,
  TOTAL_BUDGET_MS,
  type AnalysisResult,
  type AnalyzedItem,
  type AnalyzeOptions,
  type PublicAnalysis,
} from './analyze';
export * from './risk/engine';
export { type Signal, makeSignal } from './analyzers/signal';
export { deriveBrand, type Brand } from './analyzers/brand';
export { domainSignals, findLookalike, skeleton, decodePunycode } from './analyzers/domain';
export { cnpjSignals } from './analyzers/cnpj';
export { pixSignals } from './analyzers/pix';
export { textSignals } from './analyzers/text';
export { parseBrCode, buildBrCode, crc16, type BrCode } from './analyzers/brcode';
export { linaMessage, linaTransacao, type Situacao, type LinaInput, type LinaTransacaoInput, type AcaoTransacao } from './lina/templates';
export { createFixtureProvider, type FixtureProviderOptions } from './providers/fixture';
export {
  createLiveProvider,
  createLayeredProvider,
  parseRdap,
  parseBrasilApi,
  parseOpenCnpj,
  openCnpjUrl,
  rdapUrl,
  brasilApiUrl,
  type LiveProviderOptions,
} from './providers/live';
export { findKnownBrandImitation, KNOWN_BRANDS, type KnownBrand } from './analyzers/known-brands';
export type { WorldProvider, DomainInfo, CnpjInfo, SituacaoCadastral } from './providers/types';
export {
  assessTransaction,
  publicTxAssessment,
  MOTIVO_CONTRATO_OFICIAL,
  MOTIVO_PERMIT,
  type TxAssessment,
  type PublicTxAssessment,
} from './wallet/assess';
export { decodeTransaction, TxInputError, type TxInput, type TxKind, type Decoded, type Effect, type Param, type TypedDataInput } from './wallet/decode';
export { simulate, type SimRow, type Simulation } from './wallet/simulate';
export { parseTxRequest, MAX_TX_DATA_CHARS, MAX_TX_BODY_BYTES, MSG_BODY_TOO_LARGE, MSG_REDE_SEM_CARTEIRA, type ParsedTxRequest } from './wallet/request';
export { assessTransactionLive, MOTIVO_REDE_RECUSA, redeNome } from './wallet/assess-live';
export { createRpcReader, loadLiveWorld, REDES, REDES_REAIS, PERMIT2, type ChainReader, type RedeReal, type LiveWorld } from './wallet/live-world';
export { loadWorld, walletView, type World, type WalletView, type TokenInfo } from './wallet/world';
export {
  MAX_UINT256,
  MAX_UINT160,
  UNLIMITED_THRESHOLD,
  isUnlimited,
  checkAddress,
  formatAmount,
  shortAddress,
  ptBrNumber,
} from './wallet/format';
export * from './sentinel/events';
export { maskPii, safeDetalhe, MAX_DETALHE_CHARS } from './sentinel/mask';
export { GENESIS_HASH, hashEvent, chainEvent, verifyChain, verifyChainState, type EventBody, type ChainState } from './sentinel/chain';
export {
  Sentinel,
  editDistanceAtMost,
  probeSample,
  type EventoEntrada,
  type Ocorrencia,
  type SentinelSnapshot,
} from './sentinel/detector';
export {
  FixedWindowCounter,
  retryAfterSeconds,
  applyLimits,
  type LimitDecision,
  type RateLimitStore,
  type LimitCheck,
  type LimitOutcome,
} from './sentinel/ratelimit';
export { checkLoadTarget, parseExtraHosts, type TargetCheck } from './sentinel/target';
export { sentinelObservation, type SentinelObservation } from './sentinel/observe';
export { CENARIOS, SIM_IP, isCenario, type Cenario } from './sentinel/simulate';
export { clientIpFrom, validWebhookUrl, IP_DESCONHECIDO, type IpTrust } from './sentinel/net';
export {
  CircuitBreaker,
  CODIGO_CONTINGENCIA_PADRAO,
  type CircuitBreakerSnapshot,
  type DdosBurstStats,
  type EtapaContingencia,
} from './sentinel/circuit-breaker';
export {
  appendShared,
  upsertShared,
  mergeIncident,
  incidentKey,
  rechain,
  rechainAll,
  trimRing,
  mirrorPayload,
  incidentesParaAlertar,
  sharedSnapshot,
  DeltaTracker,
  MAX_RETRIES,
  type SharedLogBackend,
  type SharedState,
  type RegistroIncidente,
  type AppendResult,
  type MirrorResult,
} from './sentinel/shared';
export {
  investigate,
  parseInvestigacaoRequest,
  compareOwnership,
  composeInvestigationText,
  severidadeDoSinal,
  auditHash,
  maskChavePix,
  newJobId,
  ROTULO_VEREDITO,
  TITULO_DIVERGENTE,
  TITULO_CONSISTENTE,
  TITULO_NAO_COMPARAVEL,
  FONTE_MUNDO,
  type Investigacao,
  type InvestigacaoEntrada,
  type InvestigateOptions,
  type ParsedInvestigacao,
  type Etapa,
  type EtapaId,
  type StatusEtapa,
  type Achado,
  type Evidencia,
  type SeveridadeEvidencia,
  type EstadoVeredito,
  type EstadoTitularidade,
  type Titularidade,
  type CnpjDeclarado,
  type DestinatarioPix,
} from './investigate';
export * from './investigate-limits';
export * from './acesso';
