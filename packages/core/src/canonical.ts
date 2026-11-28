/**
 * Deterministic JSON serialization used as the signature input.
 *
 * Rules: object keys sorted by UTF-16 code unit order (same as Array#sort default),
 * no whitespace, arrays keep their order, strings escaped exactly like JSON.stringify.
 * Values that JSON cannot represent unambiguously (non-finite numbers, undefined,
 * functions, symbols, bigint) throw instead of being silently dropped.
 */
export function canonicalize(value: unknown): string {
  if (value === null) return 'null';
  switch (typeof value) {
    case 'boolean':
      return value ? 'true' : 'false';
    case 'number':
      if (!Number.isFinite(value)) throw new TypeError('canonicalize: non-finite number');
      return JSON.stringify(value);
    case 'string':
      return JSON.stringify(value);
    case 'object': {
      if (Array.isArray(value)) {
        return `[${value.map((v) => canonicalize(v)).join(',')}]`;
      }
      const proto = Object.getPrototypeOf(value);
      if (proto !== Object.prototype && proto !== null) {
        throw new TypeError('canonicalize: only plain objects are supported');
      }
      const obj = value as Record<string, unknown>;
      const keys = Object.keys(obj).sort();
      return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalize(obj[k])}`).join(',')}}`;
    }
    default:
      throw new TypeError(`canonicalize: unsupported type ${typeof value}`);
  }
}

/** UTF-8 bytes of the canonical form: the exact bytes that get signed. */
export function canonicalBytes(value: unknown): Uint8Array {
  return new TextEncoder().encode(canonicalize(value));
}
