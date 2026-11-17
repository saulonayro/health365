# Atividade Android em segundo plano — desenho

## Intenção

Permitir que caminhada, corrida e cronômetro de exercício continuem visíveis e confiáveis quando a pessoa minimiza o Health ou apaga a tela. Durante uma sessão iniciada deliberadamente, uma notificação Android persistente informa o tipo e a duração e oferece pausar/retomar, encerrar e voltar à atividade. Cancelar e descartar existe somente dentro do app. A pausa deve interromper tanto o cronômetro quanto a aquisição de GPS; não pode contar tempo ou distância durante a pausa. O Health não se apresenta como reprodutor de música.

## Estado atual verificado

- Android usa Capacitor 8.5.1, `minSdk 24`, `targetSdk 36`; o Manifest declara localização aproximada e precisa, sem serviço de localização em primeiro plano.
- A página de atividade inicia `watchPosition` a partir da WebView e grava pontos em lotes pelo cliente Supabase. Minimizar, suspender ou encerrar o processo WebView pode parar o callback. O tempo exibido é calculado pelo relógio JS.
- A atividade de caminhada/corrida e pontos são persistidos no banco durante a sessão, mas pontos ainda pendentes vivem só na memória da página. Portanto, manter apenas uma notificação nativa não basta: a coleta precisa sobreviver ao ciclo de vida da WebView e entregar os pontos sem perda/duplicação.
- A página atual descreve corretamente que primeiro plano é o único fluxo garantido. Web permanece fora desta proposta.

## Objetivos

- Serviço Android de localização em primeiro plano, com tipo `location`, iniciado enquanto o app está visível e após explicação/permissão compatíveis.
- Estado autoritativo de sessão no componente nativo: atividade/conta, início, pausas, duração ativa, estado GPS e identificador de operação.
- Receber pontos no serviço, validar e manter fila local recuperável, entregar eventos/estado à WebView quando viva e reconciliar lotes ao reabrir a página. Não duplicar pontos nem creditar minutos duas vezes.
- Notificação contínua, acessível e acionável: título/tipo da sessão, duração ativa e ações Pausar/Retomar e Encerrar. Tocar no corpo retorna à rota da atividade em andamento (caminhada/corrida ou exercício). Não há ação Cancelar na notificação.
- Uma pausa congela duração e pace e para GPS. Retomar recomeça a coleta sem interpolar a lacuna. Encerrar valida/grava resumo e créditos pelo fluxo existente. Cancelar fica somente na interface do app, abre confirmação e, se confirmado, interrompe o serviço e descarta a sessão/pontos sem crédito. Falha de rede preserva estado recuperável e não finge conclusão.
- Registrar opt-in, finalidade, estado da permissão e tratamento local/de sincronização; sem compartilhamento a terceiros neste trabalho. Localização só é usada enquanto há sessão ativa.
- Preservar funcionalidade atual no navegador. Sem prometer rastreamento se a pessoa negar localização, desligar GPS, forçar parada, reiniciar o aparelho ou se o fabricante encerrar o serviço.

## Fora de escopo

- iOS/Core Location, rastreamento em navegador com tela apagada, otimização de bateria do fabricante, smartwatch, mapa/elevation API, upload automático de rota a terceiros, compartilhamento público, notificações promocionais e publicação/Play Store.
- Fingir que a atividade é uma sessão de mídia para forçar o card Spotify/Quick Settings. O sistema recebe notificação de serviço de atividade legítima, não controles de áudio.

## Abordagens consideradas

