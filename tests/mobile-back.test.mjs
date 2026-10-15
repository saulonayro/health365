import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { read } from './harness.mjs';

function setup(page = 'treinos.html') {
  const dom = new JSDOM('<!doctype html><body><button id="trigger">Abrir</button></body>', { url: `https://localhost/pages/${page}`, runScripts: 'outside-only' });
  const w = dom.window; let backs = 0;
  w.history.back = () => { backs++; };
  w.eval(read('assets/js/core/app-navigation.js'));
  return { dom, w, backs: () => backs };
}
test('Voltar navega no histórico em vez de minimizar', () => {
  const {dom,w,backs}=setup(); assert.equal(w.Health365Navigation.back(true),'history'); assert.equal(backs(),1); dom.window.close();
});
test('Voltar fecha o dialog pelo cancelamento do dono antes de navegar', () => {
  const {dom,w,backs}=setup(); const dialog=w.document.createElement('dialog'); dialog.setAttribute('open',''); w.document.body.append(dialog);
  let cancels=0; dialog.addEventListener('cancel',event=>{event.preventDefault();cancels++;dialog.removeAttribute('open');});
  assert.equal(w.Health365Navigation.back(true),'overlay'); assert.equal(cancels,1); assert.equal(backs(),0); dom.window.close();
});
test('Voltar fecha Mais e retorna foco sem sair da página', () => {
  const {dom,w,backs}=setup(); w.document.body.innerHTML='<details class="mobile-navigation-more" open><summary>Mais</summary></details>';
  assert.equal(w.Health365Navigation.back(true),'overlay'); assert.equal(w.document.querySelector('details').open,false); assert.equal(w.document.activeElement.tagName,'SUMMARY'); assert.equal(backs(),0); dom.window.close();
});

test('Voltar também fecha o menu do cabeçalho em tablets, sem navegar',()=>{
  const {dom,w,backs}=setup();w.document.body.innerHTML='<details class="app-nav-more" open><summary>Mais</summary></details>';
  assert.equal(w.Health365Navigation.back(true),'overlay');assert.equal(w.document.querySelector('details').open,false);
  assert.equal(w.document.activeElement.tagName,'SUMMARY');assert.equal(backs(),0);dom.window.close();
});
test('formulário protegido pode adiar Voltar e continuar sem perder os valores', () => {
  const {dom,w,backs}=setup(); let resume;
  w.addEventListener('health365:before-back',event=>{event.preventDefault();resume=event.detail.proceed;});
  assert.equal(w.Health365Navigation.back(true),'guarded'); assert.equal(backs(),0); resume(); assert.equal(backs(),1); dom.window.close();
});
test('Início e landing na raiz não fecham nem minimizam', () => {
  for(const page of ['dashboard.html','landing.html']) {const {dom,w,backs}=setup(page);assert.equal(w.Health365Navigation.back(false),'root');assert.equal(backs(),0);dom.window.close();}
});
test('Voltar usa a confirmação existente do formulário, sem descartar diretamente', () => {
  const {dom,w,backs}=setup('contato.html');
  w.document.body.innerHTML='<form data-form-fields><label for="name">Nome</label><input id="name" value="Antes"><button type="submit">Salvar</button></form>';
  w.eval(read('assets/js/core/auth-fields.js'));
  const form=w.document.querySelector('form'); w.Health365FormFields.protect(form); w.document.getElementById('name').value='Edição';
  assert.equal(w.Health365Navigation.back(true),'guarded'); assert.equal(backs(),0); assert.equal(form.querySelector('[data-discard-guard]').hidden,false);
  form.querySelector('[data-keep-editing]').click(); assert.equal(backs(),0); assert.equal(w.document.getElementById('name').value,'Edição');
  w.Health365Navigation.back(true); form.querySelector('[data-discard-edits]').click(); assert.equal(backs(),1); dom.window.close();
});
test('ponte Android usa o dispatcher e não move o app para segundo plano', () => {
  const java=read('android/app/src/main/java/com/health365/app/MainActivity.java');
  assert.match(java,/getOnBackPressedDispatcher\(\)\.addCallback/); assert.match(java,/Health365Navigation\.back/); assert.doesNotMatch(java,/moveTaskToBack|exitApp|finish\(\)/);
});
