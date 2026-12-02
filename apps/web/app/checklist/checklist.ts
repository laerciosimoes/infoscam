/**
 * D-10 delivery checklist: every briefing requirement and submission rule with verified status.
 * `feito` requires a working link; `parcial` and `pendente` state what is missing.
 */

import metricas from '../metricas/metricas.json';

export type Status = 'feito' | 'parcial' | 'pendente';

export interface Item {
  id: string;
  titulo: string;
  status: Status;
  href?: string;
  evidencia?: string;
  falta?: string;
}

export interface Secao {
  titulo: string;
  itens: Item[];
}

export const DEMO = 'https://infoscam.vercel.app';
export const REPO = 'https://github.com/laerciosimoes/pegafraude';
const blob = (path: string) => `${REPO}/blob/main/${path}`;

export const SECOES: Secao[] = [
  {
    titulo: 'Fases do briefing',
    itens: [
      {
        id: 'fase-1',
        titulo: '1. Protocolo: página “isto é oficial?”, selo e código de sessão, roteiro de 30 min, mensagens falsas classificadas',
        status: 'feito',
        href: '/protocolo',
        evidencia: `Protocolo em 3 passos, selos IS-C-*, código ao vivo em /assessor, roteiro em /incidente e ${metricas.mensagens.maliciosos} mensagens maliciosas classificadas em /metricas.`,
      },
      {
        id: 'fase-2',
        titulo: '2. Serviço: API que verifica link, código ou carteira contra o registro assinado',
        status: 'feito',
        href: '/verificar',
        evidencia: 'POST /api/verificar confere links, CNPJ, Pix, carteiras, códigos e comunicados contra o registro Ed25519 v3 (com revogação e anti-rollback); POST /api/investigar (/investigacao) cruza o CNPJ declarado com o destinatário real do Pix.',
      },
      {
        id: 'fase-3',
        titulo: '3. Laboratório: cópia própria do sistema vulnerável, 6 falhas demonstradas, corrigidas e testadas antes/depois',
        status: 'feito',
        href: '/laboratorio',
        evidencia: 'InfoScam Security Lab (packages/security-lab): 6 vulnerabilidades (LAB-01..LAB-06) na cópia isolada Aurora Ledger Bridge reproduzidas antes e bloqueadas depois com testes Vitest e execução ao vivo em /laboratorio. Complemento com aplicação real de terceiros: OWASP Juice Shop v19.2.1 (MIT), só em 127.0.0.1, com 4 falhas (IDOR, SQLi no login, sessão sem prazo e token sem assinatura, chave privada no código) exploradas antes e bloqueadas depois por pnpm lab (docs/laboratorio.md).',
      },
      {
        id: 'fase-4',
        titulo: '4. Carteira: decodificação e simulação de transação, classificação de risco, resumo humano',
        status: 'feito',
        href: '/carteira',
        evidencia: 'Decodifica approve, transfer, setApprovalForAll, permit e Permit2, com antes/depois e resumo da Lina.',
      },
      {
        id: 'fase-5',
        titulo: '5. Operação: rate limit, teste de sobrecarga, registro de tentativas suspeitas e alerta de incidente',
        status: 'feito',
        href: '/sentinel',
        evidencia: 'Limites por IP e por rota, log encadeado por hash com simulações isoladas (AUD-005), incidentes por denúncia (RF6) e teste de carga em docs/carga.md.',
      },
    ],
  },
  {
    titulo: 'Requisitos funcionais',
    itens: [
      {
        id: 'RF1',
        titulo: 'RF1. Verificar URL, código de mensagem, CNPJ, chave Pix ou endereço de carteira e responder em até 10 s',
        status: 'feito',
        href: '/verificar',
        evidencia: 'Caixa única; timeout de 3 s por consulta e orçamento de 8 s por requisição.',
      },
      {
        id: 'RF2',
        titulo: 'RF2. Responder OFICIAL somente quando o item constar no registro assinado, não revogado e assinatura válida',
        status: 'feito',
        href: '/oficial',
        evidencia: 'Fail-closed: assinatura inválida, rollback de versão, registro vencido ou item revogado nunca retornam OFICIAL; /oficial confere e simula falhas no navegador.',
      },
      {
        id: 'RF3',
        titulo: 'RF3. Para itens desconhecidos, devolver NÃO RECONHECIDO com os sinais de risco, em português',
        status: 'feito',
        href: '/verificar',
      },
      {
        id: 'RF4',
        titulo: 'RF4. Decodificar transação (função, parâmetros, contrato) e gerar resumo de 1 a 2 frases',
        status: 'feito',
        href: '/carteira',
      },
      {
        id: 'RF5',
        titulo: 'RF5. Classificar risco em baixo, atenção ou perigo, com justificativa',
        status: 'feito',
        href: '/investigacao',
        evidencia: 'Faixa e motivos em /verificar e /carteira; tabela de evidências em /investigacao; análise caso a caso e de erro em /metricas.',
      },
      {
        id: 'RF6',
        titulo: 'RF6. Permitir denúncia pelo investidor e abrir caso de incidente para a equipe',
        status: 'feito',
        href: '/verificar',
        evidencia: 'Botão “Reportar suspeita à equipe” em /verificar, /investigacao e /carteira chama POST /api/denunciar, mascara PII, gera protocolo DEN-* e abre incidente no Sentinel.',
      },
      {
        id: 'RF7',
        titulo: 'RF7. Publicar comunicados oficiais com assinatura verificável',
        status: 'feito',
        href: '/comunicados',
      },
      {
        id: 'RF8',
        titulo: 'RF8. Simular a transação (saldo e permissões antes e depois)',
        status: 'feito',
        href: '/carteira',
      },
    ],
  },
  {
    titulo: 'Requisitos não funcionais e de segurança',
    itens: [
      {
        id: 'nfr-desempenho',
        titulo: 'Desempenho: p95 abaixo de 10 s; consultas externas com timeout e cache curto',
        status: 'parcial',
        href: blob('docs/carga.md'),
        evidencia: 'p95 medido com pnpm carga; timeout de 3 s por consulta; /api/registro sem cache obsoleto (no-store).',
        falta: 'As consultas externas usam um mundo fictício (fixtures); provedores reais (RDAP/BrasilAPI) ficam atrás da interface WorldProvider para pós-MVP.',
      },
      {
        id: 'nfr-disponibilidade',
        titulo: 'Disponibilidade: limite por IP e por chave; degradação segura (nunca “oficial” se uma fonte cair)',
        status: 'feito',
        href: '/sentinel',
        evidencia: 'Limite por IP e global por rota; fallback em memória; vereditos fail-closed.',
      },
      {
        id: 'nfr-integridade',
        titulo: 'Integridade: chave privada fora do código; rotação, anti-rollback e revogação documentadas',
        status: 'feito',
        href: '/oficial',
        evidencia: 'Chave privada apenas via variável de ambiente; registro v3 com lista `revoked[]`, proteção anti-rollback (`PINNED_MIN_VERSION` e a maior versão já vista pelo navegador), chave vazada recusada (`REVOKED_KIDS`) e verificação no navegador em /oficial.',
      },
      {
        id: 'nfr-entrada',
        titulo: 'Entrada: validação e normalização de todo dado recebido; consultas parametrizadas; saída escapada',
        status: 'feito',
        href: blob('packages/core/src/request.ts'),
        evidencia: 'Esquemas zod com limites de tamanho, normalização NFKC, consultas parametrizadas validadas no LAB-02 e saída escapada pelo React.',
      },
      {
        id: 'nfr-acesso',
        titulo: 'Acesso: senhas com hash forte e salt, sessões com expiração e revogação, MFA no painel admin',
        status: 'feito',
        href: '/laboratorio',
        evidencia: 'Implementado e testado no InfoScam Security Lab (LAB-03, LAB-04, LAB-05): scrypt + salt, expiração/revogação por jti e TOTP obrigatório para operações admin.',
      },
      {
        id: 'acesso-contas',
        titulo: 'Avaliação sem barreira (Edital 9.2-A(d)) + Perfis Demo 1-clique e RBAC',
        status: 'feito',
        href: '/entrar',
        evidencia: 'Demo aberta direto no navegador sem login obrigatório, com troca de papel Demo em 1 clique no cabeçalho (Investidor / Assessor / Analista SOC) e Clerk opcional.',
      },
      {
        id: 'nfr-privacidade',
        titulo: 'Privacidade (LGPD): não armazenar mais que o necessário; mascarar documentos nos logs',
        status: 'feito',
        href: '/sentinel',
        evidencia: 'IP só como HMAC, texto digitado nunca guardado, CPF, CNPJ, senhas e e-mail mascarados nos eventos e no LAB-06.',
      },
      {
        id: 'nfr-auditoria',
        titulo: 'Auditoria: registro imutável de eventos, laudos SHA-256 e auditoria da auditoria documentada',
        status: 'feito',
        href: '/sentinel',
        evidencia: 'Log encadeado por hash SHA-256 com simulações isoladas, laudos SHA-256 em /investigacao e relatório completo em docs/auditoria-da-auditoria.md.',
      },
      {
        id: 'qualidade',
        titulo: 'Qualidade medida: conjunto de casos publicado; detecção ≥ 90% e falsos positivos ≤ 2%',
        status: 'feito',
        href: '/metricas',
      },
    ],
  },
  {
    titulo: 'Checklist de entrega',
    itens: [
      {
        id: 'entrega-repo',
        titulo: 'Repositório público',
        status: 'feito',
        href: REPO,
      },
      {
        id: 'entrega-demo',
        titulo: 'Demo pública no navegador, sem instalar nada e sem cadastro/login obrigatório',
        status: 'feito',
        href: '/',
        evidencia: 'Abre direto no navegador, sem instalar nada e sem exigir criação de conta ou login externo.',
      },
      {
        id: 'entrega-video',
        titulo: 'Vídeo de pitch de até 3 minutos',
        status: 'parcial',
        href: blob('docs/roteiro-video-3min.md'),
        evidencia: 'Roteiro cena a cena atualizado para o InfoScam pronto.',
        falta: 'Gravar o vídeo final de até 3 min, publicar o link público e inserir em hacklabglina.com/times.',
      },
      {
        id: 'entrega-licencas',
        titulo: 'Só licenças permissivas, declaradas (nada copyleft) + arquivo LICENSE MIT',
        status: 'feito',
        href: blob('LICENSE'),
      },
      {
        id: 'entrega-ia',
        titulo: 'Uso de IA declarado',
        status: 'feito',
        href: `${blob('README.md')}#declaração-de-uso-de-ia`,
      },
      {
        id: 'entrega-formulario',
        titulo: 'Todos os campos de “Meu projeto” preenchidos em hacklabglina.com/times',
        status: 'pendente',
        falta: 'Submeter até 04/12/2026, 23h59 (Brasília), após merge/deploy final e gravação do pitch.',
      },
    ],
  },
];

export const ROTULO: Record<Status, string> = { feito: 'feito', parcial: 'parcial', pendente: 'pendente' };
