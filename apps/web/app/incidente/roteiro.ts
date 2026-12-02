/** Content of the 30-minute incident runbook (mirrors docs/roteiro-30-min.md). All data fictional. */

export interface Papel {
  nome: string;
  faz: string;
}

export const PAPEIS: Papel[] = [
  {
    nome: 'Comandante do incidente',
    faz: 'Declara o incidente, abre a sala (chamada + canal de texto), distribui as tarefas, decide o que publicar e marca o relógio. Na ausência, assume o primeiro a perceber o golpe.',
  },
  {
    nome: 'Comunicação',
    faz: 'Publica o alerta no site e nas redes, responde investidores, prepara a mensagem aos afetados. Só usa textos aprovados pelo comandante.',
  },
  {
    nome: 'Técnico',
    faz: 'Coleta e preserva evidências, identifica domínio, hospedagem, registrador, chave Pix e carteira usados no golpe, envia os pedidos de derrubada e confere tudo no PegaFraude.',
  },
  {
    nome: 'Jurídico',
    faz: 'Revisa os pedidos de derrubada e o aviso ao banco, orienta o boletim de ocorrência e cuida das obrigações com reguladores e com a LGPD.',
  },
];

export interface Etapa {
  id: string;
  faixa: string;
  titulo: string;
  passos: { id: string; quem: string; texto: string }[];
}

export const ETAPAS: Etapa[] = [
  {
    id: 'e1',
    faixa: '0–5 min',
    titulo: 'Confirmar e conter',
    passos: [
      { id: 'p1', quem: 'Comandante', texto: 'Declarar o incidente, anotar a hora de início e abrir a sala do incidente.' },
      { id: 'p2', quem: 'Técnico', texto: 'Colar a mensagem do golpe no PegaFraude (/verificar) e guardar o resultado: itens NÃO RECONHECIDOS são os alvos.' },
      { id: 'p3', quem: 'Técnico', texto: 'Tirar prints e salvar a mensagem original com cabeçalhos, links, chave Pix e carteira (lista de evidências abaixo).' },
      { id: 'p4', quem: 'Comandante', texto: 'Atribuir os papéis: comunicação, técnico e jurídico. Ninguém fala com a imprensa sem o comandante.' },
    ],
  },
  {
    id: 'e2',
    faixa: '5–15 min',
    titulo: 'Avisar e pedir derrubada',
    passos: [
      { id: 'p5', quem: 'Comunicação', texto: 'Publicar o alerta no site oficial e nas redes (modelo 1), com o lembrete do código de sessão.' },
      {
        id: 'p6',
        quem: 'Comunicação',
        texto:
          'Pedir ao dono do registro o comunicado assinado (novo PF-C-…). Quem guarda a chave de assinatura é o dono do registro; a mudança exige 2 aprovadores: editar registry/registro.json, abrir PR com 2 aprovações, rodar pnpm sign-registry (chave só no ambiente do dono) e fazer o deploy. Enquanto isso não sai, não espere: o alerta já fica no ar no site e nos canais oficiais (passo anterior) e o PF-C- assinado entra assim que aprovado (meta: menos de 60 min).',
      },
      {
        id: 'p6b',
        quem: 'Técnico',
        texto:
          'Se o golpe usa um canal que era oficial (chave Pix, domínio ou carteira da empresa comprometidos), revogar o registro afetado no mesmo PR: tirar o item das listas ativas e colocá-lo em revogados, com data e motivo. A partir do deploy o PegaFraude mostra REVOGADO e nunca OFICIAL. Se quem vazou foi a própria chave de assinatura, trocar a chave e mover o kid antigo para REVOKED_KIDS (README, “Se a chave privada vazar”).',
      },
      { id: 'p7', quem: 'Técnico', texto: 'Enviar o pedido de derrubada ao registrador do domínio e à plataforma ou hospedagem (modelo 2).' },
      { id: 'p8', quem: 'Jurídico', texto: 'Comunicar a fraude ao banco que recebeu o Pix e pedir a preservação dos dados do titular e das transações (modelo 3).' },
    ],
  },
  {
    id: 'e3',
    faixa: '15–30 min',
    titulo: 'Proteger quem foi atingido',
    passos: [
      { id: 'p9', quem: 'Comunicação', texto: 'Mandar a mensagem aos investidores afetados ou expostos (modelo 4), só por canais oficiais.' },
      { id: 'p10', quem: 'Jurídico', texto: 'Registrar o boletim de ocorrência eletrônico com as evidências (modelo 5) e orientar vítimas a fazer o mesmo e a pedir o MED do Pix ao banco delas.' },
      { id: 'p11', quem: 'Técnico', texto: 'Conferir de novo no PegaFraude: o link do golpe continua fora do registro, o canal revogado (se houver) aparece como REVOGADO e o alerta aparece como comunicado OFICIAL.' },
      { id: 'p12', quem: 'Comandante', texto: 'Fazer o ponto de situação dos 30 minutos: o que foi derrubado, quem foi avisado, próximos passos e próximo horário de atualização.' },
    ],
  },
];

