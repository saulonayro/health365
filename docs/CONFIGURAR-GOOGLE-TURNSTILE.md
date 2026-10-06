# Configurar login Google e CAPTCHA

O código está preparado para login Google no navegador e no Android nativo, com `signInWithIdToken` e o token Turnstile enviados ao Supabase. Login por senha, cadastro e recuperação também enviam o token.

## Estado da configuração em 05/10/2026

- Turnstile Managed criado para `localhost` e `127.0.0.1`; CAPTCHA habilitado no Supabase exclusivo do Health365 (`qvlrehdgsdlpgjyhllbc`).
- Google Cloud: projeto `health365-auth`; consentimento externo em modo de testes; conta de teste `health365.tcc@gmail.com`; somente `openid`, e-mail e perfil.
- Cliente Web público: `1042418137761-0fkr1h8jf7vksgofvqe7a61b18cr0rpv.apps.googleusercontent.com`.
- Cliente Android debug público: `1042418137761-q9ehv9ceudq60j3qm3jaocd1sbucvac7.apps.googleusercontent.com`, package `com.health365.app`, SHA-1 `3B:E5:FD:DE:70:16:48:C4:53:18:81:DB:2D:ED:42:C8:E1:EC:67:4C`.
- Google habilitado no Supabase com os dois Client IDs e o segredo do cliente Web. Verificação de nonce permanece habilitada. Segredos não estão no código nem neste documento.
- Chaves públicas configuradas no frontend; 59 testes automatizados aprovados, sincronização Capacitor e `assembleDebug` concluídos, integridade dos 72 arquivos empacotados verificada.
- Teste real no navegador em `http://localhost:5500/pages/entrar.html`: Turnstile exibiu sucesso, liberou o botão oficial Google, a autenticação criou a conta `health365.tcc@gmail.com` com provedor Google no Supabase e redirecionou ao onboarding. A sessão persistiu após recarregar a página.
- Teste negativo real no endpoint de login por senha, com endereço fictício e sem token CAPTCHA: resposta HTTP 400, `captcha protection: request disallowed (no captcha_token found)`. Nenhuma conta foi criada nessa tentativa.
- Ainda é necessário testar os fluxos protegidos no telefone, inclusive Android 7. Nenhum dispositivo estava conectado ao ADB durante esta execução. Compilação, testes com mocks e sucesso no navegador não homologam o Android nem todos os cenários de cadastro, recuperação, expiração e cancelamento.
- Não foi ativado faturamento do Google Cloud nem publicado o consentimento para produção. Domínio público e política de privacidade ainda precisam ser configurados antes da publicação.

## 1. Configurar Turnstile

1. Crie um widget Turnstile na Cloudflare para os domínios usados pelo Health365. Inclua os hosts locais de desenvolvimento (`127.0.0.1` e `localhost`), o host usado pelo WebView Capacitor (`localhost`) e o domínio HTTPS publicado, quando definido.
2. Copie apenas a **Site Key** pública para `turnstileSiteKey` em `assets/js/core/config.js`.
3. No Supabase do Health365, abra **Authentication → Bot and Abuse Protection → CAPTCHA**, selecione **Cloudflare Turnstile**, informe a **Secret Key** e habilite a proteção.
4. A Secret Key fica somente no painel do Supabase. Não a coloque no JavaScript, em arquivo `.env` de frontend, no Git ou no chat.

Configure as duas pontas antes de ligar o CAPTCHA no painel: sem Site Key, os fluxos de autenticação não conseguem enviar resposta ao desafio.

## 2. Configurar Google Identity Services

