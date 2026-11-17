// Único adaptador dos controles de conta. Nenhum dado pessoal é persistido aqui.
export function createAccountServices({client,owner,currentUser,request=fn=>fn()}) {
  async function session(){if((await currentUser())?.id!==owner)throw Object.assign(new Error('A conta mudou. Entre novamente.'),{code:'SESSION'});}
  async function rpc(name,args={}) {
    await session();
    const {data,error}=await request(()=>client.rpc(name,args));
    if(error)throw error;
    await session();return data;
  }
  async function favorites(){
    await session();
    const {data,error}=await request(()=>client.from('refeicoes_favoritas').select('id,user_id,nome,porcao,calorias').eq('user_id',owner).order('criado_em').order('id').limit(101));
    if(error)throw error;
    if(!Array.isArray(data)||data.length>100||data.some(row=>row.user_id!==owner||!validFavorite(row)))throw new Error('Lista de favoritos não confirmada.');
    await session();return data;
  }
  return Object.freeze({rpc,favorites,session,
    capabilities:()=>rpc('account_capabilities'),
    async deletionState(){await session();const {data,error}=await request(()=>client.from('solicitacoes_exclusao').select('id,user_id,estado').eq('user_id',owner).maybeSingle());if(error)throw error;await session();if(data&&data.user_id!==owner)throw new Error('Solicitação não confirmada.');return data;},
    async exportData(){const value=await rpc('export_my_data');if(value?.owner!==owner||value.format!=='health365-personal-data-v1'||!value.data)throw new Error('Exportação não confirmada.');return value;},
    favorite(value){if(!validFavorite(value))throw new Error('Revise nome, porção e calorias do favorito.');return rpc('save_meal_favorite',{p_id:value.id,p_nome:value.nome.trim(),p_porcao:value.porcao.trim(),p_calorias:Number(value.calorias),p_remove:false});},
    removeFavorite:id=>rpc('save_meal_favorite',{p_id:id,p_nome:'',p_porcao:'',p_calorias:0,p_remove:true}),
    deletion:(id,cancel=false,expected=null)=>rpc('request_account_deletion',{p_id:id,p_cancel:cancel,p_expected:expected}),
    feedback:value=>rpc('send_app_feedback',{p_id:value.id,p_categoria:value.categoria,p_mensagem:value.mensagem.trim(),p_versao:value.versao,p_plataforma:value.plataforma})
  });
}
export function validFavorite(value){
  return typeof value?.id==='string' && /^[0-9a-f-]{36}$/i.test(value.id) && typeof value.nome==='string'&&value.nome.trim().length>0&&value.nome.trim().length<=120 &&
    typeof value.porcao==='string'&&value.porcao.trim().length>0&&value.porcao.trim().length<=160 && value.calorias!==null&&value.calorias!==''&&typeof value.calorias!=='boolean'&&
    Number.isFinite(Number(value.calorias))&&Number(value.calorias)>=0&&Number(value.calorias)<=100000&&Math.abs(Number(value.calorias)*10-Math.round(Number(value.calorias)*10))<1e-8;
}
export async function releaseInfo(fetcher=fetch){
  try {const response=await fetcher('../assets/release.json',{cache:'no-store'});if(!response.ok)throw new Error();const value=await response.json();
    if(!/^[\w.-]{1,32}$/.test(value.version)||!/^[a-f0-9]{12}$/.test(value.build))throw new Error();
    return `${value.version} · ${value.build}`;
  }catch{return 'Prévia local · versão não identificada';}
}