export interface Modelo {
  id: string;
  titulo: string;
  texto: string;
}

export const MODELOS: Modelo[] = [
  {
    id: 'm1',
    titulo: '1. Alerta no site e nas redes',
    texto:
      'ALERTA DE GOLPE: circula uma mensagem falsa em nome da Aurora Investimentos pedindo [taxa de liberação / Pix / palavras de recuperação] pelo link [domínio do golpe]. Esse link NÃO é da Aurora.\n\n' +
      'A Aurora nunca pede senha, palavras de recuperação, taxa para liberar resgates nem Pix para pessoa física.\n\n' +
      'Recebeu uma ligação? Peça ao assessor o código de sessão PF- de 6 dígitos e confira digitando o endereço do PegaFraude, em /verificar. Este alerta é o comunicado oficial [PF-C-AAAA-NNN]: confira em /verificar?c=[PF-C-AAAA-NNN].',
  },
  {
    id: 'm2',
    titulo: '2. Pedido de derrubada (registrador e plataforma)',
    texto:
      'Assunto: Phishing usando a marca Aurora Investimentos: pedido urgente de suspensão de [domínio]\n\n' +
      'Prezados, o domínio/página [URL completa] está sendo usado desde [data e hora] para se passar pela Aurora Investimentos S.A. (CNPJ 12.345.678/0001-95) e cobrar valores de investidores. O domínio não consta no nosso registro oficial de canais.\n\n' +
      'Evidências em anexo: prints, mensagem original com cabeçalhos, resultado da verificação e registro WHOIS/RDAP.\n\n' +
      'Pedimos a suspensão imediata do domínio/conteúdo e a preservação dos registros de acesso e de pagamento. Contato do responsável: [nome, cargo, telefone].',
  },
  {
    id: 'm3',
    titulo: '3. Comunicação de fraude ao banco que recebeu o Pix',
    texto:
      'Assunto: Comunicação de fraude: chave Pix [chave] usada em golpe com a marca Aurora Investimentos\n\n' +
      'Prezados, a chave Pix [chave] (favorecido: [nome que aparece]), mantida nesta instituição, está recebendo pagamentos de vítimas de um golpe que se passa pela Aurora Investimentos S.A. A chave não pertence à Aurora e não consta no nosso registro oficial de canais.\n\n' +
      'Comunicamos a fraude para análise pelo seu canal de prevenção a fraudes e pedimos a preservação dos dados do titular e beneficiário da chave, das transações recebidas e dos registros de acesso, para as autoridades. Evidências em anexo. Contato: [nome, cargo, telefone].\n\n' +
      'Observação: a devolução pelo MED do Pix é pedida pela própria vítima ao banco dela (veja o modelo 4).',
  },
  {
    id: 'm4',
    titulo: '4. Mensagem aos investidores afetados',
    texto:
      'Olá, [nome]. Identificamos uma mensagem falsa em nome da Aurora pedindo [o que foi pedido]. Se você recebeu, não pague nem responda.\n\n' +
      'Se já pagou: 1) avise o seu banco agora e peça a devolução pelo MED do Pix; 2) registre um boletim de ocorrência; 3) fale com a gente pelos canais do registro oficial.\n\n' +
      'Nós nunca pedimos senha, palavras de recuperação, taxa de liberação nem Pix para pessoa física. Esta mensagem é o comunicado oficial [PF-C-AAAA-NNN]: confira digitando o endereço do PegaFraude, em /verificar?c=[PF-C-AAAA-NNN].',
  },
  {
    id: 'm5',
    titulo: '5. Boletim de ocorrência (roteiro)',
    texto:
      'Natureza: estelionato por meio eletrônico (art. 171, § 2º-A, do Código Penal) com uso indevido da marca Aurora Investimentos S.A.\n\n' +
      'Fatos: desde [data e hora], terceiros enviam mensagens por [canal] se passando pela empresa e direcionando vítimas para [domínio] e para a chave Pix [chave] / carteira [endereço].\n\n' +
      'Anexos: prints, mensagem original, resultado da verificação no PegaFraude, dados do domínio (RDAP), comprovantes das vítimas que autorizarem. Responsável: [nome, cargo, contato].',
  },
];

