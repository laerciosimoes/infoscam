/**
 * Signs registry/registro.json with the Ed25519 key in PEGAFRAUDE_SIGNING_KEY (hex)
 * and writes registry/registro.sig.json = { alg, kid, signature }.
 * Refuses (exit 1, nothing written) when the key is missing/invalid, the payload is
 * malformed, or the key does not match the public key pinned in packages/core.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as ed from '@noble/ed25519';
import { sha512 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js';
import { canonicalBytes } from '../packages/core/src/canonical';
import { PINNED_KID, PINNED_PUBLIC_KEY_HEX } from '../packages/core/src/registry/public-key';
import { registryPayloadSchema } from '../packages/core/src/registry/types';

ed.hashes.sha512 = sha512;

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const payloadPath = resolve(root, 'registry/registro.json');
const sigPath = resolve(root, 'registry/registro.sig.json');

function fail(msg: string): never {
  console.error(`sign-registry: ${msg}`);
  process.exit(1);
}

const keyHex = (process.env.INFOSCAM_SIGNING_KEY ?? process.env.PEGAFRAUDE_SIGNING_KEY ?? '').trim().toLowerCase();
if (!keyHex) fail('INFOSCAM_SIGNING_KEY is not set (hex Ed25519 private key). See .env.example.');
if (!/^[0-9a-f]{64}$/.test(keyHex)) fail('INFOSCAM_SIGNING_KEY must be 32 bytes in hex (64 chars).');

const payload: unknown = JSON.parse(readFileSync(payloadPath, 'utf8'));
const parsed = registryPayloadSchema.safeParse(payload);
if (!parsed.success) fail(`registry payload is invalid:\n${parsed.error.message}`);

const secretKey = hexToBytes(keyHex);
const publicKeyHex = bytesToHex(ed.getPublicKey(secretKey));
if (publicKeyHex !== PINNED_PUBLIC_KEY_HEX) {
  fail(
    `key does not match the pinned public key (${PINNED_KID}).\n` +
      `  derived: ${publicKeyHex}\n  pinned:  ${PINNED_PUBLIC_KEY_HEX}\n` +
      'Update packages/core/src/registry/public-key.ts on purpose if you are rotating keys.',
  );
}

const signature = bytesToHex(ed.sign(canonicalBytes(payload), secretKey));
writeFileSync(sigPath, `${JSON.stringify({ alg: 'Ed25519', kid: PINNED_KID, signature }, null, 2)}\n`);
console.log(`sign-registry: wrote ${sigPath} (version ${parsed.data.version}, kid ${PINNED_KID})`);
