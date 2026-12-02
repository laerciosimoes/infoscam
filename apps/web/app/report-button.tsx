'use client';

import Link from 'next/link';
import { useState } from 'react';

interface Props {
  origem: 'verificar' | 'investigacao' | 'carteira';
  item: string;
  risco: 'baixo' | 'atencao' | 'perigo';
  resumo: string;
}

interface ReportResponse {
  protocolo: string;
  roteiro: string;
  painel: string;
  mensagem: string;
}

/**
 * RF6: Investor / analyst button to report a suspicious finding, open an incident case in
 * InfoScam Sentinel and receive a traceable protocol number without leaking PII.
 */
export function ReportButton({ origem, item, risco, resumo }: Props) {
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState<ReportResponse | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  async function submit() {
    setLoading(true);
    setErro(null);
    try {
      const res = await fetch('/api/denunciar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ origem, item: item.slice(0, 280), risco, resumo: resumo.slice(0, 580) }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || typeof data?.protocolo !== 'string') {
        setErro(typeof data?.erro === 'string' ? data.erro : 'não foi possível registrar a denúncia agora');
        return;
      }
      setDone(data as ReportResponse);
    } catch {
      setErro('não foi possível registrar a denúncia agora');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="card" style={{ marginTop: 12 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div>
          <strong>Encontrou indício de golpe? (RF6)</strong>
          <p className="muted" style={{ margin: '4px 0 0', fontSize: '0.9rem' }}>
            Abra um caso de incidente para a equipe de resposta com dados pessoais mascarados.
          </p>
        </div>
        {!done && (
          <button type="button" onClick={() => void submit()} disabled={loading}>
            {loading ? 'Registrando protocolo…' : 'Reportar suspeita à equipe'}
          </button>
        )}
      </div>
      {erro && <p className="error" style={{ marginBottom: 0 }}>{erro}</p>}
      {done && (
        <div style={{ marginTop: 10 }}>
          <span className="chip ok">PROTOCOLO {done.protocolo}</span>
          <p style={{ margin: '6px 0' }}>{done.mensagem}</p>
          <p className="row" style={{ margin: 0 }}>
            <Link href={done.painel}>Acompanhar no InfoScam Sentinel →</Link>
            <Link href={done.roteiro}>Abrir roteiro de 30 minutos →</Link>
          </p>
        </div>
      )}
    </div>
  );
}
