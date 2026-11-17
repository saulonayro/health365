import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createContext, runInContext } from 'node:vm';
import { webcrypto } from 'node:crypto';
import {compareWeeks,shiftDate} from '../assets/js/features/weekly-comparison.js';

export const root = resolve(import.meta.dirname, '..');
export const read = path => readFileSync(resolve(root, path), 'utf8');

// Dublê mínimo, deliberadamente sem banco, rede ou navegador. IDs vêm do HTML real.
export function harness(page = 'dashboard', resolver = () => ({ data: null, error: null })) {
    const calls = [], notices = [], redirects = [], elements = new Map(), listeners = new Map();
    const storedValues = new Map(), windowListeners = new Map();
    function element(id = '') {
        const events = new Map();
        return { id, value: '', textContent: '', innerHTML: '', disabled: false, hidden: false,
            style: {}, dataset: {}, files: [], options: [{ text: 'Últimos 7 dias' }], selectedIndex: 0,
            parentElement: { hidden: false }, classList: { add() {}, remove() {} },
            addEventListener(name, fn) { events.set(name, fn); }, events,
            getContext() { return new Proxy({}, { get: () => () => {} }); },
            setAttribute() {}, getAttribute() { return null; }, hasAttribute() { return false; }, appendChild() {}, insertBefore() {},
            querySelector() { return this.button ||= element(); }, querySelectorAll() { return []; },
            closest() { return this.parentElement; }, checkValidity() { return true; }, reportValidity() { return true; },
            focus() {}, click() {}, reset() {}, removeChild() {},append() {},replaceChildren() {}
        };
    }
    for (const match of read(`pages/${page}.html`).matchAll(/<[^>]+\bid="([^"]+)"[^>]*>/g)) {
        const el = element(match[1]);
        el.value = /\bvalue="([^"]*)"/.exec(match[0])?.[1] || '';
        el.disabled = /\sdisabled(?:\s|>|=)/.test(match[0]);
        elements.set(el.id, el);
    }
    if (elements.has('filtroPeriodo')) elements.get('filtroPeriodo').value = '7';
    if (elements.has('filtroMetrica')) elements.get('filtroMetrica').value = 'todas';
    const client = {
        auth: {
            getSession: async () => ({ data: { session: { user: { id: 'user-a' }, access_token: 'fixture-not-a-token' } }, error: null }),
            getUser: async () => ({ data: { user: { id: 'user-a', email: 'fixture@example.invalid' } }, error: null }),
            onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
            signOut: async () => ({ error: null }), signInWithPassword: async () => ({ data: { user: { id: 'user-a' } }, error: null }),
            signInWithIdToken: async () => ({ data: { user: { id: 'user-a' } }, error: null }),
            signUp: async () => ({ data: { session: null }, error: null }), updateUser: async () => ({ error: null })
        },
        from(table) {
            const query = { table, steps: [] };
            const chain = new Proxy({}, { get(_, key) {
                if (key === 'then') return (yes, no) => { calls.push(query); return Promise.resolve().then(() => resolver(query)).then(yes, no); };
                return (...args) => { query.steps.push([key, ...args]); return chain; };
            } });
            return chain;
        },
        rpc: async (name, payload) => { const query = { rpc: name, payload }; calls.push(query); return resolver(query); },
        storage: { from: bucket => ({
            upload: async (path, file, options) => { calls.push({ bucket, path, options }); return { error: null }; },
            getPublicUrl: path => ({ data: { publicUrl: 'https://example.invalid/avatars/' + path } })
        }) }
    };
    const context = createContext({
        console: { log() {}, warn() {}, error(...args) { notices.push(['console-error', ...args]); } },
        URL, URLSearchParams, Date, crypto: webcrypto, setTimeout, clearTimeout, setInterval: () => 1, clearInterval() {},
        Intl, Uint8Array, TextEncoder, atob, btoa, Blob, AbortSignal, AbortController, DOMException,
        localStorage: {
            get length() { return storedValues.size; },
            getItem: key => storedValues.get(String(key)) ?? null,
            setItem: (key, value) => storedValues.set(String(key), String(value)),
            removeItem: key => storedValues.delete(String(key)),
            key: index => [...storedValues.keys()][index] ?? null
        },
        navigator: {}, location: { hash: '', pathname: `/pages/${page}.html`, href: `https://example.invalid/pages/${page}.html`, replace: url => redirects.push(url) },
        document: { body: element(), head: element('head'), documentElement: element('html'), getElementById: id => elements.get(id) || null, createElement: () => element(),
            querySelector: () => null, querySelectorAll: () => [],
            addEventListener(name, fn) { if (!listeners.has(name)) listeners.set(name, []); listeners.get(name).push(fn); } },
        addEventListener(name, fn) { if (!windowListeners.has(name)) windowListeners.set(name, []); windowListeners.get(name).push(fn); },
        dispatchEvent(event) { for (const fn of windowListeners.get(event.type) || []) fn(event); return true; },
        CustomEvent: class { constructor(name, options) { this.type = name; this.detail = options?.detail; } },
        notifications: Object.fromEntries(['success', 'warning', 'error', 'info'].map(type => [type, (...args) => notices.push([type, ...args])])),
        supabase: { createClient: (...args) => { calls.push({ createClient: args }); return client; } },
        Chart: class { constructor(ctx, config) { this.data = config.data; this.options = config.options; } destroy() {} update() {} }
    });
    context.window = context;
    context.Health365WeeklyComparison={compareWeeks,shiftDate};
    const run = code => runInContext(code, context);
    const load = path => run(read(path));
    load('assets/js/core/config.js'); load('assets/js/core/supabase-client.js'); load('assets/js/core/data-utils.js');
    load('assets/js/core/auth-fields.js');
    return { context, client, calls, notices, redirects, elements, listeners, windowListeners, run, load, ready: async () => {
        for (const fn of listeners.get('DOMContentLoaded') || []) await fn();
    } };
}
