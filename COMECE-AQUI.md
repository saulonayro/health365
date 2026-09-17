# COMECE AQUI — Health365

## Estado remoto verificado — 15/09/2026

A atualização incremental `supabase/sql/03-atualizar-hidratacao.sql` foi executada com
sucesso no projeto exclusivo do Health365, `qvlrehdgsdlpgjyhllbc`. A execução ocorreu
em uma única transação pelo SQL Editor do Supabase.

Verificação pós-migração no banco hospedado:

- `profiles.meta_agua_ml`, `metricas_diarias.agua_ml` e
  `metricas_diarias.meta_agua_ml_dia`: presentes, obrigatórios e com tipo `integer`;
- três constraints de hidratação: presentes;
- funções de preparação de métricas e streak: atualizadas para hidratação;
- privilégios das novas colunas: aprovados; escrita nas colunas sociais: revogada;
- oito tabelas protegidas por RLS e 21 policies Health365: preservadas;
- 2 perfis e 3 métricas existentes antes da atualização: preservados;
- colunas sociais legadas: preservadas para reversão, mas não usadas pelo frontend novo;
- Security Advisor: 0 erros; 1 warning preexistente de proteção contra senhas vazadas;
- Performance Advisor: 0 erros e 0 warnings; 6 sugestões informativas preexistentes.

Os testes locais também passaram: 40/40 regressões JavaScript, 43/43 cenários SQL e
integridade entre fonte, `dist` e Android. O próximo passo é o teste funcional real pelo
frontend: meta baseada no peso, gravação acumulada, histórico, relatórios, streak e
isolamento entre duas contas. Não executar `01-instalar-health365.sql` novamente.

O ponto de restauração anterior à hidratação está em
`backups/health365-before-hydration-2026-09-15.zip`.

---

## Histórico — pacote SQL de 30/08/2026

Leia [o roteiro de instalação manual](supabase/sql/README.md) e [o relatório SQL](docs/SQL-HEALTH365-ETAPA-1.md).
O candidato atual é `supabase/sql/01-instalar-health365.sql`, com preflight `00` e conferência `02`.
42 cenários SQL passaram na revisão final em PostgreSQL temporário; 40 regressões do código passaram na rodada anterior.
O cluster foi encerrado/removido. Nenhum Supabase hospedado foi consultado ou alterado.
Não executar a migration antiga nem usar `db push`. Antes de instalar, aceitar as regras
documentadas e verificar o projeto `qvlrehdgsdlpgjyhllbc`; se houver alerta no preflight, parar.
Login/Storage/REST/push reais e Android permanecem sem homologação. O relatório registra
uma correção pendente da regex do formulário de contato para a próxima etapa de integração.
As notas abaixo são históricas e não substituem o pacote SQL atual.

## Estado atual prioritário — revisão de integridade de 30/08/2026

Leia [REVISAO-INTEGRIDADE-ETAPA-0.md](docs/REVISAO-INTEGRIDADE-ETAPA-0.md) e [CONTRATO-BANCO-HEALTH365.md](docs/CONTRATO-BANCO-HEALTH365.md) antes das instruções históricas abaixo.
A ordem atual é revisão local → revisão/criação SQL → integração → testes reais.
**Não executar o SQL antigo como está.** A nova RPC `finish_activity` e a unicidade dos pontos GPS ainda precisam ser implementadas no banco; streak e validação de e-mail exigem revisão.
40 testes locais de regressão passaram. Não há homologação do banco ou Android. Os testes de UI usam dados fictícios e nenhuma conexão com Supabase.
O código mantém a propriedade exata `supabasepublishablekey`. Avatares públicos; demais dados privados.
O ZIP em `exports/` é anterior a esta revisão e precisa ser gerado novamente se for transferido.
Nenhuma tabela, migration ou configuração remota foi criada/alterada nesta rodada.

---

## Histórico anterior (não executar instruções de instalação sem o contrato atual)

Documento de transferência para continuar o projeto em outra conversa ou ambiente.

**Atualização posterior à primeira transferência:** leia [REVISAO-PRE-SUPABASE.md](docs/REVISAO-PRE-SUPABASE.md). A configuração fonte agora aponta para o novo projeto do Health365; avatares devem permanecer públicos e a criação de tabelas foi reservada ao Supabase hospedado. Nenhum SQL foi executado nesta atualização, e as correções da migration continuam pendentes. ZIPs e builds anteriores não incluem automaticamente esta atualização.

Atualizado em: **30/08/2026**. Este documento resume o código disponível e os resultados registrados nesta etapa. Não substitui a inspeção dos arquivos nem novos testes no ambiente de destino.

