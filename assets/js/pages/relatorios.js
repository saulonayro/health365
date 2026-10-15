let userProfile = null;
let historicoData = [];
let charts = {};
let reportRequest = 0;
let nutritionReportError=false;
window.addEventListener('health365:calories-saved',event=>{if(userProfile && event.detail?.owner===userProfile.id)void carregarRelatorios();});
window.addEventListener('health365:exercise-saved', event => {
    if (userProfile && event.detail?.owner === userProfile.id) void carregarRelatorios();
});

window.addEventListener('health365:sleep-saved', event => {
    if (!userProfile || event.detail?.user_id !== userProfile.id) return;
    // Recalcular resumo e gráficos sem esperar encerramento ou reload.
    void carregarRelatorios();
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

        await carregarRelatorios();

    } catch (error) {
        console.error('Erro ao carregar dados:', error);
        if (window.notifications) {
            notifications.error(error.message, 'Erro ao carregar dados');
        }
    }
}

async function carregarRelatorios() {
    if (!userProfile) return;
    const requestId = ++reportRequest;
    document.getElementById('report-load-status').textContent='Consultando registros…';

    const periodo = parseInt(document.getElementById('filtroPeriodo').value);
    
    
    const dataInicio = new Date();
    dataInicio.setDate(dataInicio.getDate() - (periodo - 1));
    const period=Health365Date.range(periodo,Health365Date.profileDate(userProfile));


    try {
        const { data, error } = await supabaseClient
            .from('metricas_diarias')
            .select('*')
            .eq('user_id', userProfile.id)
            .gte('data', period.from)
            .lte('data', period.to)
            .order('data', { ascending: true });

        if (requestId !== reportRequest) return;
        if (error) throw error;

        let food=[];nutritionReportError=false;
        try {food=await Health365Data.nutrition(supabaseClient,userProfile.id,period.from,period.to);}
        catch {if(requestId===reportRequest)nutritionReportError=true;}
        if(requestId!==reportRequest)return;
        historicoData = Health365Data.mergeNutrition(data||[],food);
        document.getElementById('report-load-status').textContent=nutritionReportError?'Alimentação indisponível. Atualize os relatórios; nenhum total calórico foi inferido.':'';




        atualizarResumoExecutivo();
        criarGraficos();
        if(nutritionReportError){document.getElementById('mediaAlimentacao').textContent='Indisponível';document.getElementById('melhorAlimentacao').textContent='Indisponível';}
        atualizarAnalises();
        atualizarRecomendacoes();

    } catch (error) {
        if (requestId !== reportRequest) return;
        console.error('Erro ao carregar relatórios:', error);
        if (window.notifications) {
            notifications.error(error.message, 'Erro ao carregar relatórios');
        }
        document.getElementById('report-load-status').textContent='Não foi possível atualizar os relatórios. Tente novamente.';
    }
}


function atualizarResumoExecutivo() {
    const periodo = document.getElementById('filtroPeriodo');
    const periodoTexto = periodo.options[periodo.selectedIndex].text;
    
    document.getElementById('periodoAnalisado').textContent = periodoTexto;
    document.getElementById('totalRegistros').textContent = `${historicoData.length} dias`;

    if (historicoData.length === 0) {
        document.getElementById('melhoresDias').textContent = 'Sem dados suficientes';
        document.getElementById('tendenciaGeral').textContent = 'Neutra';
        return;
    }

    
    const diasComPontuacao = historicoData.filter(row=>row.metric_registrada!==false).map(item => {
        const pontuacao = Health365Data.dayScore(item, userProfile);
        return {
            data: Health365Date.parse(item.data).toLocaleDateString('pt-BR'),
            pontuacao: pontuacao
        };
    });

    const melhorDia = diasComPontuacao.reduce((melhor, atual) => 
        !melhor || atual.pontuacao > melhor.pontuacao ? atual : melhor
    ,null);

    document.getElementById('melhoresDias').textContent = melhorDia?.data || 'Sem metas registradas';

   
    const metricHistory=historicoData.filter(row=>row.metric_registrada!==false);
    if(!metricHistory.length){document.getElementById('tendenciaGeral').textContent='Sem metas registradas';return;}
    if (metricHistory.length >= 3) {
        const primeiraMetade = metricHistory.slice(0, Math.floor(metricHistory.length / 2));
        const segundaMetade = metricHistory.slice(Math.floor(metricHistory.length / 2));
        
        const mediaPrimeira = calcularPontuacaoMedia(primeiraMetade);
        const mediaSegunda = calcularPontuacaoMedia(segundaMetade);
        
        const tendencia = mediaSegunda > mediaPrimeira ? 'Positiva' : 
                         mediaSegunda < mediaPrimeira ? 'Precisa de atenção' : 'Estável';
        
        document.getElementById('tendenciaGeral').textContent = tendencia;
    } else {
        document.getElementById('tendenciaGeral').textContent = 'Precisa de mais dados';
    }
}

