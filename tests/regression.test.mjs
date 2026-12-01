import test from 'node:test';
import assert from 'node:assert/strict';
import { harness } from './harness.mjs';
import { isAuthorized, isDue, localParts, validEndpoint } from '../supabase/functions/send-streak-reminders/reminder-utils.ts';

const json = value => JSON.parse(JSON.stringify(value));
const profile = { nome: 'Pessoa Teste', data_nascimento: '2000-03-15', genero: 'prefiro_nao_dizer', altura: '175', peso: '70.5',
    meta_sono: '8.5', meta_alimentacao: '90', meta_exercicio_minutos: '30', meta_agua_ml: '2468', tipo_sanguineo: '', cidade: '', bio: '' };

test('config usa publishable key e mantém persistência/refresh habilitados', () => {
    const h = harness();
    const [url, key, options] = h.calls[0].createClient;
    assert.equal(url, 'https://qvlrehdgsdlpgjyhllbc.supabase.co');
    assert.match(key, /^sb_publishable_/);
    assert.equal(options.auth.persistSession, true);
    assert.equal(options.auth.autoRefreshToken, true);
});
test('sessão ausente não é falha de conexão', async () => {
    const h = harness();
    h.client.auth.getUser = async () => ({ data: {}, error: { name: 'AuthSessionMissingError' } });
    assert.equal(await h.context.Health365Auth.currentUser(), null);
    await h.context.Health365Auth.requireUser();
    assert.deepEqual(h.redirects, ['landing.html']);
});
test('landing mantém visitante deslogado e restaura sessão válida', async () => {
    const visitor = harness('landing');
    visitor.client.auth.getUser = async () => ({ data: { user: null }, error: null });
    visitor.load('assets/js/auth/landing.js');
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(visitor.redirects, []);

    const authenticated = harness('landing', query => query.table === 'profiles'
        ? { data: { perfil_completo: true }, error: null }
        : { data: null, error: null });
    authenticated.load('assets/js/auth/landing.js');
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(authenticated.redirects, ['dashboard.html']);
});
test('falha de rede não redireciona ou mascara erro como onboarding', async () => {
    const h = harness();
    h.client.auth.getUser = async () => ({ error: new Error('offline') });
    await assert.rejects(h.context.Health365Auth.requireUser(), /offline/);
    assert.deepEqual(h.redirects, []);
});
test('perfil incompleto vai para onboarding', async () => {
    const h = harness('dashboard', () => ({ data: { perfil_completo: false }, error: null }));
    assert.equal(await h.context.Health365Auth.requireProfile(), null);
    assert.deepEqual(h.redirects, ['onboarding.html']);
});
test('erro na tabela profiles não é interpretado como perfil ausente', async () => {
    const h = harness('dashboard', () => ({ data: null, error: new Error('permission denied') }));
    await assert.rejects(h.context.Health365Auth.requireProfile(), /permission denied/);
    assert.deepEqual(h.redirects, []);
});
test('data civil e idade preservam dia e aniversário', () => {
    const dates = harness().context.Health365Date;
    assert.equal(dates.parse('2026-01-01').getDate(), 1);
    assert.equal(dates.localDate('2026-01-01'), '2026-01-01');
    assert.equal(dates.age('2000-03-15', new Date(2026, 2, 14)), 25);
    assert.equal(dates.age('2000-03-15', new Date(2026, 2, 15)), 26);
    assert.throws(() => dates.parse('2025-02-29'), /inválida/);
    assert.equal(dates.parse('2024-02-29').getDate(), 29);
    assert.deepEqual(json(dates.range(7, '2026-01-03')), { from: '2025-12-28', to: '2026-01-03' });
});
test('médias numéricas não concatenam strings e preservam zero', () => {
    const d = harness().context.Health365Data;
    assert.equal(d.summary([{ horas_sono: '8' }, { horas_sono: '0' }]).sleep, 4);
    assert.equal(d.metrics({ qualidade_sono: 900 }).qualidade_sono, 5);
    assert.equal(d.metrics({ horas_sono: '<img>' }).horas_sono, 0);
    assert.equal(d.foodPercent({ refeicoes_saudaveis: 2, refeicoes_total: 0 }), 0);
    assert.equal(d.summary([]).sleep, 0);
    assert.equal(d.dayScore({horas_sono:8,refeicoes_saudaveis:4,refeicoes_total:4,atividade_fisica_minutos:30,agua_ml:2450}, {}), 100);
    assert.equal(d.dayScore({}, {}), 0);
});
for (const [type, value, quality, total] of [['sono', 0, 0, 0], ['sono', 7.5, 5, 0], ['exercicio', 0, 0, 0], ['agua', 0, 0, 0]]) {
    test(`métrica válida ${type}=${value}`, () => assert.doesNotThrow(() => harness().context.Health365Data.metricPayload(type, value, quality, total)));
}
for (const args of [['sono', 25, 3, 0], ['sono', 8, 6, 0], ['sono', 7.55, 3, 0], ['alimentacao', 5, 0, 4], ['alimentacao', 1.5, 0, 4], ['exercicio', -1], ['agua', 15001], ['outra', 5], ['exercicio', '']]) {
    test(`métrica inválida ${args.join('/')}`, () => assert.throws(() => harness().context.Health365Data.metricPayload(...args)));
}
test('perfil mantém decimais, meta de água e opcionais vazios viram null', () => {
    const result = harness().context.Health365Data.profilePayload(profile);
    assert.equal(result.meta_agua_ml, 2468); assert.equal(result.meta_sono, 8.5);
    assert.equal(result.tipo_sanguineo, null); assert.equal(result.cidade, null);
});
test('perfil pode ser concluído sem medidas corporais e metas vazias recebem pontos de partida', () => {
    const result = harness().context.Health365Data.profilePayload({
        ...profile, altura: '', peso: '', meta_sono: '', meta_exercicio_minutos: '', meta_agua_ml: ''
    });
    assert.equal(result.altura, null);
    assert.equal(result.peso, null);
    assert.equal(result.meta_sono, 8);
    assert.equal(result.meta_exercicio_minutos, 30);
    assert.equal(result.meta_agua_ml, 2450);
    assert.equal(result.perfil_completo, true);
});
test('perfil rejeita limites, datas futuras e enum inválido', () => {
    const d = harness().context.Health365Data;
    for (const field of [{ altura: '99' }, { peso: 'NaN' }, { data_nascimento: '2999-01-01' }, { tipo_sanguineo: 'X' }, { bio: 'a'.repeat(1001) }]) {
        assert.throws(() => d.profilePayload({ ...profile, ...field }));
    }
});
test('editor do perfil atualiza informações e metas somente do usuário autenticado', async () => {
    const h = harness('perfil', query => {
        if (query.table === 'profiles') return { data: { id: 'user-a', ...profile, perfil_completo: true }, error: null };
        if (query.table === 'metricas_diarias') return { data: {}, error: null };
        return { data: null, error: null };
    });
    h.load('assets/js/pages/perfil.js');
    // Este dublê verifica a consulta; o dialog real/foco/validação são cobertos em form-ux.test.mjs.
    h.context.document.querySelector = () => ({ disabled: false, focus() {} });
    h.elements.get('profileEditForm').hasAttribute = () => false;
    h.elements.get('profileEditModal').close = () => { h.elements.get('profileEditModal').hidden = true; };
    h.run('profileGuard = { clean() {} };');
    h.run(`profileAtual = { id: 'user-a', ...${JSON.stringify(profile)}, perfil_completo: true }; profileEmail = 'fixture@example.invalid'; preencherEditorPerfil();`);
    h.elements.get('editNome').value = 'Pessoa Atualizada';
    await h.context.salvarEdicaoPerfil({ preventDefault() {}, currentTarget: h.elements.get('profileEditForm') });
    const update = h.calls.find(query => query.table === 'profiles' && query.steps.some(step => step[0] === 'update'));
    assert.ok(update);
    assert.equal(update.steps.find(step => step[0] === 'update')[1].nome, 'Pessoa Atualizada');
    assert.deepEqual(update.steps.find(step => step[0] === 'eq').slice(1), ['id', 'user-a']);
    assert.equal(h.elements.get('profileSaveStatus').textContent, 'Perfil e metas atualizados.');
    assert.equal(h.elements.get('profileEditModal').hidden, true);
});
test('avatar rejeita SVG/tamanho inválido e usa caminho do dono com URL única', async () => {
    const h = harness(), d = h.context.Health365Data;
    assert.throws(() => d.validateAvatar({ type: 'image/svg+xml', size: 10 }));
    assert.throws(() => d.validateAvatar({ type: 'image/png', size: 5242881 }));
    const a = await d.uploadAvatar('user-a', { type: 'image/png', size: 10 });
    const b = await d.uploadAvatar('user-a', { type: 'image/png', size: 10 });
    assert.match(a.path, /^user-a\/[\da-f-]+\.png$/); assert.notEqual(a.url, b.url);
});
test('onboarding não deriva a meta de água do peso e não cria métricas fictícias', async () => {
    const h = harness('onboarding', () => ({ data: { nome: 'Teste', perfil_completo: false, peso: 70, meta_agua_ml: 2450 }, error: null }));
    h.load('assets/js/pages/onboarding.js'); await h.ready();
    assert.equal(h.run('isEditing'), false); assert.equal(Number(h.elements.get('metaAgua').value), 2450);
    h.elements.get('peso').value = 80;
    assert.equal(h.elements.get('peso').events.get('input'), undefined);
    assert.equal(Number(h.elements.get('metaAgua').value), 2450);
    assert.equal(h.calls.filter(c => c.table === 'metricas_diarias').length, 0);
});
test('relatórios criam os seis gráficos e filtro de água realmente muda visibilidade', () => {
    const h = harness('relatorios'); h.load('assets/js/pages/relatorios.js');
    h.run("userProfile = {meta_sono:8}; historicoData = [Health365Data.metrics({data:'2026-01-01', horas_sono:8})]; criarGraficos();");
    assert.equal(h.run('Object.keys(charts).length'), 6);
    assert.equal(h.notices.length, 0);
    h.elements.get('filtroMetrica').value = 'agua'; h.run('atualizarGraficos()');
    assert.equal(h.elements.get('graficoSono').parentElement.hidden, true);
    assert.equal(h.elements.get('graficoAgua').parentElement.hidden, false);
    assert.equal(h.run('charts.completo.data.datasets[3].hidden'), false);
    h.run('historicoData = []; criarGraficos();');
    assert.equal(h.elements.get('mediaSono').textContent, '--');
    assert.equal(h.run('Object.keys(charts).length'), 6);
});
test('relatório com base zero não mostra Infinity/NaN', () => {
    const h = harness('relatorios'); h.load('assets/js/pages/relatorios.js');
    h.run("historicoData = [{horas_sono:0}, {horas_sono:8}]; atualizarProgressoTempo();");
    assert.match(h.elements.get('progressoTempo').textContent, /base inicial zero/);
});
test('histórico renderiza números normalizados e estrelas limitadas', () => {
    const h = harness('historico'); h.load('assets/js/pages/historico.js');
    h.run("userProfile={}; historicoData=[Health365Data.metrics({data:'2026-01-01',horas_sono:'<script>',qualidade_sono:999})]; atualizarTabela();");
    const html = h.elements.get('tabelaCorpo').innerHTML;
    assert.match(html, /01\/01\/2026/); assert.equal(html.includes('<script>'), false);
    assert.equal((html.match(/quality-star--/g) || []).length, 5);
});
test('dashboard salva zero e separa falha no streak de falha na métrica', async () => {
    const h = harness('dashboard', q => ({ data: q.table === 'metricas_diarias' && q.steps.some(s => s[0] === 'upsert') ? { horas_sono: 0, qualidade_sono: 0 } : [], error: null }));
    h.load('assets/js/pages/dashboard.js');
    h.run("userProfile={id:'user-a'}; metricasHoje=Health365Data.metrics({}); currentMetric='sono'; window.streakSync=async()=>{throw new Error('RPC ausente')};");
    h.elements.get('metricValue').value = '0'; h.elements.get('metricQuality').value = '0';
    const form = h.elements.get('metricForm');
    await form.events.get('submit')({ preventDefault() {}, currentTarget: form });
    assert.equal(h.notices.filter(n => n[0] === 'error').length, 0);
    assert.equal(h.notices.some(n => n[0] === 'success'), true);
    assert.equal(h.notices.some(n => n[0] === 'warning' && /sequência/.test(n[1])), true);
    const write = h.calls.find(q => q.steps?.some(s => s[0] === 'upsert'));
    assert.equal(write.steps.find(s => s[0] === 'upsert')[1].horas_sono, 0);
});
test('gravação falha mantém modal e libera botão para nova tentativa', async () => {
    const h = harness('dashboard', () => ({ data: null, error: new Error('offline') }));
    h.load('assets/js/pages/dashboard.js');
    h.run("userProfile={id:'user-a'}; metricasHoje=Health365Data.metrics({}); loadingData=false; openMetricModal('sono');");
    const form = h.elements.get('metricForm');
    await form.events.get('submit')({ preventDefault() {}, currentTarget: form });
    assert.equal(h.elements.get('metricModal').style.display, 'block');
    assert.equal(form.button.disabled, false); assert.equal(h.notices.some(n => n[0] === 'success'), false);
});
test('lembrete Android agenda diariamente no horário local, pede permissão por ação e pode ser removido', async () => {
    const h = harness();
    const scheduled = [], cancelled = [];
    let permissionRequests = 0;
    let permissionState = 'prompt';
    const pending = [];
    h.context.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android' };
    h.context.Health365LocalNotifications = {
        checkPermissions: async () => ({ display: permissionState }),
        requestPermissions: async () => { permissionRequests += 1; permissionState = 'granted'; return { display: permissionState }; },
        createChannel: async options => scheduled.push(['channel', options]),
        cancel: async options => { cancelled.push(options); pending.length = 0; },
        schedule: async options => { scheduled.push(['schedule', options]); pending.push(...options.notifications); },
        getPending: async () => ({ notifications: pending }),
        areEnabled: async () => ({ value: true })
    };
    h.load('assets/js/features/push-notifications.js');
    assert.equal((await h.context.Health365Push.status()).enabled, false);
    assert.equal(permissionRequests, 0);
    await h.context.Health365Push.enable('20:30');
    assert.equal(permissionRequests, 1);
    const scheduledReminder = scheduled.find(entry => entry[0] === 'schedule')[1].notifications[0];
    assert.equal(scheduledReminder.id, 36501);
    assert.match(scheduledReminder.body, /metas de hoje.*treino planejado/);
    assert.match(scheduledReminder.body, /dia de descanso/);
    assert.deepEqual(JSON.parse(JSON.stringify(scheduledReminder.schedule)), { on: { hour: 20, minute: 30, second: 0 } });
    assert.equal(scheduledReminder.isExactNotification, false);
    assert.equal((await h.context.Health365Push.status()).enabled, true);
    assert.equal((await h.context.Health365Push.status()).reminderTime, '20:30');
    assert.equal(scheduled.filter(entry => entry[0] === 'schedule').length, 1);
    assert.equal(pending.length, 1);
    await h.context.Health365Push.disable();
    assert.equal(cancelled.at(-1).notifications[0].id, 36501);
    assert.equal((await h.context.Health365Push.status()).enabled, false);
});
test('status migra lembrete legado que repetia pelo intervalo até o primeiro disparo', async () => {
    const h = harness();
    const scheduled = [], cancelled = [];
    const pending = [{ id: 36501, schedule: { at: new Date(Date.now() + 120_000), repeats: true } }];
    h.context.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android' };
    h.context.localStorage.setItem('health365:daily-reminder:user-a', JSON.stringify({ time: '17:45' }));
    h.context.Health365LocalNotifications = {
        checkPermissions: async () => ({ display: 'granted' }), requestPermissions: async () => ({ display: 'granted' }),
        createChannel: async options => scheduled.push(['channel', options]),
        cancel: async options => { cancelled.push(options); pending.length = 0; },
        schedule: async options => { scheduled.push(['schedule', options]); pending.push(...options.notifications); },
        getPending: async () => ({ notifications: pending }), areEnabled: async () => ({ value: true })
    };
    h.load('assets/js/features/push-notifications.js');

    const status = await h.context.Health365Push.status();
    const replacement = scheduled.find(entry => entry[0] === 'schedule')[1].notifications[0];
    assert.equal(cancelled.length, 1);
    assert.deepEqual(JSON.parse(JSON.stringify(replacement.schedule)), { on: { hour: 17, minute: 45, second: 0 } });
    assert.equal(status.enabled, true);
    assert.equal(status.reminderTime, '17:45');
    assert.equal(JSON.parse(h.context.localStorage.getItem('health365:daily-reminder:user-a')).scheduleVersion, 3);
});
test('teste nativo agenda uma notificação única para alguns segundos depois', async () => {
    const h = harness(); let requestCount = 0; let notification;
    h.context.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android' };
    h.context.Health365LocalNotifications = {
        checkPermissions: async () => ({ display: 'prompt' }),
        requestPermissions: async () => { requestCount += 1; return { display: 'granted' }; },
        createChannel: async () => {}, cancel: async () => {},
        schedule: async options => { notification = options.notifications[0]; }
    };
    h.load('assets/js/features/push-notifications.js');
    const before = Date.now();
    const result = await h.context.Health365Push.test();
    assert.equal(requestCount, 1);
    assert.equal(notification.id, 36502);
    assert.ok(notification.schedule.at.getTime() >= before + 7900);
    assert.equal(notification.schedule.repeats, undefined);
    assert.equal(result.channel, 'local');
});
test('limpar o horário desativa o lembrete e não tenta salvar valor vazio', async () => {
    const h = harness();
    const header = h.context.document.createElement('header');
    let panel;
    h.context.document.querySelector = selector => selector === 'header' ? header : null;
    h.context.document.body.appendChild = child => { if (child.id === 'streakPanel') panel = child; };
    h.load('assets/js/features/streak-widget.js');
    const status = h.context.document.createElement('small');
    const streakStatus = h.context.document.createElement('p');
    const streakRefresh = h.context.document.createElement('button');
    let controls;
    let disabled = false;
    h.context.document.getElementById = id => id === 'streakPushToggle' || id === 'streakReminderTime' ? controls
        : id === 'streakPushStatus' ? status : id === 'streakStatus' ? streakStatus : id === 'streakRefresh' ? streakRefresh : null;
    h.context.Health365Push = {
        supported: true,
        disable: async () => { disabled = true; },
        enable: async () => { throw new Error('não deve tentar salvar o horário vazio'); },
        status: async () => disabled
            ? { supported: true, enabled: false, channel: 'local' }
            : { supported: true, enabled: true, reminderTime: '20:00', channel: 'local' }
    };
    await h.ready();
    controls = panel.button;
    controls.dataset.enabled = 'true';
    controls.value = '';
    await controls.events.get('change')({ target: controls });
    assert.equal(disabled, true);
    assert.equal(controls.value, '');
    assert.equal(controls.dataset.enabled, 'false');
    assert.equal(h.notices.some(notice => notice[0] === 'error'), false);
});
test('Edge Function não autoriza secrets ausentes e valida janelas/fusos/endpoints', () => {
    assert.equal(isAuthorized(undefined, null, undefined, undefined), false);
    assert.equal(isAuthorized('wrong', null, 'key', 'cron'), false);
    assert.equal(isAuthorized(undefined, 'cron', 'key', 'cron'), true);
    assert.equal(isDue('20:19', '20:00:00'), true); assert.equal(isDue('20:20', '20:00'), false);
    assert.equal(isDue('25:00', '20:00'), false);
    assert.deepEqual(localParts('America/Sao_Paulo', new Date('2026-01-02T01:00:00Z')), { date: '2026-01-01', time: '22:00' });
    assert.equal(validEndpoint('http://push.example.invalid/a', ['push.example.invalid']), false);
    assert.equal(validEndpoint('https://evil.example/a', ['push.example.invalid']), false);
    assert.equal(validEndpoint('https://127.0.0.1/a', ['127.0.0.1']), false);
    assert.equal(validEndpoint('https://push.example.invalid/a', ['push.example.invalid']), true);
});

