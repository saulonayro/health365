const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const coded=(code,message)=>Object.assign(new Error(message),{code});
export function validateMeal(value,today) {
  const date=value.data;
  const parsed=typeof date==='string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T12:00:00Z`) : new Date(NaN);
  if(!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0,10)!==date || date<'1900-01-01' || date>today) throw new Error('Escolha uma data válida, até hoje no fuso do seu perfil.');
  const label=String(value.descricao??'').trim();
  if(label.length>120) throw new Error('Use até 120 caracteres na descrição.');
  if(value.calorias==='' || value.calorias===null || value.calorias===undefined || typeof value.calorias==='boolean') throw new Error('Informe as calorias; zero precisa ser informado explicitamente.');
  const kcal=Number(value.calorias);
  if(!Number.isFinite(kcal) || kcal<0 || kcal>100000 || Math.abs(kcal*10-Math.round(kcal*10))>1e-8) throw new Error('Informe calorias entre 0 e 100000, com até uma casa decimal. O limite é técnico, não uma meta alimentar.');
  if(!['manual','catalogo_usda_v1'].includes(value.origem)) throw new Error('Origem de registro inválida.');
  return {data:date,descricao:label,calorias:kcal,origem:value.origem};
}
export function mealTotal(rows) {
  const active=rows.filter(row=>!row.removida);
  return active.length ? Math.round(active.reduce((sum,row)=>sum+Number(row.calorias),0)*10)/10 : null;
}
export function createMealRepository({client,owner,currentUser,request,today}) {
  async function session() {if(!owner || (await request(()=>currentUser()))?.id!==owner) throw coded('SESSION','Sua conta mudou. Entre novamente.');}
  async function run(query) {await session();const r=await request(signal=>query().abortSignal(signal));await session();if(r.error)throw r.error;return r.data;}
  function verify(row) {
    if(!row || row.user_id!==owner || !uuid.test(row.id) || !Number.isInteger(row.revision) || row.revision<1 || typeof row.removida!=='boolean') throw new Error('Gravação não confirmada. Consulte os registros.');
    validateMeal(row,today()); return row;
  }
  return {
    async list(date) {
      validateMeal({data:date,calorias:0,origem:'manual'},today());
      const rows=[]; let offset=0;
      // Paginação explícita: não truncar silenciosamente o total diário no limite PostgREST.
      while(true) {
        const part=await run(()=>client.from('refeicoes_calorias').select('*').eq('user_id',owner).eq('data',date).order('criado_em').order('id').range(offset,offset+199));
        if(!Array.isArray(part) || part.some(row=>row.data!==date))throw new Error('Lista não confirmada.'); part.forEach(verify); rows.push(...part);
        if(part.length<200)break; offset+=200;
      }
      if(new Set(rows.map(row=>row.id)).size!==rows.length) throw new Error('A lista mudou durante a consulta. Atualize os registros.');
      const daily=await run(()=>client.from('calorias_diarias').select('*').eq('user_id',owner).eq('data',date).maybeSingle());
      const active=rows.filter(row=>!row.removida), total=mealTotal(rows);
      if((daily===null && active.length) || (daily!==null && (daily.user_id!==owner || daily.data!==date || Number(daily.refeicoes_confirmadas)!==active.length || Number(daily.calorias)!==total))) throw new Error('A lista mudou durante a consulta. Atualize os registros.');
      return rows;
    },
    async save({id,operationId,revision=null,action='salvar',...values}) {
      const meal=validateMeal(values,today());
      if(!uuid.test(id??'') || !uuid.test(operationId??'') || (revision!==null && (!Number.isInteger(revision)||revision<1)) || !['salvar','remover','restaurar'].includes(action)) throw new Error('Confirmação inválida.');
      const row=await run(()=>client.rpc('save_meal',{p_operacao:operationId,p_id:id,p_revision:revision,p_acao:action,p_data:meal.data,p_descricao:meal.descricao,p_calorias:meal.calorias,p_origem:meal.origem}));
      verify(row);
      if(row.id!==id)throw new Error('Gravação não confirmada.');
      return row;
    }
  };
}