function calcularPontuacaoMedia(dados) {
    const rows=dados.filter(row=>row.metric_registrada!==false);
    return rows.length ? rows.reduce((sum, row) => sum + Health365Data.dayScore(row, userProfile), 0) / rows.length : 0;
}


function criarGraficos() {
    destruirGraficosExistentes();
    
    if (historicoData.length === 0) {
        criarGraficosVazios();
        criarGraficoComparativo();
        aplicarFiltroMetrica();
        return;
    }

    criarGraficoCompleto();
    criarGraficosIndividuais();
    criarGraficoComparativo();
    aplicarFiltroMetrica();
}

function destruirGraficosExistentes() {
    Object.values(charts).forEach(chart => {
        if (chart) chart.destroy();
    });
    charts = {};
}

function criarGraficosVazios() {
    const ctx = document.getElementById('graficoCompleto').getContext('2d');
    charts.completo = new Chart(ctx, {
        type: 'line',
        data: {
            labels: ['Sem dados'],
            datasets: [{
                label: 'Sem dados disponíveis',
                data: [0],
                borderColor: '#2ecc71',
                backgroundColor: 'rgba(46, 204, 113, 0.1)',
                borderWidth: 2,
                fill: true
            }]
        },
        options: getChartOptions('Registre algumas métricas para ver os gráficos')
    });

    ['Sono', 'Alimentacao', 'Exercicio', 'Agua'].forEach(suffix => {
        document.getElementById('media' + suffix).textContent = '--';
        document.getElementById('melhor' + suffix).textContent = '--';
    });
    // Criar gráficos vazios para os individuais também
    ['Sono', 'Alimentacao', 'Exercicio', 'Agua'].forEach(nome => {
        const canvas = document.getElementById(`grafico${nome}`);
        if (canvas) {
            const ctx = canvas.getContext('2d');
            charts[nome.toLowerCase()] = new Chart(ctx, {
                type: 'line',
                data: {
                    labels: ['Sem dados'],
                    datasets: [{
                        label: 'Sem dados',
                        data: [0],
                        borderColor: '#bdc3c7',
                        backgroundColor: 'rgba(189, 195, 199, 0.1)',
                        borderWidth: 2,
                        fill: true
                    }]
                },
                options: getChartOptions(`Evolução do ${nome}`, true)
            });
        }
    });
}

