# Configurar o Supabase do Health365

> Atualização 30/08/2026: o SQL revisado está em `supabase/sql`. Leia primeiro
> [o roteiro de instalação](../supabase/sql/README.md) e [as evidências e regras](SQL-HEALTH365-ETAPA-1.md).
> Não executar a migration antiga. Nenhuma conta hospedada foi alterada pelo assistente.

Este procedimento mantém o Health365 separado de qualquer outro projeto existente na conta compartilhada do ChatGPT. Execute as etapas somente no projeto Supabase criado para o Health365.

## 1. Confirmar o projeto exclusivo

O projeto fornecido pelo proprietário é `qvlrehdgsdlpgjyhllbc`, URL `https://qvlrehdgsdlpgjyhllbc.supabase.co`.
Verifique o identificador no Dashboard antes de qualquer operação. Não usar conexões de outros projetos.

## 2. Criar o banco e as políticas

Execute manualmente, na ordem e apenas no projeto correto:

1. `supabase/sql/00-preflight.sql`: somente leitura. Todos os checks devem passar;
   investigar qualquer função/permissão desconhecida antes de prosseguir.
2. `supabase/sql/01-instalar-health365.sql`: instalação única, transacional, em banco limpo,
   depois de aceitar as regras do relatório. Cria oito tabelas, índices, triggers,
   RLS, grants, ambas as RPCs e o bucket público `avatars`.
3. `supabase/sql/02-verificar-estrutura.sql`: somente leitura; todos os checks devem ser `true`.

Não misture esses arquivos com `migrations/001_health365_complete.sql` ou com
`verify_health365.sql`, que são históricos. O SQL não contém chaves ou senhas.

## 3. Ligar o frontend ao projeto

No painel do Supabase, copie apenas:

- **Project URL**;
- **Publishable key** (ou a chave `anon` legada, se o painel ainda usar esse nome).

O código atual já usa a URL informada e a propriedade `supabasepublishablekey`.
Confira a configuração no deploy, sem trocar de projeto ou introduzir chaves privilegiadas.

Nunca coloque no HTML, JavaScript, `.env` do frontend ou aplicativo:

- `service_role`;
- senha do banco;
- secret key do projeto;
- token pessoal do Supabase.

A chave pública identifica o projeto; a proteção dos dados de cada usuário é feita pelas políticas RLS da migração.

## 4. Configurar autenticação

Em **Authentication > URL Configuration**:

- defina a URL publicada do Health365 como Site URL;
- adicione `http://localhost:8000/nova-senha.html` durante o desenvolvimento;
- adicione `https://SEU-DOMINIO/nova-senha.html` na publicação web;
- adicione também `https://SEU-DOMINIO/entrar.html` e seu equivalente local para confirmação de cadastro.

Mantenha o provedor de e-mail e senha habilitado. Para a prova de conceito, é aceitável usar confirmação de e-mail; apenas lembre que o cadastro não cria uma sessão imediata enquanto o e-mail não for confirmado.

O redirecionamento de recuperação de senha dentro do aplicativo exigirá, numa etapa posterior, um deep link próprio do app. Isso não impede cadastro, login nem persistência de sessão na POC.

## 5. Validar primeiro a versão web

Depois de preencher a configuração:

```powershell
pnpm run build:mobile
pnpm run mobile:sync
```

Primeiro corrija as pendências de integração registradas no relatório (incluindo a regex
de contato e o alinhamento de fuso). Teste no navegador; Android fica para uma etapa posterior:

1. cadastro e confirmação de e-mail;
2. login e reabertura do aplicativo;
3. onboarding e avatar;
4. criação e atualização de métricas;
5. dashboard, histórico e relatórios;
6. perfil e logout;
7. `mobile-diagnostico.html`, usando os dois botões de teste.

## Separação de responsabilidades

O código pode continuar sendo alterado nesta tarefa local, enquanto o banco é administrado
na sua conta Supabase. Este pacote é para instalação manual limpa; mudanças posteriores
exigirão migrações incrementais revisadas, sem executar novamente o instalador. Se adotar
CLI no futuro, primeiro reconciliar o histórico legado; não executar `db push` desta pasta
como está. Não é necessário conectar sua conta Supabase à conta compartilhada do ChatGPT.
