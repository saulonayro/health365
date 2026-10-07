
let profileAtual = null;
let profileEmail = '';
let salvandoEdicao = false;

async function carregarPerfil() {
    try {
        const context = await Health365Auth.requireProfile();
        if (!context) return;
        const { data: metric, error } = await supabaseClient.from('metricas_diarias').select('*')
            .eq('user_id', context.user.id).eq('data', Health365Date.localDate()).maybeSingle();
        if (error) throw error;
        profileAtual = context.profile;
        profileEmail = context.user.email;
        processarDadosPerfil(profileAtual, profileEmail, metric);
    } catch (error) {
        mostrarMensagemErro();
        notifications.error(error.message, 'Erro ao carregar perfil');
    }
}

function processarDadosPerfil(perfil, email, metricaHoje) {
    profileAtual = perfil;
    profileEmail = email || profileEmail;
    const idade = perfil.data_nascimento ? 
        Health365Date.age(perfil.data_nascimento) : 
        null;

    const imc = perfil.altura && perfil.peso ? 
        (perfil.peso / ((perfil.altura / 100) ** 2)).toFixed(1) : 
        null;

    const dataNascimentoFormatada = perfil.data_nascimento ? 
        Health365Date.parse(perfil.data_nascimento).toLocaleDateString('pt-BR') : 
        'Não informada';

    atualizarInterface(perfil, idade, imc, email, dataNascimentoFormatada, metricaHoje);
}

const camposEdicao = {
    nome: 'editNome', data_nascimento: 'editDataNascimento', genero: 'editGenero', cidade: 'editCidade',
    tipo_sanguineo: 'editTipoSanguineo', altura: 'editAltura', peso: 'editPeso', meta_sono: 'editMetaSono',
    meta_alimentacao: 'editMetaAlimentacao', meta_exercicio_minutos: 'editMetaExercicio',
    meta_agua_ml: 'editMetaAgua', bio: 'editBio'
};

function preencherEditorPerfil() {
    if (!profileAtual) return;
    Object.entries(camposEdicao).forEach(([campo, id]) => {
        const input = document.getElementById(id);
        if (input) input.value = profileAtual[campo] ?? '';
    });
    document.getElementById('editDataNascimento').max = Health365Date.localDate();
}

function abrirEditorPerfil() {
    if (!profileAtual || salvandoEdicao) return;
    preencherEditorPerfil();
    const modal = document.getElementById('profileEditModal');
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    document.getElementById('editNome').focus();
}

function fecharEditorPerfil() {
    if (salvandoEdicao) return;
    document.getElementById('profileEditModal').hidden = true;
    document.body.style.overflow = '';
}

async function salvarEdicaoPerfil(event) {
    event.preventDefault();
    if (salvandoEdicao || !profileAtual) return;
    const form = event.currentTarget;
    if (!form.checkValidity()) {
        form.reportValidity();
        return;
    }
    const button = form.querySelector('.profile-edit-save');
    const originalText = button.textContent;
    salvandoEdicao = true;
    button.disabled = true;
    button.textContent = 'Salvando...';
    try {
        const user = await Health365Auth.currentUser();
        if (!user || user.id !== profileAtual.id) throw new Error('Sua sessão mudou. Recarregue a página antes de salvar.');
        const values = Object.fromEntries(Object.entries(camposEdicao).map(([campo, id]) => [campo, document.getElementById(id).value]));
        const payload = Health365Data.profilePayload(values);
        const { data, error } = await supabaseClient.from('profiles').update(payload).eq('id', user.id).select('*').single();
        if (error) throw error;
        const { data: metric, error: metricError } = await supabaseClient.from('metricas_diarias').select('*')
            .eq('user_id', user.id).eq('data', Health365Date.localDate()).maybeSingle();
        if (metricError) throw metricError;
        processarDadosPerfil(data, user.email || profileEmail, metric);
        notifications.success('Informações do perfil atualizadas.');
        fecharEditorPerfil();
    } catch (error) {
        notifications.error(error.message, 'Não foi possível salvar as alterações');
    } finally {
        salvandoEdicao = false;
        button.disabled = false;
        button.textContent = originalText;
    }
}