function criarGraficoCompleto() {
    const labels = historicoData.map(item => 
        Health365Date.parse(item.data).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
    );

    const ctx = document.getElementById('graficoCompleto').getContext('2d');
    charts.completo = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Sono (% da meta)',
                    data: historicoData.map(item => item.metric_registrada===false?null:Math.min(100, (item.horas_sono || 0) /
                        Math.max(1, item.meta_sono_dia || userProfile?.meta_sono || 8) * 100)),
                    borderColor: '#3498db',
                    backgroundColor: 'rgba(52, 152, 219, 0.1)',
                    borderWidth: 2,
                    fill: true,
                    yAxisID: 'y'
                },
                {
                    label: 'Calorias registradas (kcal, sem meta)',
                    data: historicoData.map(item => item.calorias ?? null),
                    borderColor: '#2ecc71',
                    backgroundColor: 'rgba(46, 204, 113, 0.1)',
                    borderWidth: 2,
                    fill: true,
                    yAxisID: 'calories'
                },
                {
                    label: 'Exercício (% da meta)',
                    data: historicoData.map(item => item.metric_registrada===false?null:Math.min(100, (item.atividade_fisica_minutos || 0) /
                        Math.max(1, item.meta_exercicio_dia || userProfile?.meta_exercicio_minutos || 30) * 100)),
                    borderColor: '#e74c3c',
                    backgroundColor: 'rgba(231, 76, 60, 0.1)',
                    borderWidth: 2,
                    fill: true,
                    yAxisID: 'y'
                },
                { label: 'Hidratação (% da meta)', data: historicoData.map(item => item.metric_registrada===false?null:Math.min(100, (item.agua_ml || 0) /
                    Math.max(1, item.meta_agua_ml_dia || userProfile?.meta_agua_ml || Health365Data.waterGoalByWeight(userProfile?.peso)) * 100)),
                  borderColor: '#0ea5e9', backgroundColor: '#0ea5e920', yAxisID: 'y' }
            ]
        },
        options: {
            ...getChartOptions('Evolução de Todas as Métricas'),
            scales: {
                calories:{type:'linear',position:'right',beginAtZero:true,grid:{drawOnChartArea:false},title:{display:true,text:'Calorias registradas (kcal) · sem meta'}},
                y: {
                    type: 'linear',
                    display: true,
                    position: 'left',
                    title: {
                        display: true,
                        text: 'Progresso da meta (%)'
                    }
                }
            }
        }
    });
}

function criarGraficosIndividuais() {
    criarGraficoIndividual('sono', 'Sono', 'horas', '#3498db');
    criarGraficoIndividual('alimentacao', 'Calorias registradas', 'kcal', '#2ecc71');
    criarGraficoIndividual('exercicio', 'Exercício', 'minutos', '#e74c3c');
    criarGraficoIndividual('agua', 'Hidratação', 'mL', '#0ea5e9');
}

function criarGraficoIndividual(tipo, nome, unidade, cor) {
    const suffix = { sono: 'Sono', alimentacao: 'Alimentacao', exercicio: 'Exercicio', agua: 'Agua' }[tipo];
    const canvas = document.getElementById(`grafico${suffix}`);
    if (!canvas) {
        console.error(`Canvas não encontrado: grafico${nome.charAt(0).toUpperCase() + nome.slice(1)}`);
        return;
    }

    const labels = historicoData.map(item => 
        Health365Date.parse(item.data).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
    );

    let dados = [];
    let melhor = 0;
    let media = 0;

    switch(tipo) {
        case 'sono':
            dados = historicoData.map(item => item.horas_sono || 0);
            melhor = Math.max(...dados);
            media = dados.reduce((a, b) => a + b, 0) / dados.length;
            break;
        case 'alimentacao':
            dados = historicoData.map(item => item.calorias ?? null);
            { const present=dados.filter(value=>value!==null);
              melhor=present.length?`${Health365Data.kcalFormat(Math.min(...present))} a ${Health365Data.kcalFormat(Math.max(...present))}`:'Sem registro';
              media=Health365Data.summary(historicoData).food; }
            break;
        case 'exercicio':
            dados = historicoData.map(item => item.atividade_fisica_minutos || 0);
            melhor = Math.max(...dados);
            media = dados.reduce((a, b) => a + b, 0) / dados.length;
            break;
        case 'agua':
            dados = historicoData.map(item => item.agua_ml || 0);
            melhor = Math.max(...dados);
            media = dados.reduce((a, b) => a + b, 0) / dados.length;
            break;
    }


    if(tipo!=='alimentacao') {
        const field={sono:'horas_sono',exercicio:'atividade_fisica_minutos',agua:'agua_ml'}[tipo];
        dados=historicoData.map(item=>item.metric_registrada===false?null:(item[field]||0));
        const present=dados.filter(value=>value!==null);
        melhor=present.length?Math.max(...present):null;media=present.length?present.reduce((n,v)=>n+v,0)/present.length:null;
    }
    // ATUALIZAR AS ESTATÍSTICAS
    const mediaElement = document.getElementById(`media${suffix}`);
    const melhorElement = document.getElementById(`melhor${suffix}`);
    
    if (mediaElement && melhorElement) {
        if(media===null && tipo!=='alimentacao'){mediaElement.textContent='Sem registro';melhorElement.textContent='Sem registro';}
        else if (tipo === 'sono') {
            mediaElement.textContent = media.toFixed(1) + 'h';
            melhorElement.textContent = melhor.toFixed(1) + 'h';
        } else if (tipo === 'alimentacao') {
            mediaElement.textContent = nutritionReportError?'Indisponível':Health365Data.kcalFormat(media);
            melhorElement.textContent = nutritionReportError?'Indisponível':melhor;
        } else if (tipo === 'exercicio') {
            mediaElement.textContent = Math.round(media) + 'min';
            melhorElement.textContent = Math.round(melhor) + 'min';
        } else {
            mediaElement.textContent = Math.round(media) + ' mL';
            melhorElement.textContent = Math.round(melhor) + ' mL';
        }
    }

    // CRIAR O GRÁFICO
    const ctx = canvas.getContext('2d');
    
    // Destruir gráfico existente se houver
    if (charts[tipo]) {
        charts[tipo].destroy();
    }

    charts[tipo] = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: nome,
                data: dados,
                borderColor: cor,
                backgroundColor: cor + '20',
                borderWidth: 2,
                fill: true,
                tension: tipo==='alimentacao'?0:0.4,
                spanGaps:false
            }]
        },
        options: getChartOptions(`Evolução do ${nome}`, true)
    });
}

