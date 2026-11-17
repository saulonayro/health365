# Integração Wear OS — piloto local — 15/10/2026

## Continuação de 19/10/2026 — interface e BPM

Escopo confirmado pelo usuário: Wear OS, incluindo Pixel Watch e Galaxy Watch
que utilizem Wear OS; não integra Tizen, pulseiras genéricas ou Apple Watch.
Nenhuma adoção de Health Connect ou outro provedor nesta etapa.

Página mantém layout aprovado e acrescenta guia de pareamento/autorização,
resumo visível de frequência cardíaca por sessão, mínimo/máximo/média aritmética
e contagem. Ausência de amostras não vira zero; dado incoerente falha a consulta.
Origem/simulação permanecem explícitas, sem meta, interpretação clínica ou envio
à Prisma. O resumo no telefone aparece após encerrar e sincronizar, não ao vivo.

Companion mostra a última amostra válida do sensor durante a sessão. WatchHeartRate
filtra qualidade média/alta, limites técnicos do protocolo, tempos fora da sessão,
duplicados e valores não finitos. Batches são ordenados antes do high-water mark.
Leitura atual fica oculta após 15s, perda de sinal ou reinício do serviço; estatísticas
confirmadas persistem nos mesmos metadados locais. Nenhum sensor é inventado para
preencher ausência; o emulador continua simulação. Payload v1, schema, RPC, grants,
permissões e retenção não foram ampliados. Dados antigos não são regravados.

Fontes técnicas conferidas em 19/10/2026:
- https://developer.android.com/health-and-fitness/health-services/active-data
- https://developer.android.com/health-and-fitness/health-services/permissions
- https://developer.android.com/reference/androidx/health/services/client/data/HeartRateAccuracy.SensorStatus

Homologação em relógio físico ainda necessária: permissão concedida/negada,
suporte do sensor, falta de contato, tela apagada/retomada, resumo na conta e
reenvio sem duplicação. Não declarar precisão ou compatibilidade universal a
partir de testes sintéticos. Sem publicação remota ou commit nesta etapa.

Verificação local desta continuação: 475/475 testes Node/JVM aprovados (30/30
no recorte de relógio/BPM), compilação Java debug do telefone e companion Wear
aprovada, smoke aprovado e integridade de 337 arquivos entre fonte/dist/Android.
As cinco suítes SQL configuradas passaram: Prisma 13, cronogramas 7, treinos
realizados 7, calorias 9 e relógio 11 (47 verificações). Executadas somente em
clusters PostgreSQL 18 descartáveis, sem Supabase ou usuários reais. No relógio,
incluem concorrência/reenvio, sobreposição com treino/GPS, RLS e rejeição de BPM
incoerente; isso comprova o contrato, não o sensor físico.
Cinco cenários no Chrome com fixtures: site, primeira conexão e vínculo aceito,
320–1280px, claro/escuro e texto 200%; sem overflow horizontal ou erros de
console. Conferidos guia por teclado, seleção, consentimento inicialmente
desmarcado, cancelamento de troca, atualização sem multiplicar os cards e BPM
ausente/visível. Isso não substitui pareamento/sensores em hardware real.
DESIGN lint: zero erros/avisos. Auditor estrito mantém 48 sinais preexistentes
triados, sem novo sinal; não é aprovação geral de toda a interface. Nenhum APK
novo foi gerado ou instalado nesta rodada. O APK de 16/10 não inclui esta
continuação. Evidências visuais locais usam dados fictícios e não leituras do usuário.

## Continuação de 16/10/2026 — tempo e pace

