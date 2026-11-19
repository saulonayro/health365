import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCommunityClient,validatePost,achievement,flameColor} from '../assets/js/features/community.js';
import {storyModel,STORY_SIZE,shareStory} from '../assets/js/features/achievement-story.js';
test('community posts use explicit public alias, bounded text and confirmed optional streak',()=>{
 assert.deepEqual(validatePost({alias:'  Sol  ',body:'  Caminhei hoje!  '}),{alias:'Sol',body:'Caminhei hoje!',streak:false,days:0});
 for(const value of [{alias:'a',body:'hi'},{alias:'Nome',body:'x'.repeat(1001)},{alias:'Nome',body:''},{alias:'Nome',body:'ok',streak:true,days:0},{alias:'Nome\n',body:'\x01'}])assert.throws(()=>validatePost(value));
 assert.equal(validatePost({alias:'Sol',body:'',streak:true,days:7}).days,7);
 assert.throws(()=>achievement({kind:'streak',days:'7'}));
 assert.throws(()=>achievement({kind:'streak',days:0}));
 assert.deepEqual(achievement({kind:'streak',days:100,owner:'private'}),{kind:'streak',days:100});
 assert.notEqual(flameColor(9),flameColor(10));assert.notEqual(flameColor(49),flameColor(50));assert.notEqual(flameColor(99),flameColor(100));
});
test('stories are 9:16, personal messages or verified streak, alias opt-in only',()=>{
 assert.deepEqual(STORY_SIZE,{width:1080,height:1920});
 assert.equal(storyModel({message:'Minha conquista',alias:'não publicar'}).alias,'');
 assert.equal(storyModel({message:'Meu dia',alias:'Sol',includeAlias:true}).alias,'Sol');
 assert.throws(()=>storyModel({message:'x'.repeat(161)}));assert.throws(()=>storyModel({message:'hi',style:'other'}));assert.throws(()=>storyModel({message:''}));
 assert.equal(storyModel({streak:{kind:'streak',days:7}}).streak.days,7);
});
test('share uses files only after caller action; unsupported falls back without pretending publication',async()=>{
 let called=false;assert.deepEqual(await shareStory(new Blob(['png']),{}),{supported:false});
 await shareStory(new Blob(['png']),{canShare:({files})=>files[0].name.endsWith('.png'),share:async({files})=>{called=true;assert.equal(files[0].type,'image/png');}});assert.ok(called);
 const abort=new DOMException('Cancelled','AbortError');await assert.rejects(()=>shareStory(new Blob(['png']),{canShare:()=>true,share:async()=>{throw abort;}}),e=>e===abort);
});
test('RPC freezes reviewed owner bearer, rejects account switches and stale responses',async()=>{
 let resolve,headers;
 const client={auth:{getSession:async()=>({data:{session:{user:{id:'A'},access_token:'synthetic'}}})},rpc:()=>{
   const q={setHeader(k,v){headers=[k,v];return q;},then(yes,no){return new Promise(r=>resolve=r).then(yes,no);}};return q;
 }};
 const api=createCommunityClient(client),pending=api.request('publish',{id:'fixed-operation'},'A');
 await new Promise(r=>setImmediate(r));assert.deepEqual(headers,['Authorization','Bearer synthetic']);api.clear();resolve({data:{id:'fixed-operation'},error:null});await assert.rejects(()=>pending,/conta mudou/);
 await assert.rejects(()=>api.request('publish',{},'B'),/conta mudou/);
});
test('personal stories use the existing owned streak RPC, not the unpublished community endpoint',async()=>{
 const calls=[];const client={auth:{getSession:async()=>({data:{session:{user:{id:'A'},access_token:'synthetic'}}})},rpc(name,payload){calls.push({name,payload});return {setHeader(){return this;},then(yes,no){return Promise.resolve({data:{ruleVersion:2,currentStreak:7},error:null}).then(yes,no);}};}};
 const value=await createCommunityClient(client).streak('2026-11-14','A');assert.deepEqual(value,{kind:'streak',days:7});assert.deepEqual(calls,[{name:'sync_my_streak',payload:{p_date:'2026-11-14'}}]);
 await assert.rejects(()=>createCommunityClient(client).streak('tomorrow','A'));await assert.rejects(()=>createCommunityClient(client).streak('2026-11-14',null));
});

test('server moderation rejection is localized, typed and never echoes private diagnostics',async()=>{
 const client={auth:{getSession:async()=>({data:{session:{user:{id:'A'},access_token:'synthetic'}}})},rpc(){const q=Promise.resolve({data:{blocked:true,field:'alias',message:'PRIVATE DETAIL'},error:null});q.setHeader=()=>q;return q;}};
 await assert.rejects(()=>createCommunityClient(client).request('publish',{id:'fixed'},'A'),e=>e.moderation===true&&e.field==='alias'&&e.message.includes('apelido')&&!e.message.includes('PRIVATE DETAIL'));
});
test('missing community RPC is localized with an honest server-activation message',async()=>{
 const client={auth:{getSession:async()=>({data:{session:{user:{id:'A'},access_token:'synthetic'}}})},rpc(){const q=Promise.resolve({data:null,error:{code:'PGRST202',message:'Could not find the function public.community in the schema cache'}});q.setHeader=()=>q;return q;}};
 await assert.rejects(()=>createCommunityClient(client).request('feed',{}),e=>e.message.includes('ainda não está ativada no banco')&&!e.message.includes('schema cache'));
});