function criarGraficoComparativo() {
    const ctx = document.getElementById('graficoComparativo').getContext('2d');
    
    if (historicoData.length === 0) {
        charts.comparativo = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: ['Sem dados'],
                datasets: [{
                    label: 'Sem dados',
                    data: [0],
                    backgroundColor: '#bdc3c7'
                }]
            },
            options: getChartOptions('Complete alguns dias para ver comparações', true)
        });
        return;
    }
   
    const diasSemana = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    const dadosPorDia = {
        sono: Array(7).fill(0),
        alimentacao: Array(7).fill(0),
        exercicio: Array(7).fill(0),
        contagem: Array(7).fill(0),foodCount:Array(7).fill(0)
    };

    historicoData.forEach(item => {
        const dia = Health365Date.parse(item.data).getDay();
        if(item.metric_registrada!==false){dadosPorDia.sono[dia] += item.horas_sono || 0;dadosPorDia.exercicio[dia] += item.atividade_fisica_minutos || 0;dadosPorDia.contagem[dia]++;}
        if(item.calorias!==null && item.calorias!==undefined){dadosPorDia.alimentacao[dia]+=item.calorias;dadosPorDia.foodCount[dia]++;}
    });


    const medias = {
        sono: dadosPorDia.sono.map((total, i) => 
            dadosPorDia.contagem[i] > 0 ? total / dadosPorDia.contagem[i] : null
        ),
        alimentacao: dadosPorDia.alimentacao.map((total, i) => 
            dadosPorDia.foodCount[i] > 0 ? total / dadosPorDia.foodCount[i] : null
        ),
        exercicio: dadosPorDia.exercicio.map((total, i) => 
            dadosPorDia.contagem[i] > 0 ? total / dadosPorDia.contagem[i] : 0
        )
    };

    charts.comparativo = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: diasSemana,
            datasets: [
                {
                    label: 'Sono (h)',
                    data: medias.sono,
                    backgroundColor: '#3498db',
                    borderColor: '#2980b9',
                    borderWidth: 1
                },
                {
                    label: 'Calorias (kcal, sem meta)',
                    data: medias.alimentacao,
                    backgroundColor: '#2ecc71',
                    borderColor: '#27ae60',yAxisID:'calories',
                    borderWidth: 1
                },
                {
                    label: 'Exercício (min)',
                    data: medias.exercicio,
                    backgroundColor: '#e74c3c',
                    borderColor: '#c0392b',
                    borderWidth: 1
                }
            ]
        },
        options: {
            ...getChartOptions('Comparativo por Dia da Semana', true),
            scales: {
                calories:{position:'right',beginAtZero:true,grid:{drawOnChartArea:false},title:{display:true,text:'kcal · dias com registro'}},
                y: {
                    beginAtZero: true,
                    title: {
                        display: true,
                        text: 'Valores'
                    }
                }
            }
        }
    });
}

