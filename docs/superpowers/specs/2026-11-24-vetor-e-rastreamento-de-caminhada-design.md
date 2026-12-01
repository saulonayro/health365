# Health365 — mapa vetorial e rastreamento de caminhada

**Status:** proposta para aprovação; implementação não iniciada.

## Intenção

Tornar a caminhada mais confiável e compreensível: substituir o mapa raster antigo por um mapa vetorial de estilo atual, manter a pessoa centralizada durante o GPS e distinguir uma rota real de uma distância estimada por passos em ambiente interno.

## Abordagens consideradas

- **Manter o mapa OSM raster e personalizar marcador/linha:** menor risco e esforço, mas conserva o aspecto que o usuário considerou antiquado.
- **Google Maps:** familiar e visualmente polido, mas exige chave, projeto Google Cloud e faturamento habilitado; não escolhido para esta etapa.
- **MapLibre GL JS + estilo vetorial OpenFreeMap (recomendado):** permite estilo vetorial atual e personalizado sem chave segundo o serviço público; depende de internet e de disponibilidade do provedor. Os créditos de OpenMapTiles e OpenStreetMap permanecem visíveis.

## Escopo

- Trocar a renderização Leaflet raster por MapLibre GL JS e um estilo vetorial OpenFreeMap adequado ao Health365; manter o mapa sem localização presumida antes de um primeiro fix real.
- Ao receber o primeiro fix real, centralizar e aproximar o mapa; seguir suavemente as posições subsequentes durante a sessão. Se a pessoa mover o mapa manualmente, oferecer uma ação clara para voltar a acompanhar.
- Usar marcador de posição, halo de precisão e traçado visual próprios do Health365. Mostrar estado do GPS e precisão; não confundir atualização do centro do mapa com ponto confiável de rota.
- Rever a coleta Android em segundo plano para que o limiar de deslocamento de 5 m não impeça o acompanhamento visual. A câmera só acompanha leituras recentes (idade máxima atual: 15 s), com precisão de até 50 m e sem saltos incompatíveis com caminhada/corrida; a rota mantém os filtros atuais de timestamp, precisão, velocidade, lacunas e ruído. Nenhum ponto rejeitado gera rota ou distância.
- Aproveitar o escopo anteriormente aprovado de modo híbrido: ao ar livre, GPS fornece rota, distância e elevação estimada; em modo interno, o sensor de passos fornece contagem e distância explicitamente estimada usando passada editável com valor inicial de 0,70 m. O modo interno não cria rota, pace ou inclinação.
- Persistir a origem da distância sem reclassificar registros antigos. Alterações de banco/RPC ficam em migração local e compatível, sem publicação automática.
- Respeitar preferência de movimento reduzido, acessibilidade, telas pequenas, estado sem rede e falha/carregamento de tiles. Não ocultar créditos do mapa.

## Fora do escopo e limites

- Não usar Google Maps nem criar/ativar chave ou faturamento nesta etapa.
- Não prometer rastreamento confiável em ambiente interno pelo GPS, após encerramento forçado, sem permissão/sensor compatível ou sem sinal; passos estimam distância, não reconstroem o trajeto.
- Não solicitar localização permanente/em segundo plano: a sessão começa por ação explícita com o app visível e continua por serviço foreground com notificação persistente; localização termina ao pausar/encerrar.
- Não publicar migrações Supabase, Cloudflare ou APK sem autorização separada.
- A instância pública OpenFreeMap é serviço de terceiros sem compromisso de disponibilidade declarado nesta proposta; a camada do mapa pode falhar sem interromper o registro GPS local.

## Critérios de aceite

- Mapa não mostra coordenada fictícia; primeiro fix válido centraliza corretamente, atualizações seguintes acompanham com suavidade e a ação de recentralização recupera o seguimento após interação manual.
- Rota GPS e modo interno são visual e semanticamente distintos; baixa precisão nunca produz distância GPS, rota inventada, pace ou inclinação.
- Retomar uma sessão Android preserva rota, origem e estado; tela bloqueada/segundo plano não depende de JavaScript para coletar pontos GPS.
- Attribution permanece legível; falha de rede mostra estado recuperável; build web e APK incluem o mesmo mapa e worker necessário.
- Testes automatizados verificam câmera/follow, precisão, lacunas e modo híbrido. Teste outdoor real no Android é necessário antes de afirmar que GPS de campo está validado.

## Decisões registradas

- O usuário escolheu a alternativa vetorial MapLibre/OpenFreeMap.
- O modo híbrido e a passada inicial de 0,70 m por passo já constam como aprovados em `2026-11-19-hybrid-walking-tracking-design.md`.
- A recomendação de não introduzir chave/cobrança Google nesta etapa é uma decisão técnica proposta, sujeita à revisão do usuário.
- Para separar acompanhamento visual de distância confiável, preservar os limites já usados no domínio da atividade (50 m de precisão, 15 s de idade, limites de velocidade por modalidade e tratamento de lacunas/ruído); nenhum desses filtros será relaxado para fabricar trajeto.
- O rastreamento Android mantém a notificação de serviço em primeiro plano já existente e a ação explícita do usuário; não adiciona permissão de localização permanente.

## Referências

- [OpenFreeMap](https://openfreemap.org/) — estilos vetoriais, serviço público e créditos.
- [MapLibre GL JS](https://maplibre.org/maplibre-gl-js/docs/API/classes/Map/) — câmera animada, `easeTo`, redimensionamento e controles.
- [Política de tiles do OpenStreetMap](https://operations.osmfoundation.org/policies/tiles/) — distinção entre dados OSM e disponibilidade do servidor raster padrão.
- [Configuração de chave do Google Maps](https://developers.google.com/maps/documentation/javascript/get-api-key) — chave e requisitos de faturamento.
