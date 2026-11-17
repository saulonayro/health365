# Atividade com mapa e rastreamento em segundo plano — Plano de implementação

> **For agentic workers:** Use superpowers:executing-plans para implementar este plano tarefa por tarefa. Os passos usam caixas de seleção (`- [ ]`) para acompanhamento.

**Goal:** No APK Android, manter caminhada/corrida iniciada pelo usuário registrando tempo e rota com a tela bloqueada, exibir a posição e rota em mapa OSM, e apresentar estimativas confiáveis de elevação/inclinação.

**Architecture:** Um serviço Android foreground `location` é a fonte de verdade do rastreamento, com estado e pontos pendentes persistidos localmente, vinculados ao dono da sessão. Um plugin Capacitor entrega comandos/estado à página; a página sincroniza os lotes idempotentes pelo Supabase autenticado quando a WebView estiver ativa e finaliza com duração ativa. Leaflet 1.9.4, empacotado localmente, renderiza tiles OSM e o traçado; a elevação é estimada localmente e não altera o pace baseado em distância horizontal.

**Tech Stack:** Android Java, Capacitor 8.5.1, Android LocationManager, Android foreground service/notificação, SQLite + Android Keystore/AES-GCM, Supabase/PostgreSQL, Leaflet 1.9.4, OpenStreetMap tiles, Node.js tests, Gradle.

**Spec:** `docs/superpowers/specs/2026-11-16-atividade-android-background-design.md`

## Global Constraints

- Manter `minSdk 24`, `targetSdk 36` e o fluxo web existente em primeiro plano.
- Só coletar após ação explícita de iniciar, consentimento contextual e permissões precisas necessárias; manter notificação visível durante o serviço.
- Não exigir `ACCESS_BACKGROUND_LOCATION` sem prova de que o serviço iniciado em primeiro plano precisa dela; não coletar quando o usuário negar localização/notificação.
- Vincular sessão/pontos ao mesmo dono autenticado; não incluir coordenadas em logs, intents externos ou texto da notificação.
- Persistir a fila local de maneira criptografada e sem backup Android; remover pontos locais somente após confirmação ou descarte confirmado.
- Upload da rota usa cliente Supabase autenticado, lotes idempotentes por `(atividade_id, registrado_em)` e não faz upload de rota completa a serviço de mapa.
- Requisições de tiles usam `https://tile.openstreetmap.org/{z}/{x}/{y}.png` apenas para área visível, com atribuição “© OpenStreetMap contributors”, sem prefetch/offline e com origem configurável.
- Mostrar altitude/inclinação como estimativa e suprimi-la com amostras insuficientes/ruidosas; pace segue tempo ativo dividido pela distância horizontal.
- Não prometer continuidade após force-stop, GPS desligado, falta de sinal ou bloqueio pelo fabricante; não publicar banco/site/APK nem fazer commit nesta execução.

## Review Focus

- Permissão precisa ou notificações negadas ao iniciar: serviço não deve coletar nem criar estado de sessão invisível (testes nativos de falha de pré-condição).
- Pausa e retomada repetidas ou com notificações duplicadas: GPS/relógio ativo devem ter transições idempotentes, sem contar pausa e sem ligar trechos através dela (testes de máquina de estados).
- WebView/processo recriado, rede indisponível ou conta trocada: fila deve sobreviver, permanecer no dono original e sincronizar uma única vez (testes de recuperação, isolamento e conflito).
- Cancelar no app durante falha de rede ou resposta perdida: não anunciar descarte até o servidor confirmar; repetir a mesma operação não duplica efeitos (teste de cancelamento idempotente).
- Altitude ausente, ruído vertical ou poucos pontos: não pode criar falsos ganhos de elevação nem inclinação enganosa (testes com trilhas controladas).
- Sem internet/tiles OSM bloqueados: localização, gravação e trajetória continuam disponíveis; mapa informa indisponibilidade sem apagar dados (teste do estado sem tiles).

