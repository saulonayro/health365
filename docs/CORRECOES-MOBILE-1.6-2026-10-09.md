# Correções mobile 1.6 — validação local

## Escopo e proteção dos projetos

Publicação autorizada exclusivamente no Health365, projeto `qvlrehdgsdlpgjyhllbc`.
O plugin recusou a consulta ao projeto por falta de permissão. A sessão de
navegador disponível não tinha uma aba Supabase logada. Nenhuma gravação remota
foi executada; Cauã e DoceChama não foram acessados nem alterados.
Não houve commit ou push. O checkout contém alterações anteriores preservadas.

## Correções

- Início consulta novamente as métricas ao retornar à página, recuperar a
  conexão ou restaurar o histórico. Só mostra dados confirmados; não inventa
  minutos ou horas a partir de eventos do cliente.
- O sono permanece automático com a sessão ativa. Continua atribuído ao dia da
  ativação, conforme decisão do usuário. Demonstração de 10 segundos não grava.
  Corrigido aviso preso em sincronização quando outra guia já confirmou o sono.
- Atalho de Treinos virou um botão secundário com ícone, foco e texto adaptável.
- Prisma: o pacote de publicação estava desatualizado em relação ao contrato de
  modelos de treino. Um script agora o regenera a partir das fontes a cada build
  mobile. Publicação é separada, nunca automática. Erro de servidor incompatível
  recebe orientação específica, sem culpar o tamanho da pergunta. Editar escolhas
  limpa o erro anterior e revoga o consentimento. Autorização adulta continua exigida.
- Android: dispatcher de retorno fecha primeiro diálogos/menu Mais e respeita
  proteção de formulários e geração pendente. Sem diálogo, volta no histórico;
  sem histórico, usa a rota de origem apropriada. Na raiz permanece aberto.
  Não chama minimização/saída a cada toque.

## Evidências

| Verificação | Resultado |
|---|---|
| Suíte completa de unidade/regressão | 240 aprovados, zero falhas |
| Dublê de UI, após ajuste final de restauração | Teste focado aprovado |
| Smoke | 18 páginas e 25 arquivos essenciais |
| Cronogramas SQL | 6 verificações em PostgreSQL 18 temporário |
| Créditos de treinos SQL | 7 verificações em PostgreSQL 18 temporário |
| Prisma SQL | 13 verificações em PostgreSQL 18 temporário |
| Build web, sync Android e assembleDebug offline | Concluídos |
| Integridade | 101 arquivos iguais na fonte, dist e Android |
| APK | Assinatura v2 verificada; Android 7+ mantido; sem SQL/.env/fixtures |
| git diff --check | Aprovado, apenas avisos LF/CRLF |

Navegador real, 390×844, com servidor que bloqueia conexões externas e usa
somente dados fictícios: validação sem consentimento, modelo educativo,
importação como rascunho, salvamento explícito, cronômetro restaurado ao navegar,
conclusão e retorno ao Início com minutos atualizados. Sessão de sono fictícia
de 8,5h exibida no Início ainda ativa. Tema noturno e atalho sem overflow horizontal.
Essas evidências não provam chamadas reais à Groq nem persistência no Supabase.
Foi corrigido também o dublê de teste para usar o fuso do perfil, preservar créditos
entre páginas e emular retries sem duplicação; ele não é distribuído no APK.

A auditoria premium strict retornou 33 apontamentos `affordance.actionless-button`.
Os controles usam listeners externos (dashboard, sono, perfil, OAuth, instalação,
diagnóstico e preferências); IconButton React encaminha props. O auditor não
reconheceu esses vínculos. Relatório bruto salvo fora do repositório em
`C:/Users/Saulo/.codex/visualizations/2026/08/11/019ff0fb-d80a-7610-a54f-fefee081e966/health365-audit-1.6.json`.
Não é apresentado como auditoria limpa nem substitui testes de interação.
Não há formatter/typecheck configurado no projeto.

## APK de teste e pendências

`exports/health365-1.6-correcoes-mobile-debug.apk`, versionCode 7, 8.920.952 bytes.
SHA-256: `B2741AB1C82C69289C1147C6EF67DED57D1655169DE6FF0608C557774F42331A`.
Assinado com a credencial Android Debug existente; não é release de produção.

Para homologação real: reconectar Supabase, confirmar novamente o ID antes de
qualquer gravação, inspecionar esquema e função atuais, publicar somente as
extensões `07-treinos-semanais.sql`, `08-treinos-realizados.sql` e a Prisma corrigida.
Não reinstalar `01-instalar-health365.sql` sobre o banco em uso.
Validar duas contas, persistência, modelos reais e métricas nas três telas.
No aparelho, conferir retorno entre páginas, fechamento de diálogos e descarte
protegido. O teste de retorno nesta etapa foi automatizado/compilado, não físico.

O modo sono calcula duração por timestamps. Com o app fechado o relógio continua
recuperável; a escrita da métrica ocorre quando o app retoma e consegue sincronizar,
não por um serviço de coleta contínua em segundo plano.
