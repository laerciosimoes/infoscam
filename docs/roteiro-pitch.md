# Roteiro do vídeo pitch · InfoScam

Hacklab GLINA 2026 · Desafio 10 "Não caia no golpe nem deixe invadir" · Equipe InfoScam

Duração-alvo: 2min50s (limite: 3 minutos). As falas somam cerca de 340 palavras (~2min20s em leitura normal); o restante é tempo para os cliques da demonstração ao vivo em `https://infoscam.vercel.app`.

## 0:00–0:10 · Abertura
TELA: slide 1 (capa) ou `https://infoscam.vercel.app` (área **Investidor · Verificar mensagem**)
FALA: Somos a equipe InfoScam. O InfoScam ajuda o investidor a conferir quem enviou uma mensagem e o que uma assinatura permitiria. Se um canal for comprometido, mostra como a equipe reage e como isso afeta a próxima consulta.

## 0:10–0:25 · Problema
TELA: slide 2
FALA: O golpe raramente quebra a blockchain. Ele ataca o que está em volta: a mensagem falsa que chega ao investidor e o servidor que escreve na rede. O investidor não consegue saber o que é oficial, e a infraestrutura pode ser invadida.

## 0:25–0:40 · Solução
TELA: slide 3
FALA: O InfoScam separa a jornada em duas áreas claras: a área do Investidor, antes de confiar e antes de autorizar, e a área da Equipe de segurança, para corrigir falhas no servidor e conter canais comprometidos.

## 0:40–1:05 · Demo 01: Investidor · Verificar mensagem
TELA: `https://infoscam.vercel.app/` → clique em **Usar um exemplo** → escolha **Link de resgate recebido por mensagem** (ou em **Mais exemplos**, **Mensagem citando marca e CNPJ reais com link externo**) → clique em **Verificar**. Mostre o destaque em vermelho (`-resgate`) comparando **Recebido** vs. **Registrado** (e, no caso real, a fonte em **Fontes consultadas**).
FALA: A base é um registro oficial assinado com Ed25519, com revogação e proteção contra versões antigas. Escolher um exemplo apenas preenche o campo para a pessoa revisar antes de consultar. Ao clicar em Verificar, a Lina destaca exatamente o trecho diferente do domínio oficial — ou consulta o domínio no RDAP e o CNPJ na Receita, mostrando a fonte de cada achado. O que não está no registro nunca recebe confirmação automática.

## 1:05–1:25 · Demo 02: Investidor · Simular assinatura
TELA: clique em **Simular assinatura** (`/carteira`) → selecione **Autorização de gasto** → clique em **Simular assinatura**. Mostre a fala da Lina e a tabela **Antes / Depois** (`Saldo agora: 1.250 USDC → 1.250 USDC` e `Permissão de gasto: nenhuma → ilimitado`).
FALA: Muitas perdas acontecem numa assinatura que a pessoa não entende. O simulador prepara a solicitação e mostra duas linhas claras: o saldo agora continua igual, mas a permissão de gasto mudaria para ilimitada. A Lina explica quem receberia a permissão e o que esse endereço poderia fazer depois, com regras fixas e zero IA em tempo de execução.

## 1:25–1:55 · Demo 03 e 04: Equipe de segurança · Laboratório e Resposta a incidentes
TELA: no seletor superior, clique em **Equipe de segurança** (abre **Laboratório** em `/laboratorio`) → em **Ordens de terceiros**, clique em **Conferir correção** (mostrando **Referência documentada** vs. **Resultado desta sessão**). Depois clique em **Resposta a incidentes** (`/incidente`) → clique em **Simular contenção** → clique em **Ver o que aparece para o investidor →** (`/verificar?q=IS-482913`) → clique em **Verificar**.
FALA: Na área da equipe de segurança, o laboratório separa a referência documentada da execução nesta sessão, com seis falhas ordenadas por gravidade. Quando um código entra sob suspeita, a equipe simula a contenção no roteiro dos primeiros 30 minutos e volta à visão do investidor: ao consultar o mesmo código, a resposta já muda para canal desativado.

## 1:55–2:15 · Validação
TELA: `/metricas` ou slide 10
FALA: Medimos o motor com 81 casos de calibração: detectou 27 de 27 casos maliciosos, com 1 falso positivo em 54 legítimos, dentro das metas declaradas. E publicamos à parte onde o motor ainda erra e qual a consequência de cada erro.

## 2:15–2:45 · Fechamento
TELA: slide 12 ou `/checklist`
FALA: Confiança por evidência criptográfica, veredito determinístico no navegador, sem instalar nada e sem cadastro. O código está no GitHub com licenças permissivas e declaração completa de IA. Teste agora em `infoscam.vercel.app`. Obrigado.

## Dicas de gravação
- Antes de gravar, deixe o site na área **Investidor** com o campo vazio (ou ative **Percorrer a demonstração em 4 passos** para usar o botão **Continuar a demonstração**).
- Depois de gravar ou demonstrar o passo 4, clique em **Restaurar operação normal** no banner de contenção para deixar a demo limpa.
- Publique o vídeo como "Não listado" e confira que o link abre em aba anônima antes de enviar.
