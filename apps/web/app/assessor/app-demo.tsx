'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { SESSION_WINDOW_SECONDS } from '@infoscam/core';
import { CopyButton } from '../copy-button';

interface Assessor {
  id: string;
  nome: string;
  cargo: string;
}

interface Live {
  /** Assessor the code was issued for (stale responses are dropped). */
  id: string;
  codigo: string;
  trocaEm: number;
  validoAte: number;
  /** server clock − client clock, so the countdown follows the server. */
  skew: number;
}

const RETRY_MS = 5000;
const FAIL = 'não foi possível obter o código agora';
const CODE_EXEMPLO_FIXO = 'IS-482913';
const horaFmt = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'America/Sao_Paulo',
});

export function AppDemo({ assessores }: { assessores: Assessor[] }) {
  const [id, setId] = useState(assessores[0]?.id ?? '');
  const [live, setLive] = useState<Live | null>(null);
  const [erro, setErro] = useState<{ msg: string; configMissing: boolean } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  /** Latest requested assessor id: responses for any other id are stale and ignored. */
  const latest = useRef(id);
  const inflight = useRef<AbortController | null>(null);
  const retry = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const load = useCallback(async (assessorId: string) => {
    latest.current = assessorId;
    clearTimeout(retry.current);
    inflight.current?.abort();
    const ac = new AbortController();
    inflight.current = ac;
    setErro(null);

    const fail = (msg: string, configMissing: boolean) => {
      if (latest.current !== assessorId) return;
      setLive(null);
      setErro({ msg, configMissing });
      // Do not spin in a 5-second polling loop when the server lacks INFOSCAM_SESSION_SECRET.
      if (!configMissing) {
        retry.current = setTimeout(() => void load(assessorId), RETRY_MS);
      }
    };

    try {
      const res = await fetch(`/api/sessao?assessor=${encodeURIComponent(assessorId)}`, {
        cache: 'no-store',
        signal: ac.signal,
      });
      const data = await res.json().catch(() => null);
      if (latest.current !== assessorId) return;
      if (!res.ok || typeof data?.codigo !== 'string' || !/^(?:IS|PF)-\d{6}$/.test(data.codigo)) {
        const msg = typeof data?.erro === 'string' ? data.erro : FAIL;
        const configMissing = res.status === 503 && msg.toLowerCase().includes('segredo');
        fail(msg, configMissing);
        return;
      }
      const trocaEm = Date.parse(data.trocaEm);
      const validoAte = Date.parse(data.validoAte);
      const agora = Date.parse(data.agora);
      if (Number.isNaN(trocaEm) || Number.isNaN(validoAte)) {
        fail('o app recebeu um horário inválido', false);
        return;
      }
      setLive({
        id: assessorId,
        codigo: data.codigo,
        trocaEm,
        validoAte,
        skew: Number.isNaN(agora) ? 0 : agora - Date.now(),
      });
    } catch {
      if (ac.signal.aborted) return;
      fail(FAIL, false);
    } finally {
      if (inflight.current === ac) inflight.current = null;
    }
  }, []);

  useEffect(() => {
    setLive(null);
    void load(id);
  }, [id, load]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(t);
      clearTimeout(retry.current);
      inflight.current?.abort();
    };
  }, []);

  // Rotate when the window ends.
  useEffect(() => {
    if (live && !inflight.current && now + live.skew >= live.trocaEm) void load(live.id);
  }, [now, live, load]);

  const assessor = assessores.find((a) => a.id === id);
  const shown = live && live.id === id ? live : null;
  const restante = shown ? Math.max(0, Math.ceil((shown.trocaEm - (now + shown.skew)) / 1000)) : 0;
  const mmss = `${Math.floor(restante / 60)}:${String(restante % 60).padStart(2, '0')}`;

  return (
    <div className="card phone">
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
        <span className="chip pending">Exemplo fictício da Aurora</span>
        {assessor && <span className="muted" style={{ fontSize: '0.82rem' }}>{assessor.cargo}</span>}
      </div>

      <label className="muted" style={{ display: 'grid', gap: 4 }}>
        Assessor (perfil fictício)
        <select value={id} onChange={(e) => setId(e.target.value)}>
          {assessores.map((a) => (
            <option key={a.id} value={a.id}>
              {a.nome} · {a.cargo}
            </option>
          ))}
        </select>
      </label>

      {assessor && (
        <p style={{ margin: '12px 0 0' }}>
          <strong>{assessor.nome}</strong> <span className="muted">· {assessor.cargo}, Aurora Investimentos</span>
        </p>
      )}

      <div aria-live="polite">
        {erro && (
          <div className="subpanel" style={{ marginTop: 12, borderLeft: '3px solid var(--warning)' }}>
            <p className="error" style={{ margin: 0 }}>
              {erro.msg.charAt(0).toUpperCase() + erro.msg.slice(1)}.
              {!erro.configMissing && ' Tentando de novo em 5 s.'}
            </p>
            {erro.configMissing && (
              <p className="muted" style={{ margin: '6px 0 0', fontSize: '0.86rem' }}>
                Em modo de segurança (fail-closed), o gerador rotativo ao vivo fica bloqueado quando a variável{' '}
                <span className="mono">INFOSCAM_SESSION_SECRET</span> não está configurada no servidor.
              </p>
            )}
            <div className="row" style={{ marginTop: 10 }}>
              <button type="button" onClick={() => void load(id)}>
                Tentar de novo
              </button>
            </div>

            {erro.configMissing && (
              <div className="subpanel" style={{ marginTop: 12, borderColor: 'var(--border-strong)' }}>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <span className="chip pending">Código de exemplo fixo · Aurora (fictício)</span>
                </div>
                <p className="session-code mono" style={{ marginBottom: 4 }}>
                  {CODE_EXEMPLO_FIXO}
                </p>
                <p className="muted" style={{ margin: '0 0 10px', fontSize: '0.85rem' }}>
                  Você pode usar este código fictício de demonstração para testar o verificador e o roteiro de contenção.
                </p>
                <div className="row">
                  <CopyButton
                    text={`${CODE_EXEMPLO_FIXO} (código fictício da Aurora · demonstração InfoScam)`}
                    label="Copiar código de exemplo"
                  />
                  <Link href={`/verificar?q=${encodeURIComponent(CODE_EXEMPLO_FIXO)}`} className="button-link">
                    Conferir no Verificador →
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}

        {shown && (
          <>
            <p className="session-code mono" aria-label={`Código ${shown.codigo.split('').join(' ')}`}>
              {shown.codigo}
            </p>
            <p className="muted" style={{ margin: 0 }}>
              Leia este código ao cliente. Novo código em <strong>{mmss}</strong>; este ainda pode ser conferido até{' '}
              {horaFmt.format(new Date(shown.validoAte))}.
            </p>
            <div className="countdown" aria-hidden="true">
              <span style={{ width: `${Math.min(100, (restante / SESSION_WINDOW_SECONDS) * 100)}%` }} />
            </div>
            <div className="row" style={{ marginTop: 12 }}>
              <CopyButton
                text={`${shown.codigo} (código fictício de ${assessor?.nome ?? 'assessor'} · Aurora Investimentos)`}
                label="Copiar código"
              />
              <Link href={`/verificar?q=${encodeURIComponent(shown.codigo)}`} className="button-link">
                Conferir em /verificar →
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
