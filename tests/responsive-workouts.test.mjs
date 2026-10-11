import test from 'node:test';
import assert from 'node:assert/strict';
import { read } from './harness.mjs';
test('landing não força largura mínima e cabeçalhos refluem com texto ampliado',()=>{
  const landing=read('assets/css/landing.css'),responsive=read('assets/css/responsive.css');
  assert.doesNotMatch(landing,/min-width:\s*320px/);assert.match(responsive,/\[data-text-scale="2"\][\s\S]+display: flex;[\s\S]+flex-wrap: wrap/);assert.match(responsive,/order: 3; flex: 1 1 100%/);
});
test('cards de treino têm animação opcional e reflow, sem esconder o atalho da Prisma',()=>{
  const css=read('assets/css/treinos.css'),html=read('pages/treinos.html');
  assert.match(css,/@keyframes workout-day-enter/);
  assert.match(css,/@media \(prefers-reduced-motion: reduce\)[\s\S]*animation: none; transition: none; transform: none/);
  assert.match(css,/html\[data-reduce-motion=true\][\s\S]*transform: none/);
  assert.match(css,/html\[data-text-scale="2"\] \.workout-week \{ grid-template-columns: minmax\(0,1fr\)/);
  assert.match(html,/href="prisma.html\?pedido=cronograma"/);
  assert.doesNotMatch(html,/prisma.html\?.*(?:question|prompt|perfil)=/);
});
