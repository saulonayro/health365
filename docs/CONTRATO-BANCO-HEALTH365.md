# Contrato de integração — Health365

Extensão local de 16/11/2026: [sequência e mascote](SEQUENCIA-E-MASCOTE.md). O SQL 18 acrescenta restaurações privadas e trata `last_success_date` como âncora de continuidade; somente `streak_days.success` comprova metas cumpridas. Não publicado no banco online.

Revisão de 15/09/2026. Este documento descreve requisitos; **não cria tabelas nem executa SQL**.
Destino autorizado: projeto `qvlrehdgsdlpgjyhllbc`. A migration antiga é referência, não uma versão aprovada para instalação.

**Atualização da etapa SQL:** o candidato revisado está em `supabase/sql/01-instalar-health365.sql`.
Leia [o roteiro atual](../supabase/sql/README.md), [segurança e privacidade](SEGURANCA-E-PRIVACIDADE.md) e `UX-CONTRACT.md` para as regras atuais. As seções históricas abaixo preservam requisitos e limitações; publicação, sequência e alimentação foram atualizadas nos guias mantidos. Não reativar alimentação percentual nem escrita pública de contato.

## 1. Chamadas efetivamente usadas pelo código

| Objeto | Consumidores | Operações necessárias |
|---|---|---|
| Auth | scripts auth, core, páginas | getUser, signUp, signInWithPassword, resetPasswordForEmail, updateUser, signOut local, eventos de sessão |
| profiles | core, onboarding, perfil e páginas privadas | SELECT próprio; UPSERT por id no onboarding; UPDATE foto_url com retorno da linha |
| metricas_diarias | dashboard, perfil, histórico, relatórios | SELECT próprio por data/intervalo; UPSERT parcial por user_id,data retornando linha |
| streaks | streak.js | SELECT próprio, leitura de contadores |
| streak_days | streak.js, Edge Function | SELECT por dono/data; escrita somente por função confiável |
| sync_my_streak | widget, dashboard, atividade | RPC autenticada com p_date; recalcular estado, devolver JSON |
| atividades | atividade.js | INSERT própria, retorno de id; SELECT últimas 10 concluídas |
| atividade_pontos | atividade.js | UPSERT com ignoreDuplicates por atividade_id,registrado_em |
| finish_activity | atividade.js | RPC autenticada, conclusão e crédito dos minutos em transação única |
| push_subscriptions | push-notifications.js, Edge Function | SELECT/UPSERT/DELETE próprio no cliente; processamento administrativo no backend |
| contact_messages | contato.js | INSERT público ou autenticado; cliente não precisa listar mensagens |
| Storage avatars | data-utils.js, onboarding, perfil | INSERT de imagem sob pasta do dono; URL pública; substituição do vínculo em profiles |

Nenhuma chamada do frontend deve usar service role. A chave pública fica em `HEALTH365_CONFIG.supabasepublishablekey`.

## 2. Perfis

- `id`: UUID, PK, vinculado a Auth; não aceitar dono diferente de auth.uid().
- `nome`: texto aparado, 2–120 caracteres no perfil completo. Trigger de cadastro pode criar perfil incompleto; não exigir campos de onboarding antes dessa etapa.
- `data_nascimento`: date civil, não futura. A UI exige preenchimento para concluir o perfil.
- `genero`: masculino, feminino, outro ou prefiro_nao_dizer.
- `altura`: inteiro 100–250 cm; `peso`: 30–300 kg, UI em passos de 0,1.
  - `meta_sono`: 4–12 horas, passos de 0,1; `meta_exercicio_minutos`: inteiro 1–600. `meta_alimentacao` permanece somente como campo percentual legado no banco, sem edição ou uso nas métricas atuais a partir da unificação de 15/10/2026; não é meta calórica.
