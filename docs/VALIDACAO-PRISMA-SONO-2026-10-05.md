# Prisma, modo sono e acessibilidade — validação de 05/10/2026

## Implementado

- Tema claro, noturno e do dispositivo; textos 100%, 125%, 150% e 200%; redução de movimento. Aparência local, disponível sem login. Contratos em DESIGN.md/UX-CONTRACT.md.
- Modo sono oficial no dashboard. Usa timestamps por conta/dispositivo; não detecta sono. Tema temporário noturno, duração antes/depois da meta, restauração da preferência, percepção opcional ao acordar. Registrar exige conferir e salvar o formulário existente. Demonstração de 10 segundos não oferece gravação de métricas.
- Prisma oficial em pages/prisma.html; backend HTTPS no projeto Supabase Health365 qvlrehdgsdlpgjyhllbc. O nome técnico da função existente permanece prisma-test; o APK usa esse endpoint hospedado, não localhost:5510.
- Memória, resumo e lembrete de retorno desligados por padrão. Retenção padrão 90 dias, opção 30; consentimento também por pergunta. Histórico limitado às últimas 6 interações; Nova conversa só limpa a tela.
- Orientações de uso/acessibilidade sem alterações automáticas. Questões de acessibilidade comuns têm resposta fixa, sem enviar a pergunta ao modelo. Conversa casual real foi confirmada pela Groq.
- Alarmes Android únicos para meta do sono e retorno após 14 dias. Opt-in/permite notificações por ação; IDs estáveis, cancelamento no logout, toque direcionado ao dashboard. Não garantem hora exata sob economia de bateria.
- Segredo Groq salvo exclusivamente nos Secrets do Health365. Nenhuma alteração em outros projetos. Chave atual vence em 04/11/2026; substituição por credencial de maior duração depende do responsável.

## Evidência concluída

- 113 testes automatizados aprovados; smoke de 17 páginas.
- 13 testes SQL em PostgreSQL temporário e isolado: duas contas, RLS, consentimento, idempotência, limpeza, retenção e cota global. Sem contas reais usadas nesses testes.
- Backend publicado: OPTIONS 204 com CORS explícito; chamada anônima negada com 401. Preferências lidas e salvas pela sessão existente, preservando memória/resumo/lembrete desligados. Default 90 confirmado no SQL remoto.
- Navegador: pergunta casual respondida pela Groq; instruções de acessibilidade, modo sono noturno, reload, excesso após meta, encerramento e restauração do tema claro. Demonstração não gravou métricas. Cancelar/Escape no diálogo de apagar não remove dados e retorna o foco ao botão.
- Viewport de 360px (área útil 345px devido à scrollbar), textos 200%: preferências, perfil e relatórios sem overflow horizontal da página; cabeçalho sem sobreposição marca/conta. Navegação possui scroll próprio.
- DESIGN.md: lint oficial com zero erros/avisos.
- Build Android debug concluído; integridade de 83 arquivos públicos sincronizados, sem .env/SQL/backend/fixtures. Pacote com minSdk 24 (Android 7+) e alvo 36. Nenhum aparelho conectado ao adb durante esta validação.

## Limitações e próximos testes

- Esta é uma candidata para homologação móvel, não release assinada para loja nem certificação WCAG. Sem entrega real dos novos alarmes, bloqueio de tela, app fechado, reboot, economia de bateria, leitor de tela e fluxo Google/CAPTCHA nesta versão, a homologação física não está encerrada.
- Rotina diária de limpeza física preparada em 07-prisma-cleanup-cron.sql, NÃO ativada até confirmação explícita. O filtro de leitura já oculta conversas fora da janela; ocultação não equivale a remoção física.
- Retorno de 14 dias nesta versão é Android local. Não existe novo emissor web de inatividade ativo. Um registro em outro dispositivo só atualiza o alarme local ao sincronizar/reabrir o app.
- Sessões/percepções do sono ficam locais; apenas a duração confirmada pelo usuário entra na métrica diária existente. Não são medições de sensor nem uma nova análise clínica.
- Cota gratuita controlada: 30 chamadas globais/dia, 5/minuto; sem fallback pago. A disponibilidade depende de Supabase/Groq e da credencial válida.
- Auditor estático premium em modo strict: 44 ocorrências, não verde. 37 avisos sobre botões: o parser procura handlers no HTML e não analisa listeners JS externos, como os do sono/Prisma exercitados nesta etapa. Os demais exigem triagem antes de tratá-los como bug ou falso positivo. 7 formulários legados usam validação nativa + JS, sem novalidate; não desabilitamos validação para satisfazer o parser. O relatório completo é tests/artifacts/premium-audit.json; requer triagem/modernização adicional, não equivale a 44 bugs reproduzidos nem a certificação de todas as telas.

## Fontes técnicas desta etapa

- [W3C — Resize Text](https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html): objetivo de ampliação a 200%.
- [Supabase — Secrets](https://supabase.com/docs/guides/functions/secrets): segredo apenas no servidor.
- [Chart.js — Colors](https://www.chartjs.org/docs/latest/general/colors.html), [Plugins](https://www.chartjs.org/docs/latest/developers/plugins.html) e [API](https://www.chartjs.org/docs/latest/developers/api.html): temas e atualização dos gráficos.

O APK debug está em android/app/build/outputs/apk/debug/app-debug.apk. Código e configurações públicas podem entrar no Git; APK, .env, arquivos de assinatura e relatórios temporários não.
