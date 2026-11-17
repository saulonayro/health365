import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { read } from './harness.mjs';

// Triagem da regra affordance.actionless-button: o scanner não segue eventos
// externos, delegação, variáveis ou props React. Estes testes não fingem que
// autenticação, permissões, instalação ou serviços reais foram homologados.
const cases=[];
const add=(page,selector,owner,...evidence)=>cases.push({page,selector,owner,evidence});
const ids=(page,owner,values)=>values.forEach(id=>add(page,'#'+id,owner,`$('${id}').addEventListener('click'`));
ids('alimentacao','assets/js/pages/alimentacao.js',['meal-retry','meal-cancel','meal-remove-cancel']);
ids('alimentacao','assets/js/pages/alimentacao.js',['favorites-reload','favorite-cancel','favorite-remove-cancel']);
add('alimentacao','#favorite-remove-yes','assets/js/pages/alimentacao.js',"$('favorite-remove-yes').onclick=()=>void removeFavorite(");
ids('conta','assets/js/pages/conta.js',['account-reload','mfa-start','mfa-cancel','export-open','delete-open','delete-cancel','account-logout']);
ids('conta','assets/js/pages/conta.js',['sessions-reload','sessions-previous','sessions-next','sessions-end-others']);
add('conta','#session-kind-save','assets/js/pages/conta.js',"$('session-kind-save').onclick=async()=>");
add('alimentacao','#meal-remove-yes','assets/js/pages/alimentacao.js',"$('meal-remove-yes').onclick=()=>void mutate(");
ids('atividade','assets/js/pages/atividade.js',['activityLogout','retryActivityClock','leaveActivity','keepActivity','confirmLeaveActivity','refreshActivities']);
ids('configuracoes-prisma','assets/js/pages/preferences.js',['clear-memory']);
for(const id of ['dashboardRefresh','waterRefresh'])add('dashboard','#'+id,'assets/js/pages/dashboard.js',`getElementById('${id}')?.addEventListener('click'`);
for(const selector of ['.update-btn','.action-btn','[data-water-add]'])add('dashboard',selector,'assets/js/pages/dashboard.js',`querySelectorAll('${selector}')`,"addEventListener('click'");
for(const page of ['entrar','registro'])add(page,'[data-google-native-button]','assets/js/auth/google-login.js',"querySelector('[data-google-native-button]')","nativeButton?.addEventListener('click'","nativeGoogle.login(");
add('landing','#session-transition-retry','assets/js/auth/landing.js',"getElementById('session-transition-retry')","retry?.addEventListener('click',check)");
add('landing','#session-transition-back','assets/js/auth/landing.js',"getElementById('session-transition-back')","back?.addEventListener('click'");
add('landing','#pwa-install-button','assets/js/features/pwa-install.js',"getElementById('pwa-install-button')","button.addEventListener('click'","showGuide(platform())");
add('landing','[data-install-platform]','assets/js/features/pwa-install.js',"querySelectorAll('[data-install-platform]')","control.addEventListener('click'");
add('landing','#pwa-install-now','assets/js/features/pwa-install.js',"getElementById('pwa-install-now')","now.addEventListener('click'","request.prompt()");
for(const id of ['testNativeButton','testNotificationButton','testSupabaseButton'])add('mobile-diagnostico','#'+id,'src/mobile/native-diagnostic.js',`getElementById('${id}')?.addEventListener('click'`);
add('perfil','.btn-editar','assets/js/pages/perfil.js',"querySelector('.btn-editar')","btnEditar.addEventListener('click',abrirEditorPerfil)");
add('perfil','.trocar-foto','assets/js/pages/perfil.js',"querySelector('.trocar-foto')","trocarFotoBtn.addEventListener('click'","inputFoto.click()");
add('perfil','.btn-relatorios','assets/js/pages/perfil.js',"querySelector('.btn-relatorios')","btnRelatorios.addEventListener('click'","window.location.href='relatorios.html'");
add('perfil','[data-close-profile-editor]','assets/js/pages/perfil.js',"querySelectorAll('[data-close-profile-editor]')","button.addEventListener('click',()=>fecharEditorPerfil())");
ids('sono','assets/js/features/sleep-mode.js',['sleep-sync']);
add('sono','[data-feeling]','assets/js/features/sleep-mode.js',"$('sleep-poll').addEventListener('click'","closest('button[data-feeling]')","wakeFeeling:button.dataset.feeling");
ids('sono','assets/js/pages/sono.js',['sleep-record-refresh','sleep-manual-cancel']);
ids('treinos-arquivos','src/workouts/page.js',['file-clear','file-cancel-read','file-document-use','file-template']);

const compact=value=>value.replace(/\s+/g,'');
for(const item of cases)test(`alerta triado: ${item.page} ${item.selector} tem ação externa`,()=>{
  const dom=new JSDOM(read(`pages/${item.page}.html`));
  try {
    const controls=[...dom.window.document.querySelectorAll(item.selector)];assert.ok(controls.length,item.selector);
    assert.ok(controls.every(el=>el.tagName==='BUTTON'));
    for(const text of item.evidence)assert.ok(compact(read(item.owner)).includes(compact(text)),`${item.owner}: ${text}`);
  }finally{dom.window.close();}
});
test('triagem cobre os 67 botões atuais; o antigo botão percentual foi substituído por link',()=>{
  let count=1; // IconButton, que encaminha onClick por props React.
  for(const item of cases){const dom=new JSDOM(read(`pages/${item.page}.html`));count+=dom.window.document.querySelectorAll(item.selector).length;dom.window.close();}
  assert.equal(count,67);
  const primitive=read('src/prisma/components/Primitives.jsx');assert.match(primitive,/<button[^>]+\{\.\.\.props\}/);
  assert.match(read('src/prisma/components/Composer.jsx'),/<IconButton[\s\S]*?onClick=/);
  assert.doesNotMatch(read('pages/dashboard.html'),/data-metric="alimentacao"/);
  assert.match(read('pages/dashboard.html'),/href="alimentacao.html"/);
});
test('dois alertas de textarea são cobertos pelo CSS externo de importação',()=>{
  const dom=new JSDOM(read('pages/treinos-arquivos.html'));
  try{
    assert.equal(dom.window.document.querySelectorAll('textarea').length,2);
    assert.match(read('assets/css/workout-files.css'),/\.workout-files textarea\s*\{[^}]*resize:\s*none;[^}]*min-height:\s*10rem/);
    assert.ok(dom.window.document.querySelector('link[href="../assets/css/workout-files.css"]'));
  }finally{dom.window.close();}
});
