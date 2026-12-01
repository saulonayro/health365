let userProfile = null;
let currentMetric = '';
let metricasHoje = null;
let savingMetric = false;
let hasTodayRecord = true;
let loadingData = true;
let waterUndo = null;
let waterNeedsRefresh = false;
let dataGeneration = 0;
let sleepIsActive = null;
let sleepRevision = 0;
let confirmedSleepRow = null;
let weeklyRequest = 0;
let nutritionToday = null;
let nutritionUnavailable = false;
let nutritionLoading = true;
let nutritionRequest = 0;
async function refreshNutrition() {
    if (!userProfile) return;
    const owner=userProfile.id,date=Health365Date.profileDate(userProfile),request=++nutritionRequest;
    nutritionLoading=true;updateDashboard();
    try {
        const rows=await Health365Data.nutrition(supabaseClient,owner,date,date);
        if(request!==nutritionRequest || userProfile?.id!==owner || date!==Health365Date.profileDate(userProfile))return;
        nutritionToday=rows[0]||null;nutritionUnavailable=false;
    } catch {
        if(request!==nutritionRequest || userProfile?.id!==owner)return;
        nutritionToday=null;nutritionUnavailable=true;
    }
    nutritionLoading=false;updateDashboard();
}
window.addEventListener('health365:calories-saved',event=>{
    if(event.detail?.owner===userProfile?.id){void refreshNutrition();void updateWeeklySummary();}
});
// Links antigos e avisos de versões anteriores continuam levando ao sono.
if (window.location.hash === '#sleep-panel') window.location.replace('sono.html');

document.addEventListener('DOMContentLoaded', function() {
    updateDate();
    window.setInterval(updateDate, 1000);
    checkAuth();
    setupEventListeners();
    supabaseClient.auth.onAuthStateChange(event => {
        if (event !== 'SIGNED_OUT') return;
        dataGeneration++;
        userProfile = null;
        confirmedSleepRow = null;
        weeklyRequest++;
        metricasHoje = null;
        nutritionToday=null;nutritionRequest++;nutritionUnavailable=true;nutritionLoading=false;
        waterUndo = null;
        loadingData = true;
        updateWaterControls();
    });
});

function setupEventListeners() {
    document.querySelectorAll('.update-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            const metric = this.getAttribute('data-metric');

            openMetricModal(metric);
        });
    });

    document.querySelectorAll('.action-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            const action = this.getAttribute('data-action');
            handleQuickAction(action);
        });
    });

    document.querySelectorAll('[data-water-add]').forEach(btn => {
        btn.addEventListener('click', function() {
            const input = document.getElementById('metricValue');
            input.value = Math.min(15000, Health365Data.number(input.value) + Number(this.dataset.waterAdd));
        });
    });

    document.querySelectorAll('[data-water-quick]').forEach(btn => {
        btn.addEventListener('click', () => saveQuickWater({ add: Number(btn.dataset.waterQuick) }));
    });
    document.getElementById('waterUndo')?.addEventListener('click', () => {
        if (waterUndo) void saveQuickWater({ undo: waterUndo });
    });
    document.getElementById('dashboardRefresh')?.addEventListener('click', () => {
        if (!savingMetric && !loadingData) void checkAuth();
    });
    document.getElementById('waterRefresh')?.addEventListener('click', () => {
        if (!savingMetric && !loadingData) void checkAuth();
    });
    document.getElementById('metricModal').addEventListener('cancel', event => {
        event.preventDefault();
        closeModal();
    });

}

function handleQuickAction(action) {

    switch(action) {
        case 'perfil':
            window.location.href = 'perfil.html';
            break;
        case 'historico':
            window.location.href = 'historico.html';
            break;
        case 'atividade':
            window.location.href = 'atividade.html';
            break;
        case 'sono':
            window.location.href = 'sono.html';
            break;
        case 'alimentacao':
            window.location.href = 'alimentacao.html';
            break;
        case 'exercicio':
            openMetricModal('exercicio');
            break;
        case 'agua':
            openMetricModal('agua');
            break;
    }
}

