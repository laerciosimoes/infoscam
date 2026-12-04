# Roteiro do vídeo pitch · InfoScam

Hacklab GLINA 2026 · Desafio 10 "Não caia no golpe nem deixe invadir" · Equipe InfoScam

Duração-alvo: 2min50s (limite: 3 minutos). As falas somam cerca de 340 palavras (~2min20s em leitura normal); o restante é tempo para os cliques da demonstração ao vivo em `https://infoscam.vercel.app`.

## 0:00–0:10 · Abertura
TELA: slide 1 (capa) ou página inicial `https://infoscam.vercel.app`
FALA: Somos a equipe InfoScam. O InfoScam ajuda o investidor a conferir quem enviou uma mensagem e o que uma assinatura permitiria. Se um canal for comprometido, mostra como a equipe reage e como isso afeta a próxima consulta.

## 0:10–0:25 · Problema
TELA: slide 2
FALA: O golpe raramente quebra a blockchain. Ele ataca o que está em volta: a mensagem falsa que chega ao investidor e o servidor que escreve na rede. O investidor não consegue saber o que é oficial, e a infraestrutura pode ser invadida.

## 0:25–0:40 · Solução
TELA: slide 3
FALA: O InfoScam coloca uma verificação antes de cada decisão. Antes de confiar, conferir se o canal é oficial. Antes de autorizar, entender o que a assinatura permite. E, na instituição, impedir que a API aceite abuso e conter canais comprometidos.

## 0:40–1:05 · Demo 01: Verificar ("Isto é oficial?")
TELA: `https://infoscam.vercel.app/` → clique em **Usar um exemplo** → escolha **Link de resgate recebido por mensagem** (ou em **Mais exemplos**, **Mensagem citando marca e CNPJ reais com link externo**) → clique em **Verificar**. Mostre o destaque em vermelho (`-resgate`) comparando **Recebido** vs. **Registrado** (e, no caso real, a linha `Consultado em…`).
FALA: A base é um registro oficial assinado com Ed25519, com revogação e proteção contra versões antigas. Escolher um exemplo apenas preenche o campo para a pessoa revisar antes de consultar. Ao clicar em Verificar, a Lina destaca exatamente o trecho diferente do domínio oficial — ou consulta o domínio no RDAP e o CNPJ na Receita ao vivo, mostrando a fonte de cada achado. O que não está no registro é "não reconhecido", nunca "golpe" sem prova.

## 1:05–1:25 · Demo 02: Assinatura Web3 ("O que muda se eu assinar?")
TELA: clique em **02 Assinatura Web3** (`/carteira`) → selecione **Autorização de gasto** → clique em **Simular assinatura**. Mostre a tabela **Antes / Depois** (`Saldo agora: 1.250 USDC → 1.250 USDC` e `Permissão de gasto: nenhuma → ilimitado`) e a explicação da Lina.
FALA: Muitas perdas acontecem numa assinatura que a pessoa não entende. O tradutor prepara a solicitação e, ao simular, mostra duas linhas claras: o saldo agora continua igual, mas a permissão de gasto mudaria para ilimitada. A Lina explica em português simples com regras fixas: nenhuma IA decide nada em tempo de execução.

## 1:25–1:55 · Demo 03 e 04: Laboratório e Resposta em 30 min
TELA: clique em **03 Laboratório** (`/laboratorio`) → no caso **Ordens de terceiros**, clique em **Conferir a correção** (mostrando **Resultado de referência** vs. **Resultado desta sessão**). Em seguida clique em **Ver resposta ao incidente →** (`/incidente`) → clique em **Simular contenção** → clique em **Conferir o canal após a contenção (IS-482913) →** → clique em **Verificar**.
FALA: Do lado da infraestrutura, o laboratório separa a evidência de referência da execução ao vivo nesta sessão, com seis falhas ordenadas por gravidade. Quando um incidente acontece, a equipe simula a contenção em 30 minutos, suspende o código suspeito e fecha o ciclo no Verificador: o investidor passa a ver imediatamente "Canal revogado".

## 1:55–2:15 · Validação
TELA: `/metricas` ou slide 10
FALA: Medimos o motor com 81 casos de calibração: detectou 27 de 27 casos maliciosos, com 1 falso positivo em 54 legítimos, dentro das metas declaradas. E publicamos à parte onde o motor ainda erra e qual a consequência de cada erro.

## 2:15–2:45 · Fechamento
TELA: slide 12 ou `/checklist`
FALA: Confiança por evidência criptográfica, veredito determinístico no navegador, sem instalar nada e sem cadastro. O código está no GitHub com licenças permissivas e declaração completa de IA. Teste agora em `infoscam.vercel.app`. Obrigado.

## Dicas de gravação
- Antes de gravar, deixe o site em **Investidor** (e, se quiser mostrar a visão técnica rapidamente, clique em **SOC e Engenharia** no cabeçalho para exibir o modo técnico).
- Depois de gravar ou demonstrar o passo 4, clique em **Restaurar operação normal** no banner de contingência para deixar a demo limpa.
- Publique o vídeo como "Não listado" e confira que o link abre em aba anônima antes de enviar.