## 1. Resumo para quem vai continuar

O **Health365 pertence ao Saulo**. É uma plataforma de acompanhamento de sono, alimentação, exercício e hidratação, construída com HTML, CSS e JavaScript puro.

A aplicação web foi organizada em pastas e recebeu uma estrutura mobile com Capacitor. A intenção é manter o mesmo código de interface e regras de negócio para web e Android, com iOS futuramente.

**Estado real: a base está preparada para integração e testes, mas não está homologada como aplicativo 100% funcional.** O projeto Android foi gerado e sincronizado; nenhum APK foi compilado ou executado nesta etapa. O banco exclusivo do Health365 ainda precisa ser configurado e os fluxos precisam ser testados ponta a ponta.

O trabalho imediato é concluir a **Fase 0 — validação de viabilidade mobile**, não fazer uma reescrita ou implementar integrações de saúde agora.

## 2. Regras e decisões que devem ser preservadas

- **Health365 e DoceChama são projetos diferentes.** DoceChama pertence ao Cauã, amigo do Saulo. Não usar seu banco, arquivos, credenciais ou configurações como substitutos dos do Health365.
- A conta original do ChatGPT é compartilhada. A decisão foi continuar o código localmente e permitir que Saulo administre o Supabase em sua própria conta, aplicando os SQLs manualmente. Não é necessário conectar o banco à conversa para desenvolver o código.
- Antes de qualquer operação remota, confirmar com Saulo o projeto Health365 correto. Uma conexão disponível no ambiente não comprova que o projeto pertence a ele.
- Preservar a versão web. Não mover novamente os HTMLs da raiz sem avaliar URLs, navegação, recuperação de senha e service worker.
- Não migrar para React, Next.js ou outro framework e não reescrever a aplicação sem aprovação.
- Não implementar Health Connect, HealthKit ou uma integração chamada genericamente de “Google Health” nesta fase.
- Não iniciar grandes refatorações antes de comprovar os fluxos principais no Android e a chamada de um recurso nativo no aparelho.
- Apresentar problemas e limitações com evidências. “Código presente”, “build gerado”, “tela abriu” e “fluxo completo aprovado” são estados diferentes.

## 3. Ordem de leitura recomendada

1. Este documento.
2. [README.md](README.md): visão geral e comandos.
3. [Relatório da Fase 0](docs/FASE-0-MOBILE-VIABILIDADE.md): avaliação inicial e pendências.
4. [Guia do Supabase](docs/CONFIGURAR-SUPABASE.md): configuração manual do banco próprio.
5. `package.json`, `capacitor.config.json` e `scripts/`.
6. `assets/js/core/config.js`, `assets/js/core/supabase-client.js` e os scripts das páginas.
7. `supabase/migrations/001_health365_complete.sql` e `supabase/verify_health365.sql`.

Observação: quando o README disser “implementado”, entenda como código existente, não como aprovação em produção. O relatório anterior também usa expressões como “web aprovado”; a validação visual realizada foi limitada a login, cadastro e diagnóstico, e não aos 14 fluxos completos.

## 4. Organização e pontos de edição

```text
health365/
├── COMECE-AQUI.md
├── README.md
├── *.html                         páginas e URLs públicas
├── assets/
│   ├── css/                        estilos
│   ├── icons/                      ícones
│   ├── images/                     imagens
│   ├── vendor/                     bundles gerados de Supabase JS e Chart.js
│   └── js/
│       ├── core/                   configuração, cliente Supabase e utilitários
│       ├── auth/                   login, cadastro e recuperação de senha
│       ├── pages/                  regras das páginas
│       ├── features/               streak e push web
│       └── mobile/                 bundle gerado do diagnóstico
├── src/
│   ├── vendor/                     entradas dos bundles de bibliotecas
│   └── mobile/native-diagnostic.js fonte do diagnóstico Device/Supabase
├── scripts/                        geração dos bundles e de dist/
├── supabase/
│   ├── migrations/                 SQL do esquema e políticas
│   ├── functions/                  código de Edge Function
│   ├── verify_health365.sql         verificações estruturais, somente leitura
│   └── cron.example.sql            exemplo, não comprovação de agendamento ativo
├── docs/                           relatório e instruções
├── tests/smoke.mjs                  referências locais e arquivos essenciais
├── android/                        projeto nativo Capacitor
├── dist/                           cópia gerada da aplicação web
├── capacitor.config.json
├── package.json
├── pnpm-lock.yaml
├── pnpm-workspace.yaml
├── manifest.json
└── sw.js
```

