let userProfile = null;
let historicoData = [];
let historyRequest = 0;
window.addEventListener('health365:exercise-saved', event => {
    if (userProfile && event.detail?.owner === userProfile.id) void carregarHistorico();
});

window.addEventListener('health365:sleep-saved', event => {
    if (!userProfile || event.detail?.user_id !== userProfile.id) return;
    // Ler novamente a linha confirmada, mantendo o período escolhido.
    void carregarHistorico();
});

document.addEventListener('DOMContentLoaded', function() {

    checkAuth();
});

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
        
        if (profile.foto_url) {
            document.getElementById('userAvatar').src = profile.foto_url;
        }

        await carregarHistorico();

    } catch (error) {
        notifications.error(error.message, 'Erro ao carregar dados');
    }
}

async function carregarHistorico() {
    if (!userProfile) return;
    const requestId = ++historyRequest;

    const periodo = parseInt(document.getElementById('filtroPeriodo').value);
    const dataInicio = new Date();
    dataInicio.setDate(dataInicio.getDate() - (periodo - 1));


    try {
        const { data, error } = await supabaseClient
            .from('metricas_diarias')
            .select('*')
            .eq('user_id', userProfile.id)
            .gte('data', Health365Date.localDate(dataInicio))
            .lte('data', Health365Date.localDate())
            .order('data', { ascending: false });

        if (requestId !== historyRequest) return;
        if (error) throw error;

        historicoData = (data || []).map(Health365Data.metrics);


        atualizarInterface();

    } catch (error) {
        if (requestId !== historyRequest) return;
        console.error('Erro ao carregar histórico:', error);
       
        if (window.notifications) {
            notifications.error(error.message, 'Erro ao carregar histórico');
        } else {
            alert('Erro ao carregar histórico: ' + error.message);
        }
    }
}


function atualizarInterface() {
    atualizarEstatisticas();
    atualizarTabela();
    atualizarInsights();
}
function atualizarEstatisticas() {
    if (historicoData.length === 0) {
        document.getElementById('mediaSono').textContent = '--';
        document.getElementById('mediaAlimentacao').textContent = '--';
        document.getElementById('mediaExercicio').textContent = '--';
        document.getElementById('mediaWater').textContent = '--';
        return;
    }

    const summary = Health365Data.summary(historicoData);
    const medias = { sono: summary.sleep.toFixed(1), alimentacao: summary.food.toFixed(0),
        exercicio: Math.round(summary.exercise), water: Math.round(summary.water) };
    document.getElementById('mediaSono').textContent = `${medias.sono}h`;
    document.getElementById('mediaAlimentacao').textContent = `${medias.alimentacao}%`;
    document.getElementById('mediaExercicio').textContent = `${medias.exercicio}min`;
    document.getElementById('mediaWater').textContent = `${medias.water} mL`;
}


