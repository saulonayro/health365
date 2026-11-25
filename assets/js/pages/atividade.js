(function () {
    'use strict';
    const $ = id => document.getElementById(id), metrics = window.Health365ActivityMetrics, gps = window.Health365Location;
    const request = work => window.Health365AuthFields.request(work);
    const signalQuery = (query, signal) => query.abortSignal ? query.abortSignal(signal) : query;
    const status = text => { $('activityMessage').textContent = text; };
    let user, timezone, activity, track, startTime, endTime, stopWatch, timer, flushTimer, flushPromise, activityMap;
    let pending = [], route = [], pendingStart = false, starting = false, finishing = false, disposed = false, changed = false;
    let capture = 0, revision = 0, routeRevision = 0, invalidDuration = false, completionSubmitted = false;
    let nativeTracking, nativeSession=false, nativeActiveMilliseconds=null, nativeState='active', nativeSyncTimer, nativeReadBusy=false, nativeRoutePoints=[], nativeLastPointTime=0, pausedAt=null, pausedMilliseconds=0, forceSegmentStart=false;
    async function owner(signal) {
        const found = await Health365Auth.currentUser();
        if (signal?.aborted || disposed || !found || found.id !== user?.id) throw new Error('Conta ou solicitação alterada.');
        changed = false;
    }
    function render() {
        if (!track) return;
        try {
            const now=endTime ?? Date.now();
            const paused=nativeSession&&Number.isFinite(nativeActiveMilliseconds)?Math.max(0,now-startTime-nativeActiveMilliseconds):pausedMilliseconds+(pausedAt==null?0:Math.max(0,now-pausedAt));
            const value = track.stats(now,paused);
            $('activityDuration').textContent = metrics.formatDuration(value.seconds);
            $('activityDistance').textContent = value.pointCount ? (value.distanceMeters / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' km' : '-- km';
            $('activityPace').textContent = metrics.formatPace(value.paceSecondsPerKm);
        } catch (error) {
            if (error.code === 'ACTIVITY_DURATION') { $('activityDuration').textContent = '--:--:--'; $('activityPace').textContent = '-- min/km'; }
            status(error.message);
        }
    }
    function draw() {
        activityMap?.setTrack(route);
        const elevation=metrics.createElevationSummary(route);
        activityMap?.setElevation(elevation);
        $('routeSummary').textContent=route.length<2?'Nenhum trajeto disponível. O mapa usa tiles apenas para a área visível; o traçado não é enviado ao provedor do mapa.':`${route.length} ponto(s) válidos. Lacunas não são conectadas nem somadas à distância.`;
    }
    function mapPosition(point){activityMap?.setPosition(point);}
    function toStoredPosition(p){return {timestamp:Date.parse(p.timestamp),coords:{latitude:Number(p.latitude),longitude:Number(p.longitude),accuracy:Number(p.accuracy),altitude:p.altitude==null?null:Number(p.altitude),speed:p.speed==null?null:Number(p.speed),segmentStart:p.segmentStart===true}};}
    function rebuildNative(points){
        if(!track)return;
        const next=metrics.createTrack({startedAt:startTime,type:activity.tipo});
        for(const p of points||[]){const value=toStoredPosition(p);if(Number.isFinite(value.timestamp))next.accept(value,value.timestamp);}
        track=next;route=track.points();render();draw();
    }
    async function clearGPS() {
        capture++; clearInterval(timer); clearInterval(flushTimer); clearInterval(nativeSyncTimer);
        if (stopWatch) { await stopWatch(); stopWatch = null; }
    }
    async function refreshNative(){
        if(!nativeSession||!activity||changed||disposed||nativeReadBusy)return;
        nativeReadBusy=true;
        try {
            const snapshot=await nativeTracking.pending({owner:user.id,activityId:activity.id,after:nativeLastPointTime});
            if(changed||disposed||snapshot.owner!==user.id||snapshot.activityId!==activity.id||!Array.isArray(snapshot.points)||!Array.isArray(snapshot.pendingPoints))return;
            nativeActiveMilliseconds=Number(snapshot.activeMilliseconds);nativeState=snapshot.state;
            let newestPoint=null;
            for(const point of snapshot.points){if(Number.isFinite(point.time)&&point.time>nativeLastPointTime){nativeRoutePoints.push(point);nativeLastPointTime=point.time;newestPoint=point;}}
            rebuildNative(nativeRoutePoints);
            if(newestPoint)mapPosition(newestPoint);
            const toggle=$('pauseActivity');toggle.textContent=nativeState==='paused'?'Retomar':'Pausar';
            $('gpsStatus').textContent=nativeState==='paused'?'Atividade pausada · trajeto preservado':'Rastreamento Android ativo · tela pode ser bloqueada';
            if(nativeState==='ended'&&!finishing){endTime=Number(snapshot.endedAt)||Date.now();void stop();return;}
            const unsynced=snapshot.pendingPoints;
            for(let offset=0;offset<unsynced.length;offset+=100){
                const batch=unsynced.slice(offset,offset+100);
                const rows=batch.map(p=>({atividade_id:activity.id,user_id:user.id,registrado_em:p.timestamp,latitude:p.latitude,longitude:p.longitude,precisao_metros:p.accuracy,altitude_metros:p.altitude,velocidade_ms:p.speed,segment_start:p.segmentStart===true}));
                await request(async signal=>{await owner(signal);const result=await signalQuery(supabaseClient.from('atividade_pontos').upsert(rows,{onConflict:'atividade_id,registrado_em',ignoreDuplicates:true}),signal);if(result.error||signal.aborted||changed||disposed)throw new Error('Pontos locais ainda não sincronizados.');await owner(signal);});
                const receipt=await nativeTracking.acknowledge({owner:user.id,activityId:activity.id,timestamps:batch.map(p=>p.time)});
                if(receipt?.acknowledged!==true)throw new Error('Confirmação local pendente.');
            }
            render();
        } catch {status('Rota protegida no aparelho; sincronização pendente. Reabra com a mesma conta e tente atualizar.');}
        finally {nativeReadBusy=false;}
    }
    function position(value) {
        if (!activity || endTime != null || changed || disposed) return;
        // Centraliza pelo fix vivo mesmo quando a precisão ainda não permite
        // incluir esse ponto no cálculo/salvamento da rota.
        mapPosition(value?.coords??value);
        const candidate=forceSegmentStart?{...value,coords:{...value.coords,segmentStart:true}}:value;forceSegmentStart=false;
        const result = track.accept(candidate);
        if (!result.accepted) {
            if (['accuracy', 'jump', 'limit'].includes(result.reason)) $('gpsStatus').textContent = result.reason === 'limit' ? 'Limite de pontos atingido. Finalize a atividade.' : 'Ponto impreciso ou salto descartado; distância preservada.';
            return;
        }
        const p = result.point;
        mapPosition(p);
        pending.push({ atividade_id: activity.id, user_id: user.id, registrado_em: p.timestamp, latitude: p.latitude, longitude: p.longitude, precisao_metros: p.accuracy, altitude_metros: p.altitude, velocidade_ms: p.speed,segment_start:p.segmentStart });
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
        if(nativeSession){
            try {
                const previewStop=await gps.watch(value=>{if(activity&&endTime==null&&!disposed)mapPosition(value?.coords??value);},()=>{});
                if(disposed||endTime!=null)await previewStop();else stopWatch=previewStop;
            } catch { /* O serviço de segundo plano segue sendo a fonte da rota. */ }
            nativeSyncTimer=setInterval(()=>{void refreshNative();},4000);timer=setInterval(render,1000);await refreshNative();return;
        }
        const version = ++capture;
        const ready = gps.watch(p => { if (version === capture) position(p); }, error => {
            if (version !== capture || disposed || endTime != null || changed) return;
            $('gpsStatus').textContent = error.message; status('O tempo continua, mas a distância pode ficar incompleta. Nenhum ponto é inventado.');
        }).then(async stop => {
            if (version !== capture || disposed || changed || endTime != null || pausedAt!=null) { await stop(); throw new Error('GPS interrompido.'); }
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
            await request(owner);
            nativeTracking=window.Capacitor?.isNativePlatform?.()===true?window.Health365ActivityTracking:null;
            if(nativeTracking){
                const permissions=await request(()=>nativeTracking.prepare());
                if(permissions?.location!=='granted'||permissions?.notifications!=='granted')throw new Error('Ative localização precisa e notificações para iniciar o rastreamento Android.');
            } else await request(() => gps.prepare());
            if (changed || disposed) throw new Error('Conta alterada.');
            startTime = Date.now(); endTime = null; invalidDuration = false; completionSubmitted = false;
            $('activityTimeRecovery').hidden = true; $('leaveActivityConfirm').hidden = true;
            track = metrics.createTrack({ startedAt: startTime, type: $('activityType').value });
            metrics.dateInZone(startTime, timezone); pending = []; route = []; pendingStart = true;
            const result = await request(signal => signalQuery(supabaseClient.from('atividades').insert({ user_id: user.id, tipo: $('activityType').value, inicio: new Date(startTime).toISOString() }).select().single(), signal));
            if (result.error || !result.data?.id || result.data.user_id !== user.id) throw new Error('Início não confirmado.');
            activity = result.data; pendingStart = false; await request(owner);
            nativeSession=!!nativeTracking;
            if(nativeTracking){
                await request(async()=>{const started=await nativeTracking.start({owner:user.id,activityId:activity.id,type:activity.tipo,startedAt:startTime});if(started?.started!==true)throw new Error('Serviço Android não iniciado.');});
                nativeActiveMilliseconds=0;nativeRoutePoints=[];nativeLastPointTime=0;
            }
            $('gpsStatus').textContent = nativeSession?'Preparando o rastreamento Android…':'Buscando sinal do GPS…';
            $('pauseActivity').disabled=false;$('stopActivity').disabled=false;$('cancelActivity').hidden=false;$('cancelActivity').disabled=false;
            render(); draw(); await subscribe();
            $('stopActivity').disabled = false;
            status(nativeSession?'Rastreamento Android ativo. Você pode bloquear a tela; a notificação mantém pausa e encerramento disponíveis.':'Atividade iniciada no navegador. Ele pode suspender o GPS em segundo plano. O pace desconta pausas.');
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
            await request(() => clearGPS());
            if(nativeSession){
                await request(async()=>{const result=await nativeTracking.end({owner:user.id,activityId:activity.id});if(result?.accepted!==true)throw new Error('Encerramento local não confirmado.');});
                const nativeStateSnapshot=await request(()=>nativeTracking.getState({owner:user.id,activityId:activity.id}));
                if(nativeStateSnapshot?.owner!==user.id||nativeStateSnapshot?.activityId!==activity.id||nativeStateSnapshot?.state!=='ended')throw new Error('Encerramento local ainda não confirmado.');
                endTime=Number(nativeStateSnapshot.endedAt)||endTime;nativeActiveMilliseconds=Number(nativeStateSnapshot.activeMilliseconds);
                await refreshNative();
            }
            render();
            const pauseTotal=nativeSession?Math.max(0,endTime-startTime-nativeActiveMilliseconds):pausedMilliseconds+(pausedAt==null?0:Math.max(0,endTime-pausedAt));
            const values = track.stats(endTime,pauseTotal), date = metrics.dateInZone(startTime, timezone), id = activity.id;
            invalidDuration = false; $('activityTimeRecovery').hidden = true; $('leaveActivityConfirm').hidden = true;
            if(!nativeSession)await flush();
            const result = await request(async signal => { await owner(signal); completionSubmitted = true; return signalQuery(supabaseClient.rpc('finish_activity_active', { p_atividade_id: id, p_fim: new Date(endTime).toISOString(), p_distancia_metros: Math.round(values.distanceMeters * 100) / 100, p_data: date,p_duracao_ativa_segundos:Math.floor(values.activeSeconds) }), signal); });
            const receipt = result.data;
            if (result.error || !receipt || receipt.activityId !== id || receipt.creditedDate !== date || !Number.isInteger(receipt.exerciseMinutesAdded) || receipt.exerciseMinutesAdded < 0 || receipt.exerciseMinutesAdded > 1440) throw new Error('Conclusão não confirmada.');
            await request(owner);
            if(nativeSession){const cleared=await request(()=>nativeTracking.complete({owner:user.id,activityId:id}));if(cleared?.completed!==true)throw new Error('Atividade confirmada, mas a cópia local ainda não foi limpa.');nativeSession=false;nativeActiveMilliseconds=null;}
            if (window.Health365ExerciseSync) window.Health365ExerciseSync.announceExerciseConfirmed(user.id, date);
            else window.dispatchEvent(new CustomEvent('health365:exercise-saved', { detail: { owner: user.id, date } }));
            activity = null; pausedAt=null;pausedMilliseconds=0;nativeActiveMilliseconds=null;nativeState='active';$('pauseActivity').disabled=true;$('cancelActivity').hidden=true;$('cancelActivity').disabled=true;$('cancelActivityConfirm').hidden=true;
            $('startActivity').disabled = false; $('activityType').disabled = false; $('stopActivity').disabled=true;$('stopActivity').textContent = 'Finalizar'; $('gpsStatus').textContent = 'GPS encerrado';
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
                status(error?.message==='Conclusão não confirmada.'?'Conclusão não confirmada. Confira a conexão e tente novamente: o mesmo ID, fim e lote serão usados. Mantenha esta página aberta.':(error?.message||'Conclusão não confirmada. A rota local foi preservada para tentar novamente.'));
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
    async function togglePause(){
        if(!activity||finishing||starting||disposed)return;
        const pause=nativeSession?nativeState!=='paused':pausedAt==null;
        $('pauseActivity').disabled=true;
        try{
            await request(owner);
            if(nativeSession){
                const result=await request(()=>nativeTracking[pause?'pause':'resume']({owner:user.id,activityId:activity.id}));
                if(result?.accepted!==true)throw new Error('Estado da sessão não confirmado.');
                await refreshNative();
            }else if(pause){
                pausedAt=Date.now();forceSegmentStart=true;
                if(stopWatch){await stopWatch();stopWatch=null;}
                $('gpsStatus').textContent='Atividade pausada';$('pauseActivity').textContent='Retomar';status('Cronômetro e GPS pausados. Retome quando estiver pronto.');render();
            }else{
                pausedMilliseconds+=Math.max(0,Date.now()-pausedAt);pausedAt=null;forceSegmentStart=true;
                const watch=await gps.watch(p=>position(p),error=>{$('gpsStatus').textContent=error.message;});stopWatch=watch;
                $('gpsStatus').textContent='GPS retomado · novo trecho';$('pauseActivity').textContent='Pausar';status('Atividade retomada. A pausa não entra no pace nem nos minutos.');render();
            }
        }catch{status('Não foi possível confirmar a pausa. A sessão permanece protegida; tente novamente.');}
        finally{$('pauseActivity').disabled=false;}
    }
    async function cancelActivity(){
        if(!activity||finishing||starting||disposed)return;
        finishing=true;$('confirmCancelActivity').disabled=true;
        try{
            await request(owner);
            if(nativeSession){
                if(nativeState!=='paused')await request(()=>nativeTracking.pause({owner:user.id,activityId:activity.id}));
            }else{
                if(pausedAt==null)pausedAt=Date.now();if(stopWatch){await stopWatch();stopWatch=null;}
            }
            const id=activity.id;
            const result=await request(async signal=>{await owner(signal);const response=await signalQuery(supabaseClient.rpc('cancel_activity',{p_atividade_id:id}),signal);await owner(signal);return response;});
            if(result.error||result.data?.activityId!==id||result.data?.cancelled!==true)throw new Error('Descarte não confirmado pelo servidor.');
            if(nativeSession){const receipt=await request(()=>nativeTracking.cancel({owner:user.id,activityId:id}));if(receipt?.cancelled!==true)throw new Error('Limpeza local não confirmada.');}
            await clearGPS();pending=[];route=[];track=null;activity=null;nativeSession=false;nativeActiveMilliseconds=null;pendingStart=false;pausedAt=null;pausedMilliseconds=0;
            $('startActivity').disabled=false;$('activityType').disabled=false;$('pauseActivity').disabled=true;$('stopActivity').disabled=true;$('stopActivity').textContent='Finalizar';$('cancelActivity').hidden=true;$('cancelActivity').disabled=true;$('cancelActivityConfirm').hidden=true;
            $('activityDuration').textContent='00:00:00';$('activityDistance').textContent='-- km';$('activityPace').textContent='-- min/km';$('gpsStatus').textContent='GPS encerrado';draw();status('Atividade descartada e pontos removidos após confirmação do servidor.');await loadActivities();
        }catch(error){status(error?.message||'Descarte não confirmado. A sessão e os pontos locais foram preservados; tente novamente.');}
        finally{finishing=false;$('confirmCancelActivity').disabled=false;}
    }
    async function loadRoute(item) {
        if (activity || pendingStart || starting) { status('Finalize a atividade atual antes de consultar outro trajeto.'); return; }
        const version = ++routeRevision; status('Carregando trajeto confirmado…');
        try {
            const result = await request(async signal => { await owner(signal); return signalQuery(supabaseClient.from('atividade_pontos').select('user_id,atividade_id,registrado_em,latitude,longitude,precisao_metros,altitude_metros,velocidade_ms,segment_start').eq('user_id', user.id).eq('atividade_id', item.id).order('registrado_em', { ascending: true }).limit(20001), signal); });
            await request(owner);
            if (result.error || !Array.isArray(result.data) || result.data.length > 20000 || result.data.some(p => p.user_id !== user.id || p.atividade_id !== item.id)) throw new Error('Trajeto inválido.');
            if (version !== routeRevision || activity || disposed) return;
            const preview = metrics.createTrack({ startedAt: Date.parse(item.inicio), type: item.tipo });
            for (const p of result.data) preview.accept({ timestamp: Date.parse(p.registrado_em), coords: { latitude: p.latitude, longitude: p.longitude, accuracy: p.precisao_metros == null ? NaN : Number(p.precisao_metros), altitude: p.altitude_metros, speed: p.velocidade_ms,segmentStart:p.segment_start===true } }, Date.parse(p.registrado_em));
            route = preview.points(); draw(); activityMap?.fitTrack(route); status('Trajeto recuperado. A lista mostra os valores confirmados; o traçado não completa lacunas de GPS.');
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
    async function recoverNativeSession(){
        if(!nativeTracking)return false;
        try{
            const snapshot=await request(()=>nativeTracking.active({owner:user.id}));
            if(!snapshot?.found)return false;
            if(snapshot.owner!==user.id||!snapshot.activityId||!['active','paused','ended'].includes(snapshot.state)||!Array.isArray(snapshot.points))throw new Error('Sessão local inválida.');
            const result=await request(async signal=>{await owner(signal);return signalQuery(supabaseClient.from('atividades').select('id,user_id,tipo,inicio').eq('user_id',user.id).eq('id',snapshot.activityId).eq('status','em_andamento').limit(1),signal);});
            if(result.error||!Array.isArray(result.data)||result.data.length!==1||result.data[0].user_id!==user.id)throw new Error('Atividade do servidor não confere.');
            activity=result.data[0];startTime=Date.parse(activity.inicio);nativeSession=true;nativeActiveMilliseconds=Number(snapshot.activeMilliseconds);nativeState=snapshot.state;
            track=metrics.createTrack({startedAt:startTime,type:activity.tipo});nativeRoutePoints=snapshot.points.slice();nativeLastPointTime=nativeRoutePoints.reduce((latest,p)=>Math.max(latest,Number(p.time)||0),0);rebuildNative(nativeRoutePoints);if(nativeRoutePoints.length)mapPosition(nativeRoutePoints.at(-1));
            $('activityType').value=activity.tipo;$('activityType').disabled=true;$('startActivity').disabled=true;$('pauseActivity').disabled=false;$('stopActivity').disabled=false;$('cancelActivity').hidden=false;$('cancelActivity').disabled=false;
            endTime=nativeState==='ended'?Number(snapshot.endedAt):null;status('Sessão recuperada do armazenamento local protegido.');await subscribe();
            if(nativeState==='ended')void stop();
            return true;
        }catch{status('Há uma sessão local não sincronizada. Entre na conta original e atualize antes de iniciar outra.');$('startActivity').disabled=true;return true;}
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
    document.addEventListener('visibilitychange', () => { if (activity && endTime == null) { render(); if (document.hidden&&!nativeSession) status('O navegador pode suspender o GPS em segundo plano. O tempo total continua; distância e trajeto não são completados sem pontos válidos.'); } });
    document.addEventListener('DOMContentLoaded', async () => {
        try {
            user = await Health365Auth.requireUser({ requireCompleteProfile: true }); if (!user) return;
            const profile = await request(() => Health365Auth.profile(user.id)); timezone = profile?.timezone; metrics.dateInZone(Date.now(), timezone);
            nativeTracking=window.Capacitor?.isNativePlatform?.()===true?window.Health365ActivityTracking:null;
            activityMap=window.Health365ActivityMap?.create?.($('activityMap'),{elevationElement:$('activityElevation')})||null;
            $('startActivity').addEventListener('click', start); $('stopActivity').addEventListener('click', stop); $('refreshActivities').addEventListener('click', refresh);
            $('pauseActivity').addEventListener('click',togglePause);$('cancelActivity').addEventListener('click',()=>{$('cancelActivityConfirm').hidden=false;$('confirmCancelActivity').focus();});
            $('keepActivitySession').addEventListener('click',()=>{$('cancelActivityConfirm').hidden=true;$('cancelActivity').focus();});$('confirmCancelActivity').addEventListener('click',cancelActivity);
            $('retryActivityClock').addEventListener('click', retryClock);
            $('leaveActivity').addEventListener('click', () => { if (canRecoverTime()) { $('leaveActivityConfirm').hidden = false; $('keepActivity').focus(); } });
            $('keepActivity').addEventListener('click', () => { $('leaveActivityConfirm').hidden = true; $('leaveActivity').focus(); });
            $('confirmLeaveActivity').addEventListener('click', leaveInvalidSession);
            $('activityLogout').addEventListener('click', async () => { if (activity || pendingStart || starting) { status('Finalize e confirme a atividade antes de sair da conta.'); return; } try { await Health365Auth.signOut(); } catch { status('Não foi possível sair da conta. Tente novamente.'); } });
            supabaseClient.auth?.onAuthStateChange((event, session) => { if (event === 'SIGNED_OUT' || (session?.user?.id && session.user.id !== user.id)) { changed = true; revision++; routeRevision++; if (activity) endTime = endTime ?? Date.now(); void clearGPS().catch(() => {}); $('startActivity').disabled = true; $('activitiesList').textContent = 'Entre novamente para consultar as atividades.'; route = []; draw(); status('A conta mudou e o GPS foi interrompido. Entre na conta original para confirmar o registro pendente.'); } });
            $('startActivity').disabled = false; draw();
            if(nativeTracking&&await recoverNativeSession()){try{await loadActivities();}catch{}return;}
            try { await loadActivities(); } catch { $('activitiesList').textContent = 'Não foi possível carregar. Use Atualizar atividades.'; }
        } catch { status('Não foi possível preparar a atividade. Confira seu perfil, fuso horário e conexão e recarregue a página.'); }
    });
})();
