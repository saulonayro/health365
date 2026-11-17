# Atividade Android em segundo plano, mapa e inclinação — desenho

## Intenção

Permitir que caminhada e corrida iniciadas deliberadamente continuem registrando tempo, GPS e rota quando a pessoa minimiza o Health ou apaga a tela. Durante a sessão, uma notificação Android persistente informa o tipo e duração e oferece pausar/retomar, encerrar e voltar à atividade. No app, mostrar localização atual e trajeto sobre um mapa de ruas, e estimativa de elevação/inclinação calculada localmente a partir de amostras válidas. A pausa interrompe relógio ativo e GPS, sem contar tempo ou distância pausados. Cancelar/descartar fica somente dentro do app. O Health não se apresenta como reprodutor de música.

## Estado atual verificado

- Android usa Capacitor 8.5.1, `minSdk 24`, `targetSdk 36`; o Manifest declara localização aproximada e precisa, sem serviço de localização em primeiro plano.
- A página de atividade inicia `watchPosition` a partir da WebView e grava pontos em lotes pelo cliente Supabase. Minimizar, suspender ou encerrar o processo WebView pode parar o callback. O tempo exibido é calculado pelo relógio JS.
- A atividade de caminhada/corrida e pontos são persistidos no banco durante a sessão, mas pontos ainda pendentes vivem só na memória da página. Portanto, manter apenas uma notificação nativa não basta: a coleta precisa sobreviver ao ciclo de vida da WebView e entregar os pontos sem perda/duplicação.
- A página atual descreve corretamente que primeiro plano é o único fluxo garantido. Web permanece fora desta proposta.
- A interface atual desenha uma linha vetorial num canvas sem mapa de ruas. Não calcula subida nem inclinação; embora aceite e persista o campo de altitude, não o apresenta como métrica.

## Objetivos

- Serviço Android de localização em primeiro plano, com tipo `location`, iniciado enquanto o app está visível e após explicação/permissão compatíveis.
- Estado autoritativo de sessão no componente nativo: atividade/conta, início, pausas, duração ativa, estado GPS e identificador de operação.
- Receber pontos no serviço, validar e manter fila local recuperável, entregar eventos/estado à WebView quando viva e reconciliar lotes ao reabrir a página. Não duplicar pontos nem creditar minutos duas vezes.
- Notificação contínua, acessível e acionável: título/tipo da sessão, duração ativa e ações Pausar/Retomar e Encerrar. Tocar no corpo retorna à rota da atividade em andamento (caminhada/corrida ou exercício). Não há ação Cancelar na notificação.
- Uma pausa congela duração e pace e para GPS. Retomar recomeça a coleta sem interpolar a lacuna. Encerrar valida/grava resumo e créditos pelo fluxo existente. Cancelar fica somente na interface do app, abre confirmação e, se confirmado, interrompe o serviço e descarta a sessão/pontos sem crédito. Falha de rede preserva estado recuperável e não finge conclusão.
- Registrar opt-in, finalidade, estado da permissão e tratamento local/de sincronização. A localização só é coletada durante sessão ativa; não enviar a rota completa a terceiros. Solicitações de tiles do mapa revelam somente a área exibida ao provedor de mapas.
- Exibir mapa baseado em OpenStreetMap no rastreamento e ao consultar rota salva, com atribuição visível. Pedir localização precisa somente após ação explícita de iniciar e explicar a finalidade. O provedor recebe solicitações das áreas/tiles visíveis, não o conjunto completo da rota.
- Estimar ganho/perda de elevação e inclinação por trecho usando altitude GPS suavizada localmente, sem serviço externo de elevação. Identificar como estimativa e omitir valores quando houver amostras insuficientes/ruidosas.
- Preservar funcionalidade atual no navegador. Sem prometer rastreamento se a pessoa negar localização, desligar GPS, forçar parada, reiniciar o aparelho ou se o fabricante encerrar o serviço.

## Fora de escopo

- iOS/Core Location, rastreamento em navegador com tela apagada, otimização de bateria do fabricante, smartwatch, Google Maps, serviço externo de elevação, tiles offline, upload da rota completa a terceiros, compartilhamento público, notificações promocionais e publicação/Play Store.
- Fingir que a atividade é uma sessão de mídia para forçar o card Spotify/Quick Settings. O sistema recebe notificação de serviço de atividade legítima, não controles de áudio.

## Abordagens consideradas

