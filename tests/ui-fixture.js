// Dublê de UI. Não distribuir no build: está fora de assets/ e da raiz HTML.
(function () {
    const scenario = new URLSearchParams(location.search).get('scenario');
    const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
    const user = { id: '00000000-0000-4000-8000-000000000001', email: 'teste@example.invalid' };
    if (scenario === 'sleep-active' && JSON.parse(localStorage.getItem(`health365:sleep:${user.id}`) || '{}').activeSession?.id !== 'fixture-sleep-active') {
        const now = Date.now(), start = new Date(now - 8.5 * 3600000);
        const date = `${start.getFullYear()}-${String(start.getMonth()+1).padStart(2,'0')}-${String(start.getDate()).padStart(2,'0')}`;
        localStorage.setItem(`health365:sleep:${user.id}`, JSON.stringify({ activeSession: {
            id: 'fixture-sleep-active', startedAt: start.getTime(), goalMs: 8 * 3600000, recordDate: date, isDemo: false
        }, lastSession: null, history: [] }));
    }
    const profile = { id: user.id, nome: 'Pessoa de Teste', perfil_completo: scenario !== 'onboarding', data_nascimento: '2000-03-15',
        altura: 175, peso: 70, genero: 'prefiro_nao_dizer', meta_sono: 8, meta_alimentacao: 90, meta_exercicio_minutos: 30,
        meta_agua_ml: 2450, tipo_sanguineo: null, foto_url: '../assets/icons/avatar.svg',
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone };
    const rows = scenario === 'empty' ? [] : Array.from({ length: 7 }, (_, i) => {
        const date = new Date(); date.setDate(date.getDate() - i);
        return { user_id: user.id, data: `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`,
            horas_sono: i ? 7.5 : 0, qualidade_sono: i ? 4 : 0, refeicoes_saudaveis: i ? 3 : 0, refeicoes_total: i ? 4 : 0,
            atividade_fisica_minutos: i ? 30 : 0, agua_ml: i ? 2200 : 0 };
    });
    // Banco fictício por aba: reabrir uma página não deve apagar créditos já confirmados.
    const creditKey = `health365:fixture:workout-credits:${scenario || 'default'}`;
    let savedCredits;
    try { savedCredits = JSON.parse(sessionStorage.getItem(creditKey) || '{"credits":[],"totals":[]}'); }
    catch { savedCredits = { credits: [], totals: [] }; }
    const workoutCredits = new Map(savedCredits.credits), workoutTotals = new Map(savedCredits.totals);
    for (const [date, total] of workoutTotals) {
        let row = rows.find(r => r.data === date);
        if (!row) { row = {user_id:user.id,data:date,atividade_fisica_minutos:0}; rows.push(row); }
        row.atividade_fisica_minutos = total;
    }
    const planKey = `health365:fixture:workout-plans:${user.id}:${scenario || 'default'}`;
    let workouts = scenario === 'empty' ? [] : [{ user_id: user.id, dia_semana: 1, titulo: 'Treino A — pernas', tipo: 'academia', descanso: false,
        exercicios: [{ nome: 'Agachamento', series: 3, repeticoes: 12 }, { nome: 'Leg press', series: 3, repeticoes: 10 }], revision: 1 }];
    try {
        const stored = JSON.parse(sessionStorage.getItem(planKey) || 'null');
        if (Array.isArray(stored)) workouts = stored.filter(row => row.user_id === user.id);
    } catch { /* Um dublê inválido não substitui os dados iniciais. */ }
    try {
        const saved = JSON.parse(localStorage.getItem(`health365:sleep:${user.id}`) || '{}');
        const session = saved.activeSession || saved.lastSession;
        if (session && !session.isDemo && Number.isFinite(session.syncedHours) && session.syncedHours > 0 && session.syncedHours <= 24) {
            let row = rows.find(row => row.data === session.recordDate);
            if (!row) { row = {user_id:user.id,data:session.recordDate,atividade_fisica_minutos:0}; rows.push(row); }
            row.horas_sono = session.syncedHours; // emula persistência do banco fictício após reload
        }
    } catch { /* Armazenamento indisponível: o dublê continua sem sessão restaurada. */ }
    const mealKey=`health365:fixture:meals:${scenario || 'default'}`;
    let mealState;try {mealState=JSON.parse(sessionStorage.getItem(mealKey)||'{"rows":[],"operations":[]}');}catch {mealState={rows:[],operations:[]};}
    const meals=mealState.rows,mealOperations=new Map(mealState.operations);
    const mealTotals=()=>{
        const byDate=new Map();meals.filter(r=>!r.removida).forEach(row=>{
            const summary=byDate.get(row.data)||{user_id:user.id,data:row.data,calorias:0,refeicoes_confirmadas:0};summary.calorias+=Number(row.calorias);summary.refeicoes_confirmadas++;byDate.set(row.data,summary);
        });return [...byDate.values()];
    };
    const api = {
        auth: {
            getUser: async () => ({ data: { user: scenario === 'guest' || location.pathname.endsWith('/entrar.html') ? null : user }, error: scenario === 'offline' ? new Error('Falha de rede simulada') : null }),
            getSession: async () => ({ data: { session: scenario === 'guest' || location.pathname.endsWith('/entrar.html') ? null : { user, access_token: 'fixture-not-a-real-token' } }, error: null }),
            onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
            signInWithPassword: async () => ({ data: { user }, error: null }), signUp: async () => ({ data: { session: null }, error: null }),
            resetPasswordForEmail: async () => ({ error: null }), updateUser: async () => ({ error: null }), signOut: async () => ({ error: null })
        },
        from(table) {
            const filters = []; let single = false, payload = null, sorting = null, operation = null, sliceRange = null;
            const query = {
                select() { return query; }, abortSignal() { return query; }, eq(key, value) { filters.push(row => row[key] === value); return query; },
                gte(key, value) { filters.push(row => row[key] >= value); return query; },
                lte(key, value) { filters.push(row => row[key] <= value); return query; },
                order(key, options = {}) { sorting = [key, options.ascending !== false]; return query; }, limit() { return query; }, range(start,end) { sliceRange=[start,end];return query; },
                maybeSingle() { single = true; return query; }, single() { single = true; return query; },
                upsert(value) { payload = value; operation = 'upsert'; return query; }, update(value) { payload = value; operation = 'update'; return query; }, insert(value) { payload = value; operation = 'insert'; return query; }, delete() { return query; },
                then(resolve) {
                    if (scenario === 'form-failure' && payload && ['profiles', 'contact_messages'].includes(table)) return Promise.resolve({ data: null, error: new Error('Falha de envio simulada') }).then(resolve);
                    if (scenario === 'profile-failure' && table === 'profiles') return Promise.resolve({ data: null, error: new Error('Falha simulada em profiles') }).then(resolve);
                    if (scenario === 'workout-load-failure' && table === 'treinos_semanais') return Promise.resolve({ data: null, error: new Error('Falha de leitura simulada') }).then(resolve);
                    if (scenario === 'workout-failure' && table === 'treinos_semanais' && payload) return Promise.resolve({ data: null, error: new Error('Falha de gravação simulada') }).then(resolve);
                    if (scenario === 'meal-load-failure' && ['refeicoes_calorias','calorias_diarias'].includes(table)) return Promise.resolve({data:null,error:new Error('Leitura simulada indisponível')}).then(resolve);
                    let data = table === 'profiles' ? [profile] : table === 'metricas_diarias' ? rows : table === 'treinos_semanais' ? workouts : table === 'refeicoes_calorias' ? meals : table === 'calorias_diarias' ? mealTotals() : [];
                    if (payload && table === 'profiles') Object.assign(profile, payload);
                    data = data.filter(row => filters.every(filter => filter(row)));
                    if (payload && table === 'treinos_semanais') {
                        if (operation === 'update') {
                            if (scenario === 'workout-conflict') data = [];
                            data.forEach(row => Object.assign(row,payload,{revision:row.revision+1}));
                        } else {
                            if (workouts.some(row=>row.user_id===payload.user_id && row.dia_semana===payload.dia_semana)) return Promise.resolve({data:null,error:{code:'23505'}}).then(resolve);
                            const row = {...payload,revision:1}; workouts.push(row); data=[row];
                        }
                        sessionStorage.setItem(planKey, JSON.stringify(workouts));
                    }
                    if (payload && table === 'metricas_diarias') {
                        if (scenario === 'water-failure' && Object.hasOwn(payload, 'agua_ml')) return Promise.resolve({ data: null, error: new Error('Falha de escrita simulada') }).then(resolve);
                        if (operation === 'update') {
                            // O filtro CAS precisa ser aplicado ANTES da alteração, como no banco.
                            if (scenario === 'water-conflict') data = [];
                            data.forEach(row => Object.assign(row, payload));
                        } else {
                            let row = rows.find(row => row.data === payload.data && row.user_id === payload.user_id);
                            if (row && operation === 'insert') return Promise.resolve({ data: null, error: { code: '23505', message: 'Linha já existente' } }).then(resolve);
                            if (!row) {
                                row = { data: today(), user_id: user.id, horas_sono: 0, qualidade_sono: 0, refeicoes_saudaveis: 0, refeicoes_total: 0, atividade_fisica_minutos: 0, agua_ml: 0 };
                                rows.push(row);
                            }
                            Object.assign(row, payload);
                            data = [row];
                        }
                    }
                    if (sorting) data.sort((a, b) => String(a[sorting[0]]).localeCompare(String(b[sorting[0]])) * (sorting[1] ? 1 : -1));
                    if (sliceRange) data=data.slice(sliceRange[0],sliceRange[1]+1);
                    return Promise.resolve({ data: single ? data[0] || null : data, error: null }).then(resolve);
                }
            };
            return query;
        },
        rpc: (name, payload) => {
            const result = async () => {
                if (name === 'save_meal') {
                    if (scenario === 'meal-failure') return {data:null,error:new Error('Gravação simulada indisponível')};
                    const previous=mealOperations.get(payload.p_operacao);
                    if(previous) return JSON.stringify(previous.payload)===JSON.stringify(payload) ? {data:previous.row,error:null} : {data:null,error:{code:'23514'}};
                    let row=meals.find(r=>r.id===payload.p_id);
                    if(row && (row.revision!==payload.p_revision || scenario==='meal-conflict')) return {data:null,error:{code:'40001'}};
                    if(!row) {row={id:payload.p_id,user_id:user.id,data:payload.p_data,descricao:payload.p_descricao,calorias:Number(payload.p_calorias),origem:payload.p_origem,revision:0,removida:false,criado_em:new Date().toISOString()};meals.push(row);}
                    if(payload.p_acao==='salvar') Object.assign(row,{data:payload.p_data,descricao:payload.p_descricao,calorias:Number(payload.p_calorias),origem:payload.p_origem});
                    row.removida=payload.p_acao==='remover';row.revision++;row.atualizado_em=new Date().toISOString();
                    const copy=JSON.parse(JSON.stringify(row));mealOperations.set(payload.p_operacao,{payload,row:copy});sessionStorage.setItem(mealKey,JSON.stringify({rows:meals,operations:[...mealOperations]}));
                    if(scenario==='meal-lost-response') return {data:null,error:new Error('Resposta simulada perdida após gravar')};
                    return {data:copy,error:null};
                }
                if (name === 'finish_workout') {
                    if (scenario === 'workout-session-failure') return { data: null, error: new Error('Falha simulada') };
                    let credit = workoutCredits.get(payload.p_id);
                    const alreadyCompleted = Boolean(credit);
                    // Emula o RPC real: dia de início no fuso do perfil, não o dia UTC.
                    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: profile.timezone,
                        year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(payload.p_inicio));
                    const part = name => parts.find(p => p.type === name).value;
                    const date = `${part('year')}-${part('month')}-${part('day')}`;
                    let row = rows.find(r=>r.data===date);
                    if (!row) { row = {user_id:user.id,data:date,atividade_fisica_minutos:0}; rows.push(row); }
                    if (!credit) { credit = {workoutId:payload.p_id,creditedDate:date,exerciseMinutesAdded:Math.floor(payload.p_segundos/60)}; workoutCredits.set(payload.p_id,credit); row.atividade_fisica_minutos+=credit.exerciseMinutesAdded; }
                    workoutTotals.set(date, row.atividade_fisica_minutos);
                    sessionStorage.setItem(creditKey, JSON.stringify({ credits: [...workoutCredits], totals: [...workoutTotals] }));
                    return {data:{...credit,alreadyCompleted,exerciseMinutesTotal:row.atividade_fisica_minutos},error:null};
                }
                return scenario === 'streak-failure' ? { data: null, error: new Error('RPC simulada indisponível') } : { data: { success: false, goalsMet: 0, currentStreak: 0, longestStreak: 0, progress: {} }, error: null };
            };
            const promise=result(); promise.abortSignal=()=>promise; return promise;
        },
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
                if (payload.workoutPreferences) return { answer: '**Modelo fictício de teste — não gerado por IA.** Revise com um profissional de educação física.', sources: [{id:'cdc-strength'}], origin:'groq', workout:{titulo:'Modelo demonstrativo',tipo:payload.workoutPreferences.tipo,exercicios:[{nome:'Agachamento sem carga',series:1,repeticoes:8}]}, memorySaved:false };
                return { answer: '**Resposta fictícia de teste — não gerada por IA.**\n\nPosso ajudar a conhecer as funções do Health365.\n\n```js\nconst rotina = "um passo de cada vez";\nconsole.log(rotina);\n```\n\n- Seu consentimento é necessário.\n- O modo sono é um temporizador.', sources: [{ id: 'health365-guide' }], origin: 'groq', memorySaved: false };
            }
            throw new Error('Operação não disponível no teste isolado');
        };
        // O servidor proíbe workers/conexões. Não pedir permissão real de push nos testes visuais.
        window.Health365Push = { supported: false, status: async () => ({ supported: false, enabled: false }), disable: async () => {} };
    });
})();