export const EVIDENCIAS: string[] = [
  'Mensagem original completa (texto, áudio ou e-mail com cabeçalhos), não só o print.',
  'Prints com data, hora e número ou perfil de quem enviou.',
  'URLs completas, domínio, dados de registro (RDAP/WHOIS) e endereço IP, se houver.',
  'Chave Pix, nome do favorecido e comprovantes de pagamento das vítimas que autorizarem.',
  'Endereço de carteira e hash de transação, se houver cripto.',
  'Resultado da verificação no PegaFraude (cada item e o motivo).',
  'Linha do tempo: quem percebeu, quando, o que foi feito e por quem.',
  'Guardar tudo em pasta com acesso restrito; mascarar CPF e dados de vítimas ao compartilhar (LGPD).',
];

export const AJUDA: { passo: string; como: string }[] = [
  { passo: '0–5 min · confirmar', como: 'Cole a mensagem em /verificar: o que não consta no registro assinado aparece como NÃO RECONHECIDO, com o motivo (domínio novo, imita o oficial, Pix de pessoa física...).' },
  { passo: '5–15 min · avisar', como: 'O alerta vira comunicado no registro assinado (PF-C-…) e o investidor confere o texto oficial em /verificar?c=ID. O código de sessão do app do assessor responde a quem liga se passando pela empresa.' },
  { passo: '5–15 min · derrubar', como: 'Os motivos do PegaFraude (idade do domínio, imitação, CNPJ, Pix fora do registro) entram direto no pedido de derrubada e no aviso ao banco.' },
  { passo: '15–30 min · proteger', como: 'A mensagem aos afetados ensina o protocolo de 3 passos (/protocolo) e a conferência em /carteira antes de assinar qualquer transação.' },
];

/** Renders docs/roteiro-30-min.md from this file (pnpm gen-roteiro). A test keeps both in sync. */
export function renderRoteiroMarkdown(): string {
  const o: string[] = [];
  o.push('# Roteiro de resposta: os primeiros 30 minutos de um golpe', '');
  o.push(
    '<!-- Gerado por `pnpm gen-roteiro` a partir de apps/web/app/incidente/roteiro.ts. Não edite à mão. -->',
    '',
    'Roteiro da empresa quando um golpe usa a sua marca. Versão interativa (checklist e botões de copiar) em `/incidente`. ' +
      'Todos os dados são fictícios (Aurora Investimentos S.A., domínios `.example`, CNPJ de demonstração). Nada é enviado ' +
      'automaticamente: SMS, e-mails e mensagens são enviados por pessoas, pelos canais oficiais.',
    '',
  );
  o.push('## Papéis', '');
  for (const p of PAPEIS) o.push(`- **${p.nome}:** ${p.faz}`);
  o.push('', '## Linha do tempo', '');
  for (const e of ETAPAS) {
    o.push(`### ${e.faixa} · ${e.titulo}`, '');
    for (const p of e.passos) o.push(`- [ ] **${p.quem}:** ${p.texto}`);
    o.push('');
  }
  o.push('## Modelos prontos', '', 'Troque o que está entre colchetes.', '');
  for (const m of MODELOS) o.push(`### ${m.titulo}`, '', '```text', m.texto, '```', '');
  o.push('## Preservar evidências', '');
  for (const e of EVIDENCIAS) o.push(`- ${e}`);
  o.push('', '## Como o PegaFraude ajuda em cada passo', '', '| Passo | Como |', '|-------|------|');
  for (const a of AJUDA) o.push(`| ${a.passo} | ${a.como} |`);
  o.push('');
  return o.join('\n');
}
