import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script, createContext } from 'node:vm';
import { safeLink, validateReply, sourceList, historyConversation, messageError } from '../src/prisma/model.js';
import { build } from 'esbuild';

test('links e fontes do modelo só usam os destinos revisados do produto', () => {
  assert.equal(safeLink('javascript:alert(1)'), undefined);
  assert.equal(safeLink('https://example.com/falso'), undefined);
  assert.equal(safeLink('https://medlineplus.gov/healthysleep.html'), 'https://medlineplus.gov/healthysleep.html');
  assert.deepEqual(sourceList([{id:'false'}, {id:'who-activity'}, {id:'who-activity'}]).map(item => item.id), ['who-activity']);
});
test('contrato de resposta rejeita payload inválido antes de renderizar', () => {
  assert.throws(() => validateReply({answer:'<script>',sources:[],origin:'unknown'}), /inesperada/);
  assert.throws(() => validateReply({answer:'',sources:[],origin:'groq'}), /inesperada/);
  assert.equal(validateReply({answer:'Olá!',sources:[],origin:'safety'}).answer, 'Olá!');
});
test('memória exibe no máximo seis pares, sem escolher um dono no cliente', () => {
  const chat = historyConversation(Array.from({length:12}, (_,i) => ({question:String(i),answer:'resposta',source_ids:[]})));
  assert.equal(chat.messages.length, 12); assert.equal(chat.messages[0].text, '6');
  assert.equal(chat.savedMemory,true);
});
test('cancelamento e falha de rede preservam explicação recuperável', () => {
  assert.match(messageError({name:'AbortError'}), /preservada/);
  assert.match(messageError(new Error('Failed to fetch')), /conexão/);
});

test('resposta não verificada explica recuperação sem exibir texto rejeitado ou culpar a pergunta', () => {
  const error = Object.assign(new Error('Mensagem antiga do servidor'), {code:'RESPONSE_UNVERIFIED'});
  const message = messageError(error);
  assert.match(message, /concluir ou verificar/);
  assert.match(message, /pergunta foi preservada/);
  assert.match(message, /não verificada foi exibida/);
  assert.match(message, /tente novamente/i);
  assert.doesNotMatch(message, /Mensagem antiga|fora do escopo|800/);
});
test('hidratação SVG tolera use destacado e preserva viewBox', () => {
  const context = createContext({ window:{}, document:{readyState:'complete',documentElement:{},querySelectorAll:()=>[]}, Node:{ELEMENT_NODE:1}, MutationObserver:class {observe(){}} });
  new Script(readFileSync('assets/js/core/icons.js','utf8')).runInContext(context);
  assert.doesNotThrow(() => context.window.Health365Icons.hydrate({matches:()=>true,getAttribute:()=> 'ui-icons.svg#bed',parentElement:null}));
  const svg = {localName:'svg',getAttribute:()=>null,setAttribute(name,value){this[name]=value;}};
  context.window.Health365Icons.hydrate({matches:()=>true,getAttribute:()=> 'ui-icons.svg#bed',parentElement:svg});
  assert.equal(svg.viewBox,'0 0 24 24'); assert.match(svg.innerHTML, /path/);
});
test('React Markdown bloqueia HTML/imagens/URLs não revisadas e destaca código', async () => {
  const compiled = await build({stdin:{contents:`import {createElement} from 'react';import {renderToStaticMarkup} from 'react-dom/server';import {MessageContent} from './src/prisma/components/MessageFeed.jsx';export function render(text){return renderToStaticMarkup(createElement(MessageContent,{text}));}`,resolveDir:process.cwd()},bundle:true,platform:'node',format:'esm',jsx:'automatic',write:false,
    banner:{js:'import {createRequire} from "node:module"; const require = createRequire(process.cwd()+"/package.json");'}});
  const {render} = await import('data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].text).toString('base64'));
  const html = render('**ok**\n\n<script>alert(1)</script>\n\n[x](javascript:alert(1))\n\n![foto](https://example.com/tracker)\n\n```js\nconst valor = 2;\n```');
  assert.match(html, /<strong>ok<\/strong>/); assert.match(html, /hljs-keyword/);
  assert.doesNotMatch(html, /<script|<img|href="javascript|example.com/);
});

test('resposta da Prisma revela trechos progressivamente e o indicador de digitação é acessível', async () => {
  const source = readFileSync('src/prisma/components/MessageFeed.jsx', 'utf8');
  const styles = readFileSync('src/prisma/styles.css', 'utf8');
  assert.match(source, /function ProgressiveMessageContent/);
  assert.match(source, /setInterval\([\s\S]*?105\)/);
  assert.match(source, /wasBusy\.current && !busy/);
  assert.match(source, /role="status" className="prisma-typing"/);
  assert.match(source, /aria-hidden="true"><i><\/i><i><\/i><i><\/i>/);
  assert.match(source, /prefers-reduced-motion:\s*reduce/);
  assert.match(styles, /@keyframes prisma-typing-pulse/);
  assert.match(styles, /html\[data-reduce-motion=true\] #prisma-root \.prisma-typing-dots/);
});
