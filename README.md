# Aura Personal Assistant

App: Assistente Pessoal Inteligente Avançado (Secretária IA + Financeiro + Agenda + Multiusuário + Admin)

ETAPA 1 - Setup Completo + Supabase + Autenticação:

Visão do Produto:

Aplicação SaaS avançada de assistente pessoal com IA que atua como secretária digital, gestor financeiro e organizador de agenda, com suporte a múltiplos usuários, integração com Google e painel administrativo.

Implemente:

Setup completo:

React + Tailwind

Supabase (criar projeto automaticamente)

Autenticação:

Login com email/senha

Login com Google (OAuth)

Cadastro de usuários:

Nome, email, tipo (individual, família, empresa)

Estrutura inicial no Supabase:

usuários

perfis

roles (admin/user)

Especificações:

Supabase Auth + Database + Row Level Security (RLS)

Cada usuário só acessa seus próprios dados

Admin pode visualizar dados de forma controlada

UI/Design:

Tela de login moderna (com botão Google)

Onboarding simples

Interface bonita, harmônica, intuitiva e moderna baseada nas melhores práticas de UX/UI premiadas

ETAPA 2 - Chat Inteligente Multimodal (Core do Produto):

Visão do Produto:

Chat central que funciona como interface principal do sistema (secretária IA).

Implemente:

Chat completo:

Input texto

Gravação de áudio (speech-to-text)

Histórico persistente

Respostas da IA:

Sempre em texto

Botão "ouvir resposta" (text-to-speech)

Classificação de intenção:

agenda

financeiro

tarefas

geral

Sistema de ações:

Cada mensagem pode gerar ação automática no sistema

Especificações:

Integração com API de IA (OpenAI)

Armazenamento:

mensagens {

id, user_id, conteudo, tipo, acao, data

}

UI/Design:

Interface estilo WhatsApp/ChatGPT

Resposta rápida e fluida

ETAPA 2 - Chat Inteligente Multimodal (Core do Produto):

Visão do Produto:

Chat central que funciona como interface principal do sistema (secretária IA).

Implemente:

Chat completo:

Input texto

Gravação de áudio (speech-to-text)

Histórico persistente

Respostas da IA:

Sempre em texto

Botão "ouvir resposta" (text-to-speech)

Classificação de intenção:

agenda

financeiro

tarefas

geral

Sistema de ações:

Cada mensagem pode gerar ação automática no sistema

Especificações:

Integração com API de IA (OpenAI)

Armazenamento:

mensagens {

id, user_id, conteudo, tipo, acao, data

}

UI/Design:

Interface estilo WhatsApp/ChatGPT

Resposta rápida e fluida

ETAPA 3 - Integração com Google (Agenda Real):

Visão do Produto:

Transformar o assistente em uma secretária real com integração ao Google Calendar.

Implemente:

Integração Google:

OAuth para Google Calendar

Sincronização:

Criar eventos via chat → salva no sistema + Google Calendar

Ler eventos existentes

Comandos:

"O que tenho hoje?"

"Marcar reunião amanhã às 10h"

Atualização bidirecional

Especificações:

Armazenar tokens com segurança

Tabela:

eventos {

id, user_id, google_event_id, titulo, data_hora, descricao

}

UI/Design:

Tela de calendário sincronizada

Indicador de eventos do Google

ETAPA 4 - Sistema Financeiro Avançado com IA:

Visão do Produto:

Assistente financeiro completo via linguagem natural.

Implemente:

Registro inteligente:

"Comprei pão por 1 real"

"Recebi 2000"

Classificação automática:

Categoria por IA

Múltiplas contas:

Carteira, banco, caixinhas

Relatórios:

diário, mensal, histórico completo

Criação de contas por comando:

"Criar conta Nubank"

"Criar caixinha viagem"

Especificações:

Tabelas:

contas {

id, user_id, nome, tipo

}

transacoes {

id, conta_id, valor, tipo, categoria, descricao, data

}

UI/Design:

Dashboard financeiro

Gráficos interativos

ETAPA 5 - Multiusuário (Família e Empresa):

Visão do Produto:

Permitir gestão compartilhada de finanças e agenda.

Implemente:

Criação de grupos:

família

empresa

Convite de usuários:

via email

Compartilhamento:

contas financeiras

agenda

Controle de permissões:

admin

membro

Especificações:

Tabelas:

grupos {

id, nome, tipo

}

membros_grupo {

user_id, grupo_id, role

}

UI/Design:

Tela de gerenciamento de grupo simples

ETAPA 6 - Painel Admin (LGPD Compliant):

Visão do Produto:

Painel administrativo para gestão de usuários sem violar LGPD.

Implemente:

Dashboard admin:

Lista de usuários

Filtros básicos

Visualização controlada:

Nome, email, status da conta

NÃO mostrar dados sensíveis (financeiros detalhados, mensagens privadas)

Ações:

Ativar/desativar conta

Reset de acesso

Logs:

Registro de ações administrativas

Especificações:

Separação clara de permissões (RLS)

Auditoria de ações admin

UI/Design:

Interface limpa estilo dashboard SaaS

NÃO implemente:

