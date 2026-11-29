import Link from 'next/link';
import { LinaPose } from './lina-pose';
import { ENTREGA, MODULOS, MOMENTOS, PROPOSITO, type ModuloId } from './modulos';

const ORDEM: ModuloId[] = ['trust', 'shield', 'guardian', 'safesign', 'sentinel'];

export default function Home() {
  return (
    <>
      <div className="hero">
        <LinaPose pose="ola" />
        <div>
          <p className="module-tag">PegaFraude</p>
          <h1 style={{ marginTop: 4 }}>{PROPOSITO}.</h1>
        </div>
      </div>
      <p className="muted">
        Recebeu uma mensagem em nome da sua corretora? Vai assinar algo na carteira? O PegaFraude compara o que você tem
        nas mãos com o registro oficial da empresa, assinado digitalmente. Só é OFICIAL o que está no registro e tem
        assinatura válida. Sem login, sem instalar nada.
      </p>
      <p>
        <Link href="/verificar" className="button-link primary">Verificar uma mensagem agora</Link>
      </p>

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

      <h2>Para a banca</h2>
      <ul className="plain">
        {ENTREGA.map((l) => (
          <li key={l.href}>
            <Link href={l.href}>{l.label}</Link>: {l.descricao}.
          </li>
        ))}
      </ul>

      <p className="muted" style={{ marginTop: 24 }}>
        Demonstração do Hacklab GLINA (D-10). A empresa “Aurora Investimentos S.A.” e todos os dados são fictícios. O
        app do assessor é público só para a banca testar; na vida real ele exige o login do assessor.
      </p>
    </>
  );
}
