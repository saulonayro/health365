import { createMealRepository } from '../../assets/js/features/calorie-meals.js';
import { estimateNutrition } from '../../assets/js/features/nutrition-catalog.js';

export const MEAL_RECOVERY_KEY='health365-meal-pending-ids';
export function mealDate(timezone, now=new Date()) {
  return new Intl.DateTimeFormat('en-CA',{timeZone:timezone||'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
}
// Mesmo contrato CAS/idempotente da página Alimentação; não há endpoint privilegiado novo.
export function createFoodRecords({client,owner,context,request,store,now=()=>new Date()}) {
  let payload=null, lock=false, uncertain=false;
  const checked=async()=>{
    const value=await request(()=>context());
    if(value?.user?.id!==owner) throw new Error('Sua conta mudou. Entre novamente.');
    return value;
  };
  async function prepare(draft) {
    if(payload||lock) throw new Error('Confira a confirmação anterior antes de iniciar outra gravação.');
    let marker;
    try {marker=JSON.parse(store.getItem(MEAL_RECOVERY_KEY));} catch {throw new Error('Não foi possível conferir a recuperação. Abra Alimentação antes de registrar.');}
    if(marker?.owner===owner) throw new Error('Há uma confirmação anterior pendente. Abra Alimentação e use Atualizar registros antes de salvar outra refeição.');
    const current=await checked(), today=mealDate(current.profile?.timezone,now());
    const items=draft.items.map(row=>({foodId:row.foodId,grams:row.grams}));
    const estimate=estimateNutrition(items);
    const value={id:draft.saved?.id||crypto.randomUUID(),operationId:crypto.randomUUID(),revision:draft.saved?.revision??null,
      data:draft.saved?.data||today,descricao:draft.saved?.descricao||'Refeição pela Prisma',calorias:estimate.totals.kcal,origem:'catalogo_usda_v1'};
    if(value.data!==today) throw new Error('O dia mudou desde esta conversa. Confira ou edite a refeição em Alimentação antes de registrar.');
    return Object.freeze(value);
  }
  async function save(proposal) {
    if(lock) throw new Error('Aguarde a confirmação em andamento.');
    if(payload&&payload!==proposal) throw new Error('A confirmação anterior precisa ser resolvida em Alimentação.');
    lock=true;
    try {
      const current=await checked(), today=mealDate(current.profile?.timezone,now());
      if(proposal.data!==today) throw new Error('O dia mudou. Prepare novamente a confirmação antes de salvar.');
      if(!payload) {
        const marker=JSON.parse(store.getItem(MEAL_RECOVERY_KEY));
        if(marker?.owner===owner) throw new Error('Há uma confirmação pendente. Confira em Alimentação antes de salvar.');
        // Só IDs/dia são persistidos para recuperação; nunca o prato ou a conversa.
        store.setItem(MEAL_RECOVERY_KEY,JSON.stringify({owner,id:proposal.id,operationId:proposal.operationId,date:proposal.data}));
        payload=proposal;
      }
      const repo=createMealRepository({client,owner,currentUser:async()=>(await checked()).user,request,today:()=>mealDate(current.profile?.timezone,now())});
      const result=await repo.save(payload);
      if(result.data!==payload.data||Number(result.calorias)!==payload.calorias||result.origem!==payload.origem||result.removida) throw new Error('O registro retornado não corresponde à confirmação. Confira em Alimentação.');
      const marker=JSON.parse(store.getItem(MEAL_RECOVERY_KEY));
      if(marker?.owner===owner&&marker.operationId===payload.operationId) store.removeItem(MEAL_RECOVERY_KEY);
      payload=null;uncertain=false;
      return result;
    } catch(error) {
      if(payload) uncertain=true;
      // Mesmo em erro de conflito ou sessão, não liberar nova inserção nesta conversa.
      throw Object.assign(new Error(payload?'A confirmação pode ter chegado ao banco. Não criei outra refeição. Escreva “repetir confirmação” para reenviar exatamente a mesma operação, ou confira Alimentação.':error.message),{cause:error});
    } finally {lock=false;}
  }
  return {prepare,save,get uncertain(){return uncertain;}};
}
