export { canonicalize, canonicalBytes } from './canonical';
export { isValidCnpj, formatCnpj } from './detect/cnpj';
export * from './detect/normalize';
export { extractEntities, type Entity, type EntityType } from './detect/extract';
export * from './registry/types';
export { PINNED_KID, PINNED_PUBLIC_KEY_HEX } from './registry/public-key';
export { verifyRegistry, type VerifyResult, type VerifyReason } from './registry/verify';
export { parseVerifyRequest, MAX_INPUT_CHARS, MAX_BODY_BYTES, type ParsedRequest } from './request';
export { verifyInput, MSG_NOTHING_FOUND, type OracleResult, type ResultItem, type Veredito } from './oracle';
