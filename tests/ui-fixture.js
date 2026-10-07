// Dublê de UI. Não distribuir no build: está fora de assets/ e da raiz HTML.
(function () {
    const scenario = new URLSearchParams(location.search).get('scenario');
    const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
    const user = { id: '00000000-0000-4000-8000-000000000001', email: 'teste@example.invalid' };
    const profile = { id: user.id, nome: 'Pessoa de Teste', perfil_completo: scenario !== 'onboarding', data_nascimento: '2000-03-15',
        altura: 175, peso: 70, genero: 'prefiro_nao_dizer', meta_sono: 8, meta_alimentacao: 90, meta_exercicio_minutos: 30,
        meta_agua_ml: 2450, tipo_sanguineo: null, foto_url: '../assets/icons/avatar.svg' };
    const rows = scenario === 'empty' ? [] : Array.from({ length: 7 }, (_, i) => {
        const date = new Date(); date.setDate(date.getDate() - i);
        return { user_id: user.id, data: `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`,
            horas_sono: i ? 7.5 : 0, qualidade_sono: i ? 4 : 0, refeicoes_saudaveis: i ? 3 : 0, refeicoes_total: i ? 4 : 0,
            atividade_fisica_minutos: i ? 30 : 0, agua_ml: i ? 2200 : 0 };
    });
    const api = {
        auth: {
            getUser: async () => ({ data: { user: scenario === 'guest' || location.pathname.endsWith('/entrar.html') ? null : user }, error: scenario === 'offline' ? new Error('Falha de rede simulada') : null }),
            getSession: async () => ({ data: { session: scenario === 'guest' || location.pathname.endsWith('/entrar.html') ? null : { user, access_token: 'fixture-not-a-real-token' } }, error: null }),
            onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
            signInWithPassword: async () => ({ data: { user }, error: null }), signUp: async () => ({ data: { session: null }, error: null }),
            resetPasswordForEmail: async () => ({ error: null }), updateUser: async () => ({ error: null }), signOut: async () => ({ error: null })
        },
        from(table) {
            const filters = []; let single = false, payload = null, sorting = null;
            const query = {
                select() { return query; }, eq(key, value) { filters.push(row => row[key] === value); return query; },
                gte(key, value) { filters.push(row => row[key] >= value); return query; },
                lte(key, value) { filters.push(row => row[key] <= value); return query; },
                order(key, options = {}) { sorting = [key, options.ascending !== false]; return query; }, limit() { return query; },
                maybeSingle() { single = true; return query; }, single() { single = true; return query; },
                upsert(value) { payload = value; return query; }, update(value) { payload = value; return query; }, insert(value) { payload = value; return query; }, delete() { return query; },
                then(resolve) {
                    if (scenario === 'profile-failure' && table === 'profiles') return Promise.resolve({ data: null, error: new Error('Falha simulada em profiles') }).then(resolve);
                    let data = table === 'profiles' ? [profile] : table === 'metricas_diarias' ? rows : [];
                    if (payload && table === 'profiles') Object.assign(profile, payload);
                    if (payload && table === 'metricas_diarias') {
                        let row = rows.find(row => row.data === payload.data);
                        if (!row) { row = { data: today(), user_id: user.id }; rows.push(row); }
                        Object.assign(row, payload);
                        data = [row];
                    }
                    data = data.filter(row => filters.every(filter => filter(row)));
                    if (sorting) data.sort((a, b) => String(a[sorting[0]]).localeCompare(String(b[sorting[0]])) * (sorting[1] ? 1 : -1));
                    return Promise.resolve({ data: single ? data[0] || null : data, error: null }).then(resolve);
                }
            };
            return query;
        },
        rpc: async () => scenario === 'streak-failure' ? { data: null, error: new Error('RPC simulada indisponível') } :
            { data: { success: false, goalsMet: 0, currentStreak: 0, longestStreak: 0, progress: {} }, error: null },
        storage: { from: () => ({ upload: async () => ({ error: new Error('Upload real não permitido neste teste local') }), getPublicUrl: () => ({ data: { publicUrl: '' } }) }) }
    };
    window.supabase = { createClient: () => api };
    window.addEventListener('DOMContentLoaded', () => {
        if (window.Health365Prisma) window.Health365Prisma.request = async (action, payload = {}, signal) => {
            if (scenario === 'offline') throw new Error('Falha de rede simulada');
            if (action === 'status') return { ready: true };
            if (action === 'preferences') return { preferences: { assistant_nickname: 'Prisma', memory_enabled: scenario === 'memory', share_progress: false, retention_days: 90 } };
            if (action === 'history') return { turns: [{ question: 'Como uso o modo sono?', answer: 'O modo sono é um temporizador, não um detector.', source_ids: ['health365-guide'] }] };
            if (action === 'chat') {
                await new Promise((resolve, reject) => {
                    const timer = setTimeout(resolve, scenario === 'slow' ? 10000 : 300);
                    const stop = () => { clearTimeout(timer); const error = new Error('Cancelado'); error.name = 'AbortError'; reject(error); };
                    if (signal?.aborted) stop(); else signal?.addEventListener('abort', stop, { once: true });
                });
                if (payload.question.includes('falhar')) throw new Error('Resposta indisponível simulada. Sua pergunta foi preservada.');
                return { answer: '**Resposta fictícia de teste — não gerada por IA.**\n\nPosso ajudar a conhecer as funções do Health365.\n\n```js\nconst rotina = "um passo de cada vez";\nconsole.log(rotina);\n```\n\n- Seu consentimento é necessário.\n- O modo sono é um temporizador.', sources: [{ id: 'health365-guide' }], origin: 'groq', memorySaved: false };
            }
            throw new Error('Operação não disponível no teste isolado');
        };
        // O servidor proíbe workers/conexões. Não pedir permissão real de push nos testes visuais.
        window.Health365Push = { supported: false, status: async () => ({ supported: false, enabled: false }), disable: async () => {} };
    });
})();