- `meta_agua_ml`: inteiro 500–15000 mL/dia. A interface sugere `peso × 35 mL`, mas permite ajuste e não apresenta o resultado como prescrição médica.
- `tipo_sanguineo`: null ou a_plus/a_minus/b_plus/b_minus/ab_plus/ab_minus/o_plus/o_minus.
- `cidade`: null ou texto até 120; `bio`: null ou texto até 1000; `foto_url`: null ou URL da imagem vinculada.
- `perfil_completo`: booleano. Aplicar consistência dos campos obrigatórios no banco, não só na UI.
- Timestamps gerados pelo servidor. O cliente não depende de enviar criado_em/atualizado_em.
- Trigger de novo usuário: criar perfil incompleto e estado inicial de streak; deve funcionar tanto com confirmação de e-mail ativa quanto sem sessão imediata.
- Perfil completo continua privado. A futura comunidade exigirá projeção explícita de campos públicos, não SELECT público em profiles inteiro.

## 3. Métricas e significado dos campos

Uma linha por `(user_id, data)`, com unicidade real. `data` é um dia civil, não um timestamp UTC.

| Campo | Intervalo aceito pela interface |
|---|---|
| horas_sono | 0–24, passos 0,1 |
| qualidade_sono | inteiro 0–5; 0 significa não informada |
| refeicoes_saudaveis / refeicoes_total | inteiros 0–20; saudáveis <= total |
| atividade_fisica_minutos | inteiro 0–1440 |
| agua_ml | inteiro 0–15000 mL/dia |

Requisitos de persistência:

- O UPSERT parcial de sono não pode apagar alimentação/exercício/hidratação já existentes. Testar isso no PostgREST real.
- SELECT deve retornar os campos gravados; falha ou ausência de linha não pode ser tratada como confirmação.
- O registro manual de exercício representa **total do dia**, não incremento. Finalizar atividade acrescenta somente o crédito ainda não aplicado àquele total.
- Dois finalizadores concorrentes não podem perder incrementos; duas gravações manuais do mesmo campo seguem substituição pelo último valor confirmado. Se o produto exigir edição concorrente sem perda, adicionar versionamento antes de liberar esse caso.
- Consulta de N dias inclui hoje e N−1 dias anteriores, sem incluir o futuro; índices por dono/data.
- Datas do cliente usam o fuso do dispositivo. Antes de impor limites de data no servidor, definir um fuso IANA canônico por usuário ou uma regra explícita para viagens. Não comparar simplesmente com meia-noite UTC.
- **Limitação semântica atual:** a estrutura antiga usa zero como ausência de progresso. Uma linha pode conter só uma área preenchida; médias atuais são por dia registrado e incluem zeros. Isso não comprova que a pessoa dormiu zero horas. Caso se deseje distinguir “não informado” de “zero registrado” por área, a etapa SQL deve adotar campos nullable ou indicadores de preenchimento e ajustar os resumos antes da homologação. Não mudar essa semântica silenciosamente.
- Não criar linha fictícia ao concluir onboarding.

## 4. Streak: contrato e correções obrigatórias

Chamada: `sync_my_streak({p_date: 'YYYY-MM-DD'})`.
Retorno esperado: `{success:boolean, goalsMet:number, currentStreak:number, longestStreak:number, progress:{sono,alimentacao,exercicio,agua}}`.
Progressos são razões entre 0 e 1; a UI converte em percentual.

- Regra histórica: pelo menos duas áreas com 70% da meta. Config e SQL precisam concordar; não permitir que parâmetros enviados pelo usuário definam a pontuação do servidor.
- A migration antiga incrementa contadores e falha em reprocessamento retroativo, remoção de um dia bem-sucedido e sequência vencida. Substituir por cálculo consistente a partir dos dias válidos, com controle de concorrência.
- Repetir a mesma chamada deve devolver o mesmo estado sem incrementar novamente.
- Recalcular um dia anterior não pode tornar esse dia o último sucesso se há sucessos posteriores.
- Dia de hoje incompleto pode manter a sequência de ontem; lacuna antes de ontem deve interrompê-la. Recorde e sequência atual precisam ter definições explícitas.
- Alteração das metas do perfil precisa de política histórica: preservar metas usadas no dia ou recalcular o período inteiro. Definir antes de escrever a função definitiva.
- Hidratação é diária. O progresso é `agua_ml/meta_agua_ml_dia`, limitado a 1; 70% concede uma área para o streak.
- A meta usada no dia é preservada em `meta_agua_ml_dia`, como ocorre com as demais áreas.
- Bloquear escrita direta do cliente em streaks/streak_days. RPC deve obter identidade de auth.uid(), ter search_path fixo e EXECUTE apenas para os papéis necessários.

