import Link from 'next/link';
import { Lock, Radar, ShieldCheck } from 'lucide-react';
import { DemoButton } from './demo-button';
import { ENTREGA, MODULOS, MOMENTOS, PROPOSITO, type ModuloId } from './modulos';

const ORDEM: ModuloId[] = ['trust', 'shield', 'guardian', 'safesign', 'sentinel'];

export default function Home() {
  return (
    <div className="wide">
      <div className="landing">
        <section>
          <p className="eyebrow">Verificação criptográfica e proteção antifraude</p>
          <h1 className="landing-h1">Para onde o dinheiro vai não se falsifica.</h1>
          <p className="muted landing-sub">
            Cruzamos o CNPJ que o site declara com o destinatário real do Pix e conferimos link, CNPJ, Pix, carteira e
            código de sessão com o registro oficial da empresa, assinado digitalmente. Só é OFICIAL o que está no
            registro, não foi revogado e tem assinatura válida.
          </p>
          <p className="muted landing-sub">
            Acesso imediato no navegador com alternância rápida entre perfis operacionais (Investidor, Assessor e Analista SOC).
          </p>
        </section>
        <section className="landing-card" aria-label="Comece por aqui">
          <div className="landing-card-top">
            <span className="brand-tile" aria-hidden="true">
              <ShieldCheck size={24} />
              <Radar size={16} className="radar" />
            </span>
            <span className="brand-text">
              <span className="brand-name">InfoScam</span>
              <span className="brand-purpose">{PROPOSITO}</span>
            </span>
            <Lock size={16} className="muted landing-lock" aria-hidden="true" />
          </div>
          <DemoButton />
          <div className="landing-ou" aria-hidden="true">ou acesse direto</div>
          <div className="landing-alt">
            <Link href="/investigacao" className="button-link">Investigar um caso</Link>
            <Link href="/verificar" className="button-link">Verificar uma mensagem</Link>
            <Link href="/carteira" className="button-link">Conferir antes de assinar</Link>
          </div>
          <p className="muted landing-note">
            Todas as telas funcionam direto sem login; troque entre os perfis <span className="mono">Investidor</span>,{' '}
            <span className="mono">Assessor</span> e <span className="mono">Analista SOC</span> no cabeçalho em 1 clique.
            A instituição da demo é fictícia (Aurora Investimentos S.A.); links e CNPJs reais são consultados de verdade
            (idade do domínio por RDAP, dados da Receita pela BrasilAPI) e marcas como Itaú, Nubank e Caixa são reconhecidas
            quando um domínio as imita.
          </p>
        </section>
      </div>

      <h2>Três momentos</h2>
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

      <h2>Cinco módulos</h2>
      <div className="grid-cards">
        {ORDEM.map((id) => {
          const m = MODULOS[id];
          const momentos = MOMENTOS.filter((mo) => mo.modulos.includes(id)).map((mo) => mo.titulo);
          return (
            <section className={`card modulo ${id}`} id={id} key={id} style={{ margin: 0 }}>
              <p className="module-tag">{momentos.join(' · ')}</p>
              <h3 className="card-title">{m.nome}</h3>
              <p className="muted" style={{ margin: '0 0 6px', fontSize: '0.9rem' }}>{m.papel}</p>
              <p style={{ margin: '0 0 8px' }}>{m.descricao}</p>
              {m.links.length > 0 ? (
                <p className="row" style={{ margin: 0 }}>
                  {m.links.map((l) => (
                    <Link key={l.href} href={l.href}>{l.label} →</Link>
                  ))}
                </p>
              ) : (
                <p className="muted" style={{ margin: 0, fontSize: '0.9rem' }}>
                  Aparece nos quadros da Lina em <Link href="/verificar">Verificar</Link> e{' '}
                  <Link href="/carteira">Antes de assinar</Link>.
                </p>
              )}
            </section>
          );
        })}
      </div>

      <h2>Validação e conformidade técnica</h2>
      <ul className="plain">
        {ENTREGA.map((l) => (
          <li key={l.href}>
            <Link href={l.href}>{l.label}</Link>: {l.descricao}.
          </li>
        ))}
      </ul>

      <p className="muted" style={{ marginTop: 24 }}>
        Ambiente de demonstração com dados sintéticos (“Aurora Investimentos S.A.”). Nesta demonstração, a visão do
        assessor está aberta para simulação; em produção, exige autenticação corporativa e chave FIDO2.
      </p>
    </div>
  );
}
