# Roteiro do vídeo de pitch (até 3:00)

PegaFraude, Hacklab GLINA 2026, Desafio 10. Gravação de tela no navegador, com narração. Tudo acontece na demo
de produção, **https://pegafraude.vercel.app**. O site tem contas, mas o acesso de teste é embutido, e a cena 1 mostra
isso: grave a cena 1 numa janela anônima (sem sessão) e clique **"Entrar como analista demo (1 clique)"** na tela
(sem senha, sem cadastro). Para as cenas 2 a 8, na janela normal, entre antes pelo mesmo botão, abra as páginas
abaixo em abas, nessa ordem, e espere cada uma carregar. Abra também `https://pegafraude.vercel.app/api/sentinel/eventos` e confira
`"armazenamentoEventos": "upstash"` (log compartilhado entre os servidores); se aparecer `"memoria"`, corte da
cena 6 a frase "Recarrego…", porque o incidente pode sumir ao recarregar.

| # | Tempo | Tela | Narração (falar) |
|---|-------|------|------------------|
| 1 | 0:00–0:15 | `https://pegafraude.vercel.app` (topo da página inicial, Lina dando oi), em janela anônima; nos últimos 3 s, clicar "Entrar como analista demo (1 clique)" e mostrar que já entra, sem senha | "Chega uma mensagem em nome da sua corretora: um link, um Pix, um 'assessor' ligando. Em 10 segundos, como saber se é oficial? E como o sistema que escreve na blockchain se protege de quem tenta invadir?" |
| 2 | 0:15–0:30 | Rolar até "Três momentos" e "Cinco módulos" | "O PegaFraude transforma a confiança digital em algo verificável, em três momentos: antes de confiar, antes de autorizar e antes de registrar. São cinco módulos: Trust, Shield, Guardian, SafeSign e Sentinel." |
| 3 | 0:30–1:05 | `https://pegafraude.vercel.app/verificar`: clicar "Mensagem de golpe", depois "Verificar"; em seguida "Link oficial" e "Verificar" | "Colo a mensagem inteira. Cada link, CNPJ, Pix e carteira é conferido contra o registro oficial da empresa, assinado com Ed25519. Este link não está no registro: NÃO RECONHECIDO, risco perigo, e a Lina explica em português o que fazer. Já o link oficial volta OFICIAL, porque está no registro e a assinatura confere. Na dúvida, o sistema nunca diz 'oficial'." |
| 4 | 1:05–1:30 | `https://pegafraude.vercel.app/protocolo`, depois `https://pegafraude.vercel.app/assessor` (código ao vivo) | "O protocolo 'Isto é oficial?' ensina três passos: não clique, cole no verificador e, na ligação, peça o código de sessão. O assessor de verdade vê um código que muda a cada 5 minutos no app oficial; um golpista não consegue gerar esse código." |
| 5 | 1:30–1:55 | `https://pegafraude.vercel.app/carteira`: clicar "Aprovação ilimitada" e mostrar o antes/depois | "Antes de autorizar, o SafeSign traduz a transação. Aqui, uma aprovação ilimitada: você deixaria este endereço gastar todo o seu USDC, para sempre. A simulação mostra o saldo e as permissões antes e depois. Perigo, e a Lina diz por quê." |
| 6 | 1:55–2:25 | `https://pegafraude.vercel.app/sentinel`: clicar "Simular força bruta"; recarregar a página | "Antes de registrar, o Sentinel defende a própria aplicação: limite de requisições em toda API, log de tentativas suspeitas encadeado por hash, sem IP nem texto digitado, e alerta de incidente. Simulo uma força bruta em códigos de sessão: abre um incidente de gravidade alta, com o roteiro de resposta dos primeiros 30 minutos. Recarrego: o mesmo incidente continua lá, porque o log é compartilhado entre os servidores." |
| 7 | 2:25–2:45 | `https://pegafraude.vercel.app/metricas`, depois `https://pegafraude.vercel.app/checklist` | "A qualidade é medida, não prometida: o motor roda sobre todos os casos legítimos e maliciosos, mensagens e transações, e publica detecção, falsos positivos e o resultado caso a caso. O checklist mostra cada requisito do desafio com o link onde ele funciona, e o que ainda falta." |
| 8 | 2:45–3:00 | Voltar a `https://pegafraude.vercel.app` | "PegaFraude: verifique antes de agir. Código aberto, licenças permissivas, e o acesso demo entra em 1 clique. Acesse pegafraude.vercel.app." |

Total: 3:00.

## Dicas de gravação

- Narração em ritmo calmo: o texto de cada cena cabe no tempo lendo devagar. Se passar, corte a segunda frase da
  cena 3 ou da cena 6, nunca o final.
- Mostre os números da cena 7 como aparecem na página na hora da gravação (eles vêm do teste); não os leia de cor.
- Cena 6: só diga "Recarrego: o mesmo incidente continua lá…" se `/api/sentinel/eventos` mostrou
  `"armazenamentoEventos": "upstash"` antes de gravar; com `"memoria"`, corte essa frase.
- Não grave URLs de preview (elas pedem login da Vercel); só `https://pegafraude.vercel.app`.
- Os dados são fictícios ("Aurora Investimentos S.A."); se perguntarem, diga isso no vídeo ou na descrição.