---

### Task 1: Métricas de duração ativa e elevação estimada

**Files:**
- Create: `src/activity/elevation.js`
- Modify: `src/activity/metrics.js`
- Test: `tests/activity-elevation.test.mjs`
- Modify: `tests/activity-metrics.test.mjs`

**Interfaces:**
- Produz `createElevationSummary(points) -> { available, gainMeters, lossMeters, segments }`; cada segmento disponível inclui `gradePercent` estimado e intervalo dos pontos usados.
- `track.stats(now, pausedMilliseconds = 0)` retorna `activeSeconds`, distância horizontal e pace pelo tempo ativo; chamadas existentes sem pausa preservam o resultado atual.

- [ ] **Step 1: Escrever testes falhos** para trilha plana, subida/descida conhecidas, altitude nula, ruído isolado, gap de GPS e amostras insuficientes; adicionar caso de duração com pausas.
- [ ] **Step 2: Executar os testes e confirmar a falha esperada** com `node --test tests/activity-elevation.test.mjs tests/activity-metrics.test.mjs`.
- [ ] **Step 3: Implementar filtro de altitude e cálculo de inclinação** em `src/activity/elevation.js`; usar mediana móvel de até 5 altitudes válidas, rejeitar segmentos sem distância/pontos suficientes e não interpolar gaps acima de 30 segundos. Implementar tempo ativo em `src/activity/metrics.js` sem alterar o formato das chamadas legadas.
- [ ] **Step 4: Reexecutar os testes focalizados** e confirmar ausência de elevação/inclinação para entradas de baixa confiança.

### Task 2: Mapa OSM localmente empacotado e UI de rota

**Files:**
- Modify: `package.json`, `pnpm-lock.yaml`, `scripts/build-assets.mjs`
- Create: `src/activity/map-entry.js`
- Create: `assets/js/features/activity-map.js` (gerado pelo build de assets)
- Modify: `pages/atividade.html`, `assets/css/atividade.css`, `assets/js/pages/atividade.js`
- Test: `tests/activity-map.test.mjs`

**Interfaces:**
- O bundle de `src/activity/map-entry.js` expõe `window.Health365ActivityMap.create(container, options)`, com `setPosition(point)`, `setTrack(points)`, `fitTrack(points)`, `setElevation(summary)` e `destroy()`.
- Cada ponto de UI preserva latitude, longitude, altitude nullable, precisão horizontal, timestamp e marcador de quebra de segmento; legenda informa raio de precisão quando a posição está ao vivo.

- [ ] **Step 1: Escrever teste falho** para criação/atualização/destruição do mapa com Leaflet substituído por adaptador falso, confirmando que posição atual e polilinhas respeitam segmentos descontínuos.
- [ ] **Step 2: Rodar `node --test tests/activity-map.test.mjs`** e verificar falha porque o adaptador/UI ainda não existe.
- [ ] **Step 3: Adicionar `leaflet@1.9.4` fixado** e ajustar `scripts/build-assets.mjs` para empacotar JS/CSS localmente; adicionar div de mapa, posição atual, estados vazio/offline, atribuição OSM e resumo de elevação/inclinação. Remover o canvas esquemático substituindo-o pelo mapa.
- [ ] **Step 4: Manter servidor de teste sem rede real**, usando adaptador Leaflet falso/local para validar estados vazio, offline, precisão do marcador, rota descontínua e atribuição sem pedir tiles externos.
- [ ] **Step 5: Rodar `node --test tests/activity-map.test.mjs`** e confirmar interação do mapa sem depender da disponibilidade de tiles.

### Task 3: Serviço Android de GPS contínuo e armazenamento recuperável

