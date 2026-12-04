import { describe, expect, it } from 'vitest';
import { MAX_INPUT_CHARS, parseVerifyRequest } from '../src/request';

describe('parseVerifyRequest (I/O matrix: bad request)', () => {
  it('accepts a valid body and trims it', () => {
    expect(parseVerifyRequest('{"entrada":"  IS-482913 "}')).toEqual({ ok: true, entrada: 'IS-482913' });
  });

  it('rejects empty input', () => {
    for (const raw of ['{"entrada":""}', '{"entrada":"   "}']) {
      expect(parseVerifyRequest(raw)).toMatchObject({ ok: false, erro: expect.stringContaining('cole um link') });
    }
  });

  it('rejects input over the limit', () => {
    const raw = JSON.stringify({ entrada: 'a'.repeat(MAX_INPUT_CHARS + 1) });
    expect(parseVerifyRequest(raw)).toMatchObject({ ok: false, erro: expect.stringContaining('no máximo') });
  });

  it('rejects oversized raw bodies before parsing', () => {
    expect(parseVerifyRequest('x'.repeat(70_000))).toMatchObject({ ok: false, erro: expect.stringContaining('no máximo') });
  });

  it('rejects non-JSON and wrong shapes', () => {
    expect(parseVerifyRequest('entrada=oi')).toMatchObject({ ok: false, erro: expect.stringContaining('JSON válido') });
    expect(parseVerifyRequest('{"entrada":42}')).toMatchObject({ ok: false, erro: expect.stringContaining('deve ser um texto') });
    expect(parseVerifyRequest('{}')).toMatchObject({ ok: false });
  });

  it('rejects non-object JSON with the Portuguese message', () => {
    for (const raw of ['null', '[]', '"x"', '42', 'true']) {
      expect(parseVerifyRequest(raw)).toEqual({ ok: false, erro: 'envie um JSON válido no formato {"entrada": "..."}' });
    }
  });

  it('measures the raw body cap in UTF-8 bytes', () => {
    // 22,000 three-byte chars: under 64 Ki chars but over 64 KiB.
    expect(parseVerifyRequest('€'.repeat(22_000))).toMatchObject({ ok: false, erro: expect.stringContaining('no máximo') });
  });
});
