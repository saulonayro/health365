let currentStep = 1;
let fotoFile = null;
let uploadedAvatar = null;
let isEditing = false;
let loadedUser = null;
let savingProfile = false;
let waterGoalManuallyEdited = false;

document.addEventListener('DOMContentLoaded', async () => {
    setupEventListeners();
    document.getElementById('submitBtn').disabled = true;
    document.getElementById('dataNascimento').max = Health365Date.localDate();
    try {
        loadedUser = await Health365Auth.requireUser();
        if (!loadedUser) return;
        const profile = await Health365Auth.profile(loadedUser.id);
        if (profile) {
            isEditing = profile.perfil_completo === true;
            preencherFormulario(profile);
        }
        if (isEditing) {
            document.getElementById('onboardingTitle').textContent = 'Editar Perfil';
            document.getElementById('onboardingSubtitle').textContent = 'Atualize suas informações';
            document.getElementById('submitBtn').textContent = 'Salvar Alterações';
        }
        document.getElementById('submitBtn').disabled = false;
    } catch (error) {
        loadedUser = null;
        notifications.error(error.message, 'Não foi possível carregar seu perfil');
    }
});

const profileFields = {
    nome: 'nomeCompleto', data_nascimento: 'dataNascimento', genero: 'genero', altura: 'altura', peso: 'peso',
    meta_sono: 'metaSono', meta_alimentacao: 'metaAlimentacao', meta_exercicio_minutos: 'metaExercicio',
    meta_agua_ml: 'metaAgua', tipo_sanguineo: 'tipoSanguineo', cidade: 'cidade', bio: 'bio'
};

function preencherFormulario(profile) {
    for (const [field, id] of Object.entries(profileFields)) {
        if (profile[field] !== null && profile[field] !== undefined) document.getElementById(id).value = profile[field];
    }
    // O banco fornece um valor padrão ao perfil recém-criado. Enquanto o
    // onboarding não foi concluído, ele ainda é uma sugestão e deve acompanhar
    // o peso; depois disso, preservamos a escolha editável do usuário.
    if (profile.perfil_completo === true && profile.meta_agua_ml !== null && profile.meta_agua_ml !== undefined) {
        waterGoalManuallyEdited = true;
    } else {
        waterGoalManuallyEdited = false;
        updateSuggestedWaterGoal();
    }
    if (profile.foto_url) document.getElementById('photoPreview').src = profile.foto_url;
}

function setupEventListeners() {
    document.getElementById('fotoInput').addEventListener('change', handlePhotoUpload);
    document.getElementById('onboardingForm').addEventListener('submit', handleFormSubmit);
    document.getElementById('peso').addEventListener('input', updateSuggestedWaterGoal);
    document.getElementById('metaAgua').addEventListener('input', () => { waterGoalManuallyEdited = true; });
}

function updateSuggestedWaterGoal() {
    if (waterGoalManuallyEdited) return;
    const weight = Number(document.getElementById('peso').value);
    document.getElementById('metaAgua').value = Number.isFinite(weight) && weight >= 30 && weight <= 300
        ? Health365Data.waterGoalByWeight(weight)
        : '';
}

function showStep(step) {
    if (![1, 2, 3].includes(step) || savingProfile) return;
    document.getElementById('step' + currentStep).classList.remove('active');
    document.getElementById('step' + step).classList.add('active');
    currentStep = step;
    document.getElementById('progress').style.width = (step / 3 * 100) + '%';
}
function nextStep(step) { if (validarPassoAtual(currentStep)) showStep(step); }
function prevStep(step) { showStep(step); }

function validarPassoAtual(step) {
    const inputs = document.querySelectorAll('#step' + step + ' input, #step' + step + ' select, #step' + step + ' textarea');
    for (const input of inputs) {
        if (!input.checkValidity() || (input.required && !input.value.trim())) {
            showStep(step);
            input.reportValidity();
            notifications.warning('Confira o campo: ' + (input.labels?.[0]?.textContent || input.id));
            input.focus();
            return false;
        }
    }
    return true;
}

function handlePhotoUpload(event) {
    if (savingProfile) return;
    const file = event.target.files[0];
    if (!file) return;
    try {
        Health365Data.validateAvatar(file);
        fotoFile = file;
        uploadedAvatar = null;
        const url = URL.createObjectURL(file);
        const preview = document.getElementById('photoPreview');
        preview.onload = preview.onerror = () => URL.revokeObjectURL(url);
        preview.src = url;
    } catch (error) {
        event.target.value = '';
        notifications.warning(error.message, 'Avatar');
    }
}

async function handleFormSubmit(event) {
    event.preventDefault();
    if (savingProfile || !loadedUser) return;
    for (const step of [1, 2, 3]) if (!validarPassoAtual(step)) return;
    const button = document.getElementById('submitBtn');
    const originalText = button.textContent;
    savingProfile = true;
    button.disabled = true;
    document.getElementById('fotoInput').disabled = true;
    button.textContent = 'Salvando...';
    try {
        const user = await Health365Auth.currentUser();
        if (!user || user.id !== loadedUser.id) throw new Error('A sessão mudou. Recarregue a página antes de salvar.');
        const values = Object.fromEntries(Object.entries(profileFields).map(([field, id]) => [field, document.getElementById(id).value]));
        const payload = { id: user.id, ...Health365Data.profilePayload(values) };
        if (fotoFile) {
            uploadedAvatar = uploadedAvatar || await Health365Data.uploadAvatar(user.id, fotoFile);
            payload.foto_url = uploadedAvatar.url;
        }
        const { error } = await supabaseClient.from('profiles').upsert(payload, { onConflict: 'id' }).select('id').single();
        if (error) throw error;
        // Métricas só são criadas quando o usuário faz um registro real no dashboard.
        notifications.success(isEditing ? 'Perfil atualizado!' : 'Perfil concluído!');
        window.location.href = 'dashboard.html';
    } catch (error) {
        notifications.error(error.message, 'Não foi possível confirmar o salvamento do perfil');
    } finally {
        savingProfile = false;
        button.disabled = false;
        document.getElementById('fotoInput').disabled = false;
        button.textContent = originalText;
    }
}
