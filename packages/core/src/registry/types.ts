import { z } from 'zod';

const isoDate = z.iso.datetime({ offset: true });

export const pixKeySchema = z.object({
  type: z.enum(['email', 'phone', 'evp']),
  key: z.string().min(1),
  label: z.string().optional(),
});

export const addressEntrySchema = z.object({
  network: z.string().min(1),
  address: z.string().regex(/^0x[0-9a-fA-F]{40}$/),
  label: z.string(),
});

export const sessionCodeSchema = z.object({
  code: z.string().regex(/^PF-\d{6}$/),
  expires_at: isoDate,
});

/** Assessor id format, e.g. "marina-duarte". */
export const ASSESSOR_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;

export const assessorSchema = z.object({
  /** Stable id used in the live session code HMAC, e.g. "marina-duarte". */
  id: z.string().regex(ASSESSOR_ID),
  nome: z.string().min(1),
  cargo: z.string().min(1),
});

export const COMUNICADO_ID = /^PF-C-\d{4}-\d{3}$/;

export const comunicadoSchema = z.object({
  id: z.string().regex(COMUNICADO_ID),
  titulo: z.string().min(1),
  /** Publication date, YYYY-MM-DD. */
  data: z.iso.date(),
  resumo: z.string().min(1),
  /** Official channel where it was published. */
  canal: z.string().min(1),
});

/** Kinds of registry entries that can be revoked (same names as the detector's entity types). */
export const REVOGAVEL = ['link', 'cnpj', 'pix', 'carteira', 'codigo', 'comunicado'] as const;

/**
 * An entry that was official and no longer is (leaked Pix key, retired domain, compromised wallet...).
 * Revocation wins over the active lists: a value listed here is never OFICIAL, even if it was left
 * in `domains`/`pix_keys`/... by mistake.
 */
export const revogadoSchema = z.object({
  tipo: z.enum(REVOGAVEL),
  /** As the investor would paste it (link, CNPJ, Pix key, address, code or comunicado id). */
  valor: z.string().min(1),
  revogado_em: isoDate,
  motivo: z.string().min(1),
});

export const registryPayloadSchema = z.object({
  version: z.number().int().positive(),
  issued_at: isoDate,
  valid_until: isoDate,
  company: z.object({
    name: z.string().min(1),
    note: z.string().optional(),
  }),
  domains: z.array(z.string().min(1)),
  /** Normalized: 12 × [0-9A-Z] + 2 check digits, no punctuation (numeric or alphanumeric). */
  cnpjs: z.array(z.string().regex(/^[0-9A-Z]{12}\d{2}$/)),
  pix_keys: z.array(pixKeySchema),
  wallets: z.array(addressEntrySchema),
  contracts: z.array(addressEntrySchema),
  session_codes: z.array(sessionCodeSchema),
  /** Since v2. Optional so older payloads still parse. */
  assessores: z.array(assessorSchema).default([]),
  /** Since v2. Optional so older payloads still parse. */
  comunicados: z.array(comunicadoSchema).default([]),
  /** Since v3. Optional so older payloads still parse. */
  revogados: z.array(revogadoSchema).default([]),
})
  .refine((p) => Date.parse(p.valid_until) > Date.parse(p.issued_at), {
    message: 'valid_until must be after issued_at',
    path: ['valid_until'],
  })
  .refine((p) => unique(p.assessores.map((a) => a.id)), { message: 'duplicate assessor id', path: ['assessores'] })
  .refine((p) => unique(p.comunicados.map((c) => c.id.toUpperCase())), {
    message: 'duplicate comunicado id',
    path: ['comunicados'],
  });

function unique(xs: string[]): boolean {
  return new Set(xs).size === xs.length;
}

export const signatureSchema = z.object({
  alg: z.literal('Ed25519'),
  kid: z.string().min(1),
  /** Hex-encoded 64-byte Ed25519 signature over canonicalize(payload). */
  signature: z.string().regex(/^[0-9a-f]{128}$/),
});

export type PixKey = z.infer<typeof pixKeySchema>;
export type AddressEntry = z.infer<typeof addressEntrySchema>;
export type SessionCode = z.infer<typeof sessionCodeSchema>;
export type Assessor = z.infer<typeof assessorSchema>;
export type Comunicado = z.infer<typeof comunicadoSchema>;
export type Revogado = z.infer<typeof revogadoSchema>;
export type RegistryPayload = z.infer<typeof registryPayloadSchema>;
export type RegistrySignature = z.infer<typeof signatureSchema>;

/** What `/api/registro` serves and what the oracle consumes. Untrusted until verified. */
export interface SignedRegistry {
  payload: unknown;
  signature: unknown;
}
