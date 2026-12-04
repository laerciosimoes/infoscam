# Roteiro do vídeo pitch · InfoScam

Hacklab GLINA 2026 · Desafio 10 "Não caia no golpe nem deixe invadir" · Equipe InfoScam

Duração-alvo: 2min50s (limite do edital: 3 minutos). As falas somam cerca de 340 palavras, uns 2min20s em leitura normal; o resto é tempo para os cliques da demonstração. Cada bloco diz o que aparece na tela (TELA) e o que falar (FALA). Os slides são os do deck do pitch; as demonstrações usam https://infoscam.vercel.app.

## 0:00–0:10 · Abertura
TELA: slide 1 (capa)
FALA: Somos a equipe InfoScam, no Desafio 10: não cair no golpe nem deixar invadir. Nosso propósito é transformar a confiança digital em algo verificável.

## 0:10–0:25 · Problema
TELA: slide 2
FALA: O golpe raramente quebra a blockchain. Ele ataca o que está em volta: a mensagem falsa que chega ao investidor e o servidor que escreve na rede. O investidor não consegue saber o que é oficial, e a infraestrutura pode ser invadida.

## 0:25–0:40 · Solução
TELA: slide 3
FALA: O InfoScam coloca uma verificação antes de cada decisão. Antes de confiar, conferir se o canal é oficial. Antes de autorizar, entender o que a transação faz. E, na instituição, impedir que a API aceite abuso.

## 0:40–1:05 · Demo: Isto é oficial?
TELA: infoscam.vercel.app/verificar. Escolha "Golpe com marca e CNPJ reais" e clique em Verificar no Manifesto. Mostre o resultado e a linha "Consultado em…".
FALA: A base é um registro oficial assinado com Ed25519, com revogação e proteção contra versões antigas. Aqui, um site usa o nome do Nubank num domínio que não é dele. O motor confere no registro, consulta o domínio no RDAP e o CNPJ na Receita ao vivo, e mostra a fonte de cada achado. O que não está no registro é "não reconhecido", nunca "golpe" sem prova.

## 1:05–1:25 · Demo: Tradutor Web3
TELA: /carteira. Escolha "Aprovação ilimitada" e mostre o antes e depois e o texto da Lina.
FALA: Muitas perdas acontecem numa assinatura que a pessoa não entende. O tradutor decodifica o pedido da carteira e mostra o saldo e as permissões antes e depois. A Lina explica em português simples, com textos fixos: nenhuma IA decide nada em tempo de execução.

## 1:25–1:50 · Demo: Laboratório e disjuntor
TELA: /laboratorio. Rode uma falha na versão vulnerável e na corrigida; depois clique em "Simular ataque DDoS (60 req)".
FALA: Do lado da infraestrutura, a API vulnerável e a corrigida ficam lado a lado, com seis falhas ordenadas por gravidade. Exploradas antes, bloqueadas depois. Numa rajada de ataque, o disjuntor bloqueia, revoga o código exposto e abre o roteiro de resposta em 30 minutos.

## 1:50–2:10 · Validação
TELA: slide 10
FALA: Medimos o motor com 81 casos. Detectou 27 de 27 golpes, com 1 falso positivo em 54 legítimos, dentro das metas que declaramos antes. E publicamos onde o motor ainda erra, com a consequência de cada erro.

## 2:10–2:30 · Diferenciais
TELA: slide 11
FALA: Confiança por evidência criptográfica, não por palpite. Veredito determinístico e auditável. As duas frentes do desafio, investidor e infraestrutura. E tudo no navegador, sem instalar nada, com código aberto.

## 2:30–2:45 · Fechamento
TELA: slide 12
FALA: Teste agora em infoscam.vercel.app, sem cadastro. O código está no GitHub, e declaramos o uso de IA no desenvolvimento. Obrigado.

## Dicas de gravação
- Antes de gravar, deixe abertos o deck e as abas /verificar, /carteira e /laboratorio, já com o acesso demo, para não perder tempo carregando página.
- No macOS, Cmd+Shift+5 e "Gravar a tela inteira", com o microfone ativado em "Opções".
- Se passar de 3 minutos, corte o bloco "Diferenciais" (2:10–2:30): o restante se sustenta sem ele.
- Publique no YouTube como "Não listado" e confira que o link abre numa aba anônima antes de colar no formulário de entrega.
