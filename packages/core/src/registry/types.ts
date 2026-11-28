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
}).refine((p) => Date.parse(p.valid_until) > Date.parse(p.issued_at), {
  message: 'valid_until must be after issued_at',
  path: ['valid_until'],
});

export const signatureSchema = z.object({
  alg: z.literal('Ed25519'),
  kid: z.string().min(1),
  /** Hex-encoded 64-byte Ed25519 signature over canonicalize(payload). */
  signature: z.string().regex(/^[0-9a-f]{128}$/),
});

export type PixKey = z.infer<typeof pixKeySchema>;
export type AddressEntry = z.infer<typeof addressEntrySchema>;
export type SessionCode = z.infer<typeof sessionCodeSchema>;
export type RegistryPayload = z.infer<typeof registryPayloadSchema>;
export type RegistrySignature = z.infer<typeof signatureSchema>;

/** What `/api/registro` serves and what the oracle consumes. Untrusted until verified. */
export interface SignedRegistry {
  payload: unknown;
  signature: unknown;
}
