import { WORKOUT_DAYS, createWorkoutRepository } from '../features/workout-plans.js';
import { readWorkoutImport } from '../features/workout-models.js';
import { returnToWorkoutWeek } from '../features/workout-routes.js';
import { readFileWorkout } from '../features/workout-file-draft.js';

async function boot() {
  const $ = id => document.getElementById(id);
  const form = $('workout-form'), fields = $('workout-fields'), status = $('workout-load-status');
  const helpers = window.Health365FormFields;
  const guard = helpers.protect(form);
  let user, repo, saved = new Map(), day = new Date().getDay(), busy = false, ready = false, uncertain = false, sequence = 0, rowSequence = 0;
  const queryDay = new URLSearchParams(location.search).get('dia');
  if (queryDay !== null && /^[0-6]$/.test(queryDay)) day = Number(queryDay);

  function updateControls() {
    fields.disabled = !ready || busy || uncertain;
    $('workout-reload').disabled = busy;
    $('workout-logout').disabled = !user || busy;
    $('workout-reset').disabled = !ready || busy || uncertain;
    const rest = $('workout-rest').checked;
    $('workout-kind').disabled = rest; $('workout-kind').required = !rest;
    $('workout-exercise-editor').hidden = rest;
    for (const input of $('workout-exercises').querySelectorAll('input')) {
      input.disabled = rest;
      input.required = !rest && input.dataset.workoutField !== 'carga_kg' && (input.type === 'text' || $('workout-kind').value === 'academia');
    }
    $('workout-add').disabled = $('workout-exercises').children.length >= 30;
  }
  function renderContext() {
    $('workout-date-label').textContent = WORKOUT_DAYS[day];
    $('workout-day').value = String(day);
    $('workout-cancel').href = `treinos.html?dia=${day}`;
    $('workout-day-title').textContent = saved.has(day) ? 'Editar treino' : 'Configurar este dia';
    document.title = `${WORKOUT_DAYS[day]} — Editar treino — Health365`;
  }
  function addExercise(value = { nome: '', series: '', repeticoes: '' }, focus = false) {
    if ($('workout-exercises').children.length >= 30) return;
    const row = document.createElement('div'); row.className = 'workout-exercise';
    const rowId = ++rowSequence;
    for (const [key, label, maximum] of [['nome','Exercício',120],['series','Séries',50],['repeticoes','Repetições',1000],['carga_kg','Carga (kg, opcional)',1000]]) {
      const wrapper = document.createElement('div'), input = document.createElement('input'), name = document.createElement('label');
      input.id = `workout-${rowId}-${key}`; input.dataset.workoutField = key; input.value = value[key] ?? '';
      input.type = key === 'nome' ? 'text' : 'number';
      if (key === 'nome') { input.minLength = 2; input.maxLength = maximum; } else { input.min = key === 'carga_kg' ? '0' : '1'; input.max = String(maximum); input.step = key === 'carga_kg' ? '0.01' : '1'; input.inputMode = key === 'carga_kg' ? 'decimal' : 'numeric'; }
      input.setAttribute('aria-describedby','workout-exercise-help'); name.htmlFor = input.id; name.textContent = label; wrapper.append(name,input); row.append(wrapper);
      input.addEventListener('input', () => { if (input.getAttribute('aria-invalid') === 'true') helpers.fieldError(input,''); });
    }
    const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'workout-button workout-remove'; remove.textContent = 'Remover';
    remove.setAttribute('aria-label', `Remover exercício ${$('workout-exercises').children.length + 1}`);
    remove.addEventListener('click', () => { row.remove(); updateControls(); $('workout-add').focus(); });
    row.append(remove); $('workout-exercises').append(row); updateControls();
    if (focus) row.querySelector('input').focus();
  }
  function populate() {
    const row = saved.get(day);
    form.reset(); helpers.clear(form); helpers.status(form,'');
    $('workout-title').value = row?.titulo ?? '';
    $('workout-kind').value = row?.tipo ?? ''; $('workout-rest').checked = row?.descanso ?? false;
    $('workout-exercises').replaceChildren();
    for (const exercise of row?.exercicios?.length ? row.exercicios : [{ nome: '', series: '', repeticoes: '' }]) addExercise(exercise);
    renderContext(); updateControls(); guard.clean();
    const url = new URL(location.href); url.searchParams.set('dia', String(day)); history.replaceState(null,'',url);
  }
  async function load() {
    if (busy) return;
    const current = ++sequence;
    busy = true; updateControls(); status.textContent = 'Carregando seu cronograma…';
    try {
      if (!user) {
        user = await helpers.request(() => window.Health365Auth.requireUser({ requireCompleteProfile: true }));
        if (!user) return;
        repo = createWorkoutRepository({ client: window.supabaseClient, owner: user.id,
          currentUser: () => window.Health365Auth.currentUser(), request: work => helpers.request(work) });
      }
      const rows = await repo.list();
      if (current !== sequence) return;
      saved = new Map(rows.map(row => [row.dia_semana, row])); ready = true; uncertain = false; populate();
      status.textContent = 'Cronograma atualizado. As alterações só são gravadas ao salvar o treino.';
      if (new URLSearchParams(location.search).get('importar') === 'arquivo') {
        let imported;try{imported=readFileWorkout(sessionStorage,user.id,saved.get(day)?.revision??null);}catch(error){status.textContent=error.message;const url=new URL(location.href);url.searchParams.delete('importar');history.replaceState(null,'',url);return;}
        if(imported&&imported.plan.dia_semana===day){
          $('workout-title').value=imported.plan.titulo;$('workout-kind').value=imported.plan.tipo;$('workout-rest').checked=imported.plan.descanso;
          $('workout-exercises').replaceChildren();imported.plan.exercicios.forEach(item=>addExercise(item));updateControls();
          status.textContent='Treino do arquivo preenchido como rascunho. Revise antes de salvar. Nenhum minuto foi registrado.';
          if(imported.issues.length)status.textContent+=' Pendências: '+imported.issues.join(' ');
          $('workout-title').focus();
        }else status.textContent='O rascunho do arquivo expirou, já foi aberto ou pertence a outra conta. Prepare a importação novamente; nada foi alterado.';
        const url=new URL(location.href);url.searchParams.delete('importar');history.replaceState(null,'',url);
      }
      if (new URLSearchParams(location.search).get('importar') === 'prisma') {
        const imported = readWorkoutImport(window.sessionStorage, user.id);
        if (imported) {
          day = imported.plan.dia_semana; populate();
          $('workout-title').value = imported.plan.titulo; $('workout-kind').value = imported.plan.tipo; $('workout-rest').checked = false;
          $('workout-exercises').replaceChildren(); imported.plan.exercicios.forEach(item => addExercise(item)); updateControls();
          status.textContent = 'Modelo da Prisma preenchido como rascunho. Revise os exercícios e salve para confirmar. Nenhum minuto foi registrado.';
          $('workout-title').focus();
        } else status.textContent = 'O rascunho expirou ou já foi aberto. Peça outro modelo à Prisma; seu cronograma salvo não foi alterado.';
        const url = new URL(location.href); url.searchParams.delete('importar'); history.replaceState(null,'',url);
      }
    } catch (error) {
      if (current !== sequence) return;
      if (error.code === 'SESSION') { ready = false; status.textContent = error.message; }
      else status.textContent = 'Não foi possível consultar seu cronograma. Confira a conexão e tente Atualizar cronograma. A integração de Treinos precisa estar instalada no banco.';
    } finally { if (current === sequence) { busy = false; renderContext(); updateControls(); } }
  }
  $('workout-add').addEventListener('click', () => addExercise(undefined,true));
  $('workout-kind').addEventListener('change', updateControls);
  $('workout-rest').addEventListener('change', () => {
    if ($('workout-rest').checked && !$('workout-title').value.trim()) $('workout-title').value = 'Descanso';
    updateControls();
  });
  $('workout-reset').addEventListener('click', () => guard.request(populate));
  $('workout-reload').addEventListener('click', () => guard.request(load));
  $('workout-logout').addEventListener('click', () => guard.request(async () => {
    if (busy) return;
    try { await window.Health365Auth.signOut(); }
    catch { status.textContent = 'Não foi possível sair. Tente novamente.'; }
  }));
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || !ready || uncertain) return;
    // O dono compartilhado ignora controles desativados por descanso.
    if (!helpers.validate(form)) return;
    const value = { dia_semana: day, titulo: $('workout-title').value, tipo: $('workout-rest').checked ? 'outro' : $('workout-kind').value, descanso: $('workout-rest').checked,
      exercicios: [...$('workout-exercises').children].map(row => Object.fromEntries([...row.querySelectorAll('input')].map(input => [input.dataset.workoutField,input.value]))) };
    if (!value.descanso && !value.exercicios.length) { helpers.status(form,'Adicione pelo menos um exercício ou marque descanso.'); $('workout-add').focus(); return; }
    let confirmed = false;
    busy = true; helpers.busy(form,true); updateControls(); helpers.status(form,'Salvando treino…');
    try {
      const row = await repo.save(value,saved.get(day)?.revision ?? null);
      saved.set(row.dia_semana,row); populate();
      status.textContent = 'Cronograma atualizado. Seu treino foi salvo; use o cronômetro apenas ao realizá-lo.';
      helpers.status(form,`${WORKOUT_DAYS[day]}: ${row.descanso ? 'descanso' : 'treino'} salvo na sua conta.`);
      confirmed = true;
    } catch (error) {
      if (error.code === 'SESSION') { ready = false; helpers.status(form,error.message); }
      else { uncertain = true; helpers.status(form, error.code === 'CONFLICT' ? error.message + ' Seu texto foi preservado. Use Atualizar cronograma para carregar a versão atual.'
        : 'A gravação não foi confirmada. Seu texto foi preservado. Confira a conexão e use Atualizar cronograma antes de salvar novamente.'); }
    } finally { busy = false; helpers.busy(form,false); updateControls(); }
    if (confirmed) returnToWorkoutWeek(day, true);
  });
  renderContext(); await load();

}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',boot); else boot();
