# Health365 — rastreamento híbrido de caminhada

**Status:** escopo aprovado pelo usuário; implementação ainda não iniciada.

## Intenção

Fazer o registro de caminhada ser compreensível quando o GPS não consegue distinguir deslocamentos curtos em ambientes internos, sem inventar uma rota ou apresentar distância estimada como medição GPS.

## Abordagens consideradas

- **Manter apenas GPS:** preserva a rota real e a inclinação, mas não atende caminhadas dentro de casa.
- **Aumentar o limite de precisão do GPS:** poderia somar deriva do sinal como caminhada real; rejeitado por risco de distância falsa.
- **Modo híbrido (recomendado):** GPS válido fornece rota, distância e elevação estimada ao ar livre; sensor de passos fornece, em modo interno escolhido pelo usuário, contagem e distância explicitamente estimada. O modo interno não mostra rota nem inclinação.

## Escopo proposto

- Solicitar permissão de reconhecimento de atividade somente quando a pessoa iniciar o modo interno; funcionar apenas nos aparelhos com sensor compatível e informar quando ele não estiver disponível.
- Calcular distância interna a partir de passos e de uma passada configurável pelo usuário, com valor inicial editável de 0,70 m por passo. A interface deve identificar o valor como estimativa; não inferir passos ou distância quando o sensor não fornecer leituras.
- Persistir a origem da distância (`gps` ou `passos_estimados`) separada da distância, preservando registros antigos sem reclassificá-los. Preparar migração compatível com histórico, RPC de conclusão, políticas RLS e sincronização Android antes de alterar o contrato de dados.
- Refinar o mapa OpenStreetMap atual com marcador Health365 e traçado da marca, mantendo atribuição visível e sem adicionar provedor, API key ou custo. GPS com precisão insuficiente centraliza a área quando houver fix, mas não cria ponto de rota.
- Exibir estado útil: aguardando localização, GPS impreciso, rota GPS ativa, estimativa por passos ou sensor indisponível.

## Fora do escopo

- Não reconstruir rota interna com passos, não estimar inclinação por passos e não relaxar filtros GPS para tentar fabricar distância.
- Não prometer monitoramento após encerramento forçado do app ou funcionamento de sensores indisponíveis.
- Não publicar a migração Supabase, atualizar Cloudflare nem distribuir o APK sem autorização separada.

## Decisões aprovadas

O usuário aprovou o modo híbrido e a passada inicial editável de 0,70 m por passo; passos continuam úteis mesmo se a pessoa não personalizar esse valor. A alteração de banco e o estado da interface ficam separados do fluxo GPS atual.