async function checkAuth() {
    loadingData = true;
    setDashboardStatus('Consultando seus dados…');
    updateWaterControls();
    try {
        const context = await Health365Auth.requireProfile();
        if (!context) return;
        await loadUserData(context.user.id, context.profile);
    } catch (error) {
        waterNeedsRefresh = true;
        setDashboardStatus('Não foi possível carregar os dados. Verifique sua conexão e use Atualizar dados.');
        setWaterStatus('Sem confirmação do total atual. Atualize os dados antes de registrar água.');
        notifications.error('Verifique sua conexão e tente atualizar os dados.', 'Não foi possível carregar sua conta');
    } finally {
        loadingData = false;
        updateWaterControls();
    }
}


async function loadUserData(userId, profile) {
        if (userProfile?.id !== userId) confirmedSleepRow = null;
        userProfile = profile;
        window.dispatchEvent(new CustomEvent('health365:sleep-goal', { detail: { hours: profile.meta_sono || 8 } }));


        updateUserInfo(userProfile);
        await loadMetricasHoje(userId);
}


function updateUserInfo(profile) {
    void Health365Data.showAvatar(document.getElementById('userAvatar'),profile.foto_url,profile.id);
    
    const userName = document.getElementById('userName');
    const displayName = profile.nome || 'Usuário';
    userName.textContent = displayName;
    userName.title = displayName;
    
    const welcomeMessage = profile.nome ? 
        `Olá, ${profile.nome}!` : 
        'Bem-vindo de volta!';
    document.getElementById('welcomeMessage').textContent = welcomeMessage;
}

async function loadMetricasHoje(userId) {
    const generation = ++dataGeneration;
    const date = Health365Date.localDate();
    const revision = sleepRevision;
    const { data, error } = await supabaseClient.from('metricas_diarias').select('*')
        .eq('user_id', userId).eq('data', date).maybeSingle();
    if (generation !== dataGeneration || userProfile?.id !== userId || date !== Health365Date.localDate()) return;
    if (error) throw error;
    const latest = revision !== sleepRevision && confirmedSleepRow?.user_id === userId && confirmedSleepRow.data === date ? confirmedSleepRow : null;
    hasTodayRecord = Boolean(data || latest);
    metricasHoje = Health365Data.metrics(latest ? { ...data, horas_sono: latest.horas_sono } : data || {});
    waterNeedsRefresh = false;
    waterUndo = null;
    updateDashboard();
    await refreshNutrition();
    setDashboardStatus('Dados de hoje atualizados.');
    setWaterStatus('Os atalhos adicionam ao total registrado.');
    await updateWeeklySummary();
    window.dispatchEvent(new CustomEvent('health365:metric-saved'));
}


function updateDashboard() {

    
    if (!metricasHoje || !userProfile) {

        return;
    }

   
    const sleepHours = metricasHoje.horas_sono || 0;
    const sleepGoal = userProfile.meta_sono || 8;
    const sleepPercent = Math.min((sleepHours / sleepGoal) * 100, 100);
    
    document.getElementById('sleepMetric').textContent = `${sleepHours}h`;
    document.getElementById('sleepProgress').style.width = `${sleepPercent}%`;
    document.getElementById('sleepText').textContent = `${Math.round(sleepPercent)}% da meta`;

  
    document.getElementById('foodMetric').textContent = nutritionLoading?'Consultando…':nutritionUnavailable?'Indisponível':Health365Data.kcalFormat(nutritionToday?.calorias);
    document.getElementById('foodText').textContent = nutritionLoading?'Aguardando confirmação dos registros.':nutritionUnavailable?'Não foi possível confirmar as calorias. Use Atualizar dados.':Health365Data.nutritionCaption(nutritionToday);

 
    const exerciseMinutes = metricasHoje.atividade_fisica_minutos || 0;
    const exerciseGoal = userProfile.meta_exercicio_minutos || 30;
    const exercisePercent = Math.min((exerciseMinutes / exerciseGoal) * 100, 100);
    
    document.getElementById('exerciseMetric').textContent = `${exerciseMinutes}min`;
    document.getElementById('exerciseProgress').style.width = `${exercisePercent}%`;
    document.getElementById('exerciseText').textContent = `${Math.round(exercisePercent)}% da meta`;

    const waterMl = metricasHoje.agua_ml || 0;
    const waterGoal = userProfile.meta_agua_ml || Health365Data.waterGoalByWeight(userProfile.peso);
    const waterPercent = Math.min((waterMl / waterGoal) * 100, 100);
    
    document.getElementById('waterMetric').textContent = `${waterMl} mL`;
    document.getElementById('waterProgress').style.width = `${waterPercent}%`;
    document.getElementById('waterText').textContent = `${Math.round(waterPercent)}% da meta de ${waterGoal} mL`;

    if (!hasTodayRecord) {
        ['sleep', 'exercise', 'water'].forEach(metric => {
            document.getElementById(`${metric}Metric`).textContent = 'Sem registro';
            document.getElementById(`${metric}Text`).textContent = 'Nenhum registro diário encontrado para hoje.';
        });
    }
    updateDailyFocus();

    updateDate();
}

