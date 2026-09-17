(function () {
    let currentUser;
    let activity;
    let watchId;
    let timerId;
    let flushTimer;
    let startedAt;
    let distanceMeters = 0;
    let points = [];
    let pendingPoints = [];
    let flushPromise = null;
    let stoppedAt = null;
    let finishing = false;

    const $ = (id) => document.getElementById(id);

    function haversine(a, b) {
        const radius = 6371000;
        const toRad = (value) => value * Math.PI / 180;
        const dLat = toRad(b.latitude - a.latitude);
        const dLon = toRad(b.longitude - a.longitude);
        const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLon / 2) ** 2;
        return 2 * radius * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))));
    }

    function formatDuration(seconds) {
        const hours = Math.floor(seconds / 3600).toString().padStart(2, '0');
        const minutes = Math.floor(seconds % 3600 / 60).toString().padStart(2, '0');
        const rest = Math.floor(seconds % 60).toString().padStart(2, '0');
        return `${hours}:${minutes}:${rest}`;
    }

    function elapsedSeconds() {
        return startedAt ? Math.max(0, ((stoppedAt?.getTime() ?? Date.now()) - startedAt.getTime()) / 1000) : 0;
    }

    function renderStats() {
        const seconds = elapsedSeconds();
        const km = distanceMeters / 1000;
        const speed = seconds > 0 ? km / (seconds / 3600) : 0;
        const pace = km > 0.02 ? seconds / 60 / km : 0;
        $('activityDuration').textContent = formatDuration(seconds);
        $('activityDistance').textContent = `${km.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} km`;
        $('activitySpeed').textContent = `${speed.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km/h`;
        $('activityPace').textContent = pace ? `${Math.floor(Math.round(pace * 60) / 60)}:${(Math.round(pace * 60) % 60).toString().padStart(2, '0')} min/km` : '-- min/km';
    }

    function drawRoute() {
        const canvas = $('routeCanvas');
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        if (points.length < 2) {
            ctx.fillStyle = '#6b7b72'; ctx.font = '18px system-ui'; ctx.textAlign = 'center';
            ctx.fillText('O traçado aparecerá aqui durante a atividade', canvas.width / 2, canvas.height / 2);
            return;
        }
        const lats = points.map((p) => p.latitude), lons = points.map((p) => p.longitude);
        const minLat = lats.reduce((a, b) => Math.min(a, b)), maxLat = lats.reduce((a, b) => Math.max(a, b)), minLon = lons.reduce((a, b) => Math.min(a, b)), maxLon = lons.reduce((a, b) => Math.max(a, b));
        const padding = 30, latSpan = maxLat - minLat || .00001, lonSpan = maxLon - minLon || .00001;
        ctx.beginPath(); ctx.lineWidth = 6; ctx.strokeStyle = '#1faa5e'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        points.forEach((point, index) => {
            const x = padding + (point.longitude - minLon) / lonSpan * (canvas.width - padding * 2);
            const y = canvas.height - padding - (point.latitude - minLat) / latSpan * (canvas.height - padding * 2);
            index ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        });
        ctx.stroke();
    }

    function queuePoint(point) {
        pendingPoints.push({
            atividade_id: activity.id,
            user_id: currentUser.id,
            registrado_em: point.timestamp,
            latitude: point.latitude,
            longitude: point.longitude,
            precisao_metros: point.accuracy,
            altitude_metros: point.altitude,
            velocidade_ms: point.speed
        });
        if (pendingPoints.length >= 5) flushPoints().catch(reportPending);
    }

    function reportPending() {
        $('gpsStatus').textContent = 'Pontos pendentes de envio. Mantenha esta página aberta para tentar novamente.';
    }

    function flushPoints() {
        if (flushPromise) return flushPromise;
        flushPromise = (async () => {
            while (pendingPoints.length) {
                const batch = pendingPoints.slice(0, 100);
                // A etapa SQL deve criar unicidade (atividade_id, registrado_em).
                const { error } = await supabaseClient.from('atividade_pontos')
                    .upsert(batch, { onConflict: 'atividade_id,registrado_em', ignoreDuplicates: true });
                if (error) throw error;
                pendingPoints.splice(0, batch.length);
            }
        })().finally(() => { flushPromise = null; });
        return flushPromise;
    }

    function onPosition(position) {
        if (!activity || stoppedAt) return;
        if (!Number.isFinite(position.timestamp)) return;
        const point = {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy,
            altitude: position.coords.altitude,
            speed: position.coords.speed,
            timestamp: new Date(position.timestamp).toISOString()
        };
        if (![point.latitude, point.longitude, point.accuracy].every(Number.isFinite) ||
            Math.abs(point.latitude) > 90 || Math.abs(point.longitude) > 180 || point.accuracy < 0 || point.accuracy > 80) return;
        if (!Number.isFinite(point.speed) || point.speed < 0) point.speed = null;
        if (!Number.isFinite(point.altitude)) point.altitude = null;
        const previous = points.at(-1);
        if (previous) {
            const segment = haversine(previous, point);
            if (segment < 3) return;
            if (segment > 500) return;
            distanceMeters += segment;
        }
        points.push(point);
        queuePoint(point);
        $('gpsStatus').textContent = `GPS ativo · precisão ${Math.round(point.accuracy)} m`;
        $('gpsStatus').classList.add('active');
        renderStats();
        drawRoute();
    }

    function onPositionError(error) {
        const messages = { 1: 'Permissão de localização negada.', 2: 'Localização indisponível.', 3: 'O GPS demorou para responder.' };
        $('gpsStatus').textContent = messages[error.code] || error.message;
        notifications.warning($('gpsStatus').textContent, 'GPS');
    }

    async function start() {
        if (activity || $('startActivity').disabled) return;
        if (window.Capacitor?.isNativePlatform?.()) return notifications.warning('O GPS nativo será integrado e testado na fase Android. Por enquanto, esta atividade funciona na versão web em primeiro plano.');
        if (!navigator.geolocation) return notifications.error('Geolocalização não é suportada neste navegador.');
        $('startActivity').disabled = true;
        try {
            const user = await Health365Auth.currentUser();
            if (!user || user.id !== currentUser.id) throw new Error('A sessão mudou. Recarregue a página.');
            startedAt = new Date(); stoppedAt = null; distanceMeters = 0; points = []; pendingPoints = [];
            const { data, error } = await supabaseClient.from('atividades').insert({
                user_id: currentUser.id,
                tipo: $('activityType').value,
                inicio: startedAt.toISOString()
            }).select().single();
            if (error) throw error;
            activity = data;
            watchId = navigator.geolocation.watchPosition(onPosition, onPositionError, {
                enableHighAccuracy: true, maximumAge: 3000, timeout: 15000
            });
            timerId = setInterval(renderStats, 1000);
            flushTimer = setInterval(() => flushPoints().catch(reportPending), 15000);
            $('stopActivity').disabled = false;
            $('activityType').disabled = true;
            $('gpsStatus').textContent = 'Buscando sinal do GPS...';
        } catch (error) {
            $('startActivity').disabled = Boolean(activity);
            if (activity) {
                stoppedAt = new Date();
                $('stopActivity').disabled = false;
                $('stopActivity').textContent = 'Finalizar atividade sem GPS';
            }
            notifications.error(error.message, 'Não foi possível iniciar');
        }
    }

    async function stop() {
        if (!activity || finishing) return;
        finishing = true;
        stoppedAt = stoppedAt || new Date();
        $('stopActivity').disabled = true;
        navigator.geolocation.clearWatch(watchId);
        clearInterval(timerId);
        clearInterval(flushTimer);
        renderStats();
        try {
            const user = await Health365Auth.currentUser();
            if (!user || user.id !== currentUser.id) throw new Error('A sessão mudou; entre novamente na conta desta atividade.');
            await flushPoints();
            // Uma única transação no banco deve concluir e creditar os minutos, com repetição segura.
            // Contrato ainda a implementar na etapa SQL; não substituir por várias escritas no cliente.
            const { data, error } = await supabaseClient.rpc('finish_activity', {
                p_atividade_id: activity.id, p_fim: stoppedAt.toISOString(),
                p_distancia_metros: Math.round(distanceMeters * 100) / 100,
                p_data: Health365Date.localDate(startedAt)
            });
            if (error) throw error;
            if (!data || data.activityId !== activity.id) throw new Error('Resposta de conclusão inválida.');
            const date = Health365Date.localDate(startedAt);
            activity = null; startedAt = null; stoppedAt = null;
            $('startActivity').disabled = false; $('activityType').disabled = false;
            $('stopActivity').textContent = 'Finalizar atividade';
            $('gpsStatus').textContent = 'GPS aguardando';
            $('gpsStatus').classList.remove('active');
            notifications.success('Atividade concluída e métricas confirmadas.');
            try { await loadActivities(); }
            catch { notifications.warning('Atividade salva, mas a lista não foi atualizada.'); }
            try { await streakSync(date); }
            catch { notifications.warning('Atividade salva, mas a sequência ainda não foi atualizada.'); }
        } catch (error) {
            $('stopActivity').disabled = false;
            $('stopActivity').textContent = 'Tentar salvar novamente';
            notifications.error(error.message, 'Conclusão não confirmada. Mantenha a página aberta');
        } finally {
            finishing = false;
        }
    }

    async function loadActivities() {
        const { data, error } = await supabaseClient.from('atividades').select('*')
            .eq('user_id', currentUser.id).eq('status', 'concluida').order('inicio', { ascending: false }).limit(10);
        if (error) throw error;
        $('activitiesList').innerHTML = data?.length ? data.map((item) => `
            <article class="activity-row">
                <div><strong>${item.tipo === 'corrida' ? 'Corrida' : 'Caminhada'}</strong><small>${new Date(item.inicio).toLocaleString('pt-BR')}</small></div>
                <span>${(item.distancia_metros / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} km</span>
                <span>${formatDuration(item.duracao_segundos)}</span>
                <span>${Number(item.velocidade_media_kmh || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km/h</span>
            </article>`).join('') : '<p>Nenhuma atividade concluída ainda.</p>';
    }

    window.addEventListener('beforeunload', event => {
        if (activity || pendingPoints.length) { event.preventDefault(); event.returnValue = ''; }
    });
    document.addEventListener('DOMContentLoaded', async () => {
        try {
            currentUser = await Health365Auth.requireUser({ requireCompleteProfile: true });
            if (!currentUser) return;
            $('startActivity').addEventListener('click', start);
            $('stopActivity').addEventListener('click', stop);
            $('activityLogout').addEventListener('click', async () => {
                if (activity) return notifications.warning('Finalize e salve a atividade antes de sair.');
                try { await Health365Auth.signOut(); }
                catch (error) { notifications.error(error.message, 'Não foi possível sair'); }
            });
            drawRoute();
            await loadActivities();
        } catch (error) {
            notifications.error(error.message, 'Atividades');
        }
    });
})();
