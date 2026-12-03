import Link from 'next/link';
import { Activity, Radar, ShieldAlert, ShieldCheck, Zap } from 'lucide-react';
import metricas from './metricas/metricas.json';
import { ABAS_PRINCIPAIS, ENTREGA, MODULOS, MOMENTOS, PROPOSITO, type ModuloId } from './modulos';

const ORDEM: ModuloId[] = ['trust', 'shield', 'guardian', 'safesign', 'sentinel'];

const CENARIOS_1_CLIQUE = [
  {
    href: '/verificar?q=https%3A%2F%2Fwww.aurora-investimentos.example%2Fresgate',
    label: '1. Testar Link Oficial (.example)',
    tag: 'OFICIAL · Ed25519',
    icon: ShieldCheck,
  },
  {
    href: '/verificar?q=https%3A%2F%2Faurora-investimentos-resgate.example',
    label: '2. Testar Link Phishing Parecido',
    tag: 'PERIGO · Imitação',
    icon: ShieldAlert,
  },
  {
    href: '/carteira?cenario=aprovacao-ilimitada',
    label: '3. Testar Transação Perigosa (Approve Ilimitado)',
    tag: 'PERIGO · Lina Web3',
    icon: Zap,
  },
  {
    href: '/laboratorio#circuit-breaker',
    label: '4. Simular Ataque DDoS & Circuit Breaker',
    tag: 'WEB2 ↔ WEB3',
    icon: Activity,
  },
];

export default function Home() {
  return (
    <div className="wide">
      <div className="landing">
        <section>
          <p className="eyebrow">Sistema Imunológico Bidirecional · Web2 ↔ Web3</p>
          <h1 className="landing-h1">Não caia no golpe nem deixe invadir.</h1>
          <p className="muted landing-sub">
            Em vez de ferramentas isoladas, o <strong>InfoScam</strong> conecta <strong>autenticidade criptográfica de canais</strong>{' '}
            (manifesto Ed25519 com TTL e revogação), <strong>Firewall Cognitivo pré-assinatura Web3</strong> com a assistente{' '}
            <strong>Lina</strong> e <strong>defesa ativa de infraestrutura</strong> (laboratório CVSS Antes/Depois + Disjuntor
            autônomo).
          </p>
          <p className="muted landing-sub">
            Zero instalação, zero cadastro e zero tela de login: teste cada fluxo em aba anônima com 1 clique e alterne no
            topo entre <strong>Modo Investidor</strong> e <strong>Modo SOC / Eng.</strong>
          </p>
          <div className="row" style={{ marginTop: 14 }}>
            <span className="chip ok">{metricas.deteccaoPct}% detecção nos casos-alvo</span>
            <span className="chip pending">{metricas.falsosPositivosPct}% falsos positivos</span>
            <span className="chip ok">6/6 falhas CVSS corrigidas</span>
          </div>
        </section>

        <section className="landing-card" aria-label="Testes rápidos em 1 clique">
          <div className="landing-card-top">
            <span className="brand-tile" aria-hidden="true">
              <ShieldCheck size={24} />
              <Radar size={16} className="radar" />
            </span>
            <span className="brand-text">
              <span className="brand-name">INFOSCAM</span>
              <span className="brand-purpose">{PROPOSITO}</span>
            </span>
          </div>
          <p className="muted" style={{ margin: '0 0 12px', fontSize: '0.88rem' }}>
            <strong>Acesso Rápido (1 Clique):</strong> escolha um cenário pronto para validar imediatamente:
          </p>
          <div className="landing-alt">
            {CENARIOS_1_CLIQUE.map((c, idx) => {
              const Icon = c.icon;
              return (
                <Link
                  key={c.href}
                  href={c.href}
                  className={idx === 0 ? 'button-link primary' : 'button-link'}
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, textAlign: 'left' }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <Icon size={16} aria-hidden="true" />
                    {c.label}
                  </span>
                  <span className="mono" style={{ fontSize: '0.72rem', opacity: 0.9 }}>{c.tag}</span>
                </Link>
              );
            })}
          </div>
          <p className="muted landing-note">
            Instituição sintética da demo: <strong>Aurora Investimentos S.A.</strong> (<span className="mono">.example</span>) e
            bridge off-chain isolada em memória. Links e carteiras reais (Ethereum, Base, Polygon, Arbitrum, Sepolia) também
            podem ser inspecionados em modo somente leitura.
          </p>
        </section>
      </div>

      <h2>Quatro abas integradas (Split-Screen)</h2>
      <div className="grid-cards">
        {ABAS_PRINCIPAIS.map((aba) => (
          <Link key={aba.href} href={aba.href} className="card modulo" style={{ margin: 0, textDecoration: 'none', color: 'inherit' }}>
            <p className="module-tag">Aba {aba.num}</p>
            <h3 className="card-title">{aba.label}</h3>
            <p className="muted" style={{ margin: 0, fontSize: '0.9rem' }}>{aba.sub}</p>
          </Link>
        ))}
      </div>

      <h2>Três frentes simultâneas de proteção</h2>
      <ol className="momentos">
        {MOMENTOS.map((mo, i) => (
          <li className="card momento" key={mo.id}>
            <p className="module-tag">{i + 1}. {mo.titulo}</p>
            <p style={{ margin: '4px 0 8px' }}>{mo.pergunta}</p>
            <p className="row" style={{ margin: 0 }}>
              {mo.modulos.map((id) => (
                <a key={id} href={`#${id}`} className={`chip mod ${id}`}>{MODULOS[id].nome}</a>
              ))}
            </p>
          </li>
        ))}
      </ol>

      <h2>Arquitetura e módulos do núcleo</h2>
      <div className="grid-cards">
        {ORDEM.map((id) => {
          const m = MODULOS[id];
          return (
            <section className={`card modulo ${id}`} id={id} key={id} style={{ margin: 0 }}>
              <h3 className="card-title">{m.nome}</h3>
              <p className="muted" style={{ margin: '0 0 6px', fontSize: '0.9rem' }}>{m.papel}</p>
              <p style={{ margin: '0 0 8px' }}>{m.descricao}</p>
              {m.links.length > 0 && (
                <p className="row" style={{ margin: 0 }}>
                  {m.links.map((l) => (
                    <Link key={l.href} href={l.href}>{l.label} →</Link>
                  ))}
                </p>
              )}
            </section>
          );
        })}
      </div>

      <h2>Auditoria, métricas e rastreabilidade</h2>
      <ul className="plain">
        {ENTREGA.map((l) => (
          <li key={l.href}>
            <Link href={l.href}>{l.label}</Link>: {l.descricao}.
          </li>
        ))}
      </ul>
    </div>
  );
}
