/** Product narrative and primary flows for InfoScam (Hackathon D-10). */

export const PROPOSITO = 'Verificação criptográfica de canais e transações Web3';

export interface AbaPrincipal {
  href: string;
  num: string;
  label: string;
  sub: string;
}

export const ABAS_PRINCIPAIS: readonly AbaPrincipal[] = [
  { href: '/verificar', num: '01', label: 'Verificar', sub: 'Manifesto Ed25519 + matriz de acurácia' },
  { href: '/carteira', num: '02', label: 'Assinatura Web3', sub: 'Decodificador ABI/EIP-712 + simulação com a Lina' },
  { href: '/laboratorio', num: '03', label: 'Laboratório', sub: 'Bateria CVSS Antes/Depois + Circuit Breaker' },
  { href: '/incidente', num: '04', label: 'Resposta 30 min', sub: 'Roteiro de contenção, evidências e Sentinel' },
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
    pergunta: 'A mensagem, o link ou a carteira constam no manifesto assinado? Há sinais de phishing?',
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
    pergunta: 'A API off-chain bloqueia explorações conhecidas e aciona o disjuntor em caso de rajada?',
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
      'Manifesto JSON assinado com TTL, proteção anti-rollback e revogação imediata de domínios, carteiras, chaves Pix e códigos de sessão em modo fail-closed.',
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
      'Extrai links, carteiras, códigos, CNPJs e chaves Pix de textos inteiros, confere no manifesto assinado e aponta homóglifos e imitação de marca.',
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
    papel: 'Explicação determinística de riscos (Lina)',
    descricao:
      'Traduz riscos e efeitos de transações Web3 para português direto (modo iniciante ou avançado) usando regras fixas e auditáveis, sem LLM em runtime.',
    links: [],
  },
  safesign: {
    id: 'safesign',
    nome: 'InfoScam SafeSign',
    curto: 'SafeSign',
    papel: 'Decodificador e simulador pré-assinatura Web3',
    descricao:
      'Decodifica approve, transfer, setApprovalForAll, permit, Permit2 e mintQuota, exibindo saldos e permissões Antes vs. Depois antes da assinatura.',
    links: [{ href: '/carteira', label: 'Tradutor Web3' }],
  },
  sentinel: {
    id: 'sentinel',
    nome: 'InfoScam Sentinel & Lab',
    curto: 'Sentinel',
    papel: 'Defesa ativa, Circuit Breaker e resposta em 30 min',
    descricao:
      'Laboratório Antes/Depois ordenado por CVSS, trilha de auditoria sanitizada OWASP em cadeia SHA-256 e disjuntor conectado ao roteiro de 30 minutos.',
    links: [
      { href: '/laboratorio', label: 'Laboratório' },
      { href: '/incidente', label: 'Resposta 30 min' },
      { href: '/sentinel', label: 'Sentinel SOC' },
    ],
  },
};

export const NAV: ModuloId[] = ['trust', 'shield', 'safesign', 'sentinel'];

/** Supporting validation and governance pages linked from the home page and footer. */
export const ENTREGA: { href: string; label: string; descricao: string }[] = [
  { href: '/oficial', label: 'Registro assinado (Ed25519)', descricao: 'inspeção criptográfica no navegador e simulador de falhas' },
  { href: '/sentinel', label: 'Monitoramento Sentinel', descricao: 'logs sanitizados em cadeia SHA-256 e limites ativos' },
  { href: '/metricas', label: 'Matriz de acurácia', descricao: 'taxas de detecção, falsos positivos e casos-limite' },
  { href: '/checklist', label: 'Matriz de controles', descricao: 'rastreabilidade de arquitetura, requisitos e segurança' },
  { href: '/protocolo', label: 'Protocolo & selos', descricao: 'fluxo de verificação e comunicados oficiais' },
  { href: '/assessor', label: 'App do assessor', descricao: 'gerador TOTP de código temporário IS-*' },
];