function getChartOptions(title, isSmall = false) {
    const baseOptions = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            title: {
                display: true,
                text: title,
                font: {
                    size: isSmall ? 14 : 16,
                    weight: 'bold'
                },
                padding: isSmall ? 10 : 20
            },
            legend: {
                display: true,
                position: 'top',
                labels: {
                    boxWidth: 12,
                    font: {
                        size: isSmall ? 11 : 12
                    },
                    padding: isSmall ? 10 : 15
                }
            }
        },
        scales: {
            x: {
                grid: {
                    display: false
                },
                ticks: {
                    font: {
                        size: isSmall ? 10 : 11
                    },
                    maxRotation: 45
                }
            },
            y: {
                beginAtZero: true,
                grid: {
                    color: 'rgba(0,0,0,0.1)'
                },
                ticks: {
                    font: {
                        size: isSmall ? 10 : 11
                    }
                }
            }
        },
        interaction: {
            intersect: false,
            mode: 'index'
        },
        elements: {
            point: {
                radius: isSmall ? 2 : 3,
                hoverRadius: isSmall ? 4 : 6
            }
        },
        layout: {
            padding: isSmall ? 10 : 15
        }
    };

    return baseOptions;
}


function atualizarAnalises() {
    atualizarFrequenciaRegistros();
    atualizarConsistenciaMetas();
    atualizarProgressoTempo();
    atualizarPadroesIdentificados();
}

function atualizarFrequenciaRegistros() {
    const periodo = parseInt(document.getElementById('filtroPeriodo').value);
    const percentual = historicoData.length / periodo * 100;
    
    document.getElementById('frequenciaRegistros').textContent = 
        `Você registrou dados em ${historicoData.length} de ${periodo} dias (${Math.round(percentual)}%)`;
    
    document.getElementById('progressFrequencia').style.width = `${percentual}%`;
    document.getElementById('percentualFrequencia').textContent = `${Math.round(percentual)}%`;
}

function atualizarConsistenciaMetas() {
    if (historicoData.length === 0) {
        document.getElementById('consistenciaMetas').textContent = 'Sem dados suficientes';
        document.getElementById('progressConsistencia').style.width = '0%';
        document.getElementById('percentualConsistencia').textContent = '0%';
        return;
    }

    const diasConsistentes = calcularDiasConsistentes();

    const metricCount=historicoData.filter(row=>row.metric_registrada!==false).length;
    const percentual = metricCount?diasConsistentes / metricCount * 100:0;
    
    document.getElementById('consistenciaMetas').textContent = 
        `${diasConsistentes} de ${historicoData.filter(row=>row.metric_registrada!==false).length} dias com metas de sono, exercício e hidratação atingidas. Alimentação não tem meta.`;
    
    document.getElementById('progressConsistencia').style.width = `${percentual}%`;
    document.getElementById('percentualConsistencia').textContent = `${Math.round(percentual)}%`;
}

