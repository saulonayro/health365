let userProfile = null;
let currentMetric = '';
let metricasHoje = null;
let savingMetric = false;

document.addEventListener('DOMContentLoaded', function() {
    updateDate();
    window.setInterval(updateDate, 1000);
    checkAuth();
    setupEventListeners();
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
            openMetricModal('sono');
            break;
        case 'alimentacao':
            openMetricModal('alimentacao');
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
    try {
        const context = await Health365Auth.requireProfile();
        if (!context) return;
        await loadUserData(context.user.id, context.profile);
    } catch (error) {
        notifications.error(error.message, 'Não foi possível carregar sua conta');
    }
}


async function loadUserData(userId, profile) {
    try {
        userProfile = profile;
        window.dispatchEvent(new CustomEvent('health365:sleep-goal', { detail: { hours: profile.meta_sono || 8 } }));


        updateUserInfo(userProfile);
        await loadMetricasHoje(userId);

    } catch (error) {
        notifications.error(error.message, 'Erro ao carregar dados');
    }
}


function updateUserInfo(profile) {
    if (profile.foto_url) {
        document.getElementById('userAvatar').src = profile.foto_url;
    }
    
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
    const { data, error } = await supabaseClient.from('metricas_diarias').select('*')
        .eq('user_id', userId).eq('data', Health365Date.localDate()).maybeSingle();
    if (error) throw error;
    metricasHoje = Health365Data.metrics(data || {});
    updateDashboard();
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

  
    const healthyMeals = metricasHoje.refeicoes_saudaveis || 0;
    const totalMeals = metricasHoje.refeicoes_total ?? 0;
    const foodPercent = totalMeals > 0 ? (healthyMeals / totalMeals) * 100 : 0;
    
    document.getElementById('foodMetric').textContent = `${Math.round(foodPercent)}%`;
    document.getElementById('foodProgress').style.width = `${foodPercent}%`;
    document.getElementById('foodText').textContent = `${healthyMeals}/${totalMeals} refeições`;

 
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

    updateDate();
}


async function updateWeeklySummary() {
    if (!userProfile) return;

    try {
        const umaSemanaAtras = new Date();
        umaSemanaAtras.setDate(umaSemanaAtras.getDate() - 6);

        const { data: metricasSemana, error } = await supabaseClient
            .from('metricas_diarias')
            .select('*')
            .eq('user_id', userProfile.id)
            .gte('data', Health365Date.localDate(umaSemanaAtras))
            .lte('data', Health365Date.localDate())
            .order('data', { ascending: true });

        if (error) throw error;

        if (metricasSemana && metricasSemana.length > 0) {
            calcularResumoSemanal(metricasSemana);
        } else {
            document.getElementById('weeklySleep').textContent = '--';
            document.getElementById('weeklyFood').textContent = '--';
            document.getElementById('weeklyExercise').textContent = '--';
            document.getElementById('weeklyWater').textContent = '--';
        }
    } catch (error) {
        notifications.warning('Não foi possível atualizar o resumo dos últimos 7 dias.');
    }
}


function calcularResumoSemanal(metricas) {
    const summary = Health365Data.summary(metricas);
    const media = { sono: summary.sleep.toFixed(1), alimentacao: summary.food.toFixed(0),
        exercicio: Math.round(summary.exercise), agua: Math.round(summary.water) };
    document.getElementById('weeklySleep').textContent = `${media.sono}h`;
    document.getElementById('weeklyFood').textContent = `${media.alimentacao}%`;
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
        minute: '2-digit',
        second: '2-digit'
    });
}


function openMetricModal(metric) {
    if (savingMetric) return;
    if (!userProfile || !metricasHoje) return notifications.warning('Aguarde o carregamento dos dados.');
    if (!['sono', 'alimentacao', 'exercicio', 'agua'].includes(metric)) return;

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
        case 'alimentacao':
            valorPadrao = metricasHoje?.refeicoes_saudaveis ?? 0;
            titulo = 'Registrar Alimentação';
            label = 'Refeições saudáveis:';
            unidade = 'refeições';
            mostrarQualidade = false;
            max = 20;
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
    
    document.getElementById('mealsGroup').hidden = metric !== 'alimentacao';
    document.getElementById('waterQuickGroup').hidden = metric !== 'agua';
    document.getElementById('metricTotalMeals').value = metricasHoje?.refeicoes_total ?? 0;
    modal.style.display = 'block';

}

function closeModal() {
    if (savingMetric) return;
    document.getElementById('metricModal').style.display = 'none';
}


document.getElementById('metricForm').addEventListener('submit', async function(e) {
    e.preventDefault();
    if (savingMetric) return;
    if (!userProfile || !currentMetric) return notifications.error('Usuário não carregado.');
    let payload;
    try {
        payload = { user_id: userProfile.id, data: Health365Date.localDate(),
            ...Health365Data.metricPayload(currentMetric, document.getElementById('metricValue').value,
                document.getElementById('metricQuality').value, document.getElementById('metricTotalMeals').value) };
    } catch (error) {
        notifications.warning(error.message);
        return;
    }
    savingMetric = true;
    const button = e.currentTarget.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
        const { data, error } = await supabaseClient.from('metricas_diarias')
            .upsert(payload, { onConflict: 'user_id,data' }).select().single();
        if (error) throw error;
        metricasHoje = Health365Data.metrics(data);
        updateDashboard();
    } catch (error) {
        notifications.error(error.message, 'Não foi possível confirmar o salvamento');
        return;
    } finally {
        savingMetric = false;
        button.disabled = false;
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


document.addEventListener('keydown', function(event) {
    if (event.key === 'Escape') {
        closeModal();
    }
});
