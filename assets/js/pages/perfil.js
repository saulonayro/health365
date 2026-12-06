
let profileAtual = null;
let showPrivateMeasures = false;
let salvandoEdicao = false;
let metricaPerfilHoje = null;
let profileGuard = null;
let profileRead = 0;
let profileSleepRevision = 0;
let confirmedProfileSleep = null;
let nutritionProfile=null;
window.addEventListener('health365:calories-saved',event=>{if(profileAtual && event.detail?.owner===profileAtual.id)void carregarPerfil();});
window.addEventListener('health365:exercise-saved', event => {
    if (profileAtual && event.detail?.owner === profileAtual.id) void carregarPerfil();
});

async function carregarPerfil() {
    const request = ++profileRead;
    try {
        const context = await Health365Auth.requireProfile();
        if (!context || request !== profileRead) return;
        if (profileAtual?.id !== context.user.id) { confirmedProfileSleep = null; showPrivateMeasures = false; }
        profileAtual = context.profile;
        const date = Health365Date.localDate();
        const revision = profileSleepRevision;
        const { data: metric, error } = await supabaseClient.from('metricas_diarias').select('*')
            .eq('user_id', context.user.id).eq('data', date).maybeSingle();
        if (request !== profileRead || profileAtual?.id !== context.user.id || date !== Health365Date.localDate()) return;
        if (error) throw error;
        let food;
        try {const foodDate=Health365Date.profileDate(context.profile);food=await Health365Data.nutrition(supabaseClient,context.user.id,foodDate,foodDate);}
        catch {food=null;}
        if(request!==profileRead || profileAtual?.id!==context.user.id || date!==Health365Date.localDate())return;
        nutritionProfile=food===null?undefined:food[0]||null;
        const latest = revision !== profileSleepRevision && confirmedProfileSleep?.data === date ? confirmedProfileSleep : null;
        processarDadosPerfil(profileAtual, latest ? { ...metric, horas_sono: latest.horas_sono } : metric);
    } catch (error) {
        mostrarMensagemErro();
        notifications.error(error.message, 'Erro ao carregar perfil');
    }
}

window.addEventListener('health365:sleep-saved', event => {
    const row = event.detail;
    if (!profileAtual || row?.user_id !== profileAtual.id || row.data !== Health365Date.localDate()) return;
    confirmedProfileSleep = row;
    profileSleepRevision++;
    // A confirmação de sono não pode retroceder água ou outras métricas.
    metricaPerfilHoje = { ...metricaPerfilHoje, horas_sono: row.horas_sono };
    document.getElementById('sonoHoje').textContent = row.horas_sono + 'h';
});

function processarDadosPerfil(perfil, metricaHoje) {
    profileAtual = perfil;
    metricaPerfilHoje = metricaHoje;
    const idade = perfil.data_nascimento ? 
        Health365Date.age(perfil.data_nascimento) : 
        null;

    const imc = perfil.altura && perfil.peso ? 
        (perfil.peso / ((perfil.altura / 100) ** 2)).toFixed(1) : 
        null;

    const dataNascimentoFormatada = perfil.data_nascimento ? 
        Health365Date.parse(perfil.data_nascimento).toLocaleDateString('pt-BR') : 
        'Não informada';

    atualizarInterface(perfil, idade, imc, dataNascimentoFormatada, metricaHoje);
}

const camposEdicao = {
    nome: 'editNome', data_nascimento: 'editDataNascimento', genero: 'editGenero', cidade: 'editCidade',
    tipo_sanguineo: 'editTipoSanguineo', altura: 'editAltura', peso: 'editPeso', meta_sono: 'editMetaSono',
    meta_exercicio_minutos: 'editMetaExercicio',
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
    Health365FormFields.clear(document.getElementById('profileEditForm'));
    Health365FormFields.status(document.getElementById('profileEditForm'), '');
    profileGuard.clean();
    modal.showModal();
    document.getElementById('editNome').focus();
}

function fecharEditorPerfil(confirmed = false) {
    if (salvandoEdicao) return;
    const close = () => { profileGuard.clean(); document.getElementById('profileEditModal').close(); };
    if (confirmed === true) close(); else profileGuard.request(close);
}

