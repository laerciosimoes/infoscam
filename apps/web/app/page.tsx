import Link from 'next/link';
import { Activity, ShieldAlert, ShieldCheck, Zap } from 'lucide-react';
import metricas from './metricas/metricas.json';
import { ABAS_PRINCIPAIS, ENTREGA, MODULOS } from './modulos';

const CENARIOS_1_CLIQUE = [
  {
    href: '/verificar?q=https%3A%2F%2Fwww.aurora-investimentos.example%2Fresgate',
    label: 'Link oficial no manifesto (.example)',
    tag: 'Oficial',
    tone: 'ok' as const,
    icon: ShieldCheck,
  },
  {
    href: '/verificar?q=https%3A%2F%2Faurora-investimentos-resgate.example',
    label: 'Domínio parecido sem registro oficial',
    tag: 'Phishing',
    tone: 'fail' as const,
    icon: ShieldAlert,
  },
  {
    href: '/carteira?cenario=aprovacao-ilimitada',
    label: 'Transação Web3 com approve ilimitado',
    tag: 'Web3',
    tone: 'fail' as const,
    icon: Zap,
  },
  {
    href: '/laboratorio#circuit-breaker',
    label: 'Rajada DDoS e acionamento do disjuntor',
    tag: 'Web2 ↔ Web3',
    tone: 'pending' as const,
    icon: Activity,
  },
];

const PILARES = [
  {
    id: 'trust',
    anchorExtras: ['shield'],
    titulo: 'Identidade e verificação de canais',
    subtitulo: 'InfoScam Trust & Shield',
    descricao:
      'Manifesto JSON assinado em Ed25519 com validade (TTL), anti-rollback e revogação instantânea de domínios, carteiras, chaves Pix e códigos IS-*.',
    links: [...MODULOS.trust.links, ...MODULOS.shield.links.slice(0, 2)],
  },
  {
    id: 'safesign',
    anchorExtras: ['guardian'],
    titulo: 'Inspeção pré-assinatura Web3',
    subtitulo: 'InfoScam SafeSign & Guardian',
    descricao:
      'Decodifica chamadas ABI e dados EIP-712, simula alterações Antes vs. Depois em saldos e permissões e exibe a tradução da Lina sem LLM em runtime.',
    links: MODULOS.safesign.links,
  },
  {
    id: 'sentinel',
    anchorExtras: [],
    titulo: 'Defesa ativa e resposta a incidentes',
    subtitulo: 'InfoScam Sentinel & Security Lab',
    descricao:
      'Laboratório interativo com 6 falhas CVSS em modo vulnerável vs. blindado, logs sanitizados OWASP em cadeia SHA-256 e Circuit Breaker ligado ao roteiro de 30 min.',
    links: MODULOS.sentinel.links,
  },
];

export default function Home() {
  return (
    <div className="wide">
      <section className="hero-split" aria-labelledby="home-title">
        <div className="hero-enter">
          <p className="section-kicker">Segurança para canais oficiais e carteiras Web3</p>
          <h1 id="home-title" className="hero-h1">
            Verifique links, assinaturas Web3 e incidentes antes do prejuízo.
          </h1>
          <p className="hero-lead">
            O InfoScam combina conferência de manifesto assinado em <span className="mono">Ed25519</span>, simulação
            pré-assinatura de contratos (<span className="mono">approve</span>, <span className="mono">Permit2</span>,{' '}
            <span className="mono">mintQuota</span>) e contenção automática de API com roteiro operacional de 30 minutos.
          </p>
          <div className="hero-cta-row">
            <Link href="/verificar" className="button-link primary">
              Verificar canal ou mensagem
            </Link>
            <Link href="/carteira" className="button-link">
              Simular transação Web3
            </Link>
          </div>
          <div className="facts-strip" aria-label="Indicadores medidos">
            <div className="fact-item">
              <span className="fact-value">{metricas.deteccaoPct}%</span>
              <span className="fact-label">detecção na suíte de avaliação</span>
            </div>
            <div className="fact-item">
              <span className="fact-value">{metricas.falsosPositivosPct}%</span>
              <span className="fact-label">falsos positivos</span>
            </div>
            <div className="fact-item">
              <span className="fact-value">6 / 6</span>
              <span className="fact-label">falhas CVSS reproduzidas e mitigadas</span>
            </div>
            <div className="fact-item">
              <span className="fact-value">0 ms</span>
              <span className="fact-label">chamada a LLM em runtime</span>
            </div>
          </div>
        </div>

        <aside className="app-frame" aria-label="Testes imediatos em um clique">
          <div className="app-frame-bar">
            <span className="app-frame-title">
              <span className="status-dot" aria-hidden="true" />
              Execução imediata
            </span>
            <span className="app-frame-meta">sem login · aba anônima</span>
          </div>
          <div className="scenario-list">
            {CENARIOS_1_CLIQUE.map((c) => {
              const Icon = c.icon;
              return (
                <Link key={c.href} href={c.href} className="scenario-row">
                  <span className="scenario-row-main">
                    <Icon size={17} aria-hidden="true" />
                    <span>{c.label}</span>
                  </span>
                  <span className={`chip ${c.tone}`}>{c.tag}</span>
                </Link>
              );
            })}
          </div>
          <div className="app-frame-foot">
            Demo sintética da instituição <strong>Aurora Investimentos S.A.</strong> (<span className="mono">.example</span>).
            Domínios, CNPJs e redes EVM reais funcionam em modo somente leitura.
          </div>
        </aside>
      </section>

      <section className="home-section" aria-labelledby="fluxos-title">
        <div className="section-head">
          <h2 id="fluxos-title">Quatro fluxos operacionais</h2>
          <p>Cada rota isola uma etapa crítica entre a mensagem recebida, a assinatura e a contenção.</p>
        </div>
        <div className="grid-2x2">
          {ABAS_PRINCIPAIS.map((aba) => (
            <Link key={aba.href} href={aba.href} className="workflow-card">
              <div className="workflow-card-top">
                <span className="workflow-num">{aba.num}</span>
                <span className="workflow-arrow" aria-hidden="true">Abrir →</span>
              </div>
              <h3>{aba.label}</h3>
              <p>{aba.sub}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="home-section" aria-labelledby="arch-title">
        <div className="section-head">
          <h2 id="arch-title">Arquitetura em três camadas</h2>
          <p>Alternância imediata no topo entre a visão do investidor e a visão SOC / Engenharia.</p>
        </div>
        <div className="arch-grid-3">
          {PILARES.map((p) => (
            <article className="arch-card" id={p.id} key={p.id}>
              {p.anchorExtras.map((extraId) => (
                <span id={extraId} key={extraId} aria-hidden="true" />
              ))}
              <p className="section-kicker" style={{ marginBottom: 0 }}>{p.subtitulo}</p>
              <h3>{p.titulo}</h3>
              <p className="muted">{p.descricao}</p>
              <div className="arch-links">
                {p.links.map((l) => (
                  <Link key={l.href} href={l.href}>
                    {l.label} →
                  </Link>
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="home-section" aria-labelledby="audit-title">
        <div className="section-head">
          <h2 id="audit-title">Auditoria, métricas e rastreabilidade</h2>
          <p>Evidências públicas para inspeção de código, assinaturas, acurácia e requisitos.</p>
        </div>
        <div className="spec-rows">
          {ENTREGA.map((l) => (
            <Link key={l.href} href={l.href} className="spec-row">
              <span className="spec-row-name">{l.label}</span>
              <span className="spec-row-desc">{l.descricao}</span>
              <span className="spec-row-action">Inspecionar →</span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
