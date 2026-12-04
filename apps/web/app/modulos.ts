/** Product narrative and two-area navigation for InfoScam. */

export const PROPOSITO = 'Verificação criptográfica de canais, análise pré-assinatura Web3 e resposta a incidentes';

export type Area = 'investidor' | 'equipe';

export interface AbaPrincipal {
  href: string;
  num: string;
  label: string;
  sub: string;
  area: Area;
}

export const AREA_TABS: Record<Area, readonly AbaPrincipal[]> = {
  investidor: [
    {
      href: '/verificar',
      num: '01',
      label: 'Verificar mensagem',
      sub: 'Este canal é reconhecido? Há um pedido suspeito?',
      area: 'investidor',
    },
    {
      href: '/carteira',
      num: '02',
      label: 'Simular assinatura',
      sub: 'O que muda na carteira se eu assinar?',
      area: 'investidor',
    },
  ],
  equipe: [
    {
      href: '/laboratorio',
      num: '01',
      label: 'Laboratório',
      sub: 'Como a correção protege os dados?',
      area: 'equipe',
    },
    {
      href: '/incidente',
      num: '02',
      label: 'Resposta a incidentes',
      sub: 'O que a equipe faz quando um canal é comprometido?',
      area: 'equipe',
    },
  ],
};

export const ABAS_PRINCIPAIS: readonly AbaPrincipal[] = [
  ...AREA_TABS.investidor,
  ...AREA_TABS.equipe,
];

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
    pergunta: 'A mensagem, o link ou a carteira constam no registro assinado? Há sinais suspeitos?',
    modulos: ['trust', 'shield', 'guardian'],
  },
  {
    id: 'autorizar',
    titulo: 'Antes de autorizar',
    pergunta: 'O que muda nos saldos e permissões se esta transação Web3 for assinada?',
    modulos: ['safesign', 'guardian'],
  },
  {
    id: 'registrar',
    titulo: 'Antes de registrar',
    pergunta: 'Como a aplicação impede explorações conhecidas e contém incidentes em um canal?',
    modulos: ['sentinel'],
  },
];

export const MODULOS: Record<ModuloId, Modulo> = {
  trust: {
    id: 'trust',
    nome: 'InfoScam Trust',
    curto: 'Trust',
    papel: 'Identidade criptográfica em Ed25519',
    descricao:
      'Registro JSON assinado com validade, proteção anti-rollback e revogação imediata de domínios, carteiras, chaves Pix e códigos de sessão em modo fail-closed.',
    links: [
      { href: '/oficial', label: 'Registro oficial' },
      { href: '/comunicados', label: 'Comunicados' },
    ],
  },
  shield: {
    id: 'shield',
    nome: 'InfoScam Shield',
    curto: 'Shield',
    papel: 'Extração e verificação de canais e mensagens',
    descricao:
      'Extrai links, carteiras, códigos, CNPJs e chaves Pix de textos inteiros, confere no registro assinado e aponta homóglifos e imitação de marca.',
    links: [
      { href: '/verificar', label: 'Verificar mensagem' },
      { href: '/investigacao', label: 'Investigação' },
      { href: '/protocolo', label: 'Protocolo' },
      { href: '/assessor', label: 'App do assessor' },
    ],
  },
  guardian: {
    id: 'guardian',
    nome: 'InfoScam Guardian',
    curto: 'Guardian',
    papel: 'Explicação determinística de riscos (Lina)',
    descricao:
      'Traduz riscos e efeitos de transações Web3 para português direto usando regras fixas e auditáveis, sem dependência de LLM em runtime.',
    links: [],
  },
  safesign: {
    id: 'safesign',
    nome: 'InfoScam SafeSign',
    curto: 'SafeSign',
    papel: 'Decodificador e simulador pré-assinatura Web3',
    descricao:
      'Decodifica approve, transfer, setApprovalForAll, permit, Permit2 e mintQuota, exibindo saldos e permissões Antes vs. Depois antes da assinatura.',
    links: [{ href: '/carteira', label: 'Simular assinatura' }],
  },
  sentinel: {
    id: 'sentinel',
    nome: 'InfoScam Sentinel & Lab',
    curto: 'Sentinel',
    papel: 'Defesa ativa, contenção e resposta a incidentes',
    descricao:
      'Simulação Antes/Depois ordenada por gravidade, trilha de auditoria sanitizada em cadeia SHA-256 e contenção conectada ao roteiro dos primeiros 30 minutos.',
    links: [
      { href: '/laboratorio', label: 'Laboratório' },
      { href: '/incidente', label: 'Resposta a incidentes' },
      { href: '/sentinel', label: 'Sentinel' },
    ],
  },
};

export const NAV: ModuloId[] = ['trust', 'shield', 'safesign', 'sentinel'];

/** Documentation and governance routes grouped cleanly in the footer. */
export const ENTREGA: { href: string; label: string; descricao: string }[] = [
  { href: '/oficial', label: 'Registro oficial (Ed25519)', descricao: 'inspeção criptográfica no navegador e simulador de falhas' },
  { href: '/comunicados', label: 'Comunicados oficiais', descricao: 'alertas assinados da instituição fictícia da demo' },
  { href: '/investigacao', label: 'Investigação técnica', descricao: 'cruzamento detalhado de CNPJ, Pix e domínio' },
  { href: '/sentinel', label: 'Monitoramento Sentinel', descricao: 'eventos sanitizados em cadeia SHA-256 e limites ativos' },
  { href: '/metricas', label: 'Métricas (81 casos)', descricao: 'taxas de detecção, falsos positivos e casos-limite' },
  { href: '/checklist', label: 'Matriz de controles', descricao: 'rastreabilidade de requisitos, controles e evidências' },
  { href: '/protocolo', label: 'Protocolo (3 passos)', descricao: 'guia de verificação de mensagens e selos' },
  { href: '/assessor', label: 'App do assessor', descricao: 'demonstração de código temporário IS-*' },
];