function updateDailyFocus() {
    const text = document.getElementById('dailyFocusText');
    if (!text || !metricasHoje || !userProfile) return;
    const sleeping = sleepIsActive === true;
    if (sleeping) {
        text.textContent = 'Descanso em andamento. Acompanhe pelo cartão de Sono; o registro é automático.';
    } else if (!hasTodayRecord && !nutritionToday) {
        text.textContent = 'Ainda não há registros de hoje. Se quiser, comece pelo hábito que fizer sentido para você.';
    } else {
        text.textContent = 'Seu dia não precisa ser perfeito. Acompanhe os registros que ajudam você a entender sua rotina.';
    }
}

function setDashboardStatus(message) {
    const status = document.getElementById('dashboardStatus');
    if (status) status.textContent = message;
}

function setWaterStatus(message) {
    const status = document.getElementById('quickWaterStatus');
    if (status) status.textContent = message;
}

// Cada escrita confirma só seus campos; uma resposta atrasada não reverte outro cartão.
function applyTodayFields(row, fields) {
    const next = { ...(metricasHoje || {}) };
    fields.forEach(field => { if (row[field] !== undefined) next[field] = row[field]; });
    metricasHoje = Health365Data.metrics(next);
    hasTodayRecord = true;
    updateDashboard();
}

function updateWaterControls() {
    const disabled = savingMetric || loadingData || waterNeedsRefresh || !userProfile || !metricasHoje;
    document.querySelectorAll('[data-water-quick]').forEach(button => { button.disabled = disabled; });
    const undo = document.getElementById('waterUndo');
    if (undo) undo.disabled = disabled || !waterUndo;
    const refresh = document.getElementById('dashboardRefresh');
    if (refresh) refresh.disabled = savingMetric || loadingData;
    const waterRefresh = document.getElementById('waterRefresh');
    if (waterRefresh) {
        waterRefresh.hidden = !waterNeedsRefresh;
        waterRefresh.disabled = savingMetric || loadingData;
    }
    document.querySelectorAll('.update-btn').forEach(button => { button.disabled = disabled; });
    document.getElementById('waterCard')?.setAttribute('aria-busy', String(savingMetric));
}

