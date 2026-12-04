import type { Metadata } from 'next';
import Link from 'next/link';
import { DESCRICAO, LIMIARES, LIMITES, SEVERIDADE, type TipoEvento } from '@infoscam/core';
import { LinaPose } from '../lina-pose';
import { SentinelPanel } from './panel';

export const metadata: Metadata = { title: 'InfoScam Sentinel · Monitoramento' };

const TIPOS = Object.keys(SEVERIDADE) as TipoEvento[];

export default function SentinelPage() {
  return (
    <>
      <p className="module-tag">InfoScam Sentinel · Monitoramento operacional</p>
      <div className="hero">
        <LinaPose pose="pensando" />
        <h1>Eventos e resposta do Sentinel</h1>
      </div>
      <p className="muted">
        Acompanhe primeiro os incidentes abertos, os eventos recentes com horário e o efeito observado na contenção.
        Tentativas simuladas rodam em buffer isolado para não apagar registros reais e se conectam ao{' '}
        <Link href="/incidente">roteiro de resposta em 30 minutos</Link>.
      </p>

      <SentinelPanel />

      <details className="card disclosure" style={{ marginTop: 24 }}>
        <summary>Limites de infraestrutura e regras de detecção (visão técnica)</summary>
        <div className="disclosure-body">
          <h2 style={{ marginTop: 0 }}>Limites ativos por rota</h2>
          <div className="subpanel table-wrap" style={{ padding: 0 }}>
            <table className="sim table-stack-mobile">
              <thead>
                <tr>
                  <th>Rota</th>
                  <th>Por IP</th>
                  <th>Global da rota</th>
                </tr>
              </thead>
              <tbody>
                {Object.values(LIMITES).map((l) => (
                  <tr key={l.rota}>
                    <td className="mono stack-full" data-label="Rota">{l.rota}</td>
                    <td className="nowrap-cell" data-label="Por IP">{l.porIp}/min</td>
                    <td className="nowrap-cell" data-label="Global">{l.global}/min</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted" style={{ fontSize: '0.88rem' }}>
            Acima do limite, a resposta é HTTP 429 com <span className="mono">Retry-After</span> e aviso em português.
            Se o Redis falhar, valem contadores locais da instância e os vereditos permanecem em modo fail-closed.
          </p>

          <h2>O que vira evento</h2>
          <div className="subpanel table-wrap" style={{ padding: 0 }}>
            <table className="sim table-stack-mobile">
              <thead>
                <tr>
                  <th>Evento</th>
                  <th>Gravidade</th>
                  <th>Quando</th>
                </tr>
              </thead>
              <tbody>
                {TIPOS.map((t) => (
                  <tr key={t}>
                    <td className="mono stack-full" data-label="Evento">{t}</td>
                    <td className="nowrap-cell" data-label="Gravidade">
                      <span className={`chip sev ${SEVERIDADE[t]}`}>{SEVERIDADE[t]}</span>
                    </td>
                    <td className="stack-full" data-label="Quando">{QUANDO[t] ?? DESCRICAO[t]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted" style={{ fontSize: '0.88rem', marginBottom: 0 }}>
            Cada evento guarda <span className="mono">hash = SHA-256(prevHash + evento canônico)</span>; a origem é um
            HMAC do IP, e CPF, CNPJ e e-mail são mascarados antes do registro.
          </p>
        </div>
      </details>
    </>
  );
}

const QUANDO: Partial<Record<TipoEvento, string>> = {
  limite_excedido: 'uma requisição passou do limite por IP ou do limite global da rota',
  rajada_nao_reconhecido: `≥ ${LIMIARES.rajada.min} respostas NÃO RECONHECIDO do mesmo IP em 1 min`,
  forca_bruta_codigo: `≥ ${LIMIARES.forcaBruta.min} códigos de sessão inválidos do mesmo IP em 5 min`,
  registro_nao_confiavel: 'a assinatura, versão mínima (anti-rollback) ou validade do registro oficial falhou',
  sondagem_limiar: `≥ ${LIMIARES.sondagem.min} entradas quase idênticas (até ${LIMIARES.sondagem.distanciaMax} caracteres de diferença) do mesmo IP em 2 min`,
  limiter_indisponivel: 'o Redis dos limites falhou e os contadores locais decidiram (3 em 5 min abrem incidente médio)',
  acesso_nao_autorizado: 'tentativa de acesso a rota protegida com perfil demo sem permissão (RBAC)',
  denuncia_investidor: 'investidor reportou suspeita ou fraude em /verificar, /investigacao ou /carteira',
};
