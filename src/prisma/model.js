// Conversas de tela são transitórias. Só o backend autorizado é dono da memória.
import { validateWorkoutModel } from '../../assets/js/features/workout-models.js';
import { NUTRITION_REFERENCES } from '../../assets/js/features/nutrition-knowledge.js';
export const references = new Map([
  ...NUTRITION_REFERENCES.map(source=>[source.id,[source.title,source.url]]),
  ['cdc-strength', ['Atividade aeróbica e fortalecimento — CDC', 'https://www.cdc.gov/physical-activity-basics/adding-adults/what-counts.html']],
  ['who-ai-safety', ['IA na saúde: riscos e governança — OMS', 'https://www.who.int/news/item/18-01-2024-who-releases-ai-ethics-and-governance-guidance-for-large-multi-modal-models']],
  ['who-activity', ['Atividade física — OMS', 'https://www.who.int/news-room/fact-sheets/detail/physical-activity']],
  ['medline-sleep', ['Sono saudável — MedlinePlus', 'https://medlineplus.gov/healthysleep.html']],
  ['medline-water', ['Desidratação — MedlinePlus', 'https://medlineplus.gov/dehydration.html']],
  ['health365-guide', ['Como funciona o Health365', '../pages/landing.html#como-funciona']]
]);
export const MAX_QUESTION = 800;
export function newConversation() {
  return { id: crypto.randomUUID(), title: 'Novo chat', messages: [], draft: '' };
}
export function safeLink(href) {
  return [...references.values()].some(([, url]) => url === href) ? href : undefined;
}
export function validateReply(data) {
  if (typeof data?.answer !== 'string' || !data.answer.trim() || !Array.isArray(data.sources) || !['groq', 'safety'].includes(data.origin)) {
    throw new Error('Resposta inesperada. Sua pergunta foi preservada; tente novamente.');
  }
  return {...data,...(data.workout!==undefined?{workout:validateWorkoutModel(data.workout)}:{})};
}
export function sourceList(sources = []) {
  return [...new Set(sources.map(source => source?.id))].filter(id => references.has(id)).map(id => ({ id, title: references.get(id)[0], href: references.get(id)[1] }));
}
export function historyConversation(turns) {
  return { ...newConversation(), title: 'Memória autorizada', savedMemory: true,
    messages: (Array.isArray(turns) ? turns : []).slice(-6).flatMap(turn => [
      { id: crypto.randomUUID(), role: 'user', text: String(turn.question || '') },
      { id: crypto.randomUUID(), role: 'assistant', text: String(turn.answer || ''), sources: (turn.source_ids || []).map(id => ({ id })), origin: 'groq' }
    ]) };
}
export function messageError(error) {
  if (error?.name === 'AbortError') return 'Envio interrompido ou tempo limite atingido. Sua pergunta foi preservada.';
  if (error?.message === 'Failed to fetch') return 'Não foi possível alcançar a Prisma. Verifique sua conexão e tente novamente.';
  if (error?.code === 'RESPONSE_UNVERIFIED') return 'A Prisma não conseguiu concluir ou verificar esta resposta. Sua pergunta foi preservada e nenhuma resposta não verificada foi exibida. Aguarde um pouco e tente novamente; será necessário autorizar o novo envio.';
  return error?.message || 'Não foi possível responder. Sua pergunta foi preservada; tente novamente.';
}
