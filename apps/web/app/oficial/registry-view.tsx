'use client';

import { useEffect, useState } from 'react';
import {
  PINNED_KID,
  PINNED_PUBLIC_KEY_HEX,
  formatCnpj,
  verifyRegistry,
  type VerifyReason,
  type VerifyResult,
} from '@pegafraude/core';

const REASON_LABEL: Record<VerifyReason, string> = {
  ok: 'assinatura confere e o registro está dentro da validade',
  malformed: 'registro ilegível ou incompleto',
  unknown_key: 'assinado por uma chave desconhecida',
  revoked_key: 'assinado por uma chave revogada: não confie neste registro',
  rollback: 'este registro é mais antigo do que uma versão que este navegador já conferiu (possível cache desatualizado ou reenvio de versão antiga)',
  bad_signature: 'a assinatura não confere: o registro pode ter sido alterado',
  not_yet_valid: 'o registro ainda não está em vigor',
  expired: 'o registro está fora da validade',
};

const dateFmt = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });
const fmt = (iso: string) => dateFmt.format(new Date(iso));

type State = { status: 'loading' } | { status: 'error' } | { status: 'done'; result: VerifyResult };

/**
 * Highest registry version this browser has already verified. A lower version afterwards (stale
 * cache or a replayed old registry, e.g. from before a revocation) is reported as `rollback`.
 * Per-browser convenience only: the server never relies on it, and it degrades to "no memory" when
 * storage is unavailable.
 */
const VERSAO_VISTA = 'pegafraude:registro:maiorVersao';
function lerVersaoVista(): number | undefined {
  try {
    const n = Number(window.localStorage.getItem(VERSAO_VISTA));
    return Number.isInteger(n) && n > 0 ? n : undefined;
  } catch {
    return undefined;
  }
}
function gravarVersaoVista(v: number) {
  try {
    window.localStorage.setItem(VERSAO_VISTA, String(v));
  } catch {
    /* sem armazenamento: só não lembra */
  }
}

export function RegistryView() {
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    fetch('/api/registro', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((signed) => {
        if (cancelled) return;
        const result = verifyRegistry(signed, new Date(), { minVersion: lerVersaoVista() });
        if (result.ok && result.payload) gravarVersaoVista(result.payload.version);
        setState({ status: 'done', result });
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'error' });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (state.status === 'loading') {
    return <p className="card"><span className="chip pending">VERIFICANDO</span> Conferindo a assinatura no navegador…</p>;
  }
  if (state.status === 'error') {
    return (
      <p className="card">
        <span className="chip fail">FALHA</span> Não foi possível baixar o registro. Nada pode ser confirmado como oficial agora.
      </p>
    );
  }

  const { result } = state;
  // Never show payload fields unless the signature checked out against the pinned key.
  const p = result.signatureValid ? result.payload : undefined;
  return (
    <>
      <div className="card">
        <div className="row">
          <span className={`chip ${result.ok ? 'ok' : 'fail'}`}>{result.ok ? 'ASSINATURA OK' : 'FALHA'}</span>
          <strong>
            {result.ok ? 'Assinatura verificada no seu navegador' : 'Não confie neste registro'}
          </strong>
        </div>
        <p style={{ marginBottom: 8 }}>{capitalize(REASON_LABEL[result.reason])}.</p>
        <dl className="kv">
          <dt>Chave fixada</dt>
          <dd className="mono">{PINNED_KID} · {PINNED_PUBLIC_KEY_HEX}</dd>
          {p && (
            <>
              <dt>Empresa</dt>
              <dd>{p.company.name}</dd>
              <dt>Versão</dt>
              <dd>{p.version}</dd>
              <dt>Emitido em</dt>
              <dd>{fmt(p.issued_at)}</dd>
              <dt>Válido até</dt>
              <dd>{fmt(p.valid_until)}</dd>
            </>
          )}
        </dl>
      </div>

      {p && result.ok && (
        <>
          {p.company.note && <p className="muted">{p.company.note}</p>}
          <h2>Canais oficiais</h2>
          <div className="card">
            <strong>Sites</strong>
            <ul className="plain">{p.domains.map((d, i) => <li key={`${i}-${d}`} className="mono">{d}</li>)}</ul>
            <strong>CNPJ</strong>
            <ul className="plain">{p.cnpjs.map((c, i) => <li key={`${i}-${c}`} className="mono">{formatCnpj(c)}</li>)}</ul>
            <strong>Chaves Pix</strong>
            <ul className="plain">
              {p.pix_keys.map((k, i) => <li key={`${i}-${k.key}`}><span className="mono">{k.key}</span> {k.label && <span className="muted">· {k.label}</span>}</li>)}
            </ul>
            <strong>Carteiras e contratos</strong>
            <ul className="plain">
              {[...p.wallets, ...p.contracts].map((w, i) => (
                <li key={`${i}-${w.address}`}><span className="mono">{w.address}</span> <span className="muted">· {w.label} ({w.network})</span></li>
              ))}
            </ul>
            {p.assessores.length > 0 && (
              <>
                <strong>Assessores (código de sessão no app oficial)</strong>
                <ul className="plain">
                  {p.assessores.map((a, i) => <li key={`${i}-${a.id}`}>{a.nome} <span className="muted">· {a.cargo}</span></li>)}
                </ul>
              </>
            )}
            {p.revogados.length > 0 && (
              <>
                <strong>Revogados (não são mais oficiais)</strong>
                <ul className="plain">
                  {p.revogados.map((r, i) => (
                    <li key={`${i}-${r.tipo}-${r.valor}`}>
                      <span className="mono">{r.valor}</span> <span className="muted">· {r.motivo} · desde {fmt(r.revogado_em)}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {p.comunicados.length > 0 && (
              <>
                <strong>Comunicados</strong>
                <ul className="plain">
                  {p.comunicados.map((c, i) => <li key={`${i}-${c.id}`}><span className="mono">{c.id}</span> <span className="muted">· {c.titulo}</span></li>)}
                </ul>
              </>
            )}
          </div>
        </>
      )}
    </>
  );
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
