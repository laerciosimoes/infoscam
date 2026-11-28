export { canonicalize, canonicalBytes } from './canonical';
export { isValidCnpj, formatCnpj } from './detect/cnpj';
export * from './detect/normalize';
export { extractEntities, type Entity, type EntityType } from './detect/extract';
export * from './registry/types';
export { PINNED_KID, PINNED_PUBLIC_KEY_HEX } from './registry/public-key';
export { verifyRegistry, type VerifyResult, type VerifyReason } from './registry/verify';
export { parseVerifyRequest, MAX_INPUT_CHARS, MAX_BODY_BYTES, type ParsedRequest } from './request';
export { verifyInput, MSG_NOTHING_FOUND, type OracleResult, type ResultItem, type Veredito } from './oracle';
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
export { linaMessage, type Situacao, type LinaInput } from './lina/templates';
export { createFixtureProvider, type FixtureProviderOptions } from './providers/fixture';
export type { WorldProvider, DomainInfo, CnpjInfo, SituacaoCadastral } from './providers/types';
