import { describe, expect, it } from 'vitest';
import { canonicalize } from '../src/canonical';

describe('canonicalize', () => {
  it('sorts keys recursively and drops whitespace', () => {
    expect(canonicalize({ b: 1, a: { d: [3, { z: 1, y: 2 }], c: 'x' } })).toBe(
      '{"a":{"c":"x","d":[3,{"y":2,"z":1}]},"b":1}',
    );
  });

  it('is stable regardless of key insertion order', () => {
    const a = { x: 1, y: [1, 2], z: { q: true, p: null } };
    const b = { z: { p: null, q: true }, y: [1, 2], x: 1 };
    expect(canonicalize(a)).toBe(canonicalize(b));
  });

  it('keeps array order and escapes strings like JSON', () => {
    expect(canonicalize(['b', 'a', 'fictícia "x"\n'])).toBe('["b","a","fictícia \\"x\\"\\n"]');
  });

  it('rejects non-finite numbers and non-JSON values', () => {
    expect(() => canonicalize({ a: Number.NaN })).toThrow();
    expect(() => canonicalize([Number.POSITIVE_INFINITY])).toThrow();
    expect(() => canonicalize({ a: undefined })).toThrow();
    expect(() => canonicalize({ a: () => 1 })).toThrow();
    expect(() => canonicalize(1n)).toThrow();
    expect(() => canonicalize(new Date())).toThrow();
  });
});