**Files:**
- Create: `android/app/src/main/java/com/health365/app/activity/ActivityTrackingService.java`
- Create: `android/app/src/main/java/com/health365/app/activity/ActivityTrackingPlugin.java`
- Create: `android/app/src/main/java/com/health365/app/activity/ActivitySessionStore.java`
- Modify: `android/app/src/main/AndroidManifest.xml`, `android/app/src/main/java/com/health365/app/MainActivity.java`
- Create: `android/app/src/test/java/com/health365/app/activity/ActivitySessionStateTest.java`
- Modify: `src/mobile/activity-tracking-bridge.js`, `scripts/build-assets.mjs`
- Test: `tests/activity-native-bridge.test.mjs`

**Interfaces:**
- Plugin Capacitor `Health365ActivityTracking`: `start({owner, activityId, type, startedAt})`, `getState({owner})`, `pause({owner, activityId})`, `resume({owner, activityId})`, `end({owner, activityId})`, `cancel({owner, activityId})`, `pending({owner, activityId})`, `acknowledge({owner, activityId, timestamps})`.
- `pending` retorna `{ state, activeSeconds, endedAt, points }`; cada ponto preserva `timestamp`, `latitude`, `longitude`, `accuracy`, `altitude`, `speed` e `segmentStart`. Acknowledge apaga somente timestamps confirmados pelo servidor.
- Ações da notificação `PAUSE/RESUME/END/OPEN` operam sobre o ID da atividade; cancelar não existe na notificação. `END` persiste o estado terminal e direciona a confirmação para o fluxo autenticado da página.

- [ ] **Step 1: Escrever testes JVM falhos** da máquina de estados (start/pause/resume/end/cancel), rejeição de dono/ID incompatíveis, deduplicação e criptografia AES-GCM recuperável no armazenamento privado.
- [ ] **Step 2: Executar `.\android\gradlew.bat :app:testDebugUnitTest`** e confirmar a falha esperada antes da implementação.
- [ ] **Step 3: Implementar store SQLite com payload de pontos cifrado por chave Android Keystore**, serviço `location` em primeiro plano que registra `LocationManager` no início e após retomar, e notificação persistente com duração/ações. Atualizar Manifest com `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION`, `POST_NOTIFICATIONS` e tipo `location`; pedir permissão de notificação/localização precisa antes de iniciar, sem solicitar acesso sempre por padrão.
- [ ] **Step 4: Implementar plugin Capacitor, registro em `MainActivity` e bridge JS**, sem disponibilizar token Supabase nem coordenadas em intents externos/logs.
- [ ] **Step 5: Rodar testes JVM e `tests/activity-native-bridge.test.mjs`**, confirmando recuperação após recriar bridge/WebView e que serviço/locação não inicia antes da ação explícita.

### Task 4: Integrar tela, pausa/retomada, sincronização e RPC ativa

**Files:**
- Modify: `pages/atividade.html`, `assets/js/pages/atividade.js`, `assets/css/atividade.css`
- Create: `supabase/sql/20-atividade-tempo-ativo.sql`
- Modify: `supabase/sql/README.md`, `tests/sql/database.mjs`, `tests/sql/account-controls.mjs`
- Test: `tests/activity-ui.test.mjs`, `tests/activity-fixture.test.mjs`

**Interfaces:**
- A tela de atividade consulta `Health365ActivityTracking`, reidrata a sessão pelo dono da conta e usa o mapa da Task 2.
- Nova RPC autenticada `finish_activity(p_atividade_id uuid, p_fim timestamptz, p_distancia_metros numeric, p_data date, p_duracao_segundos integer)` valida duração ativa separada do fim real, credita somente `floor(activeSeconds/60)` e calcula pace com duração ativa; a assinatura antiga de quatro parâmetros fica compatível como wrapper.
- Nova RPC `cancel_activity(p_atividade_id uuid)` marca atividade própria em andamento como `cancelada` e remove seus pontos atomicamente; só a interface aberta chama essa RPC, e confirma descarte apenas após recibo idempotente.
- Sincronização percorre a fila local em lotes de até 100, usa conflito idempotente `(atividade_id, registrado_em)` já existente, e chama `acknowledge` apenas após confirmação Supabase; conta diferente nunca drena fila.

