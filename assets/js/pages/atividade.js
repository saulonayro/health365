(function () {
    'use strict';
    const $ = id => document.getElementById(id), metrics = window.Health365ActivityMetrics, gps = window.Health365Location;
    const request = work => window.Health365AuthFields.request(work);
    const signalQuery = (query, signal) => query.abortSignal ? query.abortSignal(signal) : query;
    const status = text => { $('activityMessage').textContent = text; };
    let user, timezone, activity, track, startTime, endTime, stopWatch, timer, flushTimer, flushPromise;
    let pending = [], route = [], pendingStart = false, starting = false, finishing = false, disposed = false, changed = false;
    let capture = 0, revision = 0, routeRevision = 0, invalidDuration = false, completionSubmitted = false;
    async function owner(signal) {
        const found = await Health365Auth.currentUser();
        if (signal?.aborted || disposed || !found || found.id !== user?.id) throw new Error('Conta ou solicitação alterada.');
        changed = false;
    }
    function render() {
        if (!track) return;
        try {
            const value = track.stats(endTime ?? Date.now());
            $('activityDuration').textContent = metrics.formatDuration(value.seconds);
            $('activityDistance').textContent = value.pointCount ? (value.distanceMeters / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' km' : '-- km';
            $('activityPace').textContent = metrics.formatPace(value.paceSecondsPerKm);
        } catch (error) {
            if (error.code === 'ACTIVITY_DURATION') { $('activityDuration').textContent = '--:--:--'; $('activityPace').textContent = '-- min/km'; }
            status(error.message);
        }
    }
    function draw() {
        const canvas = $('routeCanvas'), ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        $('routeSummary').textContent = route.length < 2 ? 'O traçado precisa de pelo menos dois pontos válidos de GPS.' : route.length + ' pontos válidos. Traçado aproximado, sem mapa de ruas; lacunas não são ligadas nem somadas à distância.';
        if (route.length < 2) return;
        const lat = route[0].latitude, lon = route[0].longitude;
        const xy = route.map(p => ({ x: (((p.longitude - lon + 540) % 360) - 180) * Math.cos(lat * Math.PI / 180), y: p.latitude - lat, break: p.segmentStart }));
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        xy.forEach(p => { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); });
        const scale = Math.min((canvas.width - 60) / (maxX - minX || .00001), (canvas.height - 60) / (maxY - minY || .00001));
        const left = (canvas.width - (maxX - minX) * scale) / 2, bottom = (canvas.height + (maxY - minY) * scale) / 2;
        ctx.beginPath(); ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.strokeStyle = window.getComputedStyle?.(document.documentElement).getPropertyValue('--ui-accent').trim() || '#0f766e';
        xy.forEach((p, i) => { const x = left + (p.x - minX) * scale, y = bottom - (p.y - minY) * scale; if (!i || p.break) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
        ctx.stroke();
    }
    async function clearGPS() {
        capture++; clearInterval(timer); clearInterval(flushTimer);
        if (stopWatch) { await stopWatch(); stopWatch = null; }
    }
    function position(value) {
        if (!activity || endTime != null || changed || disposed) return;
        const result = track.accept(value);
        if (!result.accepted) {
            if (['accuracy', 'jump', 'limit'].includes(result.reason)) $('gpsStatus').textContent = result.reason === 'limit' ? 'Limite de pontos atingido. Finalize a atividade.' : 'Ponto impreciso ou salto descartado; distância preservada.';
            return;
        }
        const p = result.point;
        pending.push({ atividade_id: activity.id, user_id: user.id, registrado_em: p.timestamp, latitude: p.latitude, longitude: p.longitude, precisao_metros: p.accuracy, altitude_metros: p.altitude, velocidade_ms: p.speed });
        route = track.points(); render(); draw();
        $('gpsStatus').textContent = result.reason === 'gap' ? 'GPS retomado. A lacuna não recebeu distância estimada.' : 'GPS ativo · precisão informada de ' + Math.round(p.accuracy) + ' m';
        if (pending.length >= 5) flush().catch(() => status('Há pontos pendentes de confirmação. Mantenha esta página aberta e use Finalizar para repetir o envio.'));
    }
    function flush() {
        if (flushPromise) return flushPromise;
        flushPromise = (async () => {
            const queue = pending;
            while (queue.length) {
                const batch = queue.slice(0, 100);
                await request(async signal => {
                    await owner(signal);
                    const result = await signalQuery(supabaseClient.from('atividade_pontos').upsert(batch, { onConflict: 'atividade_id,registrado_em', ignoreDuplicates: true }), signal);
                    if (result.error || signal.aborted || disposed || changed) throw new Error('Pontos não confirmados.');
                });
                queue.splice(0, batch.length);
            }
        })().finally(() => { flushPromise = null; });
        return flushPromise;
    }
    async function subscribe() {
        const version = ++capture;
        const ready = gps.watch(p => { if (version === capture) position(p); }, error => {
            if (version !== capture || disposed || endTime != null || changed) return;
            $('gpsStatus').textContent = error.message; status('O tempo continua, mas a distância pode ficar incompleta. Nenhum ponto é inventado.');
        }).then(async stop => {
            if (version !== capture || disposed || changed || endTime != null) { await stop(); throw new Error('GPS interrompido.'); }
            stopWatch = stop;
        });
        await request(() => ready);
        timer = setInterval(render, 1000);
        flushTimer = setInterval(() => flush().catch(() => status('Pontos aguardando confirmação. Finalizar repete o mesmo lote.')), 15000);
    }
    async function start() {
        if (activity || pendingStart || starting || disposed || $('startActivity').disabled) return;
        starting = true; $('activityControls').setAttribute('aria-busy', 'true'); $('startActivity').disabled = true; $('activityType').disabled = true; routeRevision++;
        try {
            await request(owner); await request(() => gps.prepare());
            if (changed || disposed) throw new Error('Conta alterada.');
            startTime = Date.now(); endTime = null; invalidDuration = false; completionSubmitted = false;
            $('activityTimeRecovery').hidden = true; $('leaveActivityConfirm').hidden = true;
            track = metrics.createTrack({ startedAt: startTime, type: $('activityType').value });
            metrics.dateInZone(startTime, timezone); pending = []; route = []; pendingStart = true;
            const result = await request(signal => signalQuery(supabaseClient.from('atividades').insert({ user_id: user.id, tipo: $('activityType').value, inicio: new Date(startTime).toISOString() }).select().single(), signal));
            if (result.error || !result.data?.id || result.data.user_id !== user.id) throw new Error('Início não confirmado.');
            activity = result.data; pendingStart = false; await request(owner);
            $('gpsStatus').textContent = 'Buscando sinal do GPS…'; render(); draw(); await subscribe();
            $('stopActivity').disabled = false;
            status('Atividade iniciada. Mantenha o Health em primeiro plano. O tempo total inclui paradas; os minutos só entram nas métricas depois de Finalizar e confirmar.');
        } catch {
            if (activity) {
                endTime = endTime ?? Date.now(); await clearGPS().catch(() => {});
                $('stopActivity').disabled = false; $('stopActivity').textContent = 'Finalizar sem novo GPS';
                status('O registro foi criado, mas o GPS não iniciou. Finalize para confirmar o tempo já decorrido, sem estimar distância.');
            } else if (pendingStart) status('O início não foi confirmado. Use Atualizar atividades para consultar o registro antes de iniciar outro.');
            else { $('startActivity').disabled = false; $('activityType').disabled = false; status('Não foi possível iniciar. Confira sua conta, o GPS e a permissão de localização precisa no aparelho.'); }
        } finally { starting = false; $('activityControls').setAttribute('aria-busy', 'false'); }
    }
    async function stop() {
        if (!activity || finishing || starting || disposed) return;
        finishing = true; $('activityControls').setAttribute('aria-busy', 'true'); endTime = endTime ?? Date.now(); $('stopActivity').disabled = true;
        try {
            await request(() => clearGPS()); render();
            const values = track.stats(endTime), date = metrics.dateInZone(startTime, timezone), id = activity.id;
            invalidDuration = false; $('activityTimeRecovery').hidden = true; $('leaveActivityConfirm').hidden = true;
            await flush();
            const result = await request(async signal => { await owner(signal); completionSubmitted = true; return signalQuery(supabaseClient.rpc('finish_activity', { p_atividade_id: id, p_fim: new Date(endTime).toISOString(), p_distancia_metros: Math.round(values.distanceMeters * 100) / 100, p_data: date }), signal); });
            const receipt = result.data;
            if (result.error || !receipt || receipt.activityId !== id || receipt.creditedDate !== date || !Number.isInteger(receipt.exerciseMinutesAdded) || receipt.exerciseMinutesAdded < 0 || receipt.exerciseMinutesAdded > 1440) throw new Error('Conclusão não confirmada.');
            await request(owner);
            if (window.Health365ExerciseSync) window.Health365ExerciseSync.announceExerciseConfirmed(user.id, date);
            else window.dispatchEvent(new CustomEvent('health365:exercise-saved', { detail: { owner: user.id, date } }));
            activity = null; $('startActivity').disabled = false; $('activityType').disabled = false; $('stopActivity').textContent = 'Finalizar'; $('gpsStatus').textContent = 'GPS encerrado';
            status('Atividade confirmada: ' + receipt.exerciseMinutesAdded + ' minuto(s) no dia ' + date.split('-').reverse().join('/') + '. Sessões menores que um minuto não ganham crédito artificial.');
            try { await loadActivities(); } catch { status('Atividade confirmada, mas a lista não atualizou. Use Atualizar atividades.'); }
            if (typeof streakSync === 'function') try { await streakSync(date); } catch { /* A atividade permanece confirmada; a sequência pode ser atualizada no Início. */ }
        } catch (error) {
            if (error.code === 'ACTIVITY_DURATION' && !completionSubmitted) {
                invalidDuration = true; $('activityTimeRecovery').hidden = false;
                status(error.message + ' Confira o horário ou escolha parar o acompanhamento sem creditar minutos.');
                $('retryActivityClock').focus();
            } else {
                $('stopActivity').disabled = false; $('stopActivity').textContent = 'Tentar confirmar novamente';
                status('Conclusão não confirmada. Confira a conexão e tente novamente: o mesmo ID, fim e lote serão usados. Mantenha esta página aberta.');
            }
        } finally { finishing = false; $('activityControls').setAttribute('aria-busy', 'false'); }
    }
    function canRecoverTime() { return invalidDuration && activity && !completionSubmitted && !finishing && !starting && !disposed && !changed; }
    async function retryClock() {
        if (!canRecoverTime()) return;
        endTime = null; $('leaveActivityConfirm').hidden = true;
        await stop();
    }
    async function leaveInvalidSession() {
        if (!canRecoverTime() || $('leaveActivityConfirm').hidden) return;
        finishing = true;
        const buttons = $('activityTimeRecovery').querySelectorAll('button'); buttons.forEach(button => { button.disabled = true; });
        try {
            await request(owner); await request(() => clearGPS());
            // Já enviada, uma escrita de pontos pode terminar; não credita minutos.
            // Zerar a fila antiga impede que ela passe a consumir a próxima sessão.
            pending.length = 0; pending = []; activity = null; track = null; route = [];
            pendingStart = false; invalidDuration = false; routeRevision++;
            $('activityTimeRecovery').hidden = true; $('leaveActivityConfirm').hidden = true;
            $('startActivity').disabled = false; $('activityType').disabled = false; $('stopActivity').disabled = true; $('stopActivity').textContent = 'Finalizar';
            $('gpsStatus').textContent = 'GPS encerrado'; $('activityDuration').textContent = '00:00:00'; $('activityDistance').textContent = '-- km'; $('activityPace').textContent = '-- min/km'; draw();
            status('Acompanhamento parado nesta página, sem concluir a atividade nem creditar minutos. O registro iniciado e os pontos já enviados permanecem na conta.');
            $('startActivity').focus();
        } catch { status('Não foi possível parar com segurança. Confira sua conta e tente novamente; a sessão foi mantida.'); }
        finally { finishing = false; buttons.forEach(button => { button.disabled = false; }); }
    }
    async function loadRoute(item) {
        if (activity || pendingStart || starting) { status('Finalize a atividade atual antes de consultar outro trajeto.'); return; }
        const version = ++routeRevision; status('Carregando trajeto confirmado…');
        try {
            const result = await request(async signal => { await owner(signal); return signalQuery(supabaseClient.from('atividade_pontos').select('user_id,atividade_id,registrado_em,latitude,longitude,precisao_metros,altitude_metros,velocidade_ms').eq('user_id', user.id).eq('atividade_id', item.id).order('registrado_em', { ascending: true }).limit(20001), signal); });
            await request(owner);
            if (result.error || !Array.isArray(result.data) || result.data.length > 20000 || result.data.some(p => p.user_id !== user.id || p.atividade_id !== item.id)) throw new Error('Trajeto inválido.');
            if (version !== routeRevision || activity || disposed) return;
            const preview = metrics.createTrack({ startedAt: Date.parse(item.inicio), type: item.tipo });
            for (const p of result.data) preview.accept({ timestamp: Date.parse(p.registrado_em), coords: { latitude: p.latitude, longitude: p.longitude, accuracy: p.precisao_metros == null ? NaN : Number(p.precisao_metros), altitude: p.altitude_metros, speed: p.velocidade_ms } }, Date.parse(p.registrado_em));
            route = preview.points(); draw(); status('Trajeto recuperado. A lista mostra os valores confirmados; o traçado não completa lacunas de GPS.');
        } catch { if (version === routeRevision) status('Não foi possível consultar o trajeto. Nenhuma atividade foi alterada.'); }
    }
    async function loadActivities() {
        const version = ++revision;
        const result = await request(async signal => { await owner(signal); return signalQuery(supabaseClient.from('atividades').select('id,user_id,tipo,inicio,duracao_segundos,distancia_metros,ritmo_medio_seg_km').eq('user_id', user.id).eq('status', 'concluida').order('inicio', { ascending: false }).limit(10), signal); });
        if (result.error || !Array.isArray(result.data) || result.data.length > 10 || result.data.some(item => item.user_id !== user.id || !['caminhada', 'corrida'].includes(item.tipo) || !Number.isFinite(Date.parse(item.inicio)) || !Number.isFinite(Number(item.distancia_metros)) || Number(item.distancia_metros) < 0)) throw new Error('Lista não confirmada.');
        if (version !== revision || disposed || changed) return;
        const list = $('activitiesList'); list.textContent = '';
        if (!result.data.length) { const p = document.createElement('p'); p.textContent = 'Nenhuma atividade concluída ainda.'; list.appendChild(p); }
        for (const item of result.data) {
            const row = document.createElement('article'); row.className = 'activity-row';
            const heading = document.createElement('div'), name = document.createElement('strong'), date = document.createElement('small');
            name.textContent = item.tipo === 'corrida' ? 'Corrida' : 'Caminhada'; date.textContent = new Date(item.inicio).toLocaleString('pt-BR', { timeZone: timezone });
            heading.appendChild(name); heading.appendChild(date); row.appendChild(heading);
            for (const text of [(Number(item.distancia_metros) / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' km', metrics.formatDuration(Number(item.duracao_segundos)), metrics.formatPace(item.ritmo_medio_seg_km == null ? null : Number(item.ritmo_medio_seg_km))]) { const span = document.createElement('span'); span.textContent = text; row.appendChild(span); }
            const button = document.createElement('button'); button.type = 'button'; button.textContent = 'Ver trajeto'; button.addEventListener('click', () => loadRoute(item)); row.appendChild(button); list.appendChild(row);
        }
    }
    async function refresh() {
        if (starting || finishing || $('refreshActivities').disabled) return;
        $('refreshActivities').disabled = true;
        try {
            if (pendingStart) {
                const result = await request(async signal => { await owner(signal); return signalQuery(supabaseClient.from('atividades').select('id,user_id,tipo,inicio').eq('user_id', user.id).eq('inicio', new Date(startTime).toISOString()).eq('tipo', $('activityType').value).eq('status', 'em_andamento').limit(2), signal); });
                if (result.error || !Array.isArray(result.data) || result.data.length > 1 || result.data.some(item => item.user_id !== user.id || !item.id || Date.parse(item.inicio) !== startTime)) throw new Error('Recuperação não confirmada.');
                pendingStart = false;
                if (result.data.length) { activity = result.data[0]; endTime = Date.now(); $('stopActivity').disabled = false; status('Registro de início recuperado. Finalize para confirmar o tempo; não será criada outra atividade.'); }
                else { track = null; $('startActivity').disabled = false; $('activityType').disabled = false; status('Nenhum início encontrado. Você pode iniciar novamente.'); }
            }
            await loadActivities();
        } catch { status('Não foi possível atualizar. Confira a conexão e entre na mesma conta da atividade. Nenhum registro novo foi criado.'); }
        finally { $('refreshActivities').disabled = false; }
    }
    function guard(event) {
        if (!activity && !pendingStart && !starting) return;
        event.preventDefault(); status('Finalize e confirme a atividade antes de sair para não perder pontos pendentes.'); $('stopActivity').focus();
    }
    window.addEventListener('beforeunload', event => { if (activity || pendingStart || starting) { event.preventDefault(); event.returnValue = ''; } });
    window.addEventListener('health365:before-back', guard);
    document.addEventListener('click', event => { const link = event.target.closest?.('a[href]'); if (link && !event.defaultPrevented && event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey && link.target !== '_blank' && !link.hasAttribute('download') && link.href.split('#')[0] !== window.location.href.split('#')[0]) guard(event); });
    window.addEventListener('pagehide', () => { disposed = true; revision++; routeRevision++; void clearGPS().catch(() => {}); });
    window.addEventListener('health365:appearance', draw);
    document.addEventListener('visibilitychange', () => { if (activity && endTime == null) { render(); if (document.hidden) status('O GPS pode ser suspenso fora do primeiro plano. O tempo total continua; distância e trajeto não são completados sem pontos válidos.'); } });
    document.addEventListener('DOMContentLoaded', async () => {
        try {
            user = await Health365Auth.requireUser({ requireCompleteProfile: true }); if (!user) return;
            const profile = await request(() => Health365Auth.profile(user.id)); timezone = profile?.timezone; metrics.dateInZone(Date.now(), timezone);
            $('startActivity').addEventListener('click', start); $('stopActivity').addEventListener('click', stop); $('refreshActivities').addEventListener('click', refresh);
            $('retryActivityClock').addEventListener('click', retryClock);
            $('leaveActivity').addEventListener('click', () => { if (canRecoverTime()) { $('leaveActivityConfirm').hidden = false; $('keepActivity').focus(); } });
            $('keepActivity').addEventListener('click', () => { $('leaveActivityConfirm').hidden = true; $('leaveActivity').focus(); });
            $('confirmLeaveActivity').addEventListener('click', leaveInvalidSession);
            $('activityLogout').addEventListener('click', async () => { if (activity || pendingStart || starting) { status('Finalize e confirme a atividade antes de sair da conta.'); return; } try { await Health365Auth.signOut(); } catch { status('Não foi possível sair da conta. Tente novamente.'); } });
            supabaseClient.auth?.onAuthStateChange((event, session) => { if (event === 'SIGNED_OUT' || (session?.user?.id && session.user.id !== user.id)) { changed = true; revision++; routeRevision++; if (activity) endTime = endTime ?? Date.now(); void clearGPS().catch(() => {}); $('startActivity').disabled = true; $('activitiesList').textContent = 'Entre novamente para consultar as atividades.'; route = []; draw(); status('A conta mudou e o GPS foi interrompido. Entre na conta original para confirmar o registro pendente.'); } });
            $('startActivity').disabled = false; draw();
            try { await loadActivities(); } catch { $('activitiesList').textContent = 'Não foi possível carregar. Use Atualizar atividades.'; }
        } catch { status('Não foi possível preparar a atividade. Confira seu perfil, fuso horário e conexão e recarregue a página.'); }
    });
})();
