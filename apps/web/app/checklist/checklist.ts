/**
 * Controls and requirements traceability matrix for InfoScam.
 * `feito` requires a working route or repository file; `parcial` states external provider notes.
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
export const REPO = 'https://github.com/laerciosimoes/infoscam';
const blob = (path: string) => `${REPO}/blob/main/${path}`;

export const SECOES: Secao[] = [
  {
    titulo: 'Fluxos e capacidades principais',
    itens: [
      {
        id: 'fase-1',
        titulo: '1. Protocolo antifraude: verificação em 3 passos, selos, código TOTP de assessor, roteiro de 30 min e taxonomia de golpes',
        status: 'feito',
        href: '/protocolo',
        evidencia: `Protocolo em 3 passos, selos IS-C-*, código ao vivo em /assessor, roteiro em /incidente e ${metricas.mensagens.maliciosos} mensagens maliciosas classificadas em /metricas.`,
      },
      {
        id: 'fase-2',
        titulo: '2. Serviço de verificação: API para links, códigos, CNPJ, Pix e carteiras contra registro Ed25519 assinado',
        status: 'feito',
        href: '/verificar',
        evidencia: 'POST /api/verificar confere links, CNPJ, Pix, carteiras, códigos e comunicados contra o registro Ed25519 v3 (com revogação e anti-rollback); POST /api/investigar (/investigacao) cruza o CNPJ declarado com o destinatário real do Pix.',
      },
      {
        id: 'fase-3',
        titulo: '3. Laboratório de segurança: 6 vulnerabilidades reproduzidas, corrigidas e validadas antes/depois na bridge off-chain',
        status: 'feito',
        href: '/laboratorio',
        evidencia: 'Na demo pública (/laboratorio), simulação didática estritamente em memória sobre dados sintéticos (Aurora Ledger Bridge, 6 falhas LAB-01..LAB-06, sem expor sistema real na internet). Em complemento exclusivamente local (127.0.0.1 via pnpm lab, item 4.5), aplicação de treino substituta OWASP Juice Shop v19.2.1 (MIT) com 4 falhas (IDOR, SQLi no login, sessão sem prazo/alg:none, chave privada no código) exploradas antes e bloqueadas depois (docs/laboratorio.md).',
      },
      {
        id: 'fase-4',
        titulo: '4. Proteção de carteira: decodificação ABI/EIP-712, simulação antes/depois e classificação de risco',
        status: 'feito',
        href: '/carteira',
        evidencia: 'Decodifica approve, transfer, setApprovalForAll, permit e Permit2, com simulação de saldos/permissões antes/depois e resumo em linguagem clara.',
      },
      {
        id: 'fase-5',
        titulo: '5. Operação defensiva: rate limit, teste de carga, cadeia de logs SHA-256 e gestão de incidentes',
        status: 'feito',
        href: '/sentinel',
        evidencia: 'Limites por IP e por rota, log encadeado por hash com simulações isoladas em buffer separado, incidentes por denúncia e teste de carga em docs/carga.md.',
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
        status: 'feito',
        href: blob('docs/carga.md'),
        evidencia:
          'p95 medido com pnpm carga; timeout de 3 s por consulta; consultas reais (RDAP, BrasilAPI com OpenCNPJ de reserva) com cache de 6 h em memória; /api/registro sem cache obsoleto (no-store).',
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
        titulo: 'Acesso imediato de demonstração + Perfis operacionais 1-clique e RBAC',
        status: 'feito',
        href: '/',
        evidencia: 'Demonstração aberta em aba anônima sem login obrigatório, com alternância em 1 clique no cabeçalho (Modo Investidor / Modo SOC) e autenticação Clerk opcional.',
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
        titulo: 'Integridade de logs e laudos: registro encadeado de eventos e trilha SHA-256 verificável',
        status: 'feito',
        href: '/sentinel',
        evidencia: 'Log encadeado por hash SHA-256 com simulações isoladas, laudos SHA-256 canônicos em /investigacao e evidências do laboratório em docs/relatorio-laboratorio.md.',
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
    titulo: 'Governança, licenciamento e publicação',
    itens: [
      {
        id: 'entrega-repo',
        titulo: 'Código-fonte versionado no GitHub',
        status: 'feito',
        href: REPO,
      },
      {
        id: 'entrega-demo',
        titulo: 'Aplicação web funcional sem instalação local nem cadastro obrigatório',
        status: 'feito',
        href: '/',
        evidencia: 'Abre direto no navegador, sem instalar nada e sem exigir criação de conta ou login externo.',
      },
      {
        id: 'entrega-licencas',
        titulo: 'Licenciamento permissivo (MIT, zero copyleft no runtime/bundle) + arquivo LICENSE e tabela de dev tools',
        status: 'feito',
        href: blob('LICENSE'),
        evidencia: 'Todas as dependências de produção são permissivas (MIT/Apache-2.0/BSD/ISC/0BSD/SIL OFL), com sharp bloqueado em pnpm-workspace.yaml. Ferramentas usadas apenas em dev/testes locais (incluindo vitest/vite com lightningcss MPL-2.0) não integram o bundle e estão declaradas no README.',
      },
      {
        id: 'entrega-ia',
        titulo: 'Transparência e uso supervisionado de IA declarados no README',
        evidencia: 'Ferramentas nomeadas no README (Claude Code da Anthropic, ChatGPT da OpenAI e Google Antigravity / Gemini do Google), com finalidade de cada uma e conformidade com os termos de uso (item 9.4); o produto não usa IA em tempo de execução.',
        status: 'feito',
        href: `${blob('README.md')}#declaração-de-uso-de-ia`,
      },
    ],
  },
];

export const ROTULO: Record<Status, string> = { feito: 'feito', parcial: 'parcial', pendente: 'pendente' };