- [ ] **Step 1: Escrever testes falhos** para pausar por intervalo conhecido e creditar somente tempo ativo, retomar iniciando novo segmento, gravar/consultar rota salva, fila que falha na rede, impedir sincronizar com dono divergente e cancelar sem confirmação remota nem descartar fila.
- [ ] **Step 2: Rodar `node --test tests/activity-ui.test.mjs tests/activity-fixture.test.mjs`** e confirmar que pausa, serviço e mapa ainda não são integrados.
- [ ] **Step 3: Criar migração SQL aditiva `20-atividade-tempo-ativo.sql`** com overload de 5 args, wrapper de 4 args e `cancel_activity`; manter cancelamento e exclusão dos pontos na mesma transação e repetir chamadas canceladas com recibo idempotente. Preservar guards de autenticação/MFA/sessão, validações e grants mínimos. Atualizar testes SQL descartáveis para validar minutos ativos, cancelamento do dono, bloqueio de outro dono e compatibilidade antiga.
- [ ] **Step 4: Implementar integração da página** para pedir consentimento/permissões, iniciar serviço após criar atividade confirmada, refletir estado ativo/pausado, pausar GPS e tempo, retomar segmento, recuperar estado/fila após retorno, finalizar por botão ou ação de notificação, e manter cancelar somente dentro da tela com confirmação; se RPC de cancelamento falhar, preservar sessão/fila e explicar que o cancelamento não foi confirmado.
- [ ] **Step 5: Implementar sync serial** com `owner(signal)` antes/depois de cada RPC, upload batch idempotente, acknowledge por recibo e estado de erro recuperável sem perda local.
- [ ] **Step 6: Rodar `node --test tests/activity-ui.test.mjs tests/activity-fixture.test.mjs` e `node tests/sql/database.mjs`** em PostgreSQL descartável, confirmando novos testes e casos legados.

### Task 5: Empacotamento e validação do APK

**Files:**
- Modify: `android/app/build.gradle` (`versionCode 16`, `versionName "1.13.0"`).
- Generated: `dist/`, `android/app/src/main/assets/public/`, `exports/health365-1.13.0-debug.apk`.
- Test: suites atividade/manifest/integridade existentes.

- [ ] **Step 1: Rodar testes focados e `pnpm test`**, resolver apenas falhas introduzidas por esta feature e registrar resultados.
- [ ] **Step 2: Validar o manifest mergeado e permissões** com `android/gradlew.bat :app:processDebugMainManifest` e confirmar que não existe `ACCESS_BACKGROUND_LOCATION` não aprovado.
- [ ] **Step 3: Rodar `pnpm build:mobile` e `android/gradlew.bat :app:assembleDebug`**; a saída de build limpa `dist/` antes de reescrever, portanto confirmar antes o workspace e não remover nenhum arquivo manual.
- [ ] **Step 4: Copiar o APK debug para `exports/health365-1.13.0-debug.apk`, conferir assinatura, package/version, integridade e hash SHA-256; não instalar nem conceder permissão em dispositivo do usuário.
- [ ] **Step 5: Entregar checklist manual para telefone**: conceder localização precisa e notificações; iniciar com app visível; bloquear tela por 5+ min; confirmar notificação/duração/pontos; pausar/resumir; encerrar pela notificação; reabrir e confirmar rota/minutos; testar sem rede e com tiles bloqueados; conferir atribuição, elevação estimada e cancelamento dentro do app. Marcar teste físico como pendente até usuário executar.

## Handoff

O plano é deliberadamente Android-first: a aplicação web continua rastreando somente em primeiro plano; os tiles do mapa são externos e apenas para área visível; o teste conclusivo de tela apagada precisa de telefone real. Nenhuma SQL deve ser publicada e nenhum APK pode ser instalado no aparelho sem decisão posterior do usuário.