## 5. Atividades e pontos GPS — requisitos novos

O cliente já foi preparado para este contrato. O SQL antigo NÃO o satisfaz.

Campos de atividades lidos/gravados: id, user_id, tipo (caminhada/corrida), inicio, fim, duracao_segundos, distancia_metros, ritmo_medio_seg_km, velocidade_media_kmh, status (em_andamento/concluida/cancelada) e timestamps. O INSERT do cliente só envia user_id/tipo/inicio; defaults e campos calculados pertencem ao servidor.

### Pontos

Campos enviados: atividade_id, user_id, registrado_em, latitude, longitude, precisao_metros, altitude_metros, velocidade_ms.
Validar coordenadas, precisão não negativa, valores opcionais null, dono e associação à atividade.
Criar unicidade `(atividade_id, registrado_em)` para que retentativas do mesmo lote não dupliquem pontos.
O cliente usa `upsert(..., {onConflict:'atividade_id,registrado_em', ignoreDuplicates:true})`; considerar grants e RLS exigidos por essa operação, sem permitir mover ponto de outra conta.
Impedir novos pontos em atividade de outro dono ou já encerrada, conforme a ordem transacional definida.

### Finalização

RPC nova: `finish_activity({p_atividade_id, p_fim, p_distancia_metros, p_data})`.
Retorno mínimo: `{activityId: UUID, alreadyCompleted: boolean, exerciseMinutesAdded: integer}`.

A função deve:

1. Exigir autenticação e obter/validar dono internamente.
2. Travar a atividade e o acumulado diário em ordem consistente.
3. Validar estado, início/fim, distância, data atribuída e limites; calcular duração, ritmo e velocidade no servidor.
4. Calcular crédito em minutos uma única vez; nenhuma atividade de duração zero deve ganhar um minuto artificial.
5. Atualizar atividade e métrica diária na **mesma transação**, com rollback em falha.
6. Guardar data e crédito associados à conclusão para impedir crédito repetido após resposta perdida ou troca do parâmetro p_data.
7. Repetição da conclusão deve retornar a conclusão original com alreadyCompleted, sem novo crédito. Rejeitar conclusão de atividade cancelada.
8. Proteger os campos calculados contra UPDATE direto do cliente.

Streak é sincronizado depois, separadamente. Se falhar, a atividade permanece salva e a interface informa atualização pendente.
O cliente mantém o mesmo p_fim e o lote pendente para tentar novamente. Em 14/10/2026, a suíte de banco temporário confirmou transações reais, concorrência e deduplicação; isso não equivale a testar o PostgREST/Auth remoto em produção.

Limitações: a fila GPS é em memória; fechar/encerrar à força a página pode perder pontos ainda não enviados. Não há retomada após crash, sincronização offline durável ou GPS em segundo plano garantido. Em 14/10/2026, a coleta Android em primeiro plano foi preparada com @capacitor/geolocation 8.2.3 e permissões opt-in de localização precisa; compilação e testes de software passaram, mas a medição física ainda precisa de teste no telefone.

O cliente usa o fuso de profiles para p_data e valida o comprovante de conclusão antes de anunciar o crédito. A notificação compartilhada de exercício atualiza os consumidores já existentes. Perda da resposta de INSERT bloqueia outra criação até consulta explícita por dono/início/tipo; nenhum UUID de atividade é inventado para contornar os grants existentes. Não houve mudança de schema nesta etapa. Calorias gastas e BPM não são adicionados a estas tabelas: o primeiro tem apenas contrato preparatório de prévia de smartwatch, e o segundo permanece etapa posterior.

## 6. Avatar/Storage

- Bucket `avatars` público, como solicitado; fotos não são privadas só porque o perfil é.
- Tipos: JPEG/PNG/WebP; máximo 5 MiB. Validar no Storage; validação de MIME no navegador é só a primeira barreira.
- Nome: `<auth.uid()>/<uuid>.ext`. URL nova para cada upload evita cache antigo.
- INSERT/UPDATE/DELETE restritos ao dono. Bucket público permite leitura por URL sem precisar expor listagem irrestrita de metadados em storage.objects.
- Vincular foto ao perfil e devolver linha atualizada. Se a confirmação falha, não anunciar sucesso.
- Storage e tabela não formam uma única transação: uploads interrompidos podem ficar órfãos. Definir limpeza segura de objetos não referenciados e política para avatares anteriores antes de produção. Não apagar objeto imediatamente após timeout de atualização cuja conclusão é incerta.

