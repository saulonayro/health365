import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import postcss from 'postcss';

test('Prisma mantém página, mensagens e composer em fluxo natural em todas as escalas', async () => {
  const css = postcss.parse(await readFile(new URL('../src/prisma/styles.css', import.meta.url), 'utf8'));
  const declarations = selector => {
    const result = {};
    css.walkRules(selector, rule => { if (rule.parent.type === 'root') rule.walkDecls(decl => { result[decl.prop] = decl.value; }); });
    return result;
  };
  assert.equal(declarations('#prisma-root .prisma-shell').height, 'auto');
  assert.equal(declarations('#prisma-root .prisma-shell').overflow, 'visible');
  assert.equal(declarations('#prisma-root .prisma-desktop-sidebar').position, 'fixed');
  assert.equal(declarations('#prisma-root .prisma-shell')['padding-inline-start'], 'var(--prisma-rail-width)');
  assert.equal(declarations('#prisma-root .prisma-toolbar')['border-bottom'], '1px solid var(--ui-border)');
  assert.ok(css.toString().includes('width:calc(100% - var(--prisma-rail-width))'));
  assert.ok(css.toString().includes('margin-inline-start:var(--prisma-rail-width)'));
  assert.equal(declarations('#prisma-root .prisma-composer-area')['overflow-y'], undefined);
  assert.equal(declarations('#prisma-root .prisma-composer-area')['max-height'], undefined);
  for (const file of ['App.jsx', 'components/MessageFeed.jsx']) {
    const source = await readFile(new URL(`../src/prisma/${file}`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /prisma-(?:feed|empty-scroll)[^"\n]*overflow-y-auto/);
  }
  const shared = postcss.parse(await readFile(new URL('../assets/css/preferences.css', import.meta.url), 'utf8'));
  shared.walkRules(rule => {
    if (rule.selector.includes('.prisma-shell')) rule.walkDecls('height', decl => assert.equal(decl.value, 'auto'));
  });
});

const { JSDOM } = await import('jsdom');
const dom = new JSDOM('<!doctype html><html><body><div id="prisma-composer"></div></body></html>', { pretendToBeVisual:true });
globalThis.window = dom.window; globalThis.document = dom.window.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { renderHook, act, cleanup } = await import('@testing-library/react');
const { usePageScroll } = await import('../src/prisma/usePageScroll.js');

test('respostas seguem o documento no fim, mas preservam leitura anterior e cancelam trabalho pendente', () => {
  const page = document.documentElement;
  Object.defineProperties(page, { scrollHeight:{ configurable:true, value:2000 }, clientHeight:{ configurable:true, value:700 } });
  let queued, calls = 0, removed = 0;
  const frames = new Map();
  window.requestAnimationFrame = fn => { frames.set(1, fn); return 1; };
  window.cancelAnimationFrame = id => { frames.delete(id); removed++; };
  document.getElementById('prisma-composer').scrollIntoView = options => { assert.equal(options.behavior, 'instant'); calls++; };
  const flush = () => { queued = frames.get(1); frames.delete(1); queued?.(); };
  const h = renderHook(({ messages, busy }) => usePageScroll(messages, busy), { initialProps:{ messages:[], busy:false } });
  act(flush); assert.equal(calls, 1);
  page.scrollTop = 200; act(() => window.dispatchEvent(new window.Event('scroll')));
  h.rerender({ messages:[{ text:'Nova resposta' }], busy:false }); act(flush); assert.equal(calls, 1);
  page.scrollTop = 1290; act(() => window.dispatchEvent(new window.Event('scroll')));
  h.rerender({ messages:[{ text:'Outra resposta' }], busy:true }); act(flush); assert.equal(calls, 2);
  h.rerender({ messages:[{ text:'Pendente' }], busy:false });
  page.scrollTop = 100; act(() => window.dispatchEvent(new window.Event('scroll'))); act(flush); assert.equal(calls, 2);
  h.rerender({ messages:[], busy:false }); h.unmount(); assert.equal(frames.size, 0); assert.ok(removed > 0);
  cleanup(); dom.window.close();
});