Reorganização posterior da página Relógio, a pedido do usuário: cartão de
recepção autorizada com ação contextual, formulário só após descoberta,
instrução visível para Autorizar telefone no relógio, gestão recolhida e
cancelamento de troca sem alterar vínculo. Cards das sessões priorizam
HH:MM:SS/distância/pace; leituras adicionais ficam em disclosure nativo.
Origem, erros e conferência de repetição permanecem explícitos. Sem alteração
do companion, RPC, schema, payload ou política de simulação nesta reorganização.
467 testes locais aprovados. Navegador isolado: web/primeira conexão/autorizado,
320–1280px, claro/escuro, 200%, teclado e atualização; sem erros de console ou
overflow horizontal, duração em uma linha. Auditor estrito conserva os mesmos
48 sinais preexistentes, sem novo sinal em Relógio; não declarado aprovado.
DESIGN lint sem erros/avisos. Prévia usa fixtures, não dados da conta.
Nesta etapa visual não há APK novo, instalação, publicação ou commit.

O Samsung passou a ser reconhecido pelo ADB após instalação do driver pelo usuário.
O Wear OS 4 foi pareado pelo assistente do Android Studio, que registrou sucesso.
No Pixel Watch, o cartão Associar não é necessário ao teste de Data Layer:
o próprio aplicativo registra `CDM association not supported for watch emulator`.
O usuário autorizou a conexão nos dois Health365 e apresentou uma sessão
na lista da conta, marcada Simulação, 0,8 min, 108,3 m, 88 passos e 13,2 kcal.
Isso é evidência visual de um envio, não homologação de todos os cenários:
repetição/deduplicação, totais antes/depois e recuperação ainda precisam ser
comprovados neste percurso real.

