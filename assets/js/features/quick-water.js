(function () {
  'use strict';
  // Comparação do total evita desfazer ou sobrescrever água alterada em outra guia/aparelho.
  async function change(client, owner, date, operation, isCurrent=()=>true) {
    if (!owner || !isCurrent()) throw new Error('Entre novamente na mesma conta.');
    const controller=new AbortController(); const timeout=setTimeout(()=>controller.abort(),15000);
    try {
      const checked=await new Promise((resolve,reject)=>{
        const stop=()=>reject(new DOMException('Cancelado','AbortError'));
        controller.signal.addEventListener('abort',stop,{once:true});
        Promise.resolve().then(()=>client.auth.getUser()).then(resolve,reject).finally(()=>controller.signal.removeEventListener('abort',stop));
      });
      if(checked.error || checked.data?.user?.id!==owner || !isCurrent()) throw new Error('Entre novamente na mesma conta.');
      const {data:current,error:readError}=await client.from('metricas_diarias').select('*').eq('user_id',owner).eq('data',date).maybeSingle().abortSignal(controller.signal);
      if(readError) throw new Error('Não foi possível consultar o total atual.');
      if(!isCurrent()) throw new Error('A conta ou o dia mudou. Atualize os dados.');
      const before=Number(current?.agua_ml ?? 0);
      if(!Number.isInteger(before) || before<0 || before>15000) throw new Error('Confira o total de água antes de continuar.');
      let after;
      if(operation.undo) {
        const undo=operation.undo;
        if(undo.owner!==owner || undo.date!==date || !current || before!==undo.after) throw new Error('O total foi alterado depois desse registro. Nada foi desfeito.');
        after=undo.before;
      } else {
        const conversational=operation.source==='prisma' && Number.isInteger(operation.add) && operation.add>=10 && operation.add<=2000;
        if(!conversational && ![250,500].includes(operation.add)) throw new Error('Escolha uma quantidade disponível.');
        after=before+operation.add;
      }
      if(!Number.isInteger(after) || after<0 || after>15000) throw new Error('O total deve ficar entre 0 e 15000 mL. Confira o registro manual.');
      let query;
      if(current) query=client.from('metricas_diarias').update({agua_ml:after}).eq('user_id',owner).eq('data',date).eq('agua_ml',before).select().maybeSingle();
      else query=client.from('metricas_diarias').insert({user_id:owner,data:date,agua_ml:after}).select().single();
      const {data:row,error}=await query.abortSignal(controller.signal);
      if(error) throw new Error('Não foi possível confirmar o registro.');
      if(!row) throw new Error('O total foi alterado em outro registro. Essa ação não foi aplicada.');
      if(row.user_id!==owner || row.data!==date || Number(row.agua_ml)!==after || !isCurrent()) throw new Error('A confirmação mudou. Atualize os dados antes de continuar.');
      return {row,undo:operation.undo ? null : {owner,date,before,after}};
    } catch(error) {
      if(error?.name==='AbortError') throw new Error('A confirmação demorou mais que o esperado.');
      if(error instanceof TypeError) throw new Error('Não foi possível conectar ao banco.');
      throw error;
    } finally {clearTimeout(timeout);}
  }
  window.Health365QuickWater=Object.freeze({change});
})();
