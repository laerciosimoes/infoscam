/** The product narrative: bidirectional Web2 <-> Web3 immune system for Hackathon D-10. */

export const PROPOSITO = 'Defesa ativa bidirecional Web2 ↔ Web3';

export interface AbaPrincipal {
  href: string;
  num: string;
  label: string;
  sub: string;
}

export const ABAS_PRINCIPAIS: readonly AbaPrincipal[] = [
  { href: '/verificar', num: '1', label: 'Isto é Oficial?', sub: 'Manifesto Ed25519 + Matriz' },
  { href: '/carteira', num: '2', label: 'Tradutor Web3 (Lina)', sub: 'Simulador Pré-Assinatura' },
  { href: '/laboratorio', num: '3', label: 'Laboratório & Disjuntor', sub: 'CVSS Antes/Depois + DDoS' },
  { href: '/incidente', num: '4', label: 'Resposta 30 min & SOC', sub: 'Playbook + Sentinel' },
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
    pergunta: 'A mensagem, o link ou a carteira são reconhecidos no manifesto assinado? Há sinais de phishing?',
    modulos: ['trust', 'shield', 'guardian'],
  },
  {
    id: 'autorizar',
    titulo: 'Antes de autorizar',
    pergunta: 'O que acontece com meu saldo e permissões se eu assinar esta transação Web3?',
    modulos: ['safesign', 'guardian'],
  },
  {
    id: 'registrar',
    titulo: 'Antes de registrar',
    pergunta: 'A API off-chain bloqueia exploits clássicos e dispara o disjuntor se sofrer ataque?',
    modulos: ['sentinel'],
  },
];

export const MODULOS: Record<ModuloId, Modulo> = {
  trust: {
    id: 'trust',
    nome: 'InfoScam Trust',
    curto: 'Trust',
    papel: 'Identidade criptográfica descentralizada (Ed25519)',
    descricao:
      'Manifesto JSON assinado em Ed25519 com TTL, proteção anti-rollback e revogação instantânea de domínios, carteiras, chaves Pix e códigos de sessão. Implementa Incerteza Honesta (fail-closed).',
    links: [
      { href: '/oficial', label: 'Registro oficial' },
      { href: '/comunicados', label: 'Comunicados' },
    ],
  },
  shield: {
    id: 'shield',
    nome: 'InfoScam Shield',
    curto: 'Shield',
    papel: 'Verificador em 10 segundos e análise de risco',
    descricao:
      'Extrai links, carteiras, códigos, CNPJs e chaves Pix de mensagens inteiras, confere contra o manifesto assinado e cruza indícios de homóglifos, imitação de marca e engenharia social.',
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
    papel: 'Firewall cognitivo determinístico (a Lina)',
    descricao:
      'A Lina traduz riscos e simulações Web3 para português claro (Modo Iniciante ou Avançado) com templates fixos e auditáveis — zero alucinação de LLM em runtime.',
    links: [],
  },
  safesign: {
    id: 'safesign',
    nome: 'InfoScam SafeSign',
    curto: 'SafeSign',
    papel: 'Decodificador e simulador pré-assinatura Web3',
    descricao:
      'Decodifica approve, transfer, setApprovalForAll, permit, Permit2 e mintQuota, simulando saldos e permissões Antes vs. Depois em tela dividida antes da assinatura.',
    links: [{ href: '/carteira', label: 'Tradutor Web3' }],
  },
  sentinel: {
    id: 'sentinel',
    nome: 'InfoScam Sentinel & Lab',
    curto: 'Sentinel',
    papel: 'Defesa ativa, Circuit Breaker e resposta em 30 min',
    descricao:
      'Laboratório interativo Antes/Depois ordenado por CVSS, logs sanitizados OWASP em cadeia SHA-256 e Disjuntor (Circuit Breaker) que revoga credenciais e aciona o roteiro de 30 min.',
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