Nesta revisão, o registro continua imutável em segundos/metros. A apresentação
usa HH:MM:SS e pace médio estimado em min/km, derivado do tempo ativo/distância.
Pace indisponível para tempo não positivo ou distância abaixo de 50m; não é
GPS nem medida clínica. Registros antigos recebem o formato sem regravação.
O contador ao vivo passa a somar ao checkpoint do SDK o tempo ativo desde
esse checkpoint; pausa e encerramento usam o total confirmado pelo SDK.
Prévia entre callbacks só existe enquanto a instância da coleta está viva;
não persiste valores de sensores nem calcula tempo de serviço encerrado.
Referência: [ActiveDurationCheckpoint](https://developer.android.com/reference/androidx/health/services/client/data/ExerciseUpdate.ActiveDurationCheckpoint).

Os resultados históricos abaixo pertencem às rodadas anteriores. O build e
a validação visual desta revisão devem ser reportados separadamente.

Verificações locais desta revisão: 463 testes Node/JVM aprovados, smoke de 23
páginas, integridade dos 337 arquivos entre fonte/dist/Android; dois módulos
assembleDebug offline concluídos, mesma assinatura anterior. Navegador isolado
em 360px claro, 360px escuro/200% e 1280px: HH:MM:SS, pace, atualização sem
duplicar cartões, erro explícito, sem overflow horizontal ou pageerror.
DESIGN lint: zero erros/avisos. Auditor estático estrito continua com os 48
sinais anteriores de bindings externos/resize, sem novo sinal nesta página;
não foi declarado aprovado. Não reexecutados os testes SQL nesta revisão,
que não altera schema/RPC/protocolo. APKs debug: Wear SHA-256
`DD7223B8096760914DBB4D50DF8D91F35D04298C6F7AC7EA11F1512D4C48F9AC`,
telefone `35BFB6B130E3C11E462A9971431DE344EF2A59C3975D7ED0BA8EF149FA09E030`.
Atualização do telefone por install -r confirmou sucesso, sem limpeza de dados.
Ambos APKs foram atualizados por install -r com sucesso, preservando o vínculo.
Teste visual no Wear OS 4: caminhada de simulação iniciada pela interface,
contador observado em 00:00:23 e depois 00:00:43, sessão encerrada pela mesma
interface e retorno confirmado às ações de iniciar caminhada/corrida.
Evidência visual: watch-counter-running.png na pasta de visualizações desta
sessão. O telefone estava com a tela apagada ao final; falta o usuário abrir
Relógio e conferir o novo formato/pace nos registros reais dessa conta.

## Estado e escopo

Backend publicado com autorização somente no Supabase Health365 em 15/10/2026,
migração `20261015234757_wear_os_sessions_v1`. Sem publicação no Cloudflare,
commit ou push. Dois APKs debug temporários de homologação foram montados,
mas não instalados nem apresentados como versão final. O percurso entre
dispositivos ainda não está homologado: celular não reconhecido pelo ADB.
Telefone mantém minSdk 24 (Android 7+); companion Wear OS usa minSdk 30.
Compatibilidade de pareamento também depende do modelo/fornecedor do relógio.
Não usa Health Connect nem lê históricos do Samsung Health/outros aplicativos.

`android/wear` registra caminhada/corrida iniciada no próprio Health365 com
Health Services. Solicita permissões somente ao iniciar. Tempo ativo vem do
SDK; distância sem GPS é estimativa, passos e energia dependem do suporte do
dispositivo. Energia recebe tipo explícito; não é descontada da alimentação.
BPM guarda apenas mínimo/máximo/média aritmética/quantidade das amostras com
qualidade média/alta fornecida pelo SDK. Não há diagnóstico, alerta clínico,
inferência por GPS ou garantia de precisão. Ausência de sensor é null.

## Fluxo e fontes de verdade

1. Instalar telefone e companion com `applicationId=com.health365.app` e o
   mesmo certificado. Parear Android/Wear OS pelo mecanismo da plataforma.
2. Configurações → Relógio → procurar dispositivo com capability
   `health365_watch_v1` → autorização desmarcada → solicitar conexão.
3. Aceitar no relógio. Vínculo usa dono UUID e canal UUID, sem senha/JWT/email.
   Cada solicitação renova requestId; ACK antigo não autoriza solicitação nova.
4. Iniciar/encerrar no relógio. A fila imutável persiste até ACK do telefone.
5. Data Layer entrega; `WatchReceiver` valida origem/vínculo/contrato e grava
   SQLite privado antes do ACK. ACK significa **recebido localmente**, não
   salvo no Supabase. Backup Android permanece desabilitado nos dois módulos.
6. Com o Health aberto e autenticado, `watch-bridge` registra dispositivo e
   envia o mesmo ID à RPC. Confirmações concorrentes compartilham a operação.
   Troca de conta/vínculo interrompe a sincronização e o resultado visual.
7. Servidor valida, deduplica e guarda sessão. `credited` incrementa exercício;
   `review` exige decisão; `included` não soma; `simulation` nunca credita.
   O evento exercise-saved pede nova consulta aos painéis existentes, sem
   confiar em um total enviado pelo relógio ou salvo no navegador.

Não há upload nativo contínuo ao Supabase com app fechado. Reabertura,
visibilidade e reconexão tentam sincronizar; botão permite nova tentativa.
Falha mantém o ID pendente; nenhum sucesso é anunciado sem recibo válido.
Parar recepção revoga o vínculo local sem apagar registros. Encerrar coleta
em andamento é ação separada no relógio. Ao sair da conta, tenta revogar.

## Deduplicação e conferência

- Mesmo dono/canal/ID + mesmo conteúdo retorna o recibo, sem novo incremento.
- Mesmo ID com conteúdo diferente é recusado.
- Se já houver minutos no dia, sessão interrompida ou período sobreposto,
  não soma automaticamente. O usuário informa se o exercício já está no total.
- Somar mostra total atual + minutos, exige segunda confirmação e compara o
  total novamente no servidor; conflito não sobrescreve a edição manual.
- Sobreposição com treinos, GPS e outra sessão creditada é bloqueada também
  quando o registro do telefone chega depois. Não há dedução automática para
  registro manual sem horário; o usuário precisa conferir.
- Minutos inteiros, dia do início no fuso do perfil; energia/BPM não viram metas.
- Debug e emulador são sempre simulação. Somente uma futura build release em
  relógio físico pode produzir origem real neste cliente. A flag não é uma
  atestação de hardware; um cliente adulterado não é autenticado como sensor.

## Banco e privacidade

`supabase/sql/11-relogio-wear-os.sql` é extensão aditiva **publicada apenas no
Health365**, sob autorização explícita, migração `20261015234757`.
Requer estrutura Health365 + extensão 08; não reinstalar 01 nem usar db push
indiscriminadamente. Confirmar antes objetos/grants/funções do remoto e limitar
qualquer aplicação ao projeto `qvlrehdgsdlpgjyhllbc`.

Novas tabelas: relogios_dispositivos/relogios_sessoes, leitura autenticada por
RLS/dono, sem escrita direta ou leitura anônima. RPCs públicas invoker chamam
funções privadas definer com auth.uid/search_path vazio e grants restritos.
Índice por dono/dia; advisory lock e operação atômica no total diário.
Exclusão da conta remove as sessões pelo cascade. Nenhum dado vai à Prisma.
Não há política pública definitiva de retenção desses novos dados: concluir
esse documento/consentimento antes de disponibilizar a usuários reais.

## Limites e recuperação ainda pendentes

Sessões até 24h; importação até 31 dias. Fila de 100 no relógio e 200 pendentes
no telefone; capacidade cheia bloqueia em vez de descartar. Recibos locais já
subidos conservam somente os últimos 50; histórico continua no banco.
Um registro local expirado/inválido bloqueia o lote: falta fluxo de conferência
ou descarte explícito por registro. Não excluir silenciosamente para destravar.
Reinstalar/limpar dados pode perder uma fila ainda não confirmada no servidor.
Timeout/erro do Health Services conserva estado; reabrir verifica sessão do
mesmo app antes de retomar, sem interromper exercício de outro aplicativo.

Não foram homologados: morte do processo durante coleta, relógio/data alterados,
fila cheia, tela bloqueada, permissão revogada em andamento, BLE/reconexão real,
qualidade dos sensores, pareamento e assinatura release. Não importa sono,
trajeto, métricas de dia inteiro nem sessões de outros aplicativos nesta versão.

## Evidências locais

- 454 testes JS aprovados, incluindo 14 novos de sincronização/interface.
- 11 verificações SQL do relógio em PostgreSQL 18 descartável: repetição
  concorrente, alteração de payload, RLS, origem simulada, CAS manual,
  sobreposição reversa com GPS/treinos e IDs distintos simultâneos.
- 36 verificações SQL existentes de Prisma, planos, treinos e calorias aprovadas.
- Compilação Java debug dos módulos telefone e Wear OS aprovada.
- Smoke: 23 páginas; integridade: 337 arquivos iguais em fonte/dist/Android,
  sem SQL, segredo .env ou fixtures empacotados (reexecutar após qualquer edição).
- Navegador isolado: tema claro/escuro, 320px, texto 200%, disclosure por teclado
  e scrollbar compartilhada; não equivale a acessibilidade certificada.
- Auditor estrito ainda relata os mesmos 48 sinais de bindings externos/resize
  já triados por ui-alert-triage. Nenhum sinal novo na página Relógio; auditor
  não foi marcado como aprovado. Não substituir testes de execução por grep.

Comandos locais: `node --test --test-concurrency=1 tests/*.test.mjs`,
`node tests/sql/watch.mjs`, `node scripts/build-mobile.mjs`,
`cap sync android`, `node tests/smoke.mjs`, `node tests/integrity.mjs`.
No android: `gradlew :app:compileDebugJavaWithJavac :wear:compileDebugJavaWithJavac
--no-daemon --max-workers=1 -Dorg.gradle.jvmargs=-Xmx768m`.
Testes HTTP/SQL usam loopback e precisam da permissão local correspondente;
um bloqueio EACCES não justifica desativar validações do produto.

## Verificação remota e empacotamento — continuação de 15/10/2026

- Health365 confirmado ACTIVE_HEALTHY, PostgreSQL 17.6.1.166, conta saulo.
- Pré-requisitos existentes e nomes novos livres antes da migração.
- Duas tabelas com RLS, SELECT somente authenticated com auth.uid=user_id;
  anon sem leitura, authenticated sem INSERT/UPDATE/DELETE direto.
- RPCs públicas invoker/privadas definer, search_path vazio e execução anônima
  negada. Helpers internos sem execução para clientes. Dois guards ativos.
- Zero dispositivos/sessões após publicação: nenhuma métrica fictícia gravada.
- Advisors antes/depois iguais: três INFO de RLS sem policies em tabelas
  preexistentes; um WARN de proteção contra senhas vazadas desabilitada.
  Não foi habilitado recurso, alterada cobrança ou reduzida proteção para testar.
  Referências: [RLS sem policy](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy),
  [proteção de senhas](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).
- Reexecutados 14 testes JS de relógio/interface e 11 SQL isolados: aprovados.
- `:wear:assembleDebug :app:assembleDebug` concluído, um worker, heap 768MB.
- Ambos APKs verificados por apksigner: mesmo applicationId com.health365.app e
  certificado SHA-256 f77c677e54b6771b5a587116d7d45a7d445d220e55693e2a6def4649b9daf8e8.
- Telefone 1.9/code10/min24: SHA-256 do APK
  9EA5F68B2141FFD243DAAA5CC88ED47373C1662F4180B9869D76D633B61A7785.
- Wear 0.1-test/code1/min30: SHA-256 do APK
  11112C99FF2159EC94B38361FBD854F979A2B21C94302B5FFBF5AC144967AEBC.
- Usuário conectou o Samsung. Windows vê ADB Interface, WINUSB, driver
  Microsoft 10.0.26100.9549, status OK. Contudo adb devices -l está vazio,
  nem mesmo unauthorized. Testado o modo USB padrão e o legado documentado
  pelo Google; nenhum driver foi instalado/alterado e nenhum dado foi apagado.
  Não declarar causa confirmada antes de verificar autorização/driver no aparelho.
- Não foi iniciado emulador adicional; o teste real e o commit permanecem
  condicionados à validação completa pedida pelo usuário.

## Próxima homologação, separada da implementação

Após o celular aparecer como device no ADB, conferir assinatura/versão do
Health instalado, sem desinstalar para forçar atualização. Instalar as duas
builds temporárias compatíveis e usar conta exclusiva e simulações:

1. Parear, negar/autorizar nos dois lados e iniciar caminhada curta.
2. Encerrar, ver ACK local, sincronizar telefone e ver estado simulation.
3. Confirmar ausência de incremento em metas reais e alimentação.
4. Desconectar/reconectar, reenviar várias vezes e confirmar um único registro.
5. Trocar/sair da conta durante envio; nenhum dado aparece na outra conta.
6. Exercitar restauração após morte do processo, ausência de sensor, revogação,
   filas e os conflitos antes de liberar uma build release em relógio físico.

Emulador foi fechado antes do build para poupar os 8GB de RAM do notebook.
WHPX já está utilizável após a reinicialização autorizada. Não iniciar Gradle,
Android Studio e emulador simultaneamente. Não alterar Windows novamente.

## Referências técnicas consultadas

- [Health Services — registro de exercício](https://developer.android.com/health-and-fitness/health-services/active-data)
- [Dados sintéticos](https://developer.android.com/health-and-fitness/health-services/simulated-data)
- [Wearable Data Layer](https://developer.android.com/training/wearables/data/overview)
- [Data items](https://developer.android.com/training/wearables/data/data-items)
- [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Mudanças Supabase](https://supabase.com/changelog.md)
- [Alteração TLS prevista para novembro](https://supabase.com/changelog/cbc-tls-ciphers-deprecated):
  incluir HTTPS em Android/WebView antigos na homologação. Não afirmar perda
  de Android 7 nem compatibilidade universal sem teste no aparelho.

Também conferidas as assinaturas reais de Health Services 1.1.0 por javap do
AAR baixado do repositório oficial. Dependências Android fixadas; sem nova
dependência npm do projeto para esta integração.
