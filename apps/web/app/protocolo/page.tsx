import type { Metadata } from 'next';
import Link from 'next/link';
import { LinaPose } from '../lina-pose';

export const metadata: Metadata = { title: 'InfoScam Shield · Isto é oficial?' };

const NUNCA = [
  'sua senha (do app, do banco ou da corretora)',
  'as 12 ou 24 palavras de recuperação da sua carteira',
  'taxa de liberação, desbloqueio ou saque para soltar um resgate',
  'Pix para pessoa física (chave CPF ou conta de alguém)',
  'que você instale um app ou "módulo de segurança" por link',
];

export default function ProtocoloPage() {
  return (
    <>
      <p className="module-tag">InfoScam Shield · Antes de confiar</p>
      <div className="hero">
        <LinaPose pose="explicando" />
        <h1>Isto é oficial? Confira em 3 passos</h1>
      </div>
      <p className="muted">
        O <strong>InfoScam</strong> ajuda investidores a conferir mensagens, links, códigos e assinaturas Web3 antes de
        agir, e apoia a equipe de segurança a testar correções e conter incidentes. Os exemplos desta demonstração usam a{' '}
        <strong>Aurora Investimentos</strong>, uma instituição fictícia. Antes de pagar, assinar ou informar qualquer dado,
        siga estes 3 passos.
      </p>

      <ol className="steps">
        <li className="card">
          <h2 className="card-title">1. Não clique. Digite o endereço do InfoScam.</h2>
          <p>
            Não use links da mensagem, nem mesmo um que diga “verifique aqui”. Abra o navegador e digite você mesmo o
            endereço do InfoScam. O InfoScam nunca manda link para você verificar alguma coisa.
          </p>
        </li>
        <li className="card">
          <h2 className="card-title">2. Cole no verificador.</h2>
          <p>
            Abra o <Link href="/verificar">Verificador de mensagens</Link> e cole a mensagem inteira, o link, o CNPJ, a
            chave Pix, a carteira ou o número do comunicado (<span className="mono">IS-C-…</span>). Só consta como
            reconhecido o canal que está no registro oficial assinado da empresa e não foi revogado.
          </p>
        </li>
        <li className="card">
          <h2 className="card-title">3. Na ligação, peça o código de sessão e confira.</h2>
          <p>
            Peça ao assessor o código <span className="mono">IS-</span> de 6 dígitos que aparece no app oficial dele e
            use <Link href="/verificar">Verificar um código de sessão</Link>. O resultado confirma que o código
            corresponde a uma sessão registrada para esse assessor. O código muda a cada 5 minutos e ajuda contra voz
            clonada quando vem do app oficial autenticado do assessor. Veja a{' '}
            <Link href="/assessor">demonstração do app do assessor</Link>.
          </p>
          <p className="muted" style={{ fontSize: '0.9rem', marginBottom: 0 }}>
            Neste ambiente de demonstração, o app do assessor está aberto para simulação. Em produção, o código só aparece no app
            oficial autenticado do assessor (login + chave FIDO2) e nunca é exposto em endpoint público.
          </p>
        </li>
      </ol>

      <h2>A Aurora nunca pede</h2>
      <div className="card lina perigo with-pose">
        <LinaPose pose="alerta" />
        <div>
          <ul className="plain">
            {NUNCA.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
          <p style={{ marginBottom: 0 }}>
            Se alguém pedir qualquer uma dessas coisas, é golpe, mesmo que o resto pareça oficial. Não responda e fale com
            a empresa pelos canais do <Link href="/oficial">registro oficial</Link>.
          </p>
        </div>
      </div>

      <h2>Como funciona o selo dos comunicados</h2>
      <p>
        Todo comunicado oficial termina com um selo: o número <span className="mono">IS-C-AAAA-NNN</span> e o link para{' '}
        <Link href="/comunicados">Comunicados oficiais</Link>. Para conferir, abra{' '}
        <Link href="/verificar">Verificar um comunicado</Link>, cole o número no verificador e veja o que o comunicado
        registrado diz. Se a mensagem que você recebeu pede qualquer coisa que não está ali (taxa, Pix, senha, clicar num
        link), evite seguir o pedido. Se o número não aparecer na consulta: este número não consta no registro
        consultado. Confirme pelo canal oficial.
      </p>
      <p className="card">
        <strong>Uma imagem de selo, sozinha, não prova nada.</strong> Qualquer pessoa copia um logotipo ou um selo. O que
        vale é a conferência do número no InfoScam.
      </p>
      <p>
        Veja os <Link href="/comunicados">comunicados oficiais</Link>, o <Link href="/oficial">registro oficial</Link>{' '}
        (assinatura conferida no seu navegador) e o <Link href="/assessor">app do assessor</Link>.
      </p>

      <h2>Para saber mais</h2>
      <p>
        As orientações desta página seguem a linha da{' '}
        <a href="https://cartilha.cert.br/fasciculos/" target="_blank" rel="noopener noreferrer">
          Cartilha de Segurança para Internet do CERT.br
        </a>{' '}
        (em português, gratuita). Explicam com mais calma como reconhecer mensagens falsas, por que não clicar em links
        recebidos e como proteger senhas e códigos:
      </p>
      <ul>
        <li>
          <a href="https://cartilha.cert.br/fasciculos/golpes/fasciculo-golpes.pdf" target="_blank" rel="noopener noreferrer">
            Golpes: Não se Deixe Enganar
          </a>
        </li>
        <li>
          <a href="https://cartilha.cert.br/fasciculos/golpes-evite-fraudes/fasciculo-golpes-evite-fraudes.pdf" target="_blank" rel="noopener noreferrer">
            Golpes: Evite Fraudes
          </a>
        </li>
        <li>
          <a href="https://cartilha.cert.br/fasciculos/golpes-o-que-fazer/fasciculo-golpes-o-que-fazer.pdf" target="_blank" rel="noopener noreferrer">
            Golpes: Caiu? Veja o que Fazer
          </a>
        </li>
        <li>
          <a href="https://cartilha.cert.br/fasciculos/autenticacao/fasciculo-autenticacao.pdf" target="_blank" rel="noopener noreferrer">
            Autenticação
          </a>
        </li>
      </ul>
      <p className="muted">Fascículos do CERT.br consultados em 02/12/2026; o InfoScam não é afiliado ao CERT.br.</p>
    </>
  );
}
