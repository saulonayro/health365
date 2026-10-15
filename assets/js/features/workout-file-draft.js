// Dados fornecidos pelo usuário, separados dos modelos educativos gerados pela Prisma.
const key='health365:workout-file-draft';
const safeString=(value,max)=>typeof value==='string'&&value.length<=max;
function convert(value,name,line,issues,load=false){
  const text=String(value??'').trim(), normalized=text.replace(',','.');
  if(!text)return '';
  const number=Number(normalized);
  if(!/^\d+(?:\.\d{1,2})?$/.test(normalized)||!Number.isFinite(number)||number<(load?0:1)||number>(load?1000:name==='Séries'?50:1000)||(!load&&!Number.isInteger(number))){issues.push(`Linha ${line} · ${name}: “${text}”. Preencha esse campo no editor; o valor não foi escolhido automaticamente.`);return '';}
  return number;
}
export function stageFileWorkout(store,owner,group,day,type,revision,now=Date.now()){
  if(!owner||!Number.isInteger(day)||day<0||day>6||!['academia','outro'].includes(type)||!(revision===null||(Number.isInteger(revision)&&revision>0)))throw new Error('Escolha dia e tipo e consulte seu cronograma novamente.');
  if(!safeString(group?.titulo,80)||group.titulo.trim().length<2||typeof group.descanso!=='boolean'||!Array.isArray(group.exercicios)||group.exercicios.length>30||(group.descanso?group.exercicios.length>0:!group.exercicios.length))throw new Error('Revise o título e a quantidade de exercícios.');
  const issues=[];
  const plan={dia_semana:day,titulo:group.titulo,tipo:type,descanso:group.descanso===true,exercicios:group.exercicios.map(e=>{
    if(!safeString(e.nome,120)||e.nome.trim().length<2)throw new Error('Revise o nome de cada exercício (2 a 120 caracteres).');
    return {nome:e.nome,series:convert(e.series,'Séries',e.line,issues),repeticoes:convert(e.repeticoes,'Repetições',e.line,issues),carga_kg:convert(e.carga_kg,'Carga (kg)',e.line,issues,true)};
  })};
  const raw=JSON.stringify({owner,now,revision,plan,issues});if(raw.length>40000)throw new Error('O rascunho ficou extenso demais. Importe menos exercícios por vez.');
  try{store.setItem(key,raw);}catch{throw new Error('O dispositivo não permitiu preparar o rascunho. Nada foi salvo.');}
  return `treino-editar.html?dia=${day}&importar=arquivo`;
}
export function readFileWorkout(store,owner,revision,now=Date.now()){
  let value;try{const raw=store.getItem(key);if(!raw)return null;store.removeItem(key);if(raw.length>40000)return null;value=JSON.parse(raw);}catch{return null;}
  if(value.owner!==owner||!Number.isFinite(value.now)||now-value.now<0||now-value.now>900000)return null;
  if(value.revision!==revision)throw new Error('O treino desse dia mudou desde a prévia. Prepare a importação novamente; o treino salvo foi preservado.');
  const p=value.plan;
  if(!p||!Number.isInteger(p.dia_semana)||p.dia_semana<0||p.dia_semana>6||!safeString(p.titulo,80)||!['academia','outro'].includes(p.tipo)||typeof p.descanso!=='boolean'||!Array.isArray(p.exercicios)||p.exercicios.length>30||!Array.isArray(value.issues)||value.issues.length>90||value.issues.some(x=>!safeString(x,2500)))return null;
  if(p.exercicios.some(e=>!safeString(e.nome,120)||['series','repeticoes','carga_kg'].some(k=>!(e[k]===''||typeof e[k]==='number'&&Number.isFinite(e[k])&&e[k]>=0&&e[k]<=1000))))return null;
  return value;
}