async function saveQuickWater(action) {
    if (savingMetric || loadingData || waterNeedsRefresh || !userProfile || !metricasHoje) return;
    const owner = userProfile.id;
    const date = Health365Date.localDate();
    const generation = dataGeneration;
    const isCurrent = () => userProfile?.id === owner && dataGeneration === generation && Health365Date.localDate() === date;
    savingMetric = true;
    updateWaterControls();
    setWaterStatus(action.undo ? 'Confirmando o total e desfazendo…' : `Registrando ${action.add} mL…`);
    try {
        const result = await Health365QuickWater.change(supabaseClient, owner, date, action, isCurrent);
        if (!isCurrent()) return;
        applyTodayFields(result.row, ['agua_ml']);
        waterUndo = result.undo;
        updateDashboard();
        setWaterStatus(action.undo ? `Último registro desfeito. Total confirmado: ${metricasHoje.agua_ml} mL.` : `${action.add} mL registrados. Total confirmado: ${metricasHoje.agua_ml} mL. Você pode desfazer esta ação.`);
        setDashboardStatus('Água salva e confirmada no banco.');
        window.dispatchEvent(new CustomEvent('health365:metric-saved'));
    } catch (error) {
        if (!isCurrent()) return;
        waterNeedsRefresh = true;
        setWaterStatus(`${error.message || 'Não foi possível confirmar o registro.'} Use Atualizar dados antes de tentar novamente.`);
        setDashboardStatus('Registro de água sem confirmação. Não repetimos a ação automaticamente; atualize os dados para consultar o total.');
    } finally {
        savingMetric = false;
        updateWaterControls();
    }
    if (waterNeedsRefresh || !isCurrent()) return;
    await updateWeeklySummary();
    try { if (window.streakSync) await window.streakSync(date); }
    catch { setDashboardStatus('Água salva. A sequência não pôde ser atualizada agora.'); }
}


async function updateWeeklySummary() {
    if (!userProfile) return;
    const owner = userProfile.id;
    const request = ++weeklyRequest;

    try {
        const {compareWeeks,shiftDate}=window.Health365WeeklyComparison;
        const end=Health365Date.profileDate(userProfile),period=Health365Date.range(7,end),from=shiftDate(period.from,-7);

        const { data: metricasSemana, error } = await supabaseClient
            .from('metricas_diarias')
            .select('*')
            .eq('user_id', owner)
            .gte('data', from)
            .lte('data', end)
            .order('data', { ascending: true });

        if (error) throw error;
        if (userProfile?.id !== owner || request !== weeklyRequest) return;

        const current=(metricasSemana||[]).filter(row=>row.data>=period.from);
        if (current.length > 0) {
            calcularResumoSemanal(current);
        } else {
            document.getElementById('weeklySleep').textContent = '--';
            document.getElementById('weeklyExercise').textContent = '--';
            document.getElementById('weeklyWater').textContent = '--';
        }
        try {
            const food=await Health365Data.nutrition(supabaseClient,owner,from,end);
            if(userProfile?.id!==owner || request!==weeklyRequest)return;
            const comparison=compareWeeks(metricasSemana||[],food,period.from,end,Health365Data.summary);
            document.getElementById('weeklyFood').textContent=Health365Data.kcalFormat(comparison.current.values.food);
            const overview=document.getElementById('weeklyComparison'),list=document.getElementById('weeklyChanges');
            if(overview)overview.textContent=`Últimos 7 dias: hábitos registrados em ${comparison.current.days}/7 dias; calorias em ${comparison.current.foodDays}/7. Nos 7 dias anteriores: ${comparison.previous.days}/7 e ${comparison.previous.foodDays}/7. Dias sem registro não entram nas médias nem significam hábitos ausentes.`;
            if(list){list.replaceChildren();const format=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1,signDisplay:'exceptZero'});
              for(const [key,label,unit] of [['sleep','Sono','h'],['exercise','Atividade','min'],['water','Água','mL'],['food','Calorias registradas','kcal']]){const item=document.createElement('li'),value=comparison.changes[key];item.textContent=`${label}: ${value===null?'sem dados nas duas semanas para comparar':`${format.format(value)} ${unit} por dia registrado em relação aos 7 dias anteriores`}.`;list.append(item);}
            }
        } catch {if(userProfile?.id===owner && request===weeklyRequest){document.getElementById('weeklyFood').textContent='Indisponível';const note=document.getElementById('weeklyComparison');if(note)note.textContent='Comparação indisponível. Atualize os dados para consultar novamente; nenhum dia ausente foi estimado.';document.getElementById('weeklyChanges')?.replaceChildren();}}
    } catch (error) {
        if (userProfile?.id !== owner || request !== weeklyRequest) return;
        for(const id of ['weeklySleep','weeklyExercise','weeklyWater','weeklyFood'])document.getElementById(id).textContent='Indisponível';
        const note=document.getElementById('weeklyComparison');if(note)note.textContent='Não foi possível consultar as duas semanas. Use Atualizar dados para tentar novamente.';
        document.getElementById('weeklyChanges')?.replaceChildren();
        notifications.warning('Não foi possível atualizar o resumo dos últimos 7 dias.');
    }
}


