# Relatório da Fase 0 — viabilidade mobile

> Relatório histórico de 28/08. Para o estado atual, consultar [a revisão de 30/08/2026](REVISAO-INTEGRIDADE-ETAPA-0.md). A URL/chave já foram atualizadas. Somente estrutura/build e testes locais foram comprovados; não houve execução Android nem homologação Supabase. Notificações internas são componentes da interface, diferentes de service worker/push.

Data da avaliação: 28 de agosto de 2026.

## Conclusão

A arquitetura atual é viável para uma versão mobile com Capacitor sem reescrever o Health365. O mesmo HTML, CSS e JavaScript foi empacotado em um projeto Android, e o Capacitor reconheceu o plugin nativo `@capacitor/device`.

A viabilidade estrutural está comprovada. A homologação funcional completa ainda depende de duas condições externas: configurar um projeto Supabase exclusivo do Health365 e executar o aplicativo em Android Studio, emulador ou aparelho Android.

O `Capacitor Doctor` aprovou as versões instaladas (`cli`, `core` e `android` 8.5.0). No navegador local, a página de login e o formulário de cadastro abriram sem erros de console; a página de diagnóstico também leu informações do Windows, bateria e idioma pela implementação web do plugin Device.

## 1. Abordagem utilizada

- A aplicação web permanece na raiz e continua publicável como site/PWA.
- O script `build:mobile` gera uma cópia distribuível em `dist/`.
- Supabase JS e Chart.js foram empacotados localmente, removendo dependência de CDN durante a inicialização do app.
- O Capacitor 8 usa `dist/` como `webDir` e mantém o identificador `com.health365.app`.
- O projeto nativo foi criado em `android/`.
- O plugin Device implementa a prova de comunicação JavaScript ↔ recurso nativo.
- A página `pages/mobile-diagnostico.html` testa a ponte nativa e a disponibilidade do Supabase sem integrar Health Connect ou HealthKit.

## 2. Alterações necessárias

- Inclusão das dependências do Capacitor, Device, Supabase JS, Chart.js e esbuild.
- Criação dos scripts de bundle, build mobile e sincronização Android.
- Substituição das bibliotecas carregadas por CDN por bundles locais.
- Desativação do registro do service worker no ambiente nativo.
- Criação da página isolada de diagnóstico mobile.
- Reforço da migração do Supabase com RLS, permissões explícitas da Data API, índices e privilégios mínimos das funções.
- Inclusão de instruções para configurar um projeto Supabase exclusivo.

## 3. Funcionalidades preservadas sem reescrita

As páginas, estilos, navegação, formulários, regras de métricas, dashboard, histórico, perfil, onboarding e relatórios foram copiadas diretamente para o aplicativo. O código de autenticação e acesso ao banco também é compartilhado entre web e mobile.

Chart.js e Supabase JS precisaram apenas mudar a forma de distribuição: agora são bundles locais, mas as chamadas feitas pelas páginas continuam as mesmas.

## 4. Matriz de validação

| Item | Evidência atual | Estado |
|---|---|---|
| Abertura das páginas | 14 páginas verificadas pelo smoke test e copiadas para os assets Android; login e cadastro abertos no navegador sem erros de console | Web aprovado; execução no aparelho pendente |
| Cadastro | Fluxo e chamadas `signUp` presentes | Pendente de Supabase próprio |
| Login | Fluxo `signInWithPassword` presente | Pendente de Supabase próprio |
| Persistência da sessão | Cliente usa `persistSession` e `autoRefreshToken` | Pendente de teste de reabertura no aparelho |
| Onboarding | Página e acesso a `profiles`/Storage empacotados | Pendente de Supabase próprio |
| Dashboard | Página e regras empacotadas | Pendente de teste integrado |
| Leitura/gravação de métricas | Operações e RLS definidas | Pendente de Supabase próprio |
| Perfil | Fluxo empacotado | Pendente de teste integrado |
| Avatar | Bucket e políticas definidos; UI empacotada | Pendente de Supabase próprio |
| Histórico | Página e consultas empacotadas | Pendente de teste integrado |
| Relatórios/Chart.js | Bundle local criado e referência validada | Aprovado no build; renderização no aparelho pendente |
| Navegação | Referências locais verificadas pelo smoke test | Aprovado estaticamente |
| Notificações internas | Código e service worker preservados | Web preservada; comportamento nativo requer teste e desenho futuro |
| Supabase dentro do app | Cliente e diagnóstico incluídos nos assets Android | Pendente das credenciais públicas do Health365 |

## 5. Prova de acesso nativo

O comando de sincronização encontrou `@capacitor/device@8.0.3` e o registrou no Android. A página de diagnóstico chama `Device.getInfo()`, `Device.getBatteryInfo()` e `Device.getLanguageTag()` diretamente do JavaScript.

Isso comprova que a arquitetura consegue incluir plugins nativos. A leitura real do aparelho será considerada homologada somente quando o botão **Testar recurso nativo** for executado no Android e indicar `nativePlatform: true` e `capacitorPlatform: android`.

## 6. Problemas e limitações encontrados

- A configuração atual do frontend aponta para um projeto Supabase antigo que não responde. Ela deve ser substituída pela URL e chave pública do novo projeto Health365.
- Não há Android Studio/SDK e aparelho ou emulador disponível neste ambiente; por isso não foi possível gerar e abrir um APK.
- Recuperação de senha no aplicativo precisará de deep link para retornar ao app.
- Web Push/service worker não deve ser tratado como equivalente a notificações nativas. Uma versão móvel de produção provavelmente usará notificações locais ou push nativo.
- Geolocalização em segundo plano e execução com tela apagada exigirão desenho nativo específico e permissões adicionais.
- iOS não foi criado nesta fase e exigirá macOS/Xcode para compilação.

## 7. Impacto futuro das APIs de saúde

Health Connect e HealthKit podem ser adicionados por plugins Capacitor existentes ou por um plugin Capacitor próprio. A interface web e as regras do Health365 podem continuar compartilhadas, enquanto uma camada JavaScript normaliza os dados recebidos de Android e iOS.

Antes dessa integração serão necessários:

- mapear tipos, unidades, origem e deduplicação de cada métrica;
- pedir permissões de saúde no momento adequado e explicar seu uso;
- separar dados manuais de dados importados;
- definir sincronização incremental e tratamento de revogação de acesso;
- revisar privacidade, retenção, consentimento e requisitos das lojas;
- testar diferenças entre Health Connect e HealthKit.

Nenhum impedimento arquitetural exige uma aplicação mobile separada neste momento. A recomendação é concluir a homologação dos fluxos com o Supabase próprio e em um aparelho Android antes de iniciar a integração de saúde.
