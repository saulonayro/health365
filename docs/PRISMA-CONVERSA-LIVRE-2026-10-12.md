# Prisma — conversa livre e triagem, 12/10/2026

## Contrato

Cumprir quatro objetivos: ampliar expressões reconhecidas, permitir conversa casual sem palavra-chave obrigatória, preservar barreiras clínicas/identificação e testar frases variadas, gírias, abreviações e erros de digitação. Não adicionar provedor, dependência ou consulta paga. Não alterar formulários, tabelas, RLS, credenciais, quotas, consentimento ou memória.

## Implementação

- `server/conversation-scope.mjs`: dicionário próprio de cumprimentos, reações, conquistas e cotidiano. As expressões são pistas de tom, não perguntas prontas, autorização ou treino de pesos. Ausência de expressão conhecida retorna conversa livre, não recusa.
- `server/assistant.mjs`: elimina a lista obrigatória de palavras para conversação; mantém a triagem clínica e de identificação antes do encaminhamento e leitura de contexto. Pedidos explicitamente especializados continuam recusados, mesmo com cumprimentos/risadas. Relatar uma conquista num projeto ou numa prova continua permitido.
- Instruções do modelo: reconhecer linguagem informal e mensagens curtas, pedir esclarecimento quando necessário e não inventar fatos científicos ou atuar como assistente geral de programação, matemática avançada, direito, finanças ou notícias em tempo real.
- Educação em saúde continua exigindo fontes selecionadas. Informações nutricionais permanecem na ferramenta determinística. Contexto e memória continuam opt-in, sem leitura irrestrita de perfil.
- `supabase/functions/prisma-test/deploy.js`: pacote gerado pelo script existente; contém a mesma alteração do servidor local.

## Verificação fresca

Antes da correção, os testes novos reproduziram a recusa de “Finalmente entreguei meu TCC!” e “kkkk essa foi boa!”, além da liberação indevida de pedido especializado precedido de “Oi, Prisma”.

- 33 testes focados de conversa/assistente/alimentação passaram.
- Suíte completa: 288 testes passaram, zero falhas, incluindo memória, autenticação, consentimento, fontes, limites, treino e registros existentes.
- Novos casos cobrem 26 frases livres, 13 pedidos sensíveis/clínicos misturados com gírias, seis pedidos especializados e cinco relatos cotidianos sobre estudos/trabalho/dinheiro, além de dicionário, contexto, limite de mensagem e fontes.
- Teste HTTP do pacote: cinco mensagens livres aceitas com fornecedor simulado; sexta chamada limitada por HTTP 429. A expectativa inicial desse teste estava errada ao exigir seis chamadas no mesmo minuto; foi corrigida, sem aumentar a cota do produto. Pedidos sensíveis continuam bloqueados antes do fornecedor.
- Smoke aprovado: 20 páginas, 25 arquivos essenciais.
- Build do backend aprovado; integridade aprovada: 113 arquivos públicos idênticos entre fonte, dist e Android, sem incluir servidor, SQL, segredos ou fixtures.
- `git diff --check` sem erros.

## Publicação autorizada

Após confirmação explícita do usuário, foi publicada exclusivamente a função `prisma-test` do Health365 (`qvlrehdgsdlpgjyhllbc`), pela conexão “conta saulo”. Versão anterior: 9; versão nova: 10, ACTIVE, `verify_jwt=true`. Código remoto relido e conferido integralmente contra o pacote enviado. Versão 9 salva fora do repositório e do pacote público para reversão. Não foram alterados outros projetos, tabelas, permissões ou Secrets.

Requisição real ao endpoint sem autenticação respondeu HTTP 401. A primeira tentativa por PowerShell não alcançou o serviço no ambiente restrito; a conferência pelo Node com acesso de rede autorizado passou. Isso confirma recusa sem login, não uma resposta generativa real.

## Limites e próximos testes

Os testes de resposta usam dublês do fornecedor: provam encaminhamento, validação e recusas, não qualidade de toda resposta futura da Groq. A triagem continua heurística e pode ter falsos positivos/negativos; não há promessa de compreensão perfeita nem segurança clínica absoluta. Nenhuma pergunta real foi enviada à Groq nesta etapa e nenhuma conversa real foi registrada.

Não houve commit, push ou geração de APK. Como a mudança foi no backend compartilhado, clientes já apontados para a função hospedada podem usar a nova regra sem reinstalação. A experiência real deve ser conferida com uma sessão autenticada no site/telefone, sem dados pessoais ou clínicos.
