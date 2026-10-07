// Contratos de interface com DOM/rede simulados. Não homologam navegador ou Groq real.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { webcrypto } from 'node:crypto';

async function ui(reply = async () => new Response(JSON.stringify({ ready: true }))) {
  const elements = new Map(), calls = [], session = { user: { id: 'test-a' }, access_token: 'test-session' };
  let authChange;
  function node(id = '') {
    const events = new Map(), children = [], attrs = new Map();
    return { id, children, events, attrs, value: '', checked: false, disabled: false, hidden: false, textContent: '', style: {}, dataset: {}, scrollHeight: 92,
      classList: { toggle() {} }, setAttribute(k, v) { attrs.set(k, v); },
      addEventListener(k, fn) { events.set(k, fn); }, dispatchEvent(event) { events.get(event.type)?.(event); },
      append(...items) { children.push(...items); items.filter(i => typeof i === 'object').forEach(i => { i.remove = () => children.splice(children.indexOf(i), 1); }); },
      replaceChildren(...items) { children.splice(0); this.append(...items); },
      get firstElementChild() { return children[0]; }, focus() {},
      requestSubmit() { return events.get('submit')({ preventDefault() {} }); }
    };
  }
  const html = readFileSync(new URL('../prototipos/assistente/index.html', import.meta.url), 'utf8');
  for (const [, id] of html.matchAll(/id="([^"]+)"/g)) elements.set(id, node(id));
  const suggestion = node(); suggestion.dataset.question = 'Como funciona a sequência?';
  const context = createContext({
    AbortController, AbortSignal, Map, Event, crypto: webcrypto, location: { protocol: 'http:', hostname: 'localhost', port: '5500' },
    document: { getElementById: id => elements.get(id), createElement: () => node(), querySelectorAll: () => [suggestion] },
    fetch: async (url, options) => { calls.push({ url, options }); return reply(url, options); },
    addEventListener() {},
    supabaseClient: { auth: { onAuthStateChange(fn) { authChange = fn; }, getSession: async () => ({ data: { session } }) } }
  });
  context.window = context;
  runInContext(readFileSync(new URL('../prototipos/assistente/assistente.js', import.meta.url), 'utf8'), context);
  const settle = () => new Promise(resolve => setImmediate(resolve));
  await settle();
  return { elements, calls, suggestion, authChange: next => authChange('SIGNED_IN', next), settle };
}
function compose(u) {
  u.elements.get('question').value = 'O que é atividade física?';
  u.elements.get('question').dispatchEvent(new Event('input'));
  u.elements.get('consent').checked = true;
  u.elements.get('consent').dispatchEvent(new Event('change'));
}
test('painel não envia perguntas sem configuração, login ou consentimento', async () => {
  const u = await ui(async () => new Response('{"ready":false}'));
  compose(u);
  assert.equal(u.elements.get('send').disabled, true);
  await u.elements.get('question-form').requestSubmit();
  assert.equal(u.calls.length, 1);
  assert.match(u.elements.get('connection-status').textContent, /Aguardando/);
  const active = await ui();
  compose(active); assert.equal(active.elements.get('send').disabled, false);
  active.authChange(null); compose(active);
  assert.equal(active.elements.get('send').disabled, true);
});

