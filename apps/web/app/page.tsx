import Link from 'next/link';
import { LinaPose } from './lina-pose';

export default function Home() {
  return (
    <>
      <div className="hero">
        <LinaPose pose="ola" />
        <h1>Recebeu uma mensagem em nome da sua corretora? Confira antes de pagar.</h1>
      </div>
      <p className="muted">
        O PegaFraude compara o que você recebeu com o registro oficial da empresa, assinado digitalmente.
        Só é OFICIAL o que está no registro e tem assinatura válida. Sem login, sem instalar nada.
      </p>
      <div className="card">
        <h2 style={{ marginTop: 0 }}><Link href="/verificar">Verificar agora</Link></h2>
        <p>Cole um link, CNPJ, chave Pix, carteira, código de sessão ou a mensagem inteira.</p>
      </div>
      <div className="card">
        <h2 style={{ marginTop: 0 }}><Link href="/carteira">Antes de assinar na carteira</Link></h2>
        <p>Veja em português o que uma transação ou assinatura faria: o que sai da carteira, para quem e que permissão fica concedida. Usa uma carteira de teste fictícia, sem conectar nada.</p>
      </div>
      <div className="card">
        <h2 style={{ marginTop: 0 }}><Link href="/protocolo">Isto é oficial? Os 3 passos</Link></h2>
        <p>Como conferir uma mensagem, um comunicado ou uma ligação, e a lista do que a Aurora nunca pede.</p>
      </div>
      <div className="card">
        <h2 style={{ marginTop: 0 }}><Link href="/assessor">App do assessor (demonstração)</Link></h2>
        <p>O assessor lê um código de sessão que muda a cada 5 minutos; você confere em /verificar e vê o nome dele. Funciona contra voz clonada quando o código vem do app oficial autenticado (nesta demo, o app é público para a banca testar).</p>
      </div>
      <div className="card">
        <h2 style={{ marginTop: 0 }}><Link href="/comunicados">Comunicados oficiais</Link></h2>
        <p>Cada comunicado tem um selo com número PF-C-…; o texto oficial aparece ao conferir o número.</p>
      </div>
      <div className="card">
        <h2 style={{ marginTop: 0 }}><Link href="/incidente">Roteiro de incidente (30 minutos)</Link></h2>
        <p>Para a empresa: papéis, linha do tempo, modelos prontos e lista de evidências quando um golpe usa a marca.</p>
      </div>
      <div className="card">
        <h2 style={{ marginTop: 0 }}><Link href="/oficial">Ver o registro oficial</Link></h2>
        <p>Nesta página, seu navegador confere a assinatura do registro com a chave pública fixada no código, sem depender da palavra do servidor. Já a verificação em /verificar é respondida pelo servidor.</p>
      </div>
      <p className="muted">
        Demonstração do Hacklab GLINA (D-10). A empresa “Aurora Investimentos S.A.” e todos os dados são fictícios.
      </p>
    </>
  );
}