test('submissões simultâneas de métrica produzem uma única escrita', async () => {
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    const h = harness('dashboard', async q => {
        if (q.steps?.some(s => s[0] === 'upsert')) { await gate; return { data: {}, error: null }; }
        return { data: [], error: null };
    });
    h.load('assets/js/pages/dashboard.js');
    h.run("userProfile={id:'user-a'}; metricasHoje=Health365Data.metrics({}); loadingData=false; openMetricModal('sono');");
    const form = h.elements.get('metricForm'), event = { preventDefault() {}, currentTarget: form };
    const first = form.events.get('submit')(event);
    await form.events.get('submit')(event);
    release(); await first;
    assert.equal(h.calls.filter(q => q.steps?.some(s => s[0] === 'upsert')).length, 1);
});
test('falha de upload no onboarding não confirma perfil nem redireciona', async () => {
    const h = harness('onboarding', () => ({ data: { perfil_completo: false }, error: null }));
    h.load('assets/js/pages/onboarding.js'); await h.ready();
    h.run('Object.entries(profileFields).forEach(([field,id]) => document.getElementById(id).value = ' + JSON.stringify(profile) + '[field]);');
    h.client.storage.from = () => ({ upload: async () => ({ error: new Error('upload recusado') }) });
    h.run("fotoFile={type:'image/png',size:10};");
    await h.run('handleFormSubmit({preventDefault(){}})');
    assert.equal(h.calls.some(q => q.steps?.some(s => s[0] === 'upsert')), false);
    assert.equal(h.notices.some(n => n[0] === 'success'), false);
    assert.equal(h.elements.get('submitBtn').disabled, false);
});
test('troca de avatar sem linha atualizada não exibe sucesso', async () => {
    const h = harness('perfil', () => ({ data: null, error: new Error('0 rows') }));
    h.load('assets/js/pages/perfil.js');
    const input = h.elements.get('fotoInput'); input.files = [{ type: 'image/png', size: 10 }];
    await h.run('uploadFoto({target:document.getElementById("fotoInput")})');
    assert.equal(h.notices.some(n => n[0] === 'success'), false);
    assert.equal(h.notices.some(n => n[0] === 'error'), true);
    assert.equal(input.disabled, false);
});
test('atividade preserva pontos e finalização para retry pela RPC ativa atômica', async () => {
    let gps, pointWrites = 0, finishes = 0;
    const h = harness('atividade', q => {
        if (q.table === 'profiles') return { data: { perfil_completo: true, timezone: 'UTC' }, error: null };
        if (q.table === 'atividades') return { data: q.steps.some(s => s[0] === 'insert') ? { id: 'activity-1', user_id:'user-a' } : [], error: null };
        if (q.table === 'atividade_pontos') return { data: null, error: ++pointWrites === 1 ? new Error('offline') : null };
        if (q.rpc === 'finish_activity_active') return ++finishes === 1 ? { data: null, error: new Error('timeout') } : { data: { activityId: 'activity-1', alreadyCompleted: true,exerciseMinutesAdded:0,creditedDate:q.payload.p_data }, error: null };
        return { data: null, error: null };
    });
    h.context.navigator.geolocation = { watchPosition: fn => { gps = fn; return 1; }, clearWatch() {} };
    h.context.streakSync = async () => ({});
    h.elements.get('activityType').value = 'caminhada';
    h.load('assets/js/features/activity-core.js'); h.load('assets/js/pages/atividade.js'); await h.ready();
    await h.elements.get('startActivity').events.get('click')();
    gps({ timestamp: Date.now(), coords: { latitude: -23, longitude: -46, accuracy: 10, altitude: null, speed: null } });
    const stop = h.elements.get('stopActivity').events.get('click');
    await stop(); assert.equal(h.elements.get('stopActivity').disabled, false);
    await stop(); assert.equal(h.elements.get('stopActivity').disabled, false);
    await stop(); assert.equal(h.elements.get('startActivity').disabled, false);
    assert.equal(pointWrites, 2); assert.equal(finishes, 2);
    assert.equal(h.calls.some(q => q.table === 'metricas_diarias'), false);
    const requests = h.calls.filter(q => q.rpc === 'finish_activity_active');
    assert.equal(h.calls.some(q => q.rpc === 'finish_activity'), false);
    assert.equal(requests[0].payload.p_fim, requests[1].payload.p_fim);
    assert.match(h.elements.get('activityMessage').textContent, /Atividade confirmada/);
});