function atualizarProgressoTempo() {
    const metricHistory=historicoData.filter(row=>row.metric_registrada!==false);
    if (metricHistory.length < 2) {
        document.getElementById('progressoTempo').textContent = 'Precisa de mais dados para análise';
        document.getElementById('indicadorProgresso').innerHTML = 
            '<span class="trend-arrow">→</span><span class="trend-text">Neutro</span>';
        return;
    }

    const primeiraMetade = metricHistory.slice(0, Math.floor(metricHistory.length / 2));
    const segundaMetade = metricHistory.slice(Math.floor(metricHistory.length / 2));
    
    const pontuacaoInicial = calcularPontuacaoMedia(primeiraMetade);
    const pontuacaoFinal = calcularPontuacaoMedia(segundaMetade);
    
    const diferenca = pontuacaoFinal - pontuacaoInicial;
    if (pontuacaoInicial === 0) {
        document.getElementById('progressoTempo').textContent = pontuacaoFinal > 0 ? 'Novos registros positivos; base inicial zero, sem comparação percentual.' : 'Sem variação no período.';
        document.getElementById('indicadorProgresso').textContent = pontuacaoFinal > 0 ? '↗ Novos registros' : '→ Estável';
        return;
    }
    const percentualMudanca = (diferenca / pontuacaoInicial) * 100;

    let tendencia = '';
    if (Math.abs(percentualMudanca) < 5) {
        tendencia = 'Estável';
        document.getElementById('indicadorProgresso').innerHTML = 
            '<span class="trend-arrow">→</span><span class="trend-text">Estável</span>';
    } else if (percentualMudanca > 0) {
        tendencia = 'Melhorando';
        document.getElementById('indicadorProgresso').innerHTML = 
            '<span class="trend-arrow up">↗</span><span class="trend-text">Melhorando</span>';
    } else {
        tendencia = 'Precisa de atenção';
        document.getElementById('indicadorProgresso').innerHTML = 
            '<span class="trend-arrow down">↘</span><span class="trend-text">Precisa de atenção</span>';
    }

    document.getElementById('progressoTempo').textContent = 
        `Seu progresso em sono, exercício e água indica: ${tendencia.toLowerCase()} (${Math.abs(percentualMudanca).toFixed(1)}% de variação). Calorias não entram nesta comparação.`;
}

function atualizarPadroesIdentificados() {
    const listaPadroes = document.getElementById('listaPadroes');
    listaPadroes.innerHTML = '';

    if (historicoData.length < 5) {
        document.getElementById('padroesIdentificados').textContent = 
            'Complete pelo menos 5 dias de registros para identificar padrões';
        return;
    }

    document.getElementById('padroesIdentificados').textContent = 
        `Analisando ${historicoData.length} dias de dados`;

    const padroes = identificarPadroes();
    
    padroes.forEach(padrao => {
        const item = document.createElement('div');
        item.className = 'padrao-item';
        item.innerHTML = `
            <span class="padrao-icon">•</span>
            <span>${padrao}</span>
        `;
        listaPadroes.appendChild(item);
    });

    if (padroes.length === 0) {
        listaPadroes.innerHTML = `
            <div class="padrao-item">
                <span class="padrao-icon">•</span>
                <span>Padrões consistentes não identificados. Continue registrando!</span>
            </div>
        `;
    }
}

function identificarPadroes() {
    const padroes = [];
    const metricHistory=historicoData.filter(row=>row.metric_registrada!==false);

    
    const diasFimSemana = metricHistory.filter(item => {
        const dia = Health365Date.parse(item.data).getDay();
        return dia === 0 || dia === 6; 
    });

    const diasSemana = metricHistory.filter(item => {
        const dia = Health365Date.parse(item.data).getDay();
        return dia >= 1 && dia <= 5; 
    });

    if (diasFimSemana.length > 0 && diasSemana.length > 0) {
        const mediaSonoFimSemana = diasFimSemana.reduce((acc, item) => acc + (item.horas_sono || 0), 0) / diasFimSemana.length;
        const mediaSonoSemana = diasSemana.reduce((acc, item) => acc + (item.horas_sono || 0), 0) / diasSemana.length;
        
        if (mediaSonoFimSemana - mediaSonoSemana > 1) {
            padroes.push(`Você dorme ${(mediaSonoFimSemana - mediaSonoSemana).toFixed(1)}h mais nos fins de semana`);
        }
    }

   
    const diasComExercicio = metricHistory.filter(item => (item.atividade_fisica_minutos || 0) > 0).length;
    const percentualExercicio = metricHistory.length?diasComExercicio / metricHistory.length * 100:null;
    
    if (percentualExercicio >= 80) {
        padroes.push('Excelente consistência nos exercícios!');
    } else if (percentualExercicio!==null && percentualExercicio <= 30) {
        padroes.push('Oportunidade para aumentar a frequência de exercícios');
    }

    const food=Health365Data.summary(historicoData);
    if(food.foodDays)padroes.push(`Dias com calorias registradas: ${food.foodDays}. Origem manual: ${food.manualMeals}; estimativa Prisma: ${food.estimatedMeals}. Isto não mede qualidade alimentar.`);

    return padroes;
}

