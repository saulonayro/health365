import { createWorkoutSession } from '../features/workout-session.js';
import { announceExerciseConfirmed } from '../features/exercise-sync.js';
export async function mountWorkoutSession() {
  const $ = id => document.getElementById(id), status = $('workout-session-status');
  let timer, busy = false, ticking;
  function render() {
    try {
      const { state, seconds } = timer.snapshot();
      $('workout-time').textContent = `${String(Math.floor(seconds/3600)).padStart(2,'0')}:${String(Math.floor(seconds/60)%60).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;
      $('workout-start').hidden = Boolean(state); $('workout-pause').hidden = !state || state.finished !== null || state.runningAt === null;
      $('workout-resume').hidden = !state || state.finished !== null || state.runningAt !== null; $('workout-finish').hidden = !state;
      $('workout-discard').hidden = !state || state.finished !== null;
      $('workout-finish').textContent = state?.finished !== null ? 'Confirmar conclusão novamente' : 'Concluir e somar minutos';
      for (const button of $('workout-session-controls').querySelectorAll('button')) button.disabled = busy;
    } catch (e) { clearInterval(ticking); status.textContent = e.message; }
  }
  try {
    const owner = (await window.Health365FormFields.request(() => window.Health365Auth.currentUser()))?.id;
    if (!owner) throw new Error('Entre na conta para cronometrar um treino.');
    timer = createWorkoutSession({ store: window.localStorage, owner, client: window.supabaseClient, currentUser: () => window.Health365Auth.currentUser(), request: work => window.Health365FormFields.request(work) });
    status.textContent = timer.snapshot().state ? 'Sessão restaurada. O tempo entre abrir e fechar o app é contado enquanto o cronômetro está ativo; as pausas não contam.' : 'Inicie somente quando começar a atividade. O cronograma sozinho não soma minutos.';
    async function perform(method, message) {
      if (busy) return; busy = true; render(); status.textContent = 'Aguarde…';
      try {
        const result = await timer[method]();
        if (result) { status.textContent = `${result.alreadyCompleted ? 'Esta sessão já estava confirmada, sem nova soma:' : 'Conclusão confirmada:'} ${result.exerciseMinutesAdded} min em ${result.creditedDate.split('-').reverse().join('/')}. Total atual do dia: ${result.exerciseMinutesTotal} min. Confira no Início, Histórico e Relatórios.`;
          announceExerciseConfirmed(owner, result.creditedDate); }
        else status.textContent = message;
      } catch (e) { status.textContent = e.message || 'Não foi possível confirmar. O tempo foi preservado.'; }
      finally { busy = false; render(); }
    }
    for (const [id, method, message] of [['workout-start','start','Cronômetro ativo. Você pode pausar.'],['workout-pause','pause','Pausado. Este intervalo não será contado.'],['workout-resume','resume','Cronômetro retomado.'],['workout-finish','finish','']]) {
      $(id).addEventListener('click', async () => {
        await perform(method, message);
      });
    }
    const dialog = $('workout-discard-dialog');
    $('workout-discard').addEventListener('click', () => { if (!busy) dialog.showModal(); });
    dialog.addEventListener('close', async () => {
      if (dialog.returnValue === 'discard') await perform('discard', 'Sessão descartada. Nenhum minuto foi registrado.');
      const target = $('workout-discard').hidden ? $('workout-start') : $('workout-discard'); target.focus();
    });
    dialog.addEventListener('cancel', () => { dialog.returnValue = 'cancel'; });
    render(); ticking = setInterval(render, 1000); window.addEventListener('pagehide', () => clearInterval(ticking), { once: true });
  } catch (e) { status.textContent = e.message || 'Cronômetro indisponível. Nenhum minuto foi enviado.'; }
}
