import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { read } from './harness.mjs';

function icon(key, viewBox) {
    const attributes = new Map(viewBox ? [['viewBox', viewBox]] : []);
    const svg = {
        localName: 'svg',
        innerHTML: '<use></use>',
        getAttribute: name => attributes.get(name) ?? null,
        setAttribute: (name, value) => attributes.set(name, value)
    };
    const use = { parentElement: svg, getAttribute: () => `../assets/icons/ui-icons.svg#${key}` };
    return { svg, use };
}

test('ícones SVG mantêm desenho proporcional e centralizado após hidratação estática e dinâmica', () => {
    const initial = icon('calendar');
    const custom = icon('bed', '0 0 32 32');
    const unknown = icon('unknown');
    let onMutation;
    runInNewContext(read('assets/js/core/icons.js'), {
        window: {},
        document: {
            readyState: 'complete', documentElement: {},
            querySelectorAll: () => [initial.use, custom.use, unknown.use]
        },
        Node: { ELEMENT_NODE: 1 },
        MutationObserver: class {
            constructor(callback) { onMutation = callback; }
            observe() {}
        }
    });
    assert.equal(initial.svg.getAttribute('viewBox'), '0 0 24 24');
    assert.match(initial.svg.innerHTML, /<rect/);
    assert.equal(custom.svg.getAttribute('viewBox'), '0 0 32 32', 'Preservar coordenadas explicitamente definidas');
    assert.equal(unknown.svg.innerHTML, '<use></use>', 'Não alterar ícones desconhecidos');
    const dynamic = icon('drop');
    onMutation([{ addedNodes: [{ nodeType: 1, matches: () => false, querySelectorAll: () => [dynamic.use] }] }]);
    assert.equal(dynamic.svg.getAttribute('viewBox'), '0 0 24 24');
    assert.match(dynamic.svg.innerHTML, /<path/);
});
