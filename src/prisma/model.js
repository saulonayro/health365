// Conversas de tela são transitórias. Só o backend autorizado é dono da memória.
export const references = new Map([
  ['who-activity', ['Atividade física — OMS', 'https://www.who.int/news-room/fact-sheets/detail/physical-activity']],
  ['medline-sleep', ['Sono saudável — MedlinePlus', 'https://medlineplus.gov/healthysleep.html']],
  ['medline-water', ['Desidratação — MedlinePlus', 'https://medlineplus.gov/dehydration.html']],
  ['ms-food', ['Guias Alimentares — Ministério da Saúde', 'https://www.gov.br/saude/pt-br/composicao/saps/promocao-da-saude/guias-alimentares']],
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
  return data;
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
  return error?.message || 'Não foi possível responder. Sua pergunta foi preservada; tente novamente.';
}