function atualizarRecomendacoes() {
    if (historicoData.length === 0) {
        document.getElementById('recomendacaoSono').textContent = 'Registre alguns dados de sono para receber recomendações';
        document.getElementById('recomendacaoAlimentacao').textContent = nutritionReportError?'Alimentação indisponível. Atualize os relatórios.':'Sem registro calórico confirmado. Não há meta calórica.';
        document.getElementById('recomendacaoExercicio').textContent = 'Registre exercícios para receber recomendações';
        document.getElementById('recomendacaoAgua').textContent = 'Registre seu consumo de água para acompanhar a meta pessoal';
        return;
    }
    if(!historicoData.some(row=>row.metric_registrada!==false)){
        atualizarRecomendacaoAlimentacao();
        for(const id of ['recomendacaoSono','recomendacaoExercicio','recomendacaoAgua'])document.getElementById(id).textContent='Sem registro confirmado desta métrica no período. Calorias não preenchem outras métricas.';
        return;
    }

    atualizarRecomendacaoSono();
    atualizarRecomendacaoAlimentacao();
    atualizarRecomendacaoExercicio();
    atualizarRecomendacaoAgua();
}

function atualizarRecomendacaoSono() {
    const mean = Health365Data.summary(historicoData).sleep;
    const goal = Health365Data.number(userProfile?.meta_sono, 8);
    document.getElementById('recomendacaoSono').textContent =
        `Média registrada: ${mean.toFixed(1)}h; meta pessoal: ${goal}h. ` +
        'Compare com sua rotina; este resumo não avalia qualidade do sono nem substitui orientação profissional.';
}

function atualizarRecomendacaoAlimentacao() {
    const food=Health365Data.summary(historicoData);
    document.getElementById('recomendacaoAlimentacao').textContent = nutritionReportError?'Calorias indisponíveis. Atualize os relatórios.':
      `${food.foodDays?`${Health365Data.kcalFormat(food.foodTotal)} no período; média ${Health365Data.kcalFormat(food.food)}. Dias com registro: ${food.foodDays}. Origem manual: ${food.manualMeals}; estimativa Prisma: ${food.estimatedMeals}.`:'Sem registro calórico confirmado.'} Não há meta calórica, recomendação de restrição ou avaliação da qualidade da dieta. Para necessidades individuais, procure nutricionista ou médico nutrólogo.`;
}

function atualizarRecomendacaoExercicio() {
    const metricHistory=historicoData.filter(row=>row.metric_registrada!==false);
    const mediaExercicio = Health365Data.summary(historicoData).exercise;
    const diasAtivos = metricHistory.filter(item => (item.atividade_fisica_minutos || 0) > 0).length;
    const percentualAtivos = metricHistory.length?diasAtivos / metricHistory.length * 100:0;

    let recomendacao = '';
    
    if (mediaExercicio < 20) {
        recomendacao = 'Tente incluir 10-15 minutos de caminhada diária para começar.';
    } else if (mediaExercicio < (userProfile?.meta_exercicio_minutos || 30)) {
        recomendacao = 'Bom! Tente aproximar a média diária da meta definida no seu perfil.';
    } else {
        recomendacao = 'Excelente nível de atividade! Mantenha a variedade de exercícios.';
    }

    if (percentualAtivos < 50) {
        recomendacao += ' Foque na consistência - mesmo atividades curtas diárias fazem diferença.';
    }

    document.getElementById('recomendacaoExercicio').textContent = recomendacao;
}