function atualizarTabela() {
    const tbody = document.getElementById('tabelaCorpo');
    
    if (historicoData.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="sem-dados">
                    <svg class="ui-icon" aria-hidden="true"><use href="assets/icons/ui-icons.svg#clipboard"></use></svg> Nenhum registro encontrado para este período.<br>
                    <small>Comece a registrar suas métricas no Dashboard!</small>
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = historicoData.map(item => {
        const data = Health365Date.parse(item.data);
        const dataFormatada = data.toLocaleDateString('pt-BR');
        
        const alimentacaoPercent = item.refeicoes_total > 0 ? 
            Math.round((item.refeicoes_saudaveis / item.refeicoes_total) * 100) : 0;

        const isDiaDestaque = Health365Data.consistent(item, userProfile);
        const classeDestaque = isDiaDestaque ? 'dia-destaque' : '';
        const qualidade = notaQualidadeDoDia(item);

        return `
            <tr class="${classeDestaque}">
                <td><strong>${dataFormatada}</strong></td>
                <td>${item.horas_sono || 0}h</td>
                <td>${alimentacaoPercent}%</td>
                <td>${item.atividade_fisica_minutos || 0}min</td>
                <td>${item.agua_ml || 0} mL</td>
                <td class="quality-cell">${renderizarEstrelasQualidade(qualidade)}</td>
            </tr>
        `;
    }).join('');
}

function notaQualidadeDoDia(item) {
    const score = Health365Data.dayScore(item, userProfile);
    return Math.round((score / 20) * 2) / 2;
}

function formatarNotaQualidade(nota) {
    return Number(nota).toLocaleString('pt-BR', { minimumFractionDigits: Number.isInteger(nota) ? 0 : 1, maximumFractionDigits: 1 });
}

function renderizarEstrelasQualidade(nota) {
    const completas = Math.floor(nota);
    const meia = nota - completas === 0.5 ? 1 : 0;
    const vazias = 5 - completas - meia;
    const estrela = tipo => `<svg class="quality-star quality-star--${tipo}" viewBox="0 0 24 24" aria-hidden="true"><path class="quality-star__outline" d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"/><path class="quality-star__fill" d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"/></svg>`;
    const texto = formatarNotaQualidade(nota);
    return `<span class="quality-rating" aria-label="Qualidade geral: ${texto} de 5">${estrela('full').repeat(completas)}${meia ? estrela('half') : ''}${estrela('empty').repeat(vazias)}<strong>${texto}/5</strong></span>`;
}


function atualizarInsights() {
    if (historicoData.length === 0) {
        document.getElementById('insightMelhoresDias').textContent = 'Registre alguns dados para ver insights.';
        document.getElementById('insightTendencias').textContent = 'Complete pelo menos 3 dias de dados.';
        document.getElementById('insightRecomendacoes').textContent = 'Use o Dashboard para registrar suas métricas.';
        return;
    }

    const melhorDia = historicoData.reduce((melhor, atual) => {
        const pontuacaoAtual = Health365Data.dayScore(atual, userProfile);
        const pontuacaoMelhor = Health365Data.dayScore(melhor, userProfile);
        return pontuacaoAtual > pontuacaoMelhor ? atual : melhor;
    });

    const dataMelhorDia = Health365Date.parse(melhorDia.data).toLocaleDateString('pt-BR');
    document.getElementById('insightMelhoresDias').textContent = 
        `Seu melhor dia foi ${dataMelhorDia} com ${melhorDia.horas_sono}h de sono e ${melhorDia.atividade_fisica_minutos}min de exercício.`;

    const sonoUltimosDias = historicoData.slice(0, 3).reduce((acc, item) => acc + (item.horas_sono || 0), 0) / Math.min(3, historicoData.length);
    const sonoPrimeirosDias = historicoData.slice(-3).reduce((acc, item) => acc + (item.horas_sono || 0), 0) / Math.min(3, historicoData.length);
    
    const tendenciaSono = sonoUltimosDias > sonoPrimeirosDias ? 'aumentou' : sonoUltimosDias < sonoPrimeirosDias ? 'diminuiu' : 'permaneceu estável';
    document.getElementById('insightTendencias').textContent = historicoData.length < 6
        ? 'Complete pelo menos 6 dias para comparar dois grupos de 3 registros.'
        : `O tempo de sono registrado ${tendenciaSono} entre os dois grupos. Isso não mede qualidade do sono.`;

    const mediaSono = historicoData.reduce((acc, item) => acc + (item.horas_sono || 0), 0) / historicoData.length;
    document.getElementById('insightRecomendacoes').textContent =
        `Média registrada: ${mediaSono.toFixed(1)}h; meta pessoal: ${userProfile.meta_sono ?? 8}h. Compare seus registros com sua rotina.`;
}


async function logout() {
    try { await Health365Auth.signOut(); }
    catch (error) { notifications.error(error.message, 'Não foi possível sair'); }
}