async function salvarEdicaoPerfil(event) {
    event.preventDefault();
    if (salvandoEdicao || !profileAtual) return;
    const form = event.currentTarget;
    if (!Health365FormFields.validate(form)) { Health365FormFields.status(form, 'Revise os campos indicados antes de salvar.'); return; }
    const button = form.querySelector('.profile-edit-save');
    const originalText = button.textContent;
    salvandoEdicao = true;
    Health365FormFields.busy(form, true);
    form.querySelectorAll('[data-close-profile-editor]').forEach(control => { control.disabled = true; });
    document.querySelector('.profile-edit-close').disabled = true;
    Health365FormFields.status(form, 'Salvando suas alterações…');
    button.textContent = 'Salvando...';
    try {
        const user = await Health365FormFields.request(() => Health365Auth.currentUser());
        if (!user || user.id !== profileAtual.id) { Health365FormFields.status(form, 'Sua sessão mudou. Recarregue a página antes de salvar.'); return; }
        const values = Object.fromEntries(Object.entries(camposEdicao).map(([campo, id]) => [campo, document.getElementById(id).value]));
        const payload = Health365Data.profilePayload(values);
        const { data, error } = await Health365FormFields.request(signal => supabaseClient.from('profiles').update(payload).eq('id', user.id).select('*').single().abortSignal(signal));
        if (error) throw error;
        if (!data || data.id !== user.id) throw new Error('Resultado não confirmado');
        const current = await Health365FormFields.request(() => Health365Auth.currentUser());
        if (current?.id !== user.id) { Health365FormFields.status(form, 'Sua sessão mudou. Recarregue a página antes de continuar.'); return; }
        processarDadosPerfil(data, metricaPerfilHoje);
        document.getElementById('profileSaveStatus').textContent = 'Perfil e metas atualizados.';
        salvandoEdicao = false;
        fecharEditorPerfil(true);
    } catch (error) {
        Health365FormFields.status(form, 'Não foi possível confirmar o salvamento. Suas alterações foram mantidas; confira a conexão antes de tentar novamente.');
    } finally {
        salvandoEdicao = false;
        Health365FormFields.busy(form, false);
        form.querySelectorAll('[data-close-profile-editor]').forEach(control => { control.disabled = false; });
        document.querySelector('.profile-edit-close').disabled = false;
        button.textContent = originalText;
    }
}

function atualizarInterface(perfil, idade, imc, dataNascimento, metricaHoje) {
    document.getElementById('nomeUsuario').textContent = perfil.nome || 'Usuário';
    document.getElementById('bioUsuario').textContent = perfil.bio || 'Adicione uma biografia para personalizar seu perfil.';

    const fotoPerfil = document.getElementById('fotoPerfil');
    fotoPerfil.onerror = function() { this.onerror = null; this.src = '../assets/icons/avatar.svg'; };
    void Health365Data.showAvatar(fotoPerfil,perfil.foto_url,perfil.id);

    document.getElementById('idadeStat').textContent = idade ? idade + ' anos' : '--';
    renderPrivateMeasures(perfil, imc);

    const horasSono = metricaHoje?.horas_sono ?? 0;
    const atividadeFisica = metricaHoje?.atividade_fisica_minutos ?? 0;
    const waterMl = metricaHoje?.agua_ml ?? 0;

    document.getElementById('metaSono').textContent = perfil.meta_sono ? perfil.meta_sono + 'h / noite' : '8h / noite';
    document.getElementById('metaAlimentacao').textContent = nutritionProfile===undefined?'Indisponível':Health365Data.kcalFormat(nutritionProfile?.calorias);

    document.getElementById('infoNome').textContent = perfil.nome || 'Não informado';
    document.getElementById('infoNascimento').textContent = dataNascimento;
    document.getElementById('infoGenero').textContent = formatarGenero(perfil.genero);
    document.getElementById('infoCidade').textContent = perfil.cidade || 'Não informada';
    document.getElementById('infoSono').textContent = perfil.meta_sono ? perfil.meta_sono + 'h / noite' : '8h / noite';
    document.getElementById('infoAlimentacao').textContent = 'Registro de calorias, sem meta alimentar';
    document.getElementById('infoWater').textContent = (perfil.meta_agua_ml || Health365Data.waterGoalByWeight(perfil.peso)) + ' mL/dia';
    document.getElementById('infoCompleto').textContent = perfil.perfil_completo ? 'Sim' : 'Não';

    document.getElementById('sonoHoje').textContent = horasSono + 'h';
    document.getElementById('alimentacaoHoje').textContent = nutritionProfile===undefined?'Indisponível':Health365Data.kcalFormat(nutritionProfile?.calorias);
    document.getElementById('alimentacaoHoje').title=Health365Data.nutritionCaption(nutritionProfile);
    document.getElementById('exercicioHoje').textContent = atividadeFisica + 'min';
    document.getElementById('waterHoje').textContent = waterMl + ' mL';
    if(!metricaHoje)for(const id of ['sonoHoje','exercicioHoje','waterHoje'])document.getElementById(id).textContent='Sem registro';
}