Edite as fontes, não as cópias em `dist/` ou em `android/app/src/main/assets/public/`. O build recria `dist/`; a sincronização atualiza os assets Android. Para alterar o diagnóstico, edite `src/mobile/native-diagnostic.js`, não o bundle minificado.

## 5. O que já foi feito no código

### Organização e funcionalidades existentes

- Organização de CSS, JavaScript, imagens e ícones, preservando as páginas na raiz.
- Cliente Supabase centralizado, com persistência de sessão e renovação automática configuradas.
- Código de cadastro, login, logout, recuperação de senha e tratamento de confirmação de e-mail.
- Onboarding, perfil, metas, upload/exibição de avatar, dashboard, métricas diárias, histórico e relatórios com Chart.js.
- Streak e widget: regra pretendida de pelo menos duas das quatro áreas com 70% da meta para contar o dia. A correção em casos de datas anteriores e edição de métricas ainda deve ser testada.
- Código de caminhada/corrida com GPS em primeiro plano, formulário de contato, PWA e push web.
- Edge Function `send-streak-reminders` e exemplo de cron. Não há comprovação nesta etapa de deploy ou agendamento ativo no Supabase próprio.

### Banco preparado em arquivos locais

O arquivo `supabase/migrations/001_health365_complete.sql` contém o esquema proposto para:

- `profiles`;
- `metricas_diarias`;
- `streaks`;
- `streak_days`;
- `push_subscriptions`;
- `atividades`;
- `atividade_pontos`;
- `contact_messages`.

Também contém índices, restrições, gatilhos de atualização, criação de perfil/streak no cadastro, função `sync_my_streak`, RLS, permissões explícitas da Data API e bucket `avatars` com políticas de acesso. Foram restringidas permissões de execução de funções usadas apenas por gatilhos.

**Isso é uma migração preparada, não uma instalação validada no banco próprio.** Antes de aplicar em um banco existente, comparar o esquema e preservar dados; `CREATE TABLE IF NOT EXISTS` não garante compatibilidade com qualquer esquema anterior.

O bucket de avatares está configurado como público. Isso permite leitura pública dos arquivos; avaliar com Saulo se esse comportamento é adequado. Não usá-lo para documentos ou dados de saúde privados.

### Prova de conceito mobile

- Capacitor configurado com `appId: com.health365.app`, nome `Health365`, `webDir: dist` e esquema Android HTTPS.
- Projeto `android/` criado e sincronizado.
- Supabase JS e Chart.js distribuídos em bundles locais, em vez de depender de seus CDNs.
- Plugin `@capacitor/device` incluído para ler informações do dispositivo, bateria e idioma.
- Página `mobile-diagnostico.html` criada, com botões para testar Device e Supabase.
- O registro automático do service worker em `assets/js/core/app.js` recebeu uma guarda para ambiente nativo.

Versões fixadas no manifesto: Capacitor core/android/cli **8.5.0**, Device **8.0.3**, Supabase JS **2.112.4**, Chart.js **4.5.1**, esbuild **0.25.12** e pnpm **11.19.0**. Preservar o lockfile e evitar atualizações amplas durante a homologação.

## 6. O que foi realmente testado

Resultados registrados na etapa anterior:

| Verificação | Resultado e limite da evidência |
|---|---|
| `build:mobile` | Bundles e pasta `dist/` gerados com sucesso. Não compila um APK. |
| Criação e sincronização Android | Sucesso; plugin Device 8.0.3 reconhecido. Não executa o app no aparelho. |
| `mobile:sync` | Comando completo de build web e sincronização executado com sucesso. |
| Capacitor Doctor | Dependências Android aprovadas; isso não comprova SDK ou APK funcionando. |
| Smoke test | 14 páginas e 20 arquivos essenciais verificados. Valida existência e referências, não fluxos de usuário. |
| Sintaxe JavaScript | 27 arquivos aprovados na checagem de sintaxe. |
| Navegador local | Login e cadastro renderizados sem erros de console capturados; nenhum cadastro/login real foi concluído. |
| Device no navegador | Retornou sistema, bateria e idioma com `nativePlatform: false` e plataforma `web`. Não é comprovação de chamada nativa Android. |
| Banco e segurança | SQL revisado localmente; execução da migração e isolamento entre usuários ainda não homologados no projeto próprio. |

O botão de diagnóstico Supabase consulta o endpoint de configurações do Auth e procura uma sessão local. Mesmo quando passar, ele **não comprova** leitura/gravação das tabelas, upload de avatar, validade remota de uma sessão ou persistência após reiniciar o aplicativo. Esses testes precisam ser feitos separadamente.

## 7. Pendências e problemas conhecidos

