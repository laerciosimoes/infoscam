'use client';

import { useEffect, useState } from 'react';
import {
  PINNED_KID,
  PINNED_MIN_VERSION,
  PINNED_PUBLIC_KEY_HEX,
  formatCnpj,
  verifyRegistry,
  type SignedRegistry,
  type VerifyReason,
  type VerifyResult,
} from '@infoscam/core';

const REASON_LABEL: Record<VerifyReason, string> = {
  ok: 'assinatura confere, versão dentro do esperado e registro dentro da validade',
  malformed: 'registro ilegível ou incompleto',
  unknown_key: 'assinado por uma chave desconhecida',
  revoked_key: 'assinado por uma chave revogada: não confie neste registro',
  bad_signature: 'a assinatura não confere: o registro pode ter sido alterado',
  not_yet_valid: 'o registro ainda não está em vigor',
  expired: 'o registro está fora da validade',
  rollback:
    'versão antiga do registro rejeitada: mais antiga do que a mínima fixada no código ou do que uma versão que este navegador já conferiu (cache desatualizado ou reenvio de versão antiga)',
};

const dateFmt = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });
const fmt = (iso: string) => dateFmt.format(new Date(iso));

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'done'; raw: SignedRegistry; result: VerifyResult; modoSimulacao: string | null };

/**
 * Highest registry version this browser has already verified. A lower version afterwards (stale
 * cache or a replayed old registry, e.g. from before a revocation) is reported as `rollback`.
 * Per-browser convenience only: the server never relies on it, and it degrades to "no memory" when
 * storage is unavailable.
 */
const VERSAO_VISTA = 'infoscam:registro:maiorVersao';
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
    if (v > (lerVersaoVista() ?? 0)) window.localStorage.setItem(VERSAO_VISTA, String(v));
  } catch {
    /* sem armazenamento: só não lembra */
  }
}

/** The fixed minimum (PINNED_MIN_VERSION) or the highest version this browser has seen, whichever is higher. */
const versaoMinima = () => Math.max(PINNED_MIN_VERSION, lerVersaoVista() ?? 0);

export function RegistryView() {
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    fetch('/api/registro', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((signed: SignedRegistry) => {
        if (cancelled) return;
        const result = verifyRegistry(signed, new Date(), { minVersion: versaoMinima() });
        if (result.ok && result.payload) gravarVersaoVista(result.payload.version);
        setState({ status: 'done', raw: signed, result, modoSimulacao: null });
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'error' });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function simular(modo: 'integro' | 'adulterado' | 'expirado' | 'rollback') {
    if (state.status !== 'done') return;
    const copia = structuredClone(state.raw) as { payload: Record<string, unknown>; signature: Record<string, unknown> };
    const agora = new Date();
    if (modo === 'integro') {
      setState({
        ...state,
        result: verifyRegistry(copia, agora, { minVersion: versaoMinima() }),
        modoSimulacao: null,
      });
      return;
    }
    if (modo === 'adulterado') {
      const domains = Array.isArray(copia.payload.domains) ? [...copia.payload.domains] : [];
      domains.push('aurora-falso.example');
      copia.payload.domains = domains;
      setState({
        ...state,
        result: verifyRegistry(copia, agora, { minVersion: PINNED_MIN_VERSION }),
        modoSimulacao: 'Simulação: domínio inserido sem reassinar (assinatura inválida → fail-closed)',
      });
      return;
    }
    if (modo === 'expirado') {
      setState({
        ...state,
        result: verifyRegistry(copia, new Date('2027-02-01T00:00:00Z'), { minVersion: PINNED_MIN_VERSION }),
        modoSimulacao: 'Simulação: relógio após o vencimento do registro (expirado → fail-closed)',
      });
      return;
    }
    copia.payload.version = 1;
    setState({
      ...state,
      result: verifyRegistry(copia, agora, { minVersion: PINNED_MIN_VERSION }),
      modoSimulacao: `Simulação: tentativa de rollback para versão v1 (mínimo v${PINNED_MIN_VERSION})`,
    });
  }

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

  const { result, modoSimulacao } = state;
  const p = result.signatureValid ? result.payload : undefined;
  return (
    <>
      <div className="card">
        <div className="row">
          <span className={`chip ${result.ok ? 'ok' : 'fail'}`}>{result.ok ? 'ASSINATURA OK' : 'FALHA (FAIL-CLOSED)'}</span>
          <strong>
            {result.ok ? 'Assinatura verificada no seu navegador' : 'Não confie neste registro: nada é confirmado como OFICIAL'}
          </strong>
        </div>
        <p style={{ marginBottom: 8 }}>{capitalize(REASON_LABEL[result.reason])}.</p>
        {modoSimulacao && (
          <p className="banner-demo" style={{ marginBottom: 10 }}>
            {modoSimulacao}
          </p>
        )}
        <dl className="kv">
          {p && (
            <>
              <dt>Empresa (demo fictícia)</dt>
              <dd>{p.company.name}</dd>
              <dt>Validade</dt>
              <dd>{fmt(p.valid_until)}</dd>
              <dt>Emitido em</dt>
              <dd>{fmt(p.issued_at)}</dd>
              <dt>Versão</dt>
              <dd className="mono">v{p.version}</dd>
            </>
          )}
          <dt>Versão mínima aceita</dt>
          <dd className="mono">v{PINNED_MIN_VERSION} (anti-rollback)</dd>
        </dl>
        <details style={{ marginTop: 12 }}>
          <summary className="muted" style={{ cursor: 'pointer', fontSize: '0.86rem' }}>
            Inspecionar chave pública fixada ({PINNED_KID})
          </summary>
          <p className="mono muted" style={{ margin: '8px 0 0', fontSize: '0.82rem' }}>
            {PINNED_KID} · {PINNED_PUBLIC_KEY_HEX}
          </p>
        </details>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Testar falhas criptográficas e anti-rollback no navegador</h2>
        <p className="muted" style={{ marginTop: 0 }}>
          Validação do comportamento fail-closed: se a assinatura falhar, o registro expirar
          ou ocorrer tentativa de rollback de versão, o InfoScam recusa confirmar qualquer item como oficial.
        </p>
        <div className="row examples">
          <button type="button" onClick={() => simular('integro')}>Registro oficial íntegro</button>
          <button type="button" onClick={() => simular('adulterado')}>Simular assinatura adulterada</button>
          <button type="button" onClick={() => simular('expirado')}>Simular registro vencido</button>
          <button type="button" onClick={() => simular('rollback')}>Simular rollback (v1)</button>
        </div>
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
            {p.comunicados.length > 0 && (
              <>
                <strong>Comunicados</strong>
                <ul className="plain">
                  {p.comunicados.map((c, i) => <li key={`${i}-${c.id}`}><span className="mono">{c.id}</span> <span className="muted">· {c.titulo}</span></li>)}
                </ul>
              </>
            )}
          </div>

          <h2>Canais e chaves revogados</h2>
          <div className="card">
            {p.revoked.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>Nenhum item revogado nesta versão.</p>
            ) : (
              <ul className="plain">
                {p.revoked.map((r, i) => (
                  <li key={`${i}-${r.value}`}>
                    <span className="chip fail">REVOGADO</span>{' '}
                    <span className="mono">{r.kind}: {r.value}</span>{' '}
                    <span className="muted">({r.revoked_at.slice(0, 10)}) — {r.reason}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </>
  );
}

function capitalize(s: string) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}
