/** The product narrative: five InfoScam modules across three moments. Single source for home and nav. */

export const PROPOSITO = 'Transformar a confiança digital em algo verificável';

export type ModuloId = 'trust' | 'shield' | 'guardian' | 'safesign' | 'sentinel';

export interface Momento {
  id: 'confiar' | 'autorizar' | 'registrar';
  titulo: string;
  pergunta: string;
  modulos: ModuloId[];
}

export interface Modulo {
  id: ModuloId;
  nome: string;
  curto: string;
  papel: string;
  descricao: string;
  links: { href: string; label: string }[];
}

export const MOMENTOS: Momento[] = [
  {
    id: 'confiar',
    titulo: 'Antes de confiar',
    pergunta: 'A mensagem, o link ou a carteira são reconhecidos pela instituição? Existem indícios de golpe?',
    modulos: ['trust', 'shield', 'guardian'],
  },
  {
    id: 'autorizar',
    titulo: 'Antes de autorizar',
    pergunta: 'O que acontecerá com meu dinheiro e meus ativos se eu confirmar esta transação?',
    modulos: ['safesign', 'guardian'],
  },
  {
    id: 'registrar',
    titulo: 'Antes de registrar',
    pergunta: 'O sistema que escreve na blockchain tem controles capazes de impedir operações indevidas?',
    modulos: ['sentinel'],
  },
];

export const MODULOS: Record<ModuloId, Modulo> = {
  trust: {
    id: 'trust',
    nome: 'InfoScam Trust',
    curto: 'Trust',
    papel: 'Infraestrutura de confiança digital',
    descricao:
      'Registro oficial da empresa com assinatura Ed25519, validade, proteção anti-rollback e revogação efetiva: domínios, CNPJ, Pix, carteiras, assessores e comunicados com selo. Seu navegador confere a assinatura sozinho.',
    links: [
      { href: '/oficial', label: 'Registro oficial' },
      { href: '/comunicados', label: 'Comunicados' },
    ],
  },
  shield: {
    id: 'shield',
    nome: 'InfoScam Shield',
    curto: 'Shield',
    papel: 'Central de proteção ao investidor',
    descricao:
      'Cole a mensagem inteira: links, CNPJ, Pix, carteiras e códigos são conferidos contra o registro assinado, com sinais de golpe, denúncia em 1 clique e o que fazer agora. Na visão do analista, cruza o CNPJ que o site declara com o destinatário real do Pix.',
    links: [
      { href: '/verificar', label: 'Verificar' },
      { href: '/investigacao', label: 'Investigação' },
      { href: '/protocolo', label: 'Protocolo' },
      { href: '/assessor', label: 'App do assessor' },
    ],
  },
  guardian: {
    id: 'guardian',
    nome: 'InfoScam Guardian',
    curto: 'Guardian',
    papel: 'Assistente de segurança (a Lina)',
    descricao:
      'A Lina explica cada resultado em linguagem simples, usando só informações verificáveis. As frases saem de modelos fixos e testados: a autenticidade nunca depende de uma IA adivinhando.',
    links: [],
  },
  safesign: {
    id: 'safesign',
    nome: 'InfoScam SafeSign',
    curto: 'SafeSign',
    papel: 'Proteção antes da assinatura',
    descricao:
      'Traduz a transação ou assinatura para português: o que sai da carteira, para quem e que permissão fica. Aponta aprovações ilimitadas e contratos fora do registro, na carteira de teste ou na sua carteira real (só leitura, em Ethereum, Base, Polygon, Arbitrum ou Sepolia).',
    links: [{ href: '/carteira', label: 'Antes de assinar' }],
  },
  sentinel: {
    id: 'sentinel',
    nome: 'InfoScam Sentinel',
    curto: 'Sentinel',
    papel: 'Monitoramento e defesa da aplicação',
    descricao:
      'Limite de requisições em toda API, log de tentativas suspeitas encadeado por hash e sem dados pessoais, abertura de incidentes por denúncia, laboratório de vulnerabilidades (Antes/Depois) e roteiro dos primeiros 30 minutos.',
    links: [
      { href: '/sentinel', label: 'Sentinel' },
      { href: '/laboratorio', label: 'Laboratório' },
      { href: '/incidente', label: 'Incidente' },
    ],
  },
};

/** Nav order: modules that have pages (Guardian lives inside the Lina boxes). */
export const NAV: ModuloId[] = ['trust', 'shield', 'safesign', 'sentinel'];

/** Supporting validation and governance pages linked from the home page and footer. */
export const ENTREGA: { href: string; label: string; descricao: string }[] = [
  { href: '/laboratorio', label: 'Laboratório de segurança', descricao: 'validação prática de 6 vulnerabilidades antes e depois das correções na bridge off-chain' },
  { href: '/metricas', label: 'Métricas de detecção', descricao: 'taxas de detecção, falsos positivos e análise de casos-limite sobre a base de testes' },
  { href: '/checklist', label: 'Matriz de controles', descricao: 'rastreabilidade de arquitetura, requisitos funcionais e controles de segurança' },
];