function calcularResumoSemanal(metricas) {
    const summary = Health365Data.summary(metricas);
    const media = { sono: summary.sleep.toFixed(1),
        exercicio: Math.round(summary.exercise), agua: Math.round(summary.water) };
    document.getElementById('weeklySleep').textContent = `${media.sono}h`;
    document.getElementById('weeklyExercise').textContent = `${media.exercicio}min`;
    document.getElementById('weeklyWater').textContent = `${media.agua} mL`;
}


function updateDate() {
    const now = new Date();
    const options = { 
        weekday: 'long', 
        year: 'numeric', 
        month: 'long', 
        day: 'numeric' 
    };
    const currentDate = document.getElementById('currentDate');
    const currentTime = document.getElementById('currentTime');

    if (currentDate) currentDate.textContent = now.toLocaleDateString('pt-BR', options);
    if (currentTime) currentTime.textContent = now.toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit'
    });
}


function openMetricModal(metric) {
    if(metric==='alimentacao'){window.location.href='alimentacao.html';return;}
    if (savingMetric) return;
    if (loadingData || waterNeedsRefresh || !userProfile || !metricasHoje) return notifications.warning('Aguarde o carregamento ou use Atualizar dados.');
    if (!['sono', 'exercicio', 'agua'].includes(metric)) return;
    if (metric === 'sono' && sleepIsActive === true) return notifications.info('O modo sono está atualizando esta métrica automaticamente. Encerre o modo antes de corrigir manualmente.');

    currentMetric = metric;
    const modal = document.getElementById('metricModal');
    
    let valorPadrao = 0;
    let titulo = '';
    let label = '';
    let unidade = '';
    let mostrarQualidade = false;
    let min = 0;
    let max = 100;
    let step = 1;

    switch(metric) {
        case 'sono':
            valorPadrao = metricasHoje?.horas_sono ?? 0;
            titulo = 'Registrar Horas de Sono';
            label = 'Horas dormidas:';
            unidade = 'horas';
            mostrarQualidade = true;
            max = 24;
            step = 0.1;
            break;
        case 'exercicio':
            valorPadrao = metricasHoje?.atividade_fisica_minutos ?? 0;
            titulo = 'Registrar Exercício';
            label = 'Total de minutos de atividade no dia:';
            unidade = 'minutos';
            mostrarQualidade = false;
            max = 1440;
            break;
        case 'agua':
            valorPadrao = metricasHoje?.agua_ml ?? 0;
            titulo = 'Registrar Hidratação';
            label = 'Total consumido hoje:';
            unidade = 'mL';
            mostrarQualidade = false;
            max = 15000;
            break;
    }
    
    document.getElementById('modalTitle').textContent = titulo;
    document.getElementById('metricLabel').textContent = label;
    const metricInput = document.getElementById('metricValue');
    metricInput.value = valorPadrao;
    metricInput.min = min;
    metricInput.max = max;
    metricInput.step = step;
    document.getElementById('metricUnit').textContent = unidade;
    document.getElementById('qualityGroup').style.display = mostrarQualidade ? 'block' : 'none';
    
    if (mostrarQualidade) {
        document.getElementById('metricQuality').value = metricasHoje?.qualidade_sono ?? 0;
    }
    
    document.getElementById('waterQuickGroup').hidden = metric !== 'agua';
    document.getElementById('metricFormStatus').textContent = '';
    metricInput.removeAttribute?.('aria-invalid');
    modal.style.display = 'block';
    modal.showModal?.();

}

function closeModal() {
    if (savingMetric) return;
    const modal = document.getElementById('metricModal');
    modal.close?.();
    modal.style.display = 'none';
}