Acesso total aos dados do usuário

Violação de privacidade

IMPORTANTE:

Respeitar LGPD:

Minimização de dados

Transparência

Controle de acesso

as atividades que precisar de minha aprovação ou de algum dado, vai deixando o botao pra eu aceitar ou opção para escolher ou campo para escrever

o nome do sistema será FamilIA e o nome do agente que vou falar é a Aura, e terá voz feminina amigavel e feliz e informal, mas respeitosa e sem exageros

abaixo um resumo do sistema, caso ja tenha feito algo solcitado abaixo, basta ignorar, o que nao fez ainda, vamos trabalhar

1. Ecossistema de Gestão de Tempo (Hyper-Calendar)

O objetivo não é apenas listar compromissos, mas proteger sua produtividade de forma proativa.

Integração Nativa com Google Calendar: Sincronização em tempo real com leitura de conflitos. Se você marcar um compromisso manualmente que sobreponha outro, ela sugere imediatamente uma nova janela livre.

Modo "Defesa de Foco": Ao identificar uma reunião importante (ex: fechamento com a Pharlab ou Sicoob), a secretaria bloqueia automaticamente 20 minutos antes para você revisar o briefing e 15 minutos depois para organizar as notas. Nesse período, as notificações não urgentes são silenciadas.

Agendamento por Contexto de Vida: Você comanda por voz: "Encaixa 40 minutos de treino de trompete hoje". A IA analisa sua carga de trabalho, o horário do jogo do Corinthians e seu histórico de energia, inserindo o treino no melhor momento.

Briefing de Preparação: 10 minutos antes de qualquer compromisso, ela envia um resumo: "Você vai falar com X. O último assunto foi Y. O objetivo dessa reunião é fechar o ponto Z".

2. Gestão Financeira Inteligente (The Vault)

Substitui planilhas por um diálogo simples e previsões automáticas.

Lançamento por Linguagem Natural: Basta dizer ou digitar: "Gastei 50 reais de gasolina" ou "Comprei feijão por 6,78". Ela identifica a categoria, extrai o valor e abate do saldo do mês.

Memória Comparativa de Preços: Se você lançar um gasto, ela compara com o histórico: "Geovane, este feijão está R$ 2,00 mais caro que o último registro em Santa Rita do Sapucaí. Quer que eu busque ofertas na próxima vez?".

Dashboard de Saldo Projetado: Ela não mostra apenas o que você gastou, mas quanto sobrará: "Com base nos seus boletos agendados e gastos médios, você terminará o mês com R$ 800,00 livres".

Dicas de Aplicação e Economia: Se o saldo parado ultrapassar um limite, ela sugere: "Você tem um excedente de R$ 1.000,00. Se aplicar no CDB hoje, renderá R$ X até sua viagem em dezembro. Posso transferir?".

3. Inteligência de Comunicação (WhatsApp & E-mail)

Atua como um filtro e um redator para que você não perca tempo com micro-tarefas.

Resumo de Conversas (Briefing de Grupos): Se você ficar horas sem ver o WhatsApp, ela resume: "No grupo Conexão Jovem, decidiram que a reunião será sábado às 14h. Estão esperando sua confirmação sobre o tema".

Follow-up Automático: Se você enviou uma proposta de Flux Cloud e não houve resposta, ela avisa: "O cliente ainda não deu retorno. Quer que eu envie um lembrete gentil ou prefere aguardar mais 24h?".

Rascunho Inteligente: Ao receber um e-mail complexo, ela já deixa pronta uma sugestão de resposta baseada no seu estilo de escrita para você apenas revisar e enviar.

4. Pesquisa, Síntese e Deep Research

Um motor de busca que entrega decisões prontas, não apenas links.

Radar de Interesses Diário: Todo dia útil, às 08:00, ela envia:

Trânsito e Clima: "Saia 5 min antes para a Leucotron, há obras na rota principal. Previsão de chuva à tarde".

Curadoria: "Notícias do Corinthians, atualizações sobre passagens bíblicas para seu estudo e tendências de tecnologia em nuvem".

Comparativo de Compras Especializado: Se você precisar de um item técnico (ex: bocal de trompete ou equipamento de som), ela varre a internet, lê avaliações de usuários e apresenta uma tabela com o melhor custo-benefício e prazo de entrega para sua região.

5. Central de Documentos e "Cérebro Digital"

Organização automática de tudo o que é importante.

Gestão de Boletos e Prazos: Ao detectar um boleto no e-mail ou WhatsApp, ela extrai o código de barras, o valor e a data: "Recebi a conta de energia. Agendei o lembrete de pagamento para o dia do vencimento".

Busca Semântica de Memória: Você pode perguntar: "O que eu combinei com o pessoal da Treviso na semana passada?". A secretaria busca em notas, e-mails e histórico de chats para te dar a resposta exata, sem você precisar abrir pastas.

Este modelo cria uma secretaria que não é apenas um "app de notas", mas um parceiro estratégico que cuida do seu dinheiro, do seu tempo e da sua comunicação de forma integrada.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://familia-aura-old.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/2fa6f5ef-aadd-437b-96e3-849c58e745a1).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
