import { describe, expect, it } from 'vitest';
import { normalizeLinkHost } from '../src/detect/normalize';

describe('normalizeLinkHost', () => {
  it('keeps private suffixes apart (a.vercel.app ≠ evil.vercel.app)', () => {
    const official = normalizeLinkHost('aurora.vercel.app');
    expect(official).toBe('aurora.vercel.app');
    expect(normalizeLinkHost('https://evil.vercel.app/x')).toBe('evil.vercel.app');
    expect(normalizeLinkHost('https://evil.vercel.app/x')).not.toBe(official);
    expect(normalizeLinkHost('https://www.aurora.vercel.app')).toBe(official);
  });
});
