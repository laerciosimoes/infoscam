import type { Metadata } from 'next';
import Link from 'next/link';
import { DESCRICAO, LIMIARES, LIMITES, SEVERIDADE, type TipoEvento } from '@pegafraude/core';
import { LinaPose } from '../lina-pose';
import { SentinelPanel } from './panel';

export const metadata: Metadata = { title: 'InfoScam Sentinel · Monitoramento' };

const TIPOS = Object.keys(SEVERIDADE) as TipoEvento[];

export default function SentinelPage() {
  return (
    <>
      <p className="module-tag">InfoScam Sentinel · Antes de registrar</p>
      <div className="hero">
        <LinaPose pose="pensando" />
        <h1>Sentinel: o InfoScam se defende</h1>
      </div>
      <p className="muted">
        Toda API pública tem limite de requisições. Tentativas suspeitas (força bruta em códigos, rajadas, sondagem do
        limiar, registro adulterado, acessos RBAC negados e denúncias de investidores) viram eventos num log encadeado
        por hash, sem IP nem texto digitado. Padrões graves abrem um incidente com alerta para o time e o{' '}
        <Link href="/incidente">roteiro de 30 minutos</Link>. Simulações rodam em buffer isolado para não apagar
        evidências reais. Veja também o <Link href="/laboratorio">Laboratório de Segurança (Fase 3)</Link>.
      </p>

      <h2>Limites ativos</h2>
      <div className="card table-wrap" style={{ padding: 0 }}>
        <table className="sim">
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
                <td className="mono">{l.rota}</td>
                <td>{l.porIp}/min</td>
                <td>{l.global}/min</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted" style={{ fontSize: '0.9rem' }}>
        Acima do limite, a resposta é 429 com <span className="mono">Retry-After</span> e uma mensagem em português. O limite
        global protege o serviço inteiro: num ataque distribuído, ele pode responder 429 a todos naquela rota até o minuto
        virar. Se o Redis dos contadores falhar, valem contadores locais da instância e o evento{' '}
        <span className="mono">limiter_indisponivel</span> é registrado. Os vereditos nunca dependem disso: continuam
        fail-closed.
      </p>

      <SentinelPanel />

      <h2>O que vira evento</h2>
      <div className="card table-wrap" style={{ padding: 0 }}>
        <table className="sim">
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
                <td className="mono">{t}</td>
                <td>
                  <span className={`chip sev ${SEVERIDADE[t]}`}>{SEVERIDADE[t]}</span>
                </td>
                <td>{QUANDO[t] ?? DESCRICAO[t]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted" style={{ fontSize: '0.9rem' }}>
        Incidente: todo evento de gravidade alta, ou {LIMIARES.acumulo.min} eventos médios da mesma origem em 5 minutos,
        ou denúncia enviada pelo investidor (RF6). O mesmo padrão dentro de 15 minutos soma no incidente aberto e não
        dispara um novo alerta. Cada evento guarda{' '}
        <span className="mono">hash = SHA-256(prevHash + evento canônico)</span>: apagar ou editar uma linha do log
        quebra a cadeia. A origem é um HMAC do IP; CPF, CNPJ e e-mail são mascarados.
      </p>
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
  denuncia_investidor: 'investidor reportou suspeita ou fraude em /verificar, /investigacao ou /carteira (RF6)',
};
