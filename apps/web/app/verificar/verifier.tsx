'use client';

import { useState } from 'react';
import type { EntityType, OracleResult, Veredito } from '@pegafraude/core';

const MAX_CHARS = 5000;
const FAIL_CLOSED = 'Não foi possível confirmar agora. Não pague nada e procure o canal oficial.';

const EXAMPLES: { label: string; value: string }[] = [
  { label: 'Link oficial', value: 'https://www.aurora-investimentos.example/resgate' },
  { label: 'Link imitação', value: 'https://aurora-investimentos-resgate.example' },
  { label: 'CNPJ oficial', value: '12.345.678/0001-95' },
  { label: 'CNPJ inválido', value: '12.345.678/0001-00' },
  { label: 'Pix oficial', value: 'pix@aurora-investimentos.example' },
  { label: 'Carteira oficial', value: '0xE4B5A0590002BC1C9D0E5F4FD98749FFD51D5451' },
  { label: 'Código do assessor', value: 'PF-482913' },
  { label: 'Código expirado', value: 'PF-105377' },
  {
    label: 'Mensagem de golpe',
    value:
      'Olá! Aqui é o suporte da Aurora Investimentos. Seu resgate foi bloqueado. Para liberar, acesse ' +
      'https://aurora-investimentos-resgate.example/liberar e pague a taxa de R$ 297,00 para o CNPJ ' +
      '12.345.678/0001-95 pelo Pix suporte@aurora-resgate.example. Prazo: hoje!',
  },
  { label: 'Sem nada', value: 'olá, tudo bem?' },
];

const VERDICT_LABEL: Record<Veredito, string> = {
  OFICIAL: 'OFICIAL',
  NAO_RECONHECIDO: 'NÃO RECONHECIDO',
  NAO_FOI_POSSIVEL_CONFIRMAR: 'NÃO FOI POSSÍVEL CONFIRMAR',
};

const TYPE_LABEL: Record<EntityType, string> = {
  link: 'Link',
  cnpj: 'CNPJ',
  pix: 'Chave Pix',
  carteira: 'Carteira',
  codigo: 'Código de sessão',
};

export function Verifier() {
  const [entrada, setEntrada] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<OracleResult | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  async function verify(text: string) {
    setLoading(true);
    setErro(null);
    setResult(null);
    try {
      const res = await fetch('/api/verificar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entrada: text }),
      });
      const data = await res.json().catch(() => null);
      const valid =
        res.ok && Array.isArray(data?.itens) && typeof data?.registro === 'object' && data.registro !== null;
      if (!valid) {
        setErro(typeof data?.erro === 'string' ? capitalize(data.erro) : FAIL_CLOSED);
        return;
      }
      setResult(data as OracleResult);
    } catch {
      setErro(FAIL_CLOSED);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void verify(entrada);
        }}
      >
        <label htmlFor="entrada" className="muted" style={{ display: 'block', marginBottom: 4 }}>
          O que você recebeu
        </label>
        <textarea
          id="entrada"
          value={entrada}
          maxLength={MAX_CHARS}
          onChange={(e) => setEntrada(e.target.value)}
          placeholder="Ex.: https://www.aurora-investimentos.example/resgate"
        />
        <div className="row" style={{ justifyContent: 'space-between', marginTop: 8 }}>
          <span className="muted" style={{ fontSize: '0.85rem' }}>{entrada.length}/{MAX_CHARS}</span>
          <button className="primary" type="submit" disabled={loading || !entrada.trim()}>
            {loading ? 'Verificando…' : 'Verificar'}
          </button>
        </div>
      </form>

      <h2>Teste um exemplo</h2>
      <div className="row examples">
        {EXAMPLES.map((ex) => (
          <button
            key={ex.label}
            type="button"
            disabled={loading}
            onClick={() => {
              setEntrada(ex.value);
              void verify(ex.value);
            }}
          >
            {ex.label}
          </button>
        ))}
      </div>

      <section aria-live="polite">
        {erro && <p className="error">{erro}</p>}
        {result && (
          <>
            <h2>Resultado</h2>
            {result.mensagem && <p className="muted">{capitalize(result.mensagem)}.</p>}
            {result.itens.map((item, i) => (
              <div className="card item" key={`${item.tipo}-${item.valor}-${i}`}>
                <div className="row">
                  <span className={`chip ${item.veredito}`}>{VERDICT_LABEL[item.veredito]}</span>
                  <span className="muted">{TYPE_LABEL[item.tipo] ?? String(item.tipo)}</span>
                </div>
                <span className="valor">{item.valor}</span>
                <span className="muted">{item.motivos.join(' · ')}</span>
              </div>
            ))}
            <p className="muted" style={{ fontSize: '0.85rem' }}>
              Registro oficial v{result.registro.versao ?? '?'} ·{' '}
              {result.registro.assinatura_valida ? 'assinatura válida' : 'assinatura NÃO confere'}
              {result.registro.assinatura_valida && !result.registro.dentro_da_validade ? ' · fora da validade' : ''}
            </p>
          </>
        )}
      </section>
    </>
  );
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
