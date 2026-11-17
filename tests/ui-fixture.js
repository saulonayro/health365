// Dublê de UI. Não distribuir no build: está fora de assets/ e da raiz HTML.
(function () {
    // Matriz de acessibilidade do servidor isolado; não integra o app distribuído.
    const qaParams=new URLSearchParams(location.search),qaScale=Number(qaParams.get('qa-scale')),qaTheme=qaParams.get('qa-theme');
    const applyQa=()=>{if([1,1.25,1.5,2].includes(qaScale)&&['light','dark'].includes(qaTheme))window.Health365Preferences?.set({theme:qaTheme,textScale:qaScale,reduceMotion:qaParams.get('qa-motion')!=='full'});};
    if(typeof document!=='undefined')document.addEventListener('DOMContentLoaded',applyQa,{once:true});
    const scenario = new URLSearchParams(location.search).get('scenario');
    if(scenario?.startsWith('account'))window.Health365Preferences?.set({theme:scenario.includes('dark')?'dark':'light',textScale:scenario.includes('large')?2:1,reduceMotion:true});
    let activityClockOffset = 0;
    if (scenario === 'activity-expired') {
        const realNow = Date.now.bind(Date);
        Date.now = () => realNow() + activityClockOffset;
    }
    if (scenario?.startsWith('session-')) {
        // Apenas no servidor isolado: permite inspecionar carregamento, tema e texto ampliado.
        window.Health365Preferences?.set({ theme: scenario.includes('dark') ? 'dark' : 'light',
            textScale: scenario.includes('large') ? 2 : 1, reduceMotion: scenario.includes('reduced') });
    }
    const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
    const user = { id: '00000000-0000-4000-8000-000000000001', email: 'teste@example.invalid' };
    let recoveryRestored=false;
    const recoveryFixture=()=>{
        const d=today(),y=new Date(d+'T12:00:00Z'),next=new Date(d.slice(0,7)+'-01T12:00:00Z');
        y.setUTCDate(y.getUTCDate()-1);next.setUTCMonth(next.getUTCMonth()+1);
        const ready=scenario==='streak-recovery-ready',active=recoveryRestored||scenario==='streak-recovery-active',used=scenario==='streak-recovery-exhausted'?3:recoveryRestored?1:0;
        return {ruleVersion:2,success:false,goalsMet:0,goalCount:3,currentStreak:active?7:0,longestStreak:ready?0:7,progress:{sono:.3,exercicio:0,agua:.4},
            recovery:{version:1,limit:3,used,remaining:3-used,month:d.slice(0,7)+'-01',today:d,renewsOn:next.toISOString().slice(0,10),eligibleDate:ready||active?null:y.toISOString().slice(0,10),mascot:active?'active':ready?'ready':'frozen',restoredDates:recoveryRestored?[y.toISOString().slice(0,10)]:[]}};
    };
    // Exclusivo da prévia isolada; nenhuma publicação ou chave real.
    const communityRows=[{id:'50000000-0000-4000-8000-000000000001',alias:'Sol',body:'Separei um momento para caminhar nesta semana. Um passo de cada vez!',state:'published',createdAt:new Date().toISOString(),supports:3,supported:false,own:false,parent:null},
      {id:'50000000-0000-4000-8000-000000000002',alias:'Lua',body:'Celebrando a minha sequência!',achievement:{kind:'streak',days:7},state:'published',createdAt:new Date(Date.now()-86400000).toISOString(),supports:5,supported:false,own:true,parent:null}];
    let friendAlias=scenario==='community-friends-setup'?null:'Sol',friendExpires=null,friendVersion=null,friendLost=false;
    const friendReceipts=new Map();let friendRows=[{id:'60000000-0000-4000-8000-000000000001',alias:'Lua',state:'incoming'},{id:'60000000-0000-4000-8000-000000000002',alias:'Aurora',state:'accepted'},{id:'60000000-0000-4000-8000-000000000003',alias:'Estrela',state:'outgoing'}],friendBlocks=[];
    const fixtureSession='40000000-0000-4000-8000-000000000001';
    const fixtureAccessToken=scenario?.startsWith('account')?'fixture.'+btoa(JSON.stringify({sub:user.id,session_id:fixtureSession}))+'.not-a-signature':'fixture-not-a-real-token';
    let fixtureSessions=Array.from({length:scenario==='account-device-types'?5:scenario==='account-sessions-many'?23:scenario==='account-sessions-single'?1:3},(_,index)=>({
      id:index===0?fixtureSession:`40000000-0000-4000-8000-${String(index+1).padStart(12,'0')}`,current:index===0,
      createdAt:new Date(Date.now()-(index+1)*86400000).toISOString(),refreshedAt:index?new Date(Date.now()-index*3600000).toISOString():null,
      userAgent:scenario==='account-device-types'?['Mozilla/5.0 (Windows NT 10.0) Chrome/140.0','Mozilla/5.0 (MacBook Pro) Safari/605.1','Mozilla/5.0 (iPad) Safari/605.1','Health365 Wear OS/5.0 Android','Mozilla/5.0 (iPhone) Safari/605.1'][index]:index%2?'Mozilla/5.0 (Linux; Android 14) Chrome/140.0 Mobile Safari/537.36':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0 Safari/537.36',deviceKind:null
    }));
    // Cenário isolado para avaliar a nova página sem sessões fictícias anteriores.
    if (scenario === 'sleep-fresh') localStorage.removeItem(`health365:sleep:${user.id}`);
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
    const watchFixtures=scenario?.startsWith('watch-')?Array.from({length:3},(_,i)=>{
        const id=`30000000-0000-4000-8000-00000000000${i}`,channel='20000000-0000-4000-8000-000000000002';
        return{id,dispositivo_id:channel,user_id:user.id,data:today(),estado:['simulation','credited','review'][i],criado_em:new Date(Date.now()-i*600000).toISOString(),payload:{version:1,sessionId:id,channel,owner:user.id,type:i?'corrida':'caminhada',startedAt:Date.now()-(i+2)*3600000,endedAt:Date.now()-(i+1)*3600000,activeSeconds:1800,distanceMeters:3000,steps:4000,energyKcal:i?160:null,energyKind:i?'total':null,heartRate:i?{min:80,max:140,mean:110,count:20}:null,simulated:i===0,interrupted:false}};
    }):[];
    if(scenario?.startsWith('watch-'))window.Health365Preferences?.set({theme:scenario.includes('dark')?'dark':'light',textScale:scenario.includes('large')?2:1,reduceMotion:true});
    const activityKey = `health365:fixture:activities:${scenario || 'default'}`;
    let activityState;
    try { activityState = JSON.parse(sessionStorage.getItem(activityKey) || '{"sessions":[],"points":[]}'); }
    catch { activityState = {sessions:[],points:[]}; }
    const activities = activityState.sessions, activityPoints = activityState.points;
    const persistActivities = () => sessionStorage.setItem(activityKey, JSON.stringify(activityState));
    let activityPointAttempts = 0, activityFinishAttempts = 0;
    function simulatedGPS() {
        const watches = new Map(); let watch = 0;
        return {
            async checkPermissions() { return {location:scenario === 'activity-denied' ? 'denied' : 'granted'}; },
            async requestPermissions() { return {location:'denied',coarseLocation:'granted'}; },
            async watchPosition(_, callback) {
                let step = 0; const id = String(++watch);
                const send = () => { callback({timestamp:Date.now(),coords:{latitude:0,longitude:step++ * .00004,accuracy:4,altitude:null,speed:null}}); };
                watches.set(id,setInterval(send,1000));setTimeout(send,100);return id;
            },
            async clearWatch({id}) { clearInterval(watches.get(id));watches.delete(id); }
        };
    }
    const rows = scenario === 'empty' ? [] : Array.from({ length: 7 }, (_, i) => {
        const date = new Date(); date.setDate(date.getDate() - i);
        return { user_id: user.id, data: `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`,
            horas_sono: i ? 7.5 : 0, qualidade_sono: i ? 4 : 0, refeicoes_saudaveis: i ? 3 : 0, refeicoes_total: i ? 4 : 0,
            atividade_fisica_minutos: i ? 30 : 0, agua_ml: i ? 2200 : 0 };
    });
    for(const item of activities.filter(row=>row.status==='concluida')) {
        let row=rows.find(r=>r.data===item.credito_data);
        if(!row){row={user_id:user.id,data:item.credito_data,atividade_fisica_minutos:0};rows.push(row);}
        row.atividade_fisica_minutos=(row.atividade_fisica_minutos||0)+item.credito_minutos;
    }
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
    const favoriteRows=[],feedbackRows=[],deletionRows=[];
    let fixtureAal=scenario==='account-challenge'?'aal1':'aal2';
    const fixtureFactors=['account-challenge','account-pending'].includes(scenario)?[{id:'10000000-0000-4000-8000-000000000001',factor_type:'totp',friendly_name:'Autenticador de teste',status:scenario==='account-pending'?'unverified':'verified'}]:[];
    const mealTotals=()=>{
        const byDate=new Map();meals.filter(r=>!r.removida).forEach(row=>{
            const summary=byDate.get(row.data)||{user_id:user.id,data:row.data,calorias:0,refeicoes_confirmadas:0};summary.calorias+=Math.round(Number(row.calorias)*10);summary.refeicoes_confirmadas++;byDate.set(row.data,summary);
        });return [...byDate.values()].map(row=>({...row,calorias:row.calorias/10}));
    };
    const streakDays = /^streak-\d+$/.test(scenario || '')||scenario?.startsWith('community') ? Array.from({length:7},(_,i)=>{
        const date=new Date(); date.setDate(date.getDate()-(6-i));
        const key=`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
        const success=scenario.startsWith('community')||Number(scenario.slice(7))>6-i;
        return {user_id:user.id,data:key,goals_met:success?2:0,success};
    }) : [];
    // Somente teste isolado: CAPTCHA e envio de contato nunca acessam serviços reais.
    window.turnstile={render(_container,options){queueMicrotask(()=>options.callback('fixture-token-not-valid-on-server'));return 1;},reset(){},remove(){}};
    window.fetch=async(url)=>{
        if(String(url).endsWith('/assets/release.json'))return Response.json({version:'1.11',build:'abcdef123456'});
        if(String(url).endsWith('/functions/v1/prisma-test/status'))return Response.json({ready:true,accountControlsVersion:scenario==='account-old-backend'?0:1});
        if(String(url).endsWith('/functions/v1/submit-contact')) return new Response(JSON.stringify(scenario==='form-failure'?{error:'fixture_failure'}:{success:true}),{status:scenario==='form-failure'?503:201});
        throw Error('Rede desativada no teste isolado.');
    };
    const api = {
        auth: {
            admin:{signOut:async(token,scope)=>{
                if(token!==fixtureAccessToken||scope!=='others')throw new Error('Logout fictício fora do contrato.');
                if(scenario==='account-sessions-failure')return {error:new Error('Resposta indisponível fictícia')};
                fixtureSessions=fixtureSessions.filter(row=>row.current);return {error:null};
            }},
            mfa:{
                getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:fixtureAal,nextLevel:fixtureFactors.some(f=>f.status==='verified')?'aal2':fixtureAal},error:null}),
                listFactors:async()=>({data:{all:fixtureFactors,totp:fixtureFactors.filter(f=>f.status==='verified')},error:null}),
                enroll:async()=>{const id=crypto.randomUUID();fixtureFactors.push({id,factor_type:'totp',friendly_name:'Health365 teste',status:'unverified'});return {data:{id,totp:{secret:'FIXTURE-NOT-A-REAL-SECRET',qr_code:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><rect width="240" height="240" fill="white"/><text x="25" y="110">QR FICTÍCIO</text></svg>')}},error:null};},
                challenge:async()=>({data:{id:'fixture-challenge'},error:null}),
                verify:async({factorId,code})=>{if(code!=='123456')return {error:{code:'mfa_verification_failed'}};const factor=fixtureFactors.find(f=>f.id===factorId);if(factor)factor.status='verified';fixtureAal='aal2';return {data:{},error:null};},
                unenroll:async({factorId})=>{const index=fixtureFactors.findIndex(f=>f.id===factorId);if(index>=0)fixtureFactors.splice(index,1);return {data:{},error:null};}
            },
            getUser: async () => {
                if (scenario?.startsWith('session-') && location.pathname.endsWith('/landing.html')) {
                    if (scenario.includes('stalled')) await new Promise(() => {});
                    else await new Promise(resolve => setTimeout(resolve, 8000));
                }
                return { data: { user: scenario === 'guest' || location.pathname.endsWith('/entrar.html') ? null : user }, error: scenario === 'offline' ? new Error('Falha de rede simulada') : null };
            },
            getSession: async () => ({ data: { session: scenario === 'guest' || location.pathname.endsWith('/entrar.html') ? null : { user, access_token:scenario?.startsWith('account')?fixtureAccessToken:'fixture-not-a-real-token' } }, error: null }),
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
                    if(scenario==='watch-failure'&&table==='relogios_sessoes')return Promise.resolve({data:null,error:{code:'42P01'}}).then(resolve);
                    let data = table==='refeicoes_favoritas'?favoriteRows:table==='feedback_app'?feedbackRows:table==='solicitacoes_exclusao'?deletionRows:table === 'profiles' ? [profile] : table === 'metricas_diarias' ? rows : table === 'treinos_semanais' ? workouts : table === 'refeicoes_calorias' ? meals : table === 'calorias_diarias' ? mealTotals() : table === 'atividades' ? activities : table === 'atividade_pontos' ? activityPoints : table==='relogios_sessoes'?watchFixtures:table==='streak_days'?streakDays:[];
                    if (payload && table === 'profiles') Object.assign(profile, payload);
                    data = data.filter(row => filters.every(filter => filter(row)));
                    if (payload && table === 'atividades' && operation === 'insert') {
                        const row={...payload,id:crypto.randomUUID(),status:'em_andamento',duracao_segundos:0,distancia_metros:0,ritmo_medio_seg_km:null};
                        activities.push(row);data=[row];persistActivities();
                        if(scenario==='activity-start-lost') return Promise.resolve({data:null,error:new Error('Resposta de início perdida após gravar')}).then(resolve);
                    }
                    if (payload && table === 'atividade_pontos') {
                        if(scenario==='activity-points-failure' && ++activityPointAttempts===1)return Promise.resolve({data:null,error:new Error('Falha de lote simulada')}).then(resolve);
                        for(const point of payload)if(!activityPoints.some(p=>p.atividade_id===point.atividade_id&&p.registrado_em===point.registrado_em))activityPoints.push({...point});
                        data=[];persistActivities();
                    }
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
                        if (scenario === 'sleep-failure' && Object.hasOwn(payload, 'horas_sono')) return Promise.resolve({data:null,error:new Error('Falha de sono simulada')}).then(resolve);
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
                    // Como o PostgREST: o mesmo instante pode voltar com offset, não com "Z".
                    if (table === 'atividades') data=data.map(row=>({...row,inicio:new Date(row.inicio).toISOString().replace('Z','+00:00')}));
                    return Promise.resolve({ data: single ? data[0] || null : data, error: null }).then(resolve);
                }
            };
            return query;
        },
        rpc: (name, payload) => {
            const result = async () => {
                // Dublês de resultado de Amigos. Não são o servidor de segurança.
                if(name==='community_friends'){
                  if(!scenario?.startsWith('community-friends')||scenario==='community-friends-disabled')return {data:{version:1,enabled:false},error:null};
                  if(scenario==='community-friends-offline')return {data:null,error:{code:'FIXTURE_OFFLINE'}};
                  const action=payload.p_action,d=payload.p_data,base={version:1,enabled:true,alias:friendAlias,inviteExpiresAt:friendExpires,inviteVersion:friendVersion};
                  if(action==='capabilities')return {data:base,error:null};
                  if(action==='list'||action==='blocked'){const rows=action==='blocked'?friendBlocks:friendRows;return {data:{...base,rows:rows.slice(d.offset,d.offset+20).map(r=>({...r})),offset:d.offset,hasMore:rows.length>d.offset+20},error:null};}
                  if(friendReceipts.has(d.id))return {data:{...friendReceipts.get(d.id)},error:null};
                  let receipt={version:1,id:d.id,confirmed:true};
                  if(action==='profile')friendAlias=d.alias;
                  if(action==='invite'){friendExpires=new Date(Date.now()+86400000).toISOString();friendVersion=d.id;receipt.expiresAt=friendExpires;}
                  if(action==='revoke_invite')friendExpires=friendVersion=null;
                  if(action==='request'){
                    if(d.code!=='00112233445566778899aabbccddeeff')receipt={version:1,id:d.id,unavailable:true};
                    else{let row=friendRows.find(r=>r.alias==='Brisa');if(!row){row={id:'60000000-0000-4000-8000-000000000004',alias:'Brisa',state:'outgoing'};friendRows.push(row);}receipt.relationship=row.id;}
                  }
                  const row=friendRows.find(r=>r.id===d.relationship);
                  if(action==='respond'){if(d.accept&&row)row.state='accepted';else friendRows=friendRows.filter(r=>r.id!==d.relationship);}
                  if(['cancel','remove','block'].includes(action)){if(action==='block'&&row)friendBlocks.push({...row,state:'blocked'});friendRows=friendRows.filter(r=>r.id!==d.relationship);}
                  if(action==='unblock')friendBlocks=friendBlocks.filter(r=>r.id!==d.block);
                  friendReceipts.set(d.id,receipt);
                  if(scenario==='community-friends-lost'&&!friendLost){friendLost=true;return {data:null,error:{code:'FIXTURE_RESPONSE_LOST'}};}
                  return {data:receipt,error:null};
                }
                if(name==='community'){
                  if(scenario==='community-offline')return {data:null,error:{message:'Falha de rede fictícia. Tente atualizar.'}};
                  if(payload.p_action==='achievement')return {data:{kind:'streak',days:7,ruleVersion:2},error:null};
                  if(!scenario?.startsWith('community')||scenario==='community-disabled')return {data:{enabled:false,posts:[]},error:null};
                  const d=payload.p_data,action=payload.p_action,moderator=['community-moderator','community-moderation-moderator'].includes(scenario),automatic=scenario.startsWith('community-moderation-');
                  // Cada resposta HTTP real tem objetos independentes do estado do servidor.
                  if(['feed','mine','queue','replies'].includes(action))return {data:{enabled:true,moderator,...(automatic?{moderationVersion:1,automaticPublishing:true}:{}),posts:communityRows.filter(p=>action==='mine'?p.own:action==='queue'?p.state==='pending':action==='replies'?p.parent===d.post&&p.state==='published':!p.parent&&p.state==='published').map(p=>({...p,...(p.achievement?{achievement:{...p.achievement}}:{})}))},error:null};
                  // Cenários de resultado do servidor, não um segundo classificador de palavras.
                  if(action==='publish'){
                    if(scenario==='community-moderation-blocked')return {data:{blocked:true,field:'body'},error:null};
                    const state=automatic&&d.moderationVersion===1&&scenario!=='community-moderation-review'?'published':'pending';
                    if(!communityRows.some(p=>p.id===d.id))communityRows.unshift({id:d.id,parent:d.parent||null,alias:d.alias,body:d.body,achievement:d.streak?{kind:'streak',days:7}:null,state,createdAt:new Date().toISOString(),supports:0,supported:false,own:true});
                    return {data:{id:d.id,state},error:null};
                  }
                  const row=communityRows.find(p=>p.id===d.post);if(!row)return {data:null,error:{message:'Publicação fictícia indisponível'}};
                  if(action==='support'){row.supports+=d.active?1:-1;row.supported=d.active;}if(action==='remove')row.state='hidden';if(action==='moderate')row.state=d.state;
                  return {data:{confirmed:true},error:null};
                }
                if(name==='account_capabilities')return scenario==='account-unavailable'?{data:null,error:{code:'PGRST202'}}:{data:{version:1,mfaAllowed:fixtureAal==='aal2'||!fixtureFactors.some(f=>f.status==='verified'),avatarsPrivate:false,sessionsVersion:1,sessionActive:true},error:null};
                if(name==='list_my_sessions')return scenario==='account-sessions-unavailable'?{data:null,error:{code:'PGRST202'}}:{data:{version:1,owner:user.id,currentSession:fixtureSession,offset:payload.p_offset,total:fixtureSessions.length,sessions:fixtureSessions.slice(payload.p_offset,payload.p_offset+10)},error:null};
                if(name==='revoke_my_session'){
                    if(payload.p_session===fixtureSession)return {data:null,error:{code:'23514'}};
                    fixtureSessions=fixtureSessions.filter(row=>row.id!==payload.p_session);return {data:{session:payload.p_session,revoked:true},error:null};
                }
                if(name==='set_my_session_kind'){
                    if(scenario==='account-kind-failure')return {data:null,error:{code:'PGRST202'}};
                    const row=fixtureSessions.find(item=>item.id===payload.p_session);if(!row)return {data:null,error:{code:'42501'}};
                    row.deviceKind=payload.p_kind;return {data:{session:row.id,deviceKind:row.deviceKind},error:null};
                }
                if(name==='save_meal_favorite'){
                    if(payload.p_remove){const index=favoriteRows.findIndex(r=>r.id===payload.p_id);if(index>=0)favoriteRows.splice(index,1);return {data:{id:payload.p_id,removed:true},error:null};}
                    let row=favoriteRows.find(r=>r.id===payload.p_id);if(!row){row={id:payload.p_id,user_id:user.id,nome:payload.p_nome,porcao:payload.p_porcao,calorias:payload.p_calorias};favoriteRows.push(row);}return {data:row,error:null};
                }
                if(name==='send_app_feedback'){if(scenario==='account-feedback-failure')return {data:null,error:new Error('Resposta perdida fictícia')};if(!feedbackRows.some(r=>r.id===payload.p_id))feedbackRows.push({id:payload.p_id,user_id:user.id,mensagem:payload.p_mensagem});return {data:{id:payload.p_id,received:true},error:null};}
                if(name==='request_account_deletion'){const row={id:payload.p_id,user_id:user.id,estado:payload.p_cancel?'cancelada':'solicitada'};deletionRows.splice(0,deletionRows.length,row);return {data:row,error:null};}
                if(name==='export_my_data')return {data:{format:'health365-personal-data-v1',owner:user.id,data:{profiles:[profile]}},error:null};
                if (name === 'finish_activity_active' || name === 'finish_activity') {
                    const item=activities.find(row=>row.id===payload.p_atividade_id&&row.user_id===user.id);
                    if(!item)return {data:null,error:new Error('Atividade fictícia não encontrada')};
                    const completed=item.status==='concluida';
                    if(!completed) {
                        const elapsed=Math.floor((Date.parse(payload.p_fim)-Date.parse(item.inicio))/1000),seconds=name==='finish_activity_active'?payload.p_duracao_ativa_segundos:elapsed,distance=payload.p_distancia_metros;
                        const parts=new Intl.DateTimeFormat('en-CA',{timeZone:profile.timezone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(item.inicio));
                        const part=type=>parts.find(p=>p.type===type).value,date=`${part('year')}-${part('month')}-${part('day')}`;
                        if(seconds<0||seconds>elapsed||elapsed>86400||payload.p_data!==date)return {data:null,error:new Error('Duração ou data inválida')};
                        Object.assign(item,{status:'concluida',fim:payload.p_fim,duracao_segundos:seconds,distancia_metros:distance,ritmo_medio_seg_km:distance>0?seconds*1000/distance:null,credito_data:date,credito_minutos:Math.floor(seconds/60)});
                        let row=rows.find(r=>r.data===date);if(!row){row={user_id:user.id,data:date,atividade_fisica_minutos:0};rows.push(row);}
                        row.atividade_fisica_minutos=(row.atividade_fisica_minutos||0)+item.credito_minutos;persistActivities();
                    }
                    if(scenario==='activity-finish-lost' && ++activityFinishAttempts===1)return {data:null,error:new Error('Resposta perdida depois de concluir')};
                    return {data:{activityId:item.id,alreadyCompleted:completed,exerciseMinutesAdded:item.credito_minutos,creditedDate:item.credito_data},error:null};
                }
                if(name==='cancel_activity'){
                    const item=activities.find(row=>row.id===payload.p_atividade_id&&row.user_id===user.id);if(!item)return {data:null,error:new Error('Atividade não encontrada')};
                    item.status='cancelada';persistActivities();return {data:{activityId:item.id,cancelled:true,alreadyCancelled:false},error:null};
                }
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
                if(name==='sync_my_streak'&&scenario?.startsWith('community'))return {data:{ruleVersion:2,currentStreak:7,success:true},error:null};
                if(name==='sync_my_streak'&&scenario?.startsWith('streak-recovery-'))return {data:scenario==='streak-recovery-old-server'?{ruleVersion:2,currentStreak:0,longestStreak:7,success:false,progress:{}}:recoveryFixture(),error:null};
                if(name==='restore_my_streak'&&scenario?.startsWith('streak-recovery-')){
                    if(scenario==='streak-recovery-failure')return {data:null,error:{code:'test',message:'Falha simulada'}};
                    recoveryRestored=true;return {data:{...recoveryFixture(),confirmed:true},error:null};
                }
                if (name === 'sync_my_streak' && scenario?.startsWith('streak-') && /^streak-\d+$/.test(scenario)) {
                    const count = Number(scenario.slice(7));
                    return {data:{success:count > 0,goalsMet:count > 0 ? 2 : 0,currentStreak:count,longestStreak:count,progress:{sono:.8,exercicio:.75,agua:.4},ruleVersion:2,goalCount:3},error:null};
                }
                if (name === 'sync_my_streak' && scenario === 'streak-old-server') return {data:{success:true,currentStreak:10,goalsMet:2,progress:{alimentacao:1}},error:null};
                return scenario === 'streak-failure' ? { data: null, error: new Error('RPC simulada indisponível') } : { data: { success: false, goalsMet: 0, currentStreak: 0, longestStreak: 0, progress: {},ruleVersion:2,goalCount:3 }, error: null };
            };
            const promise=result(); promise.abortSignal=()=>promise; promise.setHeader=()=>promise; return promise;
        },
        storage: { from: () => ({ upload: async () => ({ error: new Error('Upload real não permitido neste teste local') }), getPublicUrl: () => ({ data: { publicUrl: '' } }) }) }
    };
    window.supabase = { createClient: () => api };
    window.addEventListener('DOMContentLoaded', () => {
        if (scenario?.startsWith('activity-')) {
            // Nunca pede GPS real: este cenário fica fora do pacote e sem rede no servidor de UI.
            window.Capacitor = {isNativePlatform:()=>true};
            window.Health365NativeGPS = simulatedGPS();
            if (scenario === 'activity-expired') {
                const clock = document.createElement('button');
                clock.type = 'button'; clock.textContent = 'TESTE: avançar relógio fictício 25 horas';
                clock.addEventListener('click', () => { activityClockOffset += 25 * 3600000; clock.disabled = true; });
                document.querySelector('.activity-controls')?.append(clock);
            }
        }
        if (window.Health365Prisma && !document.getElementById('prisma-form')) window.Health365Prisma.request = async (action, payload = {}, signal) => {
            if (scenario === 'offline') throw new Error('Falha de rede simulada');
            if (action === 'status') return { ready: true,accountControlsVersion:scenario==='account-old-backend'?0:1 };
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