1. **Escolhida para protótipo — serviço Android de localização + notificação e tiles OpenStreetMap.** Serviço Android ligado a contrato Capacitor estreito, seguindo a linguagem/estrutura já usada pelo módulo nativo. A coleta/fila durável ficam no serviço; WebView mantém interface, Auth/Supabase e reconciliação idempotente. A tela usa mapa baseado em OSM para posição e trajeto, com altitude GPS filtrada localmente para estimar elevação/inclinação. O provedor recebe requisições das áreas visíveis, não a rota inteira. Exige internet para os tiles, atribuição e respeito à política do provedor; sem promessa de disponibilidade ou modo offline. Inclinação permanece estimativa, não medição topográfica.
2. **Google Maps SDK.** Mapa familiar e SDK nativo, mas requer chave e faturamento configurado no Google Cloud, com potencial custo; não escolhido para o protótipo.
3. **Somente JavaScript/WebView ou Wake Lock.** Mais simples, mas Android/fabricante podem suspender JS e GPS; não resolve com confiabilidade o cenário de tela apagada. `MediaSession` para imitar cartão de música também foi rejeitada porque atividade não é áudio.

## Segurança, privacidade e autorização do sistema

- A solicitação acontece somente após a pessoa iniciar a atividade no app visível; explicação contextual e escolha clara antes de abrir prompts. Não adicionar `ACCESS_BACKGROUND_LOCATION` por padrão se a sessão puder continuar como foreground service iniciado em primeiro plano; confirmar o requisito final contra target SDK e política de distribuição durante implementação.
- Android requer tipo de serviço `location`, permissões e notificação visível; o FGS de localização não pode ser criado livremente com app já em background quando faltam condições/permissões. Para Android 11+, eventual acesso “o tempo todo” exige ida às Configurações e explicação, sem bloquear uso quando recusado. Fontes: [permissões de localização](https://developer.android.com/develop/sensors-and-location/location/permissions), [serviços foreground por tipo](https://developer.android.com/develop/background-work/services/fgs/service-types?hl=en), [acesso à localização em segundo plano](https://developer.android.com/develop/sensors-and-location/location/permissions/background).
- Notificação persistente identifica claramente atividade e ações; notificações recusadas/indisponíveis produzem tratamento explícito e não iniciam uma coleta invisível. Seguir privilégios mínimos, canal próprio e estados de permissão.
- Vincular serviço à sessão e ao dono Auth previamente autenticado. Uma troca de conta não pode atribuir pontos ao novo dono. Nunca expor localização num Intent externo, URI, log ou notificação; o Intent só contém rota/tipo e ID opaco não sensível.
- Persistência local limitada/criptografada, sem backup Android, limpeza após confirmação do servidor ou cancelamento confirmado. Definir recuperação para processo morto e fila offline sem criar duplicatas; sem enviar a rota completa a terceiros.
- Tiles são requisições externas e podem revelar ao provedor a área exibida (zoom/pan); a trilha completa não será enviada ao provedor de mapas. Mostrar crédito OSM sempre visível e permitir substituir o endpoint/provider. O servidor público padrão OSM não oferece SLA; serve para protótipo até avaliar escala/confiabilidade.
- Altitude GPS varia muito entre aparelhos. Filtrar amostras e marcar qualquer subida/inclinação como aproximada; não alterar o pace, que permanece calculado pelo tempo e distância horizontal. Não apresentar número se não houver dados suficientes.
- Serviços Android/iOS têm limites de bateria/OS. Medir consumo e não alegar cobertura garantida contra force-stop/falta de sinal.

## Experiência e regras propostas

- Iniciar na página mantém o fluxo atual de conta/perfil; após confirmação do registro, inicia o serviço nativo e notificação.
- Pausar/retomar na página e na notificação compartilham uma única transição idempotente. Relógio usa tempo ativo acumulado, não `Date.now()-startedAt`; trajeto conserva segmentos e marca interrupções.
- Notificação: `Health365 · Caminhada` (ou Corrida/Exercício), duração ativa, distância quando sincronizada, ação Pausar/Retomar e Encerrar. Corpo toca e abre tela correspondente. Cancelar e descartar permanece exclusivamente na tela do app.
- Encerrar, pela página ou notificação, para o GPS, reconcilia pontos persistidos/fila, então confirma duração ativa/distância e créditos com revisão/recibo do servidor. Resposta perdida repete o mesmo identificador.
- Cancelar dentro do app interrompe e mostra aviso do que será descartado; requer confirmação explícita. Se o servidor não confirmar remoção, a UI não anuncia que a atividade foi apagada e mantém caminho de recuperação.
- Em atividade genérica de treino, integração exata depende de existir sessão/cronômetro identificável na página de treino; não inferir tipo ou duração a partir de texto solto.

## Aprovação

O autor aprovou este desenho para implementação Android e aprovou OpenStreetMap para o APK de teste. A escolha envolve requisições ao provedor para as áreas exibidas no mapa; haverá crédito visível, tiles dependem de internet e o serviço público padrão não tem SLA. Primeiro alvo: Android; navegador permanece em primeiro plano. Testes automatizados usarão dados simulados e o teste final de GPS/tela bloqueada exige telefone real. Forçar parada, desligar localização, ausência de sinal ou restrição do fabricante continuam fora da garantia.