1. No Google Cloud Console, crie um OAuth Client ID do tipo **Web application**.
2. Em **Authorized JavaScript origins**, cadastre as origens exatas usadas no desenvolvimento (`http://127.0.0.1:5500`, `http://localhost:5500` e `http://localhost`) e a origem HTTPS publicada, quando definida. O Google orienta cadastrar também `http://localhost` sem porta para testes locais: https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid . Não inclua caminhos como `/pages/entrar.html` nesses campos.
3. No Google Cloud, configure o consentimento e os escopos básicos `openid`, e-mail e perfil.
4. No Supabase do Health365 (`qvlrehdgsdlpgjyhllbc`), abra **Authentication → Sign In / Providers → Google**, habilite Google e informe o Client ID e o Client Secret do cliente Web. O Secret fica apenas no Supabase.
5. Em `assets/js/core/config.js`, defina `googleClientId` com o Client ID público usado na origem Web.
6. No endereço publicado do site, confirme que a política de privacidade e o domínio do app estão adequados antes de solicitar verificação/publicação do consentimento, caso o Google exija.

Este fluxo usa o botão oficial do Google, gera nonce aleatório por tentativa, valida a resposta Google no Supabase e envia o token Turnstile junto a `signInWithIdToken`. O nonce protege contra reutilização de uma credencial emitida para outra tentativa.

## 3. Fluxos protegidos

- Login por e-mail e senha.
- Cadastro por e-mail, senha e confirmação.
- Recuperação de senha.
- Login/cadastro Google no navegador.

O desafio precisa ser concluído para liberar o botão Google. Se expirar, o botão some até uma nova verificação; erros reiniciam o desafio. O Supabase valida os tokens com o segredo armazenado no painel, não apenas no navegador.

## 4. Login Google no Android

O APK usa `@capgo/capacitor-social-login` (linha compatível com Capacitor 8) e Google Credential Manager. O fluxo recebe o ID token do Google, associa o nonce de uso único e troca a credencial com `signInWithIdToken`, junto do token Turnstile. Não depende de callback OAuth por deep link para o login Google nativo; o redirecionamento por deep link para confirmação de e-mail continua sendo uma configuração separada.

1. No mesmo projeto do Google Cloud, crie um OAuth Client ID **Web application**. Cadastre as origens web exatas em JavaScript origins. Use este Client ID em `googleClientId` no `assets/js/core/config.js` e em `webClientId` da configuração nativa.
2. Gere o SHA-1 do APK de teste no projeto Android:

   ```powershell
   cd android
   .\gradlew signingReport
   ```

3. No Google Cloud, crie também um cliente OAuth **Android**, usando o package `com.health365.app` e o SHA-1 do variant `debug` que o comando mostrou. Crie outro cliente se mudar a chave de assinatura usada no APK distribuído.
4. Se a tela de consentimento estiver em modo de teste, adicione as contas Google usadas para homologação como test users.
5. No Supabase do Health365 (`qvlrehdgsdlpgjyhllbc`), habilite o provider Google usando o Client ID Web e seu Client Secret. O segredo deve ficar somente no painel.
6. Configure o Client ID Web público em `googleClientId`, a Site Key pública em `turnstileSiteKey`, gere novamente `dist` e sincronize o Capacitor antes de instalar o APK.

O requisito mínimo Android permanece **7/API 24**. Não elevamos a versão mínima. O CAPTCHA precisa ser testado no WebView com o domínio/host e a Site Key reais; o Turnstile depende de JavaScript, DOM storage e conectividade com `challenges.cloudflare.com`. Não marque Android como homologado com base apenas nos testes de navegador ou no build.

## 5. Homologação manual

Depois de configurar as chaves, teste no navegador HTTPS (ou `localhost`):

1. Login por e-mail com desafio válido; confirme falha sem desafio e após expiração.
2. Cadastro com confirmação de e-mail.
3. Recuperação de senha.
4. Login Google com conta existente e criação de conta nova.
5. Confira retorno ao dashboard ou onboarding e a persistência da sessão após recarregar.
6. Repita com uma conta diferente e confira que os dados permanecem separados.
7. Repita os fluxos protegidos no APK: CAPTCHA, Google nativo, login por senha, cadastro e recuperação.
8. Teste cancelamento do seletor Google, perda de rede, sessão persistente e conta nova (redirecionada ao onboarding).
9. Teste em Android 7/API 24 e em uma versão Android recente. O `assembleDebug` comprova compilação, não a homologação funcional em dispositivo.
