import { describe, expect, it } from 'vitest';
import { formatCnpj, isValidCnpj } from '../src/detect/cnpj';

describe('CNPJ', () => {
  it('validates check digits with or without punctuation', () => {
    expect(isValidCnpj('12345678000195')).toBe(true);
    expect(isValidCnpj('12.345.678/0001-95')).toBe(true);
    expect(isValidCnpj('12.345.678/0001-00')).toBe(false);
    expect(isValidCnpj('11111111111111')).toBe(false);
    expect(isValidCnpj('1234567800019')).toBe(false);
  });

  it('validates alphanumeric CNPJs (char code − 48), case-insensitive', () => {
    expect(isValidCnpj('12ABC34501DE35')).toBe(true);
    expect(isValidCnpj('12.abc.345/01de-35')).toBe(true);
    expect(isValidCnpj('12.ABC.345/01DE-00')).toBe(false);
    expect(isValidCnpj('12ABC34501DEAB')).toBe(false);
  });

  it('formats 14 chars', () => {
    expect(formatCnpj('12345678000195')).toBe('12.345.678/0001-95');
    expect(formatCnpj('12ABC34501DE35')).toBe('12.ABC.345/01DE-35');
  });
});