- Na última verificação, a configuração do frontend ainda apontava para um endpoint Supabase antigo sem resposta. Não reutilizar a configuração sem confirmar o projeto correto e sua disponibilidade.
- Ainda faltam URL e chave pública válidas do Supabase exclusivo do Health365 no cliente.
- Não houve aplicação/verificação da migração no banco próprio nesta etapa.
- O ambiente usado não tinha Android Studio/SDK detectados nem emulador/aparelho disponível. O Java encontrado era Java 8; o Node usado era o 24 fornecido pelo ambiente. Rever os requisitos do Capacitor 8 no novo computador.
- Nenhum APK foi compilado, instalado ou aberto. Não há teste real de sessão ao fechar/reabrir o app.
- Recuperação de senha e retorno de links de autenticação ao app precisam de avaliação de deep links e redirects.
- **Notificações internas, Web Push e notificações nativas são coisas distintas.** Identificar o que a UI atual oferece e testar cada comportamento requerido, sem declarar push Android pronto.
- A guarda nativa em `core/app.js` não cobre automaticamente todo o projeto: `features/push-notifications.js` também registra um service worker. Revisar esse caminho antes de aprovar notificações no Android.
- GPS em primeiro plano não comprova funcionamento em segundo plano ou com tela apagada.
- iOS, Health Connect e HealthKit não foram implementados nem testados.

## 8. Próximos passos, na ordem

### Etapa A — preparar e reproduzir o ambiente

1. Ler os documentos e inspecionar o código recebido. Se o pacote estiver incompleto, pedir os arquivos ausentes.
2. Confirmar o diretório do Health365 e preservar alterações existentes.
3. Instalar Node/pnpm compatíveis com as versões fixadas e as ferramentas Android necessárias, com autorização do usuário para instalações.
4. Restaurar as dependências e executar os comandos abaixo na raiz do projeto.

```bash
pnpm install --frozen-lockfile
pnpm run mobile:sync
pnpm test
```

`mobile:sync` já executa o build web antes da sincronização. Não executar `mobile:add:android` se a pasta Android já existir. O smoke test atual espera os assets sincronizados em `android/`, portanto executá-lo depois da sincronização em uma cópia limpa.

Para testar apenas no navegador, gerar os bundles e servir a raiz por HTTP com um servidor local disponível. Não depender de `file://`. Para recompilar somente as bibliotecas, usar `pnpm run build:assets`.

### Etapa B — configurar o Supabase próprio

1. Saulo deve criar ou identificar um projeto exclusivo do Health365 em sua conta.
2. Seguir `docs/CONFIGURAR-SUPABASE.md` e revisar a migração antes de executá-la no projeto confirmado.
3. Executar o SQL de verificação e registrar os resultados, sem compartilhar dados pessoais nem segredos.
4. Preencher `supabaseUrl` e `supabasepublishablekey` em `assets/js/core/config.js` com a URL e chave pública do projeto correto. O campo `supabasepublishablekey` usa apenas letras minúsculas; manter essa grafia em todas as referências.
5. Configurar e-mail/senha, confirmação de e-mail e URLs de autenticação conforme os ambientes usados. Conferir a documentação oficial atual antes de implementar mudanças.
6. Regerar e sincronizar o aplicativo após alterar a configuração.
7. Usar contas de teste e dados fictícios. Verificar acesso entre usuários e sem login antes de usar dados reais de saúde.

Nunca colocar senha do banco, token pessoal, `service_role` ou secret key no frontend ou APK. Nunca desativar RLS para “fazer funcionar”. RLS deve proteger as linhas, além das permissões necessárias para acessar a API.

### Etapa C — homologar web e Android

Executar cada caso no navegador e no Android instalado; registrar resultado, erro encontrado e evidência. Corrigir pontualmente e repetir os testes afetados.

| Caso | Critério de aprovação |
|---|---|
| 1. Páginas | Abrir corretamente; sem recursos locais faltando, tela branca ou erros bloqueantes. |
| 2. Cadastro | Criar conta de teste, confirmar e-mail quando exigido e verificar criação de perfil. |
| 3. Login | Entrar com credenciais válidas e mostrar erro compreensível para credenciais inválidas. |
| 4. Sessão | Fechar/reabrir o app, renovar sessão e confirmar que logout remove o acesso. |
| 5. Onboarding | Salvar os campos e concluir o perfil sem redirecionamento em ciclo. |
| 6. Dashboard | Exibir dados e metas reais do usuário autenticado, inclusive estado sem dados. |
| 7. Métricas | Criar, consultar e atualizar; conferir o banco e evitar duplicidade por usuário/data. |
| 8. Perfil | Salvar alterações e confirmar persistência após reabrir. |
| 9. Avatar | Enviar, substituir e exibir imagem; testar tipo/tamanho inválido e permissões. |
| 10. Histórico | Exibir apenas dados do usuário, com datas e ordenação corretas. |
| 11. Relatórios | Renderizar Chart.js e filtros com dados vazios, poucos dados e múltiplas datas. |
| 12. Navegação | Testar links, voltar do Android, teclado, rolagem e telas protegidas. |
| 13. Notificações internas | Identificar o fluxo existente e testar seus estados; documentar push nativo separadamente. |
| 14. Supabase no aplicativo | Confirmar Auth, consultas, gravações e Storage a partir do app instalado. |