## 7. Push web e backend

Campos: id UUID, user_id, endpoint único, p256dh, auth, reminder_time, timezone IANA, enabled, last_notified_date, timestamps.
Inscrições e chaves são privadas; SELECT por dono. Endpoint não pode ser reaproveitado por outra conta via UPSERT que ignore RLS.
O cliente confirma titularidade antes de mostrar “ativo”; no logout remove inscrição própria deste navegador antes de encerrar a sessão local.
Falha ao remover inscrição é exibida e interrompe a confirmação de logout. Avaliar futura opção explícita de saída local com aviso de lembrete pendente; não declarar limpeza remota sem confirmação.

Edge Function revisada, ainda não implantada:

- POST autenticado por segredo de cron ou credencial administrativa do backend; ausência de configuração nunca autoriza execução.
- Exige VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT e WEB_PUSH_ALLOWED_HOSTS (lista de hosts oficiais exatos, confirmados pelo operador).
- Só envia a endpoints HTTPS permitidos; validar também os campos de inscrição no banco.
- Pagina lotes de 200; isola fuso inválido e erros por inscrição.
- Faz reserva atômica pelo last_notified_date para evitar tentativas concorrentes duplicadas. **Esse campo passa a representar tentativa reservada, não recibo de entrega.** Recomenda-se renomear/separar campos de tentativa/envio na etapa SQL e atualizar a função em conjunto.
- Falha/crash após a reserva não tem retry automático no mesmo dia. O retorno distingue contadores sent, failed, skipped, expired. Push nunca tem garantia de entrega exatamente uma vez.
- 404/410 removem inscrição inválida. Outros erros não são anunciados como sucesso.
- Para escala/retentativas confiáveis, projetar fila, lease e auditoria; o processamento atual pode atingir limites de execução em muitos assinantes.
- Usuário não pode manipular livremente campos administrativos de reserva/envio; usar privilégios por coluna ou função dedicada.
- Secrets de um pacote antigo não devem ser reutilizados se foram compartilhados. Provisionar/rotacionar no projeto correto e verificar correspondência com a VAPID pública.

Push nativo Android não foi implementado. Não confundir toast interno, Web Push e push do sistema Android.

## 8. Contato e segurança geral

- nome 2–120, mensagem 10–5000, e-mail válido. Corrigir regex SQL antiga com barras duplicadas e testar espaços/quebras de linha.
- user_id pode ser null em contato público; autenticado só pode informar o próprio id.
- Cliente não precisa ler todas as mensagens nem escrever status administrativo. RLS não substitui rate limit/antispam; proteger o formulário público antes de produção.
- Definir grants da Data API explicitamente; não confiar em exposição automática do schema public.
- Revisar índices redundantes no SQL antigo e índices das FKs/filtros usados.
- Usar uma transação de instalação quando apropriado; validar instalação limpa e tratamento de usuários já existentes. IF NOT EXISTS sozinho não migra constraints de tabelas antigas.
- `public.rls_auto_enable()` só foi relatada por outra conversa. Obter sua definição, proprietário, event trigger e grants antes de qualquer correção. Não remover por nome.

## 9. Aceite obrigatório depois da instalação

Executar como anon, usuário A e usuário B: A não lê/edita dados de B, B não escreve nas pastas de A, anon não acessa saúde/perfil/GPS/push/mensagens privadas. Avatar público por URL deve funcionar.
Testar chamadas RPC diretas com dono alheio, data futura, repetição e concorrência. Testar sobrescrita de campos administrativos.
Verificações de catálogo não substituem esses testes. Nenhum resultado aqui deve ser marcado PASS antes de execução comprovada no banco autorizado.

Referências consultadas: [mudanças de exposição da Data API](https://supabase.com/changelog), [controle de acesso do Storage](https://supabase.com/docs/guides/storage/security/access-control), [eventos de autenticação](https://supabase.com/docs/reference/javascript/auth-onauthstatechange).
