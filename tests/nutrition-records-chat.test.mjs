import test from 'node:test';
import assert from 'node:assert/strict';
import { createFoodRecords, MEAL_RECOVERY_KEY, mealDate } from '../src/prisma/food-records.js';
import { foodConversation } from '../src/prisma/food-conversation.js';

function setup() {
  const values=new Map(), rows=new Map(), operations=new Map(), calls=[];
  let user='a', failAfterWrite=false, time=new Date('2026-10-15T14:00:00Z');
  const store={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
  const client={rpc(name,payload){assert.equal(name,'save_meal');calls.push(payload);return{abortSignal:async()=>{
    if(operations.has(payload.p_operacao))return {data:operations.get(payload.p_operacao),error:null};
    const previous=rows.get(payload.p_id);
    if(previous&&previous.revision!==payload.p_revision)return{data:null,error:{code:'40001'}};
    const row={id:payload.p_id,user_id:'a',revision:(previous?.revision||0)+1,data:payload.p_data,descricao:payload.p_descricao,calorias:payload.p_calorias,origem:payload.p_origem,removida:false};
    rows.set(row.id,row);operations.set(payload.p_operacao,row);
    if(failAfterWrite){failAfterWrite=false;throw new Error('Lost acknowledgement');}
    return{data:row,error:null};
  }};}};
  const records=createFoodRecords({client,owner:'a',context:async()=>({user:{id:user},profile:{timezone:'America/Sao_Paulo'}}),request:fn=>fn(new AbortController().signal),store,now:()=>time});
  return{records,rows,calls,values,store,setUser:value=>user=value,loseAck:()=>failAfterWrite=true,setTime:value=>time=new Date(value)};
}

test('prévia não grava; confirmação salva e correção usa mesmo ID/revisão, sem duplicar',async()=>{
  const h=setup(),first=foodConversation('Comi 100g de arroz branco cozido');
  const proposal=await h.records.prepare(first.draft);
  assert.equal(h.calls.length,0);assert.equal(h.values.size,0);assert.equal(proposal.data,'2026-10-15');
  const saved=await h.records.save(proposal);assert.equal(h.rows.size,1);assert.equal(saved.calorias,130);
  const correction=foodConversation('Na verdade foram 150g de arroz branco cozido',{...first.draft,saved});
  const second=await h.records.prepare(correction.draft);
  assert.equal(second.id,saved.id);assert.equal(second.revision,1);
  const result=await h.records.save(second);assert.equal(h.rows.size,1);assert.equal(result.calorias,195);assert.equal(result.revision,2);
  assert.equal(h.values.size,0);
});

test('ack perdido conserva operação e apenas IDs locais; retry não duplica',async()=>{
  const h=setup(),proposal=await h.records.prepare(foodConversation('Comi 100g de arroz branco cozido').draft);
  h.loseAck();await assert.rejects(()=>h.records.save(proposal),/confirmação pode ter chegado/);
  assert.equal(h.records.uncertain,true);assert.equal(h.rows.size,1);
  assert.deepEqual(Object.keys(JSON.parse(h.values.get(MEAL_RECOVERY_KEY))).sort(),['date','id','operationId','owner']);
  await assert.rejects(()=>h.records.prepare(foodConversation('Comi 100g de quinoa cozida').draft),/anterior/);
  const result=await h.records.save(proposal);assert.equal(h.rows.size,1);assert.equal(result.revision,1);
  assert.equal(h.calls[0].p_operacao,h.calls[1].p_operacao);assert.equal(h.values.size,0);
});

test('conta/dia alterados, dados inválidos e recuperação anterior bloqueiam nova escrita',async()=>{
  assert.equal(mealDate('America/Sao_Paulo',new Date('2026-10-16T01:00:00Z')),'2026-10-15');
  const h=setup(),draft=foodConversation('Comi 100g de arroz branco cozido').draft;
  const proposal=await h.records.prepare(draft);
  h.setTime('2026-10-17T00:00:00Z');await assert.rejects(()=>h.records.save(proposal),/dia mudou/);assert.equal(h.calls.length,0);
  h.setUser('b');await assert.rejects(()=>h.records.prepare(draft),/conta mudou/);assert.equal(h.calls.length,0);
  h.setUser('a');h.values.set(MEAL_RECOVERY_KEY,JSON.stringify({owner:'a',id:crypto.randomUUID()}));
  await assert.rejects(()=>h.records.prepare(draft),/confirmação anterior/);assert.equal(h.calls.length,0);
});

test('armazenamento bloqueado impede envio, em vez de perder proteção contra duplicatas',async()=>{
  let calls=0;
  const records=createFoodRecords({client:{rpc(){calls++;}},owner:'a',context:async()=>({user:{id:'a'},profile:{timezone:'America/Sao_Paulo'}}),request:fn=>fn(),store:{getItem:()=>null,setItem(){throw new Error('Armazenamento indisponível');}}});
  const proposal=await records.prepare(foodConversation('Comi 100g de arroz branco cozido').draft);
  await assert.rejects(()=>records.save(proposal),/Armazenamento/);assert.equal(calls,0);
});
