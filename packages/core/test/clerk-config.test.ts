import { describe, expect, it } from 'vitest';
import { frontendApiHost } from '../../../apps/web/lib/clerk-config';

const b64 = (s: string) => Buffer.from(s, 'utf8').toString('base64');

describe('frontendApiHost (CSP host from the Clerk publishable key)', () => {
  it('decodes a valid pk_test_ and pk_live_ key', () => {
    expect(frontendApiHost(`pk_test_${b64('foo-bar-12.clerk.accounts.dev$')}`)).toBe('foo-bar-12.clerk.accounts.dev');
    expect(frontendApiHost(`pk_live_${b64('clerk.example.com$')}`)).toBe('clerk.example.com');
  });

  it('returns empty for a key without the trailing $', () => {
    expect(frontendApiHost(`pk_test_${b64('foo-bar-12.clerk.accounts.dev')}`)).toBe('');
  });

  it('returns empty for malformed keys', () => {
    for (const k of [
      'pk_test_',
      'sk_test_' + b64('foo.clerk.accounts.dev$'),
      'pk_prod_' + b64('foo.clerk.accounts.dev$'),
      'pk_test_!!!',
      `pk_test_${b64('evil.example; script-src *$')}`,
      `pk_test_${b64('foo bar$')}`,
    ])
      expect(frontendApiHost(k), k).toBe('');
  });

  it('returns empty for an empty key', () => {
    expect(frontendApiHost('')).toBe('');
  });
});
