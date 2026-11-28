/**
 * Prints a fresh Ed25519 key pair (hex). Put the private key in `.env` as
 * PEGAFRAUDE_SIGNING_KEY and pin the public key in packages/core/src/registry/public-key.ts.
 */
import * as ed from '@noble/ed25519';
import { sha512 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';

ed.hashes.sha512 = sha512;

const secretKey = ed.utils.randomSecretKey();
const publicKey = ed.getPublicKey(secretKey);
console.log(`PEGAFRAUDE_SIGNING_KEY=${bytesToHex(secretKey)}`);
console.log(`PUBLIC_KEY_HEX=${bytesToHex(publicKey)}`);
