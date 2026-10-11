import { validateWorkout } from './workout-plans.js';
export const WORKOUT_MODEL_QUESTION = 'Apresente um exemplo educativo e editável de treino para adultos, usando as preferências selecionadas.';
// O modelo fornece dados, nunca ações, permissões, tipo escolhido ou cargas.
const exact = (value, keys) => value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === keys.length && keys.every(key=>Object.hasOwn(value,key));
export function validateWorkoutPreferences(value) {
  if (!exact(value,['tipo','nivel','objetivo']) || !['academia','outro'].includes(value.tipo) || !['iniciante','experiente'].includes(value.nivel) || !['fortalecer','movimento','rotina'].includes(value.objetivo)) throw new Error('Escolha tipo, experiência e objetivo nas opções disponíveis.');
  return {...value};
}
export function validateWorkoutModel(value, expectedType) {
  if (!exact(value,['titulo','tipo','exercicios']) || (expectedType && value.tipo!==expectedType) || !Array.isArray(value.exercicios) || !value.exercicios.length || value.exercicios.length>8 ||
      value.exercicios.some(e=>!exact(e,['nome','series','repeticoes']) || (e.series!==null && (!Number.isInteger(e.series)||e.series<1||e.series>3)) || (e.repeticoes!==null && (!Number.isInteger(e.repeticoes)||e.repeticoes<1||e.repeticoes>12)))) throw new Error('O modelo de treino não foi validado. Nada foi importado.');
  const {dia_semana,descanso,...plan}=validateWorkout({...value,dia_semana:0,descanso:false});
  return plan;
}
const importKey=owner=>`health365:workout-import:${owner}`;
export function stageWorkoutImport(store, owner, model, day, now=Date.now()) {
  if(!owner || !Number.isInteger(day) || day<0 || day>6) throw new Error('Escolha o dia e entre na sua conta.');
  const plan=validateWorkout({...validateWorkoutModel(model),dia_semana:day,descanso:false});
  try {store.setItem(importKey(owner),JSON.stringify({version:1,owner,createdAt:now,plan}));}
  catch {throw new Error('Este navegador não permitiu preparar o rascunho. Copie o modelo para o formulário manualmente.');}
  return `treino-editar.html?dia=${day}&importar=prisma`;
}
export function readWorkoutImport(store, owner, now=Date.now()) {
  if(!owner) return null;
  let raw;
  try {raw=store.getItem(importKey(owner)); if(raw) store.removeItem(importKey(owner));}
  catch {throw new Error('Não foi possível recuperar o rascunho importado. Seu treino salvo não mudou.');}
  if(!raw) return null;
  try {
    const value=JSON.parse(raw);
    if(value.version!==1 || value.owner!==owner || !Number.isFinite(value.createdAt) || now-value.createdAt<0 || now-value.createdAt>15*60*1000) return null;
    return {plan:validateWorkout(value.plan)};
  } catch {return null;}
}
