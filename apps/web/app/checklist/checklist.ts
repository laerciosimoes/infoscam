/**
 * D-10 delivery checklist: every briefing requirement (docs/PegaFraude_Hacklab_GLINA.pdf) and the
 * submission rules, each with an honest status. `feito` needs a link that proves it; `parcial` and
 * `pendente` need one line saying what is missing. packages/core/test/checklist.test.ts checks
 * both, and that every internal link points to a page or file that exists.
 */

import metricas from '../metricas/metricas.json';

export type Status = 'feito' | 'parcial' | 'pendente';

export interface Item {
  id: string;
  titulo: string;
  status: Status;
  /** Where the evaluator sees it working: an app route ("/x"), the production demo or a file in this repo on GitHub. */
  href?: string;
  /** What exists today (short). */
  evidencia?: string;
  /** What is missing (required unless feito). */
  falta?: string;
}

export interface Secao {
  titulo: string;
  itens: Item[];
}

export const DEMO = 'https://pegafraude.vercel.app';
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
        evidencia: `Protocolo em 3 passos, selos de comunicados, código ao vivo em /assessor, roteiro em /incidente e ${metricas.mensagens.maliciosos} mensagens maliciosas classificadas em /metricas.`,
      },
      {
        id: 'fase-2',
        titulo: '2. Serviço: API que verifica link, código ou carteira contra o registro assinado',
        status: 'feito',
        href: '/verificar',
        evidencia: 'POST /api/verificar confere links, CNPJ, Pix, carteiras, códigos de sessão e comunicados contra o registro Ed25519; POST /api/investigar (/investigacao) cruza o CNPJ declarado com o destinatário real do Pix.',
      },
      {
        id: 'fase-3',
        titulo: '3. Laboratório: cópia própria do sistema vulnerável, 3 ou mais falhas demonstradas, corrigidas e testadas',
        status: 'feito',
        href: blob('docs/laboratorio.md'),
        evidencia: 'Sem pacote publicado pela organização, usamos uma aplicação de treino substituta, como prevê o material de apoio: OWASP Juice Shop v19.2.1 (MIT), só em 127.0.0.1. Quatro falhas da matriz de ameaças (outro perfil/IDOR, entrada não validada/SQLi, sessão sem prazo e token sem assinatura, chave privada no código) com reprodução, impacto, causa, correção e teste de regressão. pnpm lab roda o mesmo teste antes e depois e grava docs/laboratorio-resultados.md com a versão examinada.',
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
        evidencia: 'Limites por IP e por rota, log encadeado por hash compartilhado entre instâncias, incidentes com webhook e teste de carga em docs/carga.md.',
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
        titulo: 'RF2. Responder OFICIAL somente quando o item constar no registro assinado e a assinatura for válida',
        status: 'feito',
        href: '/oficial',
        evidencia: 'Fail-closed: assinatura inválida ou registro vencido vira “não foi possível confirmar”; /oficial confere a assinatura no navegador.',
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
        evidencia:
          'Faixa e motivos em /verificar e /carteira; na visão do analista (/investigacao), tabela de evidências com fonte e severidade de cada sinal; resultado de cada caso do conjunto em /metricas.',
      },
      {
        id: 'RF6',
        titulo: 'RF6. Permitir denúncia pelo investidor e abrir caso de incidente para a equipe',
        status: 'pendente',
        falta: 'Ainda não há botão de denúncia: hoje só o Sentinel abre incidentes (a partir de ataques à API), e o roteiro de /incidente é seguido pela equipe.',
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
        evidencia: 'p95 medido com pnpm carga; timeout de 3 s por consulta.',
        falta: 'As consultas externas usam um mundo fictício (fixtures); RDAP/BrasilAPI reais e o cache curto ainda não existem.',
      },
      {
        id: 'nfr-disponibilidade',
        titulo: 'Disponibilidade: limite por IP e por chave; degradação segura (nunca “oficial” se uma fonte cair)',
        status: 'feito',
        href: '/sentinel',
        evidencia: 'Limite por IP e global por rota; se o Redis cair, contadores locais; vereditos continuam fail-closed.',
      },
      {
        id: 'nfr-integridade',
        titulo: 'Integridade: chave privada fora do código, em cofre de segredos; rotação e revogação documentadas',
        status: 'parcial',
        href: blob('README.md'),
        evidencia: 'A chave só entra por variável de ambiente. Troca e revogação de chave vazada documentadas em “Se a chave privada vazar” (REVOKED_KIDS: registro assinado por chave revogada nunca é aceito) e itens revogados no registro (revogados), com testes.',
        falta: 'Falta um cofre de segredos dedicado (KMS/HSM) para a chave de assinatura.',
      },
      {
        id: 'nfr-entrada',
        titulo: 'Entrada: validação e normalização de todo dado recebido; consultas parametrizadas; saída escapada',
        status: 'feito',
        href: blob('packages/core/src/request.ts'),
        evidencia: 'Esquemas zod com limites de tamanho, normalização NFKC, sem SQL, saída escapada pelo React.',
      },
      {
        id: 'nfr-acesso',
        titulo: 'Acesso: senhas com hash forte e salt, sessões com expiração, MFA no painel de administração',
        status: 'pendente',
        falta: 'As contas da demo ficam no Clerk (hash de senha e expiração de sessão são dele; veja “Controle de acesso”), mas não há painel de administração nem MFA exigido; o requisito vale para o sistema do laboratório (fase 3), ainda não recebido.',
      },
      {
        id: 'acesso-contas',
        titulo: 'Controle de acesso: cadastro aberto, sessão obrigatória fora da página inicial e acesso demo em 1 clique',
        status: 'feito',
        href: '/criar-conta',
        evidencia:
          'Contas no Clerk (cadastro aberto, em português); apps/web/proxy.ts exige sessão em toda página e API, menos /, /entrar, /criar-conta, /api/registro e /api/demo; sem sessão, páginas vão para /entrar e APIs respondem 401. O botão “Entrar como analista demo (1 clique)” entra sem senha com um ticket do Clerk de 5 minutos.',
      },
      {
        id: 'nfr-privacidade',
        titulo: 'Privacidade (LGPD): não armazenar mais que o necessário; mascarar documentos nos logs',
        status: 'feito',
        href: '/sentinel',
        evidencia: 'IP só como HMAC, texto digitado nunca guardado, CPF, CNPJ e e-mail mascarados nos eventos.',
      },
      {
        id: 'nfr-auditoria',
        titulo: 'Auditoria: registro imutável de cada veredito e de cada alteração no registro oficial',
        status: 'parcial',
        href: '/sentinel',
        evidencia: 'Tentativas suspeitas ficam num log encadeado por hash; cada versão do registro é assinada; cada laudo de /investigacao traz uma impressão digital (SHA-256) que mostra se o JSON foi alterado depois de emitido (não é uma assinatura), com a versão e a chave do registro.',
        falta: 'Os vereditos comuns não entram no log, e o hash do registro ainda não é ancorado na rede de teste.',
      },
      {
        id: 'qualidade',
        titulo: 'Qualidade medida: conjunto de casos publicado; detecção de pelo menos 90% e no máximo 2% de falsos positivos',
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
        titulo: 'Demo pública no navegador, sem instalar nada e sem login ou conta do avaliador (acesso de teste embutido)',
        status: 'feito',
        href: DEMO,
        evidencia: 'Abre no navegador, sem instalar nada. O site tem contas, mas o acesso de teste é embutido: “Entrar como analista demo (1 clique)” na página inicial entra sem senha, sem cadastro e sem conta própria.',
      },
      {
        id: 'entrega-video',
        titulo: 'Vídeo de pitch de até 3 minutos',
        status: 'parcial',
        href: blob('docs/roteiro-video-3min.md'),
        evidencia: 'Roteiro cena a cena pronto.',
        falta: 'Falta gravar, publicar e colar o link no formulário.',
      },
      {
        id: 'entrega-licencas',
        titulo: 'Só licenças permissivas, declaradas (nada copyleft)',
        status: 'feito',
        href: `${blob('README.md')}#licenças`,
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
        falta: 'Preencher até 04/12/2026, 23h59 (Brasília), com o link do vídeo.',
      },
    ],
  },
];

export const ROTULO: Record<Status, string> = { feito: 'feito', parcial: 'parcial', pendente: 'pendente' };
