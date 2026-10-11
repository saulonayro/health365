import { estimateNutrition } from './nutrition-catalog.js';

export const NUTRITION_CHAT_PROMPT = 'Prisma, ajude-me a estimar as calorias do meu prato. Quero conferir os alimentos, o preparo e as porções antes de calcular e revisar o resultado antes de registrar.';
const key = 'health365:nutrition-draft';
const ttl = 15 * 60 * 1000;
export function readNutritionChatPrompt(search) {
  return new URLSearchParams(search).get('pedido') === 'alimentacao' ? NUTRITION_CHAT_PROMPT : '';
}
// Transfere só um rascunho local, nunca uma autorização ou escrita no banco.
export function stageNutritionDraft(store, owner, items, now = Date.now()) {
  if (!owner) throw new Error('Entre na sua conta antes de preparar o registro.');
  const estimate = estimateNutrition(items);
  const token = crypto.randomUUID();
  const value = { owner, token, createdAt: now, items: estimate.rows.map(row => ({ foodId: row.entry.id, grams: row.grams })) };
  try { store.setItem(key, JSON.stringify(value)); }
  catch { throw new Error('Não foi possível abrir o rascunho. Registre o total manualmente em Alimentação.'); }
  return `alimentacao.html?rascunho=${token}`;
}
export function readNutritionDraft(store, owner, token, now = Date.now()) {
  if (!owner || !/^[a-f0-9-]{36}$/.test(token || '')) return null;
  let raw;
  try { raw = store.getItem(key); } catch { return null; }
  if (!raw) return null;
  try {
    const value = JSON.parse(raw);
    if (value.owner !== owner || value.token !== token) return null;
    store.removeItem(key);
    if (!Number.isFinite(value.createdAt) || now < value.createdAt || now - value.createdAt > ttl) return null;
    return estimateNutrition(value.items);
  } catch { return null; }
}
