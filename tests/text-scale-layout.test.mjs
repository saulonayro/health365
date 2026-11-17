import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {read} from './harness.mjs';

test('matriz isolada ativa exatamente as quatro escalas e os dois temas, sem entrar no app distribuído',()=>{
  for(const scale of [1,1.25,1.5,2])for(const theme of ['light','dark']) {
    const dom=new JSDOM('<!doctype html><body></body>',{url:`http://127.0.0.1:4173/pages/dashboard.html?qa-scale=${scale}&qa-theme=${theme}`,runScripts:'outside-only'});
    try {
      const calls=[];
      dom.window.Health365Preferences={set:settings=>calls.push(settings)};
      dom.window.eval(read('tests/ui-fixture.js'));
      dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
      assert.equal(calls.length,1);
      assert.equal(calls[0].textScale,scale);
      assert.equal(calls[0].theme,theme);
      assert.equal(calls[0].reduceMotion,true);
    } finally {dom.window.close();}
  }
  assert.doesNotMatch(read('scripts/public-package.mjs'),/tests\/ui-fixture\.js/);
});

test('parâmetros ausentes ou inválidos não alteram a aparência do cenário',()=>{
  for(const query of ['', '?qa-scale=3&qa-theme=light','?qa-scale=2&qa-theme=invalid']) {
    const dom=new JSDOM('<!doctype html><body></body>',{url:`http://127.0.0.1:4173/pages/dashboard.html${query}`,runScripts:'outside-only'});
    try {
      let calls=0;
      dom.window.Health365Preferences={set:()=>calls++};
      dom.window.eval(read('tests/ui-fixture.js'));
      dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
      assert.equal(calls,0);
    } finally {dom.window.close();}
  }
});
