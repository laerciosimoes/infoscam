# Roteiro do vídeo de pitch (até 3:00)

InfoScam, Hacklab GLINA 2026, Desafio 10. Gravação de tela no navegador, com narração. Tudo abre direto no navegador sem login obrigatório nem instalação, e o acesso aos perfis demo (`Investidor`, `Assessor`, `Analista SOC`) funciona em 1 clique no cabeçalho.

| # | Tempo | Tela | Narração (falar) |
|---|-------|------|------------------|
| 1 | 0:00–0:15 | `/` (topo da página inicial), clicando em "Entrar como analista demo (1 clique)" ou abrindo direto | "Chega uma mensagem em nome da sua corretora: um link, um Pix, um 'assessor' ligando. Em 10 segundos, como saber se é oficial? E como o sistema que escreve na blockchain se protege de quem tenta invadir?" |
| 2 | 0:15–0:30 | Rolar até "Três momentos" e "Cinco módulos" | "O InfoScam transforma a confiança digital em algo verificável, em três momentos: antes de confiar, antes de autorizar e antes de registrar — com os módulos Trust, Shield, Guardian, SafeSign, Sentinel e nosso Security Lab." |
| 3 | 0:30–1:05 | `/verificar` + `/investigacao`: testar "Mensagem de golpe", "Domínio revogado" e cruzamento CNPJ x Pix | "Colo a mensagem inteira. Cada link, CNPJ, Pix e carteira é conferido contra o registro oficial v3 assinado com Ed25519 e proteção anti-rollback. Canais falsos ou revogados são bloqueados na hora, a Lina explica em português e o investidor pode denunciar com um clique abrindo protocolo no Sentinel." |
| 4 | 1:05–1:25 | `/oficial` (simular falha/rollback) + `/assessor` (código ao vivo `IS-`) | "Em /oficial, o próprio navegador confere a assinatura Ed25519 e recusa qualquer tentativa de adulteração ou rollback. E no app do assessor, códigos temporários IS- de 6 dígitos combatem golpes de voz clonada." |
| 5 | 1:25–1:50 | `/carteira`: clicar "Aprovação ilimitada" e mostrar antes/depois | "Antes de autorizar, o SafeSign traduz transações para português. Aqui, uma aprovação ilimitada de USDC para endereço fora do registro: a simulação mostra o risco antes da assinatura." |
| 6 | 1:50–2:25 | `/sentinel` ("Simular força bruta") + `/laboratorio` ("Executar testes Antes vs. Depois ao vivo") | "Antes de registrar, o Sentinel aplica rate limit, log encadeado por hash com simulações isoladas e roteiro de 30 minutos. E no InfoScam Security Lab reproduzimos e corrigimos 6 vulnerabilidades reais — IDOR, injeção, segredo hardcoded, sessão expirada, força bruta e vazamento em logs — com testes automatizados antes e depois." |
| 7 | 2:25–2:45 | `/metricas`, depois `/checklist` | "A qualidade é medida: mais de 70 casos testados com 100% de detecção, falsos positivos dentro da meta de 2% e análise transparente de casos-limite. Todas as fases e requisitos do D-10 estão entregues e ligados no checklist." |
| 8 | 2:45–3:00 | Voltar à página inicial `/` | "InfoScam: transformar a confiança digital em algo verificável. Código aberto sob licença MIT e demo imediata no navegador." |

Total: 3:00.
