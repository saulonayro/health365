# Feedback de acesso e evidências — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tornar claros os estados de CAPTCHA, confirmação de e-mail e 2FA, documentar evidências honestas para o artigo e gerar um APK de teste.

**Architecture:** Ajustes de interface nos fluxos existentes, sem mudança de contrato Auth, banco ou comunidade. As notas acadêmicas distinguem teste exploratório relatado, testes automatizados e eficácia não avaliada.

**Tech Stack:** HTML, JavaScript, React, testes Node/JSDOM, Capacitor/Gradle.

**Spec:** `C:/Users/Saulo/Downloads/plano_health365_v2.docx` e confirmação do usuário em 01/12/2026.

## Global Constraints

- Preservar o login Supabase e a imposição de MFA pelo banco.
- Não publicar comunidade, concluir migração de calorias ou declarar eficácia em hábitos.
- Não afirmar que testes exploratórios equivalem a estudo com participantes aprovado por Comitê de Ética.
- Não adicionar secrets, `supabase/.temp` nem arquivos de build ao commit.

## Review Focus

- Cadastro sem sessão deve mostrar instruções persistentes sem revelar se o endereço já existia.
- CAPTCHA expirado ou com erro não pode continuar exibindo confirmação positiva.
- MFA deve continuar bloqueando acesso ao perfil até o código ser confirmado.
- Texto de onboarding da Prisma deve deixar claros seus limites clínicos.
- APK gerado não prova teste físico da versão recém-gerada.

## Tarefas

### 1. Feedback do cadastro e CAPTCHA

**Files:** `assets/js/auth/registro.js`, `assets/js/core/auth-captcha.js`, `tests/access-feedback.test.mjs`.

- [x] Testar aviso persistente com endereço informado e pasta de spam, sem redirecionamento automático.
- [x] Testar estados verificado, expirado e erro do Turnstile, inclusive reinício.
- [x] Implementar mensagens mínimas e passar nos testes focados.

### 2. Orientação do 2FA e da Prisma

**Files:** `pages/entrar.html`, `pages/conta.html`, `src/prisma/components/EmptyState.jsx`, testes de UI existentes.

- [x] Testar orientação no HTML para o código após a senha e apresentação/limites da Prisma.
- [x] Ajustar cópia sem mudar permissões nem Auth.
- [x] Passar nos testes focados. Inspeção visual em aparelho permanece para a etapa de teste físico.

### 3. Evidência, pacote e entrega

**Files:** `docs/academico/CONTEXTO-ARTIGO-2026-12-01.md`, saída local do Android.

- [x] Rodar suíte, builds web/mobile e registrar resultados reais, inclusive falhas ambientais da suíte completa.
- [x] Registrar limites, sugestões de redação e distinção entre teste exploratório e estudo de eficácia.
- [x] Revisar diff, commitar somente arquivos fonte/documentação aprovados e gerar APK de teste. O APK compilado ainda precisa de teste físico próprio.