1. **Recomendada/escolhida — serviço Android dedicado + notificação contínua.** Serviço Kotlin com `foregroundServiceType="location"`, ligado a um contrato Capacitor estreito. A coleta e fila durável pertencem ao serviço; a WebView trata interface, Auth/Supabase e reconciliação idempotente. A UI oferece a integração principal e a notificação é o controle de contingência. Vantagem: continua quando JS é suspenso e torna explícitas permissões/controles; custo: novo protocolo nativo, persistência e testes em aparelhos reais.
2. **Somente manter o JavaScript/WebView acordado (Wake Lock).** Mais simples, sem processo coletor, mas o sistema/fabricante ainda pode suspender o app e interromper GPS; não resolve confiavelmente a falha observada. Não recomendado.
3. **Android `MediaSession` para copiar o cartão Spotify.** Poderia preencher superfície de controles de mídia, mas representa incorretamente um treino como áudio e traz semântica/compatibilidade desnecessárias. Rejeitado em favor de notificação `location` própria.

## Segurança, privacidade e autorização do sistema

- A solicitação acontece somente após a pessoa iniciar a atividade no app visível; explicação contextual e escolha clara antes de abrir prompts. Não adicionar `ACCESS_BACKGROUND_LOCATION` por padrão se a sessão puder continuar como foreground service iniciado em primeiro plano; confirmar o requisito final contra target SDK e política de distribuição durante implementação.
- Android requer tipo de serviço `location`, permissões e notificação visível; o FGS de localização não pode ser criado livremente com app já em background quando faltam condições/permissões. Para Android 11+, eventual acesso “o tempo todo” exige ida às Configurações e explicação, sem bloquear uso quando recusado. Fontes: [permissões de localização](https://developer.android.com/develop/sensors-and-location/location/permissions), [serviços foreground por tipo](https://developer.android.com/develop/background-work/services/fgs/service-types?hl=en), [acesso à localização em segundo plano](https://developer.android.com/develop/sensors-and-location/location/permissions/background).
- Notificação persistente identifica claramente atividade e ações; notificações recusadas/indisponíveis produzem tratamento explícito e não iniciam uma coleta invisível. Seguir privilégios mínimos, canal próprio e estados de permissão.
- Vincular serviço à sessão e ao dono Auth previamente autenticado. Uma troca de conta não pode atribuir pontos ao novo dono. Nunca expor localização num Intent externo, URI, log ou notificação; o Intent só contém rota/tipo e ID opaco não sensível.
- Persistência local limitada/criptografada, sem backup Android, limpeza após confirmação do servidor ou cancelamento confirmado. Definir recuperação para processo morto e fila offline sem criar duplicatas; nenhum envio a terceiros neste recurso.
- Serviços Android/iOS têm limites de bateria/OS. Medir consumo e não alegar cobertura garantida contra force-stop/falta de sinal.

## Experiência e regras propostas

- Iniciar na página mantém o fluxo atual de conta/perfil; após confirmação do registro, inicia o serviço nativo e notificação.
- Pausar/retomar na página e na notificação compartilham uma única transição idempotente. Relógio usa tempo ativo acumulado, não `Date.now()-startedAt`; trajeto conserva segmentos e marca interrupções.
- Notificação: `Health365 · Caminhada` (ou Corrida/Exercício), duração ativa, distância quando sincronizada, ação Pausar/Retomar e Encerrar. Corpo toca e abre tela correspondente. Cancelar e descartar permanece exclusivamente na tela do app.
- Encerrar, pela página ou notificação, para o GPS, reconcilia pontos persistidos/fila, então confirma duração ativa/distância e créditos com revisão/recibo do servidor. Resposta perdida repete o mesmo identificador.
- Cancelar dentro do app interrompe e mostra aviso do que será descartado; requer confirmação explícita. Se o servidor não confirmar remoção, a UI não anuncia que a atividade foi apagada e mantém caminho de recuperação.
- Em atividade genérica de treino, integração exata depende de existir sessão/cronômetro identificável na página de treino; não inferir tipo ou duração a partir de texto solto.

## Aprovação pendente

Este documento registra a proposta recomendada que o autor aceitou explorar; ainda não autoriza alteração de manifesto, permissões, banco, código ou APK. O autor esclareceu que Encerrar salva a atividade e Cancelar/descartar deve ficar dentro do app, nunca na notificação. Antes da implementação, o autor deve aprovar este desenho, o alcance inicial Android-only e os requisitos de teste em telefone.