function atualizarRecomendacaoAgua() {
    const mediaAgua = Health365Data.summary(historicoData).water;
    const metaAgua = Health365Data.number(userProfile?.meta_agua_ml, Health365Data.waterGoalByWeight(userProfile?.peso));
    const percentual = Math.round(Math.min(100, mediaAgua / Math.max(1, metaAgua) * 100));
    document.getElementById('recomendacaoAgua').textContent =
        `Média registrada: ${Math.round(mediaAgua)} mL/dia; meta pessoal: ${metaAgua} mL (${percentual}%). ` +
        'A meta é ajustável e não substitui orientação profissional.';
}

function aplicarFiltroMetrica() {
    const type = document.getElementById('filtroMetrica').value;
    const suffixes = { sono: 'Sono', alimentacao: 'Alimentacao', exercicio: 'Exercicio', agua: 'Agua' };
    for (const [key, suffix] of Object.entries(suffixes)) {
        document.getElementById('grafico' + suffix).closest('.grafico-container').hidden = type !== 'todas' && type !== key;
    }
    const names = ['sono', 'alimentacao', 'exercicio', 'agua'];
    if (charts.completo && historicoData.length) {
        charts.completo.data.datasets.forEach((dataset, index) => { dataset.hidden = type !== 'todas' && type !== names[index]; });
        charts.completo.update();
    }
}
function atualizarGraficos() { aplicarFiltroMetrica(); }


function exportarRelatorio() {
    if (historicoData.length === 0) {
        if (window.notifications) {
            notifications.warning('Não há dados para exportar', 'Exportação');
        }
        return;
    }

    const periodo = document.getElementById('filtroPeriodo').options[document.getElementById('filtroPeriodo').selectedIndex].text;
    const dataAtual = new Date().toLocaleDateString('pt-BR');
    
    let conteudo = `RELATÓRIO HEALTH365\n`;
    conteudo += `Período: ${periodo}\n`;
    conteudo += `Data de geração: ${dataAtual}\n`;
    conteudo += `Total de dias analisados: ${historicoData.length}\n\n`;
    
   
    const mediaSono = Health365Data.summary(historicoData).sleep;
    const mediaExercicio = Health365Data.summary(historicoData).exercise;
    const mediaAgua = Health365Data.summary(historicoData).water;
    
    conteudo += `ESTATÍSTICAS:\n`;
    conteudo += `• Média de sono: ${mediaSono.toFixed(1)} horas\n`;
    conteudo += `• Média de exercício: ${Math.round(mediaExercicio)} minutos\n`;
    conteudo += `• Média de água: ${Math.round(mediaAgua)} mL\n`;
    const food=Health365Data.summary(historicoData);
    conteudo += `• Calorias: ${nutritionReportError?'indisponíveis':`${Health365Data.kcalFormat(food.foodTotal)} somadas; média ${Health365Data.kcalFormat(food.food)} em ${food.foodDays} dias com registro; ${food.manualMeals} refeições manuais, ${food.estimatedMeals} estimadas pela Prisma`}. Sem meta calórica.\n`;
    conteudo += `• Dias consistentes: ${calcularDiasConsistentes()} de ${historicoData.length}\n\n`;
    
    conteudo += `RECOMENDAÇÕES:\n`;
    conteudo += `• Sono: ${document.getElementById('recomendacaoSono').textContent}\n`;
    conteudo += `• Alimentação: ${document.getElementById('recomendacaoAlimentacao').textContent}\n`;
    conteudo += `• Exercício: ${document.getElementById('recomendacaoExercicio').textContent}\n`;
    conteudo += `• Hidratação: ${document.getElementById('recomendacaoAgua').textContent}\n`;

    
    const blob = new Blob([conteudo], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `relatorio-health365-${dataAtual.replace(/\//g, '-')}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    if (window.notifications) {
        notifications.success('Download solicitado. Confira os arquivos baixados.', 'Exportação');
    }
}

function calcularDiasConsistentes() {
    return historicoData.filter(item => Health365Data.consistent(item, userProfile)).length;
}

async function logout() {
    try { await Health365Auth.signOut(); }
    catch (error) { notifications.error(error.message, 'Não foi possível sair'); }
}