function renderPrivateMeasures(perfil, imc) {
    const toggle = document.getElementById('profile-sensitive-toggle');
    toggle.setAttribute('aria-pressed', String(showPrivateMeasures));
    toggle.textContent = showPrivateMeasures ? 'Ocultar altura, peso e tipo sanguíneo' : 'Mostrar altura, peso e tipo sanguíneo';
    document.getElementById('alturaStat').textContent = showPrivateMeasures && perfil.altura ? perfil.altura + ' cm' : 'Oculto';
    document.getElementById('pesoStat').textContent = showPrivateMeasures && perfil.peso ? perfil.peso + ' kg' : 'Oculto';
    document.getElementById('imcValor').textContent = showPrivateMeasures && imc ? imc : 'Oculto';
    document.getElementById('tipoSanguineo').textContent = showPrivateMeasures && perfil.tipo_sanguineo ? formatarTipoSanguineo(perfil.tipo_sanguineo) : 'Oculto';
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
    showPrivateMeasures = false;
    document.getElementById('profile-sensitive-toggle').setAttribute('aria-pressed', 'false');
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
        await Health365Data.showAvatar(document.getElementById('fotoPerfil'),uploaded.url,user.id);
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
    document.getElementById('profile-sensitive-toggle').addEventListener('click', () => {
        if (!profileAtual) return;
        showPrivateMeasures = !showPrivateMeasures;
        const imc = profileAtual.altura && profileAtual.peso ? (profileAtual.peso / ((profileAtual.altura / 100) ** 2)).toFixed(1) : null;
        renderPrivateMeasures(profileAtual, imc);
    });
    
    const inputFoto = document.getElementById('fotoInput');
    inputFoto.accept = 'image/jpeg,image/png,image/webp';
    inputFoto.addEventListener('change', uploadFoto);

    const trocarFotoBtn = document.querySelector('.trocar-foto');
    
    if (trocarFotoBtn) {
        trocarFotoBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            inputFoto.click();
        });
    }

    const btnEditar = document.querySelector('.btn-editar');
    if (btnEditar) {
        btnEditar.addEventListener('click', abrirEditorPerfil);
    }

    profileGuard = Health365FormFields.protect(document.getElementById('profileEditForm'));
    document.querySelectorAll('[data-close-profile-editor]').forEach(button => button.addEventListener('click', () => fecharEditorPerfil()));
    document.getElementById('profileEditForm').addEventListener('submit', salvarEdicaoPerfil);
    const modal = document.getElementById('profileEditModal');
    modal.addEventListener('cancel', event => { event.preventDefault(); fecharEditorPerfil(); });
    modal.addEventListener('close', () => document.querySelector('.btn-editar').focus());

    const btnRelatorios = document.querySelector('.btn-relatorios');
    if (btnRelatorios) {
        btnRelatorios.addEventListener('click', () => {
            window.location.href = 'relatorios.html';
        });
    }

});