function browserPushHarness(resolver) {
    const h = harness('dashboard', resolver);
    const subscription = { endpoint: 'https://push.example.invalid/id', unsubscribe: async () => true };
    const reg = { pushManager: { getSubscription: async () => subscription } };
    h.context.isSecureContext = true;
    h.context.PushManager = function() {};
    h.context.Notification = { permission: 'granted' };
    h.context.navigator.serviceWorker = { register: async () => reg, ready: Promise.resolve(reg), getRegistration: async () => reg };
    h.load('assets/js/features/push-notifications.js');
    return { h, subscription };
}
test('inscrição push sem registro do dono não é exibida como ativa', async () => {
    const { h } = browserPushHarness(() => ({ data: null, error: null }));
    assert.equal((await h.context.Health365Push.status()).enabled, false);
    assert.ok(h.calls.some(q => q.steps?.some(s => s[0] === 'eq' && s[1] === 'user_id' && s[2] === 'user-a')));
});
test('erro ao remover push não é ignorado e impede confirmação do logout', async () => {
    const { h, subscription } = browserPushHarness(() => ({ data: null, error: new Error('delete negado') }));
    let unsubscribed = false, signedOut = false;
    subscription.unsubscribe = async () => { unsubscribed = true; return true; };
    h.client.auth.signOut = async () => { signedOut = true; return { error: null }; };
    await assert.rejects(h.context.Health365Auth.signOut(), /delete negado/);
    assert.equal(unsubscribed, false); assert.equal(signedOut, false); assert.equal(h.redirects.length, 0);
});
test('notificações escapam mensagens HTML vindas de nomes e erros', () => {
    const h = harness(); h.load('assets/js/core/notifications.js');
    const escaped = h.run("notifications.escapeHtml('<img src=x onerror=alert(1)> & \\\"')");
    assert.match(escaped, /&lt;img/); assert.match(escaped, /&amp;/); assert.equal(escaped.includes('<'), false);
});