// Contratos da Prisma oficial migraram para prisma-react.test.mjs:
// exercitam o hook React real, e não os IDs aposentados da interface estática.
test('sugestão preenche texto e edição revoga consentimento anterior', async () => {
  const u = await ui(); compose(u);
  u.suggestion.events.get('click')();
  assert.equal(u.elements.get('question').value, 'Como funciona a sequência?');
  assert.equal(u.elements.get('consent').checked, false);
  assert.equal(u.elements.get('send').disabled, true);
});
test('resposta fixa não é exibida como conexão real validada', async () => {
  const u = await ui(async url => new Response(JSON.stringify(url.endsWith('/status') ? { ready: true } : { answer: 'Orientação fixa.', sources: [], origin: 'safety' })));
  compose(u); await u.elements.get('question-form').requestSubmit();
  assert.equal(u.elements.get('messages').children.length, 2);
  assert.match(u.elements.get('connection-status').textContent, /Falta testar uma resposta real/);
  assert.equal(u.elements.get('consent').checked, false);
  assert.equal(u.elements.get('question').value, '');
  const payload = JSON.parse(u.calls[1].options.body);
  assert.deepEqual(Object.keys(payload).sort(), ['consent', 'question']);
});
test('falha preserva pergunta e permite nova tentativa com nova autorização', async () => {
  const u = await ui(async url => new Response(url.endsWith('/status') ? '{"ready":true}' : '{"message":"Cota indisponível."}', { status: url.endsWith('/status') ? 200 : 429 }));
  compose(u); await u.elements.get('question-form').requestSubmit();
  assert.equal(u.elements.get('question').value, 'O que é atividade física?');
  assert.equal(u.elements.get('question').disabled, false);
  assert.equal(u.elements.get('consent').checked, false);
  assert.match(u.elements.get('form-error').textContent, /Cota indisponível/);
});
test('nova conversa cancela estado anterior e ignora resposta tardia', async () => {
  let finish;
  const u = await ui(url => url.endsWith('/status') ? new Response('{"ready":true}') : new Promise(resolve => { finish = resolve; }));
  compose(u);
  const pending = u.elements.get('question-form').requestSubmit();
  u.elements.get('reset').events.get('click')();
  finish(new Response('{"answer":"Não deve aparecer","sources":[],"origin":"groq"}'));
  await pending;
  assert.equal(u.elements.get('messages').children.length, 0);
  assert.equal(u.elements.get('welcome').hidden, false);
});

test('cancelar envio mantém a pergunta e revoga autorização para nova tentativa', async () => {
  const u = await ui((url, options) => url.endsWith('/status') ? new Response('{"ready":true}') : new Promise((_resolve, reject) => {
    options.signal.addEventListener('abort', () => reject(new DOMException('cancelado', 'AbortError')));
  }));
  compose(u);
  const pending = u.elements.get('question-form').requestSubmit();
  assert.equal(u.elements.get('cancel').hidden, false);
  u.elements.get('cancel').events.get('click')();
  await pending;
  assert.equal(u.elements.get('question').value, 'O que é atividade física?');
  assert.equal(u.elements.get('consent').checked, false);
  assert.match(u.elements.get('form-error').textContent, /Envio cancelado/);
  assert.equal(u.elements.get('cancel').hidden, true);
});
test('Enter de composição não envia e resposta usa texto, sem HTML do modelo', async () => {
  const u = await ui(async url => new Response(JSON.stringify(url.endsWith('/status') ? { ready: true } : { answer: '<img src=x onerror=alert(1)>', sources: [], origin: 'groq' })));
  compose(u);
  u.elements.get('question').events.get('keydown')({ key: 'Enter', shiftKey: false, isComposing: true, preventDefault: () => assert.fail('composição não deve enviar') });
  assert.equal(u.calls.length, 1);
  await u.elements.get('question-form').requestSubmit();
  assert.equal(u.elements.get('messages').children[1].children[1].textContent, '<img src=x onerror=alert(1)>');
  assert.match(u.elements.get('connection-status').textContent, /Conexão real testada/);
});

test('Prisma identifica conversa casual sem atribuir fontes científicas', async () => {
  const u = await ui(async url => new Response(JSON.stringify(url.endsWith('/status') ? { ready: true } : { answer: 'Oi! Sobre o que você quer conversar?', sources: [], origin: 'groq', mode: 'conversation' })));
  compose(u); await u.elements.get('question-form').requestSubmit();
  const message = u.elements.get('messages').children[1];
  assert.equal(message.children[0].textContent, 'Prisma');
  assert.match(message.children[2].textContent, /não é orientação clínica/);
  assert.ok(!message.children[2].textContent.includes('fontes'));
  const html = readFileSync(new URL('../prototipos/assistente/index.html', import.meta.url), 'utf8');
  assert.match(html, /A clareza que faltava pra sua rotina\./);
  assert.match(html, /Quando buscar ajuda humana/);
  assert.match(html, /cada mensagem é independente/);
});
