// Só uma intenção pública no URL. Nenhum perfil, treino salvo ou texto livre é transferido.
export const WORKOUT_CHAT_PROMPT = 'Prisma, quero montar um cronograma semanal de treinos. Ajude-me a escolher um modelo educativo e a organizar os dias de treino e descanso. Antes de sugerir exercícios, pergunte meu tipo de atividade, minha experiência e minhas preferências. Quero revisar o modelo antes de importá-lo para o Health365.';
export function readWorkoutChatPrompt(search) {
  return new URLSearchParams(search).get('pedido') === 'cronograma' ? WORKOUT_CHAT_PROMPT : '';
}
