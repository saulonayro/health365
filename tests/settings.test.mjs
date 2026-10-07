import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
const source = readFileSync(new URL('../assets/js/pages/settings-notifications.js', import.meta.url), 'utf8');
async function setup({ user = {id:'test'}, supported = true, fail = false } = {}) {
  const ids = ['notification-form','notification-fields','daily-reminder','reminder-time','notification-status'];
  const elements = Object.fromEntries(ids.map(id => [id,{ value:'20:00',checked:false,disabled:id==='notification-fields',attrs:{},handlers:{},addEventListener(n,f){this.handlers[n]=f;},setAttribute(n,v){this.attrs[n]=v;},removeAttribute(n){delete this.attrs[n];},focus(){this.focused=true;} }]));
  const calls = [];
  const ctx = createContext({ document:{getElementById:id=>elements[id]}, Health365Auth:{currentUser:async()=>user}, Health365Push:{
    status:async()=>({supported,enabled:false}),
    enable:async time=>{calls.push(['enable',time]);if(fail) throw Error('Permissão negada');},
    disable:async()=>{calls.push(['disable']);}
  } });
  await runInContext(source,ctx);
  const submit = () => elements['notification-form'].handlers.submit({preventDefault(){}});
  return {elements,calls,submit};
}
test('configurações gerais e Prisma são rotas separadas, com links reais',()=>{
  const general=readFileSync(new URL('../pages/preferencias.html',import.meta.url),'utf8');
  const prisma=readFileSync(new URL('../pages/configuracoes-prisma.html',import.meta.url),'utf8');
  assert.match(general,/Configurações \| Health365/);assert.match(general,/ui-icons.svg#settings/);
  assert.match(general,/href="configuracoes-prisma.html"/);assert.ok(!general.includes('id="prisma-form"'));
  assert.match(prisma,/id="prisma-form"/);assert.ok(!prisma.includes('id="appearance-form"'));
  assert.match(prisma,/href="preferencias.html"/);
});
test('lembrete não solicita permissão ao carregar e aceita horário vazio desligado',async()=>{
  const {elements,calls,submit}=await setup();assert.deepEqual(calls,[]);
  elements['reminder-time'].value='';await submit();assert.deepEqual(calls,[['disable']]);
  assert.match(elements['notification-status'].textContent,/desativado/);
});
test('horário vazio ligado só valida no salvar, sem agendar notificação',async()=>{
  const {elements,calls,submit}=await setup();elements['daily-reminder'].checked=true;elements['reminder-time'].value='';
  await submit();assert.deepEqual(calls,[]);assert.equal(elements['reminder-time'].attrs['aria-invalid'],'true');
  assert.equal(elements['reminder-time'].focused,true);
});
test('salva pelo dono de notificações e preserva os campos em falha',async()=>{
  const {elements,calls,submit}=await setup({fail:true});elements['daily-reminder'].checked=true;elements['reminder-time'].value='17:45';
  await submit();assert.deepEqual(calls,[['enable','17:45']]);assert.equal(elements['reminder-time'].value,'17:45');
  assert.equal(elements['notification-fields'].disabled,false);assert.match(elements['notification-status'].textContent,/não foram confirmadas/);
});
test('controles de notificações ficam indisponíveis sem login ou suporte',async()=>{
  for (const options of [{user:null},{supported:false}]) {const {elements,calls,submit}=await setup(options);await submit();assert.equal(elements['notification-fields'].disabled,true);assert.deepEqual(calls,[]);}
});
test('avatar compartilhado não encolhe com nome longo',()=>{
  const css=readFileSync(new URL('../assets/css/responsive.css',import.meta.url),'utf8');
  assert.match(css,/\.user-avatar \{\s*flex: 0 0 auto;\s*width: 40px;\s*height: 40px;\s*aspect-ratio: 1;/);
});
test('engrenagem entra na navegação, não em uma célula solta do cabeçalho',()=>{
  const source=readFileSync(new URL('../assets/js/core/preferences.js',import.meta.url),'utf8');
  assert.match(source,/querySelector\('header \.nav-menu'\) \|\| document.querySelector\('header nav'\)/);
});
test('cancelar ou falhar na exclusão não apaga por evento close tardio',async()=>{
  const ids=['prisma-form','prisma-fields','nickname','interests','retention','memory','progress-sharing','inactivity','prisma-status','clear-memory','clear-dialog','clear-status'];
  const nodes=Object.fromEntries(ids.map(id=>[id,{handlers:{},disabled:true,value:'',attrs:{},addEventListener(n,f){this.handlers[n]=f;},setAttribute(n,v){this.attrs[n]=v;},focus(){this.focused=true;}}]));
  const childForm={handlers:{},addEventListener(n,f){this.handlers[n]=f;}};
  const dialog=nodes['clear-dialog'];dialog.querySelector=()=>childForm;dialog.querySelectorAll=()=>[{disabled:false},{disabled:false}];
  dialog.showModal=()=>{dialog.open=true;};dialog.close=()=>{dialog.open=false;};
  let clears=0;
  const ctx=createContext({document:{getElementById:id=>nodes[id]||null},window:{addEventListener(){}},Health365Auth:{currentUser:async()=>({id:'test'})},Health365Prisma:{request:async action=>{
    if(action==='clear'){clears++;throw Error('Falha simulada');}
    return {preferences:{assistant_nickname:'Prisma',interests:'',retention_days:90,memory_enabled:false,share_progress:false,inactivity_enabled:false}};
  }}});
  await runInContext(readFileSync(new URL('../assets/js/pages/preferences.js',import.meta.url),'utf8'),ctx);
  nodes['clear-memory'].handlers.click();assert.equal(dialog.open,true);
  childForm.handlers.submit({submitter:{value:'cancel'},preventDefault(){}});assert.equal(clears,0);
  let prevented=false;childForm.handlers.submit({submitter:{value:'delete'},preventDefault(){prevented=true;}});
  for(let i=0;i<8;i++) await Promise.resolve();
  assert.equal(prevented,true);assert.equal(clears,1);assert.equal(dialog.open,true);assert.match(nodes['clear-status'].textContent,/Não foi possível/);
  assert.equal(nodes['prisma-fields'].disabled,false);assert.ok(!dialog.handlers.close);
});
