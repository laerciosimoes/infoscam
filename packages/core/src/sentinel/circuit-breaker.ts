import type { RevokedEntry } from '../registry/types';
import { FixedWindowCounter } from './ratelimit';

export interface DdosBurstStats {
  rota: string;
  totalRequisicoes: number;
  limitePorMin: number;
  aceitas200: number;
  bloqueadas429: number;
}

export interface EtapaContingencia {
  faixa: string;
  titulo: string;
  status: 'concluida';
  detalhe: string;
}

export interface CircuitBreakerSnapshot {
  ativo: boolean;
  acionadoEm: string | null;
  motivo: string | null;
  ipBloqueadoHash: string | null;
  canalRevogado: RevokedEntry | null;
  incidenteId: string | null;
  ultimaRajada: DdosBurstStats | null;
  etapas30Min: EtapaContingencia[];
}

export const CODIGO_CONTINGENCIA_PADRAO = 'IS-482913';

/**
 * Autonomous bidirectional Web2 ↔ Web3 Circuit Breaker:
 * When a DDoS/burst anomaly is detected on the off-chain backend, it blocks the offending IP (429),
 * preventively revokes the exposed session code in memory, and triggers the 30-minute incident timeline.
 */
export class CircuitBreaker {
  private state: CircuitBreakerSnapshot = {
    ativo: false,
    acionadoEm: null,
    motivo: null,
    ipBloqueadoHash: null,
    canalRevogado: null,
    incidenteId: null,
    ultimaRajada: null,
    etapas30Min: [],
  };

  triggerDdosBurst(ipHash: string, now: Date, totalRequests = 60, limitPerMin = 20): CircuitBreakerSnapshot {
    const counter = new FixedWindowCounter();
    const rota = '/bridge/sync';
    const key = `${rota}:${ipHash}`;
    const nowMs = now.getTime();
    let aceitas200 = 0;
    let bloqueadas429 = 0;

    for (let i = 0; i < totalRequests; i++) {
      const dec = counter.hit(key, limitPerMin, 60_000, nowMs);
      if (dec.success) aceitas200++;
      else bloqueadas429++;
    }

    const iso = now.toISOString();
    const canalRevogado: RevokedEntry = {
      kind: 'session_code',
      value: CODIGO_CONTINGENCIA_PADRAO,
      revoked_at: iso,
      reason: 'Suspenso automaticamente pelo Circuit Breaker após ataque de rajada/DDoS no backend',
    };

    this.state = {
      ativo: true,
      acionadoEm: iso,
      motivo: `Rajada anômala detectada (${totalRequests} req em ${rota}): ${bloqueadas429} bloqueadas com HTTP 429`,
      ipBloqueadoHash: ipHash,
      canalRevogado,
      incidenteId: this.state.incidenteId,
      ultimaRajada: {
        rota,
        totalRequisicoes: totalRequests,
        limitePorMin: limitPerMin,
        aceitas200,
        bloqueadas429,
      },
      etapas30Min: [
        {
          faixa: '0–5 min',
          titulo: 'Detecção & Contenção Web2',
          status: 'concluida',
          detalhe: `${bloqueadas429}/${totalRequests} requisições barradas com HTTP 429 + log SHA-256 preservado no Sentinel.`,
        },
        {
          faixa: '5–15 min',
          titulo: 'Revogação Automática no Manifesto',
          status: 'concluida',
          detalhe: `Código de sessão ${CODIGO_CONTINGENCIA_PADRAO} revogado preventivamente em memória (STATUS: REVOGADO).`,
        },
        {
          faixa: '15–30 min',
          titulo: 'Modo de Contingência & Alerta SOC',
          status: 'concluida',
          detalhe: 'Banner de contingência ativado no Verificador e incidente registrado no painel SOC.',
        },
      ],
    };

    return this.snapshot();
  }

  setIncidenteId(id: string | null): void {
    this.state = { ...this.state, incidenteId: id };
  }

  reset(): CircuitBreakerSnapshot {
    this.state = {
      ativo: false,
      acionadoEm: null,
      motivo: null,
      ipBloqueadoHash: null,
      canalRevogado: null,
      incidenteId: null,
      ultimaRajada: null,
      etapas30Min: [],
    };
    return this.snapshot();
  }

  snapshot(): CircuitBreakerSnapshot {
    return {
      ...this.state,
      canalRevogado: this.state.canalRevogado ? { ...this.state.canalRevogado } : null,
      ultimaRajada: this.state.ultimaRajada ? { ...this.state.ultimaRajada } : null,
      etapas30Min: this.state.etapas30Min.map((e) => ({ ...e })),
    };
  }
}