Testes complementares obrigatórios para confiança na integração:

- usuário A não pode ler/alterar métricas, perfil ou arquivos protegidos do usuário B;
- acesso sem login não pode obter dados privados;
- upload em caminho de outro usuário deve ser negado;
- sem internet e com sessão expirada, a UI deve falhar de forma controlada, sem prometer modo offline inexistente;
- conferir datas locais, streak, alteração retroativa de métricas e reabertura do aplicativo;
- avaliar recuperação de senha e confirmação por links no contexto web/mobile.

### Etapa D — comprovar recurso nativo e fechar a Fase 0

No aplicativo Android instalado, abrir `mobile-diagnostico.html` e executar **Testar recurso nativo**. Registrar resultado com `nativePlatform: true`, `capacitorPlatform: android` e dados retornados pelo plugin Device.

Somente depois de executar o app e homologar os fluxos, atualizar o relatório com:

1. abordagem usada;
2. alterações necessárias;
3. funcionalidades que funcionaram sem mudanças;
4. problemas encontrados e correções;
5. limitações restantes;
6. impacto futuro das APIs de saúde.

Não declarar a Fase 0 concluída apenas por sucesso de build/sincronização. Se houver impedimento arquitetural, explicar antes de propor uma grande refatoração.

## 9. Trabalho futuro — fora desta fase

- Integração de dados de saúde Android/iOS, após aprovação e avaliação de plugins/permissões.
- Notificações nativas, sincronização em segundo plano e GPS contínuo, caso necessários.
- Implementação e testes iOS.
- Revisão de privacidade, consentimento, retenção, segurança e publicação nas lojas antes de produção.

Não assumir que um plugin de saúde já foi escolhido ou que existe uma integração universal pronta. A decisão atual é apenas preservar a possibilidade de uma ponte nativa pelo Capacitor.

## 10. O que enviar à outra conversa

Enviar este documento junto com o **projeto atualizado**, e não somente o ZIP original anterior às mudanças. Incluir páginas, assets, fontes, scripts, testes, SQL, documentação, configuração do Capacitor, manifestos de dependências, lockfile e os fontes/configurações do projeto Android.

Excluir do pacote de transferência:

- `.env.local` e outros arquivos com segredos;
- senhas, tokens, chaves administrativas e credenciais de assinatura Android;
- dados pessoais/de saúde, exports reais do banco e logs que contenham sessões ou dados privados;
- `node_modules/`, `.pnpm-store/`, `dist/`, `.git/`, caches e diretórios de build;
- `android/local.properties`, `android/.gradle/`, `android/**/build/` e configurações locais de IDE.

Revisar o pacote antes de enviá-lo. **O `.gitignore` não impede que segredos entrem em um ZIP criado manualmente.** Manter `.env.example` somente se continuar contendo placeholders. Guardar a chave privada VAPID fora da conversa; se necessária depois, provisioná-la pelo canal seguro apropriado, não no frontend.

Os arquivos gerados de assets Android podem ser recriados por `mobile:sync`. Não excluir o código nativo nem a configuração Gradle junto com os caches.

## 11. Mensagem sugerida para iniciar a nova conversa

> Este é meu projeto Health365. Leia primeiro COMECE-AQUI.md e os documentos referenciados, depois inspecione o código anexado. Preserve HTML/CSS/JavaScript e a aplicação web. Não misture com DoceChama, que pertence a outra pessoa. Continue a Fase 0: configurar meu Supabase exclusivo e homologar os fluxos no Android com Capacitor. O projeto Android foi gerado e sincronizado, mas nenhum APK ou fluxo completo com o banco foi homologado. Não reescreva o sistema nem implemente Health Connect/HealthKit agora. Apresente primeiro seu entendimento, as pendências e os próximos passos. Se não tiver ferramentas para executar algo, diga claramente o que depende de mim; não apresente como teste executado.