document.getElementById('metricForm').addEventListener('submit', async function(e) {
    e.preventDefault();
    if (savingMetric) return;
    if (!userProfile || !currentMetric) return notifications.error('Usuário não carregado.');
    let payload;
    try {
        payload = { user_id: userProfile.id, data: Health365Date.localDate(),
            ...Health365Data.metricPayload(currentMetric, document.getElementById('metricValue').value,
                document.getElementById('metricQuality').value) };
    } catch (error) {
        document.getElementById('metricFormStatus').textContent = error.message;
        document.getElementById('metricValue').setAttribute('aria-invalid', 'true');
        document.getElementById('metricValue').focus();
        return;
    }
    savingMetric = true;
    updateWaterControls();
    document.getElementById('metricForm').setAttribute('aria-busy', 'true');
    document.getElementById('metricFormStatus').textContent = 'Confirmando salvamento…';
    const button = e.currentTarget.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
        const { data, error } = await supabaseClient.from('metricas_diarias')
            .upsert(payload, { onConflict: 'user_id,data' }).select().single();
        if (error) throw error;
        if (!data) throw new Error('O banco não confirmou a métrica.');
        if (payload.user_id !== userProfile?.id || payload.data !== Health365Date.localDate()) return;
        applyTodayFields(data, Object.keys(payload));
        waterUndo = null;
        updateDashboard();
        setDashboardStatus('Métrica salva e confirmada no banco.');
        window.dispatchEvent(new CustomEvent('health365:metric-saved'));
    } catch (error) {
        document.getElementById('metricFormStatus').textContent = 'Não foi possível confirmar o salvamento. Os valores preenchidos foram mantidos para você revisar.';
        notifications.error(error.message, 'Não foi possível confirmar o salvamento');
        return;
    } finally {
        savingMetric = false;
        button.disabled = false;
        document.getElementById('metricForm').setAttribute('aria-busy', 'false');
        updateWaterControls();
    }
    closeModal();
    notifications.success('Métrica salva com sucesso!');
    await updateWeeklySummary();
    try { if (window.streakSync) await window.streakSync(payload.data); }
    catch { notifications.warning('A métrica foi salva, mas a sequência não pôde ser atualizada. Reabra a página para tentar novamente.'); }
});


async function logout() {
    try { await Health365Auth.signOut(); }
    catch (error) { notifications.error(error.message, 'Não foi possível sair'); }
}

window.onclick = function(event) {
    const modal = document.getElementById('metricModal');
    if (event.target === modal) {
        closeModal();
    }
}

window.addEventListener('health365:sleep-saved', event => {
    const row = event.detail;
    if (!row || row.user_id !== userProfile?.id) return;
    if (row.data === Health365Date.localDate()) {
        confirmedSleepRow = row;
        sleepRevision++;
        applyTodayFields(row, ['horas_sono']);
    }
    void updateWeeklySummary();
    window.dispatchEvent(new CustomEvent('health365:metric-saved'));
    if (window.streakSync) void window.streakSync(row.data).catch(() => {});
});

window.addEventListener('health365:appearance', event => {
    sleepIsActive = event.detail?.sleeping === true;
    updateDailyFocus();
});

window.addEventListener('health365:exercise-saved', event => {
    if (!userProfile || event.detail?.owner !== userProfile.id) return;
    void loadMetricasHoje(userProfile.id).catch(() => setDashboardStatus('Exercício confirmado, mas não foi possível atualizar a tela. Use Atualizar dados.'));
});

// O WebView pode voltar do segundo plano sem DOMContentLoaded. Reconsultar
// o banco também cobre créditos feitos em outra página/dispositivo.
function refreshAutomaticMetrics() {
    if (document.hidden || !userProfile || savingMetric || loadingData) return;
    void loadMetricasHoje(userProfile.id).catch(() => setDashboardStatus('Não foi possível atualizar as métricas ao retornar. Verifique a conexão e use Atualizar dados.'));
}
document.addEventListener('visibilitychange', refreshAutomaticMetrics);
window.addEventListener('online', refreshAutomaticMetrics);
window.addEventListener('pageshow', event => { if (event.persisted) refreshAutomaticMetrics(); });


document.addEventListener('keydown', function(event) {
    if (event.key === 'Escape') {
        closeModal();
    }
});
