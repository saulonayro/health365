import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {read} from './harness.mjs';

test('resumo semanal mostra totais sem o quadro detalhado de comparação', () => {
  const dom = new JSDOM(read('pages/dashboard.html'));
  try {
    const section = dom.window.document.querySelector('.weekly-section');
    assert.ok(section.querySelector('#weeklyComparison'));
    assert.equal(section.querySelectorAll('.weekly-card').length, 4);
    assert.equal(section.querySelector('.weekly-comparison'), null);
  } finally { dom.window.close(); }
});