function atualizarInterface(perfil, idade, imc, email, dataNascimento, metricaHoje) {
    document.getElementById('nomeUsuario').textContent = perfil.nome || 'Usuário';
    document.getElementById('emailUsuario').textContent = email;
    document.getElementById('bioUsuario').textContent = perfil.bio || 'Adicione uma biografia para personalizar seu perfil.';

    const fotoPerfil = document.getElementById('fotoPerfil');
    fotoPerfil.onerror = function() { this.onerror = null; this.src = '../assets/icons/avatar.svg'; };
    fotoPerfil.src = perfil.foto_url || '../assets/icons/avatar.svg';

    document.getElementById('idadeStat').textContent = idade ? idade + ' anos' : '--';
    document.getElementById('alturaStat').textContent = perfil.altura ? perfil.altura + ' cm' : '--';
    document.getElementById('pesoStat').textContent = perfil.peso ? perfil.peso + ' kg' : '--';

    const horasSono = metricaHoje?.horas_sono ?? 0;
    const refeicoesSaudaveis = metricaHoje?.refeicoes_saudaveis ?? 0;
    const atividadeFisica = metricaHoje?.atividade_fisica_minutos ?? 0;
    const waterMl = metricaHoje?.agua_ml ?? 0;

    document.getElementById('metaSono').textContent = perfil.meta_sono ? perfil.meta_sono + 'h / noite' : '8h / noite';
    document.getElementById('metaAlimentacao').textContent = perfil.meta_alimentacao ? perfil.meta_alimentacao + '% saudável' : '90% saudável';
    document.getElementById('imcValor').textContent = imc ? imc : '--';
    document.getElementById('tipoSanguineo').textContent = perfil.tipo_sanguineo ? formatarTipoSanguineo(perfil.tipo_sanguineo) : '--';

    document.getElementById('infoNome').textContent = perfil.nome || 'Não informado';
    document.getElementById('infoNascimento').textContent = dataNascimento;
    document.getElementById('infoGenero').textContent = formatarGenero(perfil.genero);
    document.getElementById('infoCidade').textContent = perfil.cidade || 'Não informada';
    document.getElementById('infoSono').textContent = perfil.meta_sono ? perfil.meta_sono + 'h / noite' : '8h / noite';
    document.getElementById('infoAlimentacao').textContent = perfil.meta_alimentacao ? perfil.meta_alimentacao + '%' : '90%';
    document.getElementById('infoWater').textContent = (perfil.meta_agua_ml || Health365Data.waterGoalByWeight(perfil.peso)) + ' mL/dia';
    document.getElementById('infoCompleto').textContent = perfil.perfil_completo ? 'Sim' : 'Não';

    document.getElementById('sonoHoje').textContent = horasSono + 'h';
    document.getElementById('alimentacaoHoje').textContent = refeicoesSaudaveis + '/' + (metricaHoje?.refeicoes_total ?? 0) + ' refeições';
    document.getElementById('exercicioHoje').textContent = atividadeFisica + 'min';
    document.getElementById('waterHoje').textContent = waterMl + ' mL';
}

function formatarGenero(genero) {
    const generos = {
        'masculino': 'Masculino',
        'feminino': 'Feminino',
        'outro': 'Outro',
        'prefiro_nao_dizer': 'Prefiro não dizer'
    };
    return generos[genero] || 'Não informado';
}

function formatarTipoSanguineo(tipo) {
    const tipos = {
        'a_plus': 'A+',
        'a_minus': 'A-',
        'b_plus': 'B+',
        'b_minus': 'B-',
        'ab_plus': 'AB+',
        'ab_minus': 'AB-',
        'o_plus': 'O+',
        'o_minus': 'O-'
    };
    return tipos[tipo] || tipo || '--';
}

function mostrarMensagemErro() {
    document.getElementById('nomeUsuario').textContent = 'Erro ao carregar';
    document.getElementById('emailUsuario').textContent = 'Tente recarregar a página';
}

let uploadingPhoto = false;
async function uploadFoto(event) {
    const input = event.target;
    const file = input.files[0];
    if (!file || uploadingPhoto) return;
    uploadingPhoto = true;
    input.disabled = true;
    try {
        Health365Data.validateAvatar(file);
        const user = await Health365Auth.currentUser();
        if (!user) throw new Error('Entre novamente para atualizar o avatar.');
        const uploaded = await Health365Data.uploadAvatar(user.id, file);
        const { error } = await supabaseClient.from('profiles').update({ foto_url: uploaded.url })
            .eq('id', user.id).select('id').single();
        if (error) throw error;
        document.getElementById('fotoPerfil').src = uploaded.url;
        notifications.success('Foto de perfil atualizada!');
    } catch (error) {
        notifications.error(error.message, 'Não foi possível confirmar a alteração do avatar');
    } finally {
        uploadingPhoto = false;
        input.disabled = false;
        input.value = '';
    }
}
document.addEventListener('DOMContentLoaded', function() {

    carregarPerfil();
    
    const inputFoto = document.getElementById('fotoInput');
    inputFoto.accept = 'image/jpeg,image/png,image/webp';
    inputFoto.addEventListener('change', uploadFoto);

    const trocarFotoBtn = document.querySelector('.trocar-foto');
    const fotoContainer = document.querySelector('.foto-container');
    
    if (trocarFotoBtn) {
        trocarFotoBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            inputFoto.click();
        });
    }

    if (fotoContainer) {
        fotoContainer.addEventListener('click', (e) => {
            e.preventDefault();
            inputFoto.click();
        });
        fotoContainer.style.cursor = 'pointer';
    }

    const btnEditar = document.querySelector('.btn-editar');
    if (btnEditar) {
        btnEditar.addEventListener('click', abrirEditorPerfil);
    }

    document.querySelectorAll('[data-close-profile-editor]').forEach(button => button.addEventListener('click', fecharEditorPerfil));
    document.getElementById('profileEditForm').addEventListener('submit', salvarEdicaoPerfil);
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !document.getElementById('profileEditModal').hidden) fecharEditorPerfil();
    });

    const btnRelatorios = document.querySelector('.btn-relatorios');
    if (btnRelatorios) {
        btnRelatorios.addEventListener('click', () => {
            window.location.href = 'relatorios.html';
        });
    }

});
