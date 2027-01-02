# Radar CAIS

**Prospecção de editais e oportunidades de pesquisa, desenvolvimento e inovação**

Desenvolvi o Radar CAIS a pedido da equipe de prospecção do CAIS. Fui o único desenvolvedor do projeto, com orientação e supervisão da equipe. Minha responsabilidade ia da coleta das informações à forma como elas chegavam a quem precisava avaliar uma oportunidade.

## Minha missão

Queria ajudar a equipe a responder a duas perguntas no início de uma consulta. **O que apareceu de novo? O que ainda está dentro do prazo?**

Para isso, precisei reunir informações publicadas em formatos diferentes, manter um histórico confiável e construir um painel que facilitasse a triagem. A decisão sobre quais oportunidades acompanhar continuou com a equipe.

## Assistente de IA · da ideia ao edital

Nem sempre a equipe começa a busca com o nome de um edital. Às vezes, o ponto de partida é só uma ideia de projeto. Por isso, desenvolvi uma forma de consultar o acervo usando uma descrição em linguagem natural.

> **Exemplo fictício** — “Quero desenvolver sensores de baixo custo para monitorar a qualidade da água. Que editais vale a pena ler primeiro?”

Na opção **Buscar por Ideia**, o assistente compara a descrição com os textos do acervo e sugere oportunidades relacionadas. A equipe pode abrir os editais sugeridos e conferir os requisitos na publicação oficial. A aba **Top 3 & Prazos** reúne três destaques e ajuda a acompanhar as datas de encerramento.

Implementei a busca para funcionar no próprio navegador, sem depender de uma chave de API. A integração opcional com o **Google Gemini** usa os resultados da busca como contexto para redigir uma resposta. As sugestões ajudam a escolher o que ler primeiro. A confirmação de elegibilidade fica com a equipe.

## Outras funcionalidades e casos de uso

| Na rotina de prospecção | Minha contribuição |
| --- | --- |
| Identificar novas oportunidades | Automatizei a coleta em páginas públicas, organizei os campos de cada edital e tratei registros repetidos. |
| Conferir um prazo antes de avaliar um edital | Implementei o tratamento de datas e a indicação de prazos encerrados. Mantive o acesso à publicação original para conferência. |
| Comparar oportunidades | Desenvolvi um comparador que exibe os editais selecionados lado a lado. |
| Retomar uma pesquisa | Organizei o histórico e implementei filtros e favoritos para a equipe reencontrar os editais de interesse. |
| Preparar uma discussão com a equipe | Implementei a exportação de dados em CSV e a geração de um resumo semanal. |

## Tecnologias que usei

| Tecnologia | Aplicação no projeto |
| --- | --- |
| Python, Requests e Beautiful Soup | Coleta de páginas e extração de informações do HTML |
| SQLite, JSON e CSV | Persistência do histórico, dados do painel e exportação para planilhas |
| HTML, CSS e JavaScript | Interface de consulta e adaptação a diferentes tamanhos de tela |
| JavaScript e recuperação de informação | Busca por similaridade textual e sugestões de editais relacionados |
| Google Gemini (opcional) | Geração de respostas com base nos editais recuperados pela busca |
| unittest, do Python | Testes automatizados de prazos, duplicidades e consistência dos registros |

## O que aprimorei como desenvolvedor

**Busca textual e integração com IA.** Aprendi a separar duas tarefas que, para quem usa o assistente, parecem uma só. A primeira é encontrar editais relacionados à ideia. A segunda é explicar por que vale a pena consultá-los. Essa divisão me ajudou a avaliar a qualidade das sugestões sem confundir uma resposta bem escrita com uma boa seleção de documentos.

**Análise de requisitos.** Aprendi a transformar uma necessidade da equipe em comportamentos que eu conseguia testar. Por exemplo, um edital encerrado precisava continuar disponível para consulta sem aparecer como uma oportunidade em aberto.

**Tratamento de dados.** Trabalhar com páginas de formatos diferentes me fez prestar mais atenção à qualidade do que eu coletava. Passei a verificar se o título estava completo, se o link levava à publicação e se aquela oportunidade já existia no histórico.

**Integração entre dados e interface.** Ao desenvolver tanto a coleta quanto o painel, pude acompanhar o caminho de um registro de ponta a ponta. Isso me ajudou a investigar se uma informação incorreta vinha da extração, do armazenamento ou da exibição na tela.

**Testes e manutenção.** Uma das lições mais úteis foi perceber que uma exportação podia abrir normalmente e ainda assim estar incompleta. Escrevi testes para comparar os registros do banco, do painel e da planilha e identificar divergências antes de compartilhar os resultados.

---

Projeto institucional do **CAIS** · Desenvolvimento de software por **Jaime Abreu**

Este registro apresenta minha experiência no projeto. Neste README, descrevo as funcionalidades e os aprendizados sem detalhar fontes específicas ou critérios internos de avaliação.
