// Sinal entre guias: nunca confiar no armazenamento como total da métrica.
// As páginas receptoras consultam o banco autenticado novamente.
const key = 'health365:exercise-confirmed';
export function announceExerciseConfirmed(owner, date) {
  const detail = { owner, date };
  window.dispatchEvent(new CustomEvent('health365:exercise-saved', { detail }));
  try { localStorage.setItem(key, JSON.stringify({ ...detail, at: Date.now(), nonce: crypto.randomUUID() })); } catch { /* O crédito já está confirmado; a navegação consulta o banco mesmo sem este sinal. */ }
}
window.Health365ExerciseSync = Object.freeze({ announceExerciseConfirmed });
window.addEventListener('storage', event => {
  if (event.key !== key || !event.newValue) return;
  try {
    const value = JSON.parse(event.newValue);
    if (typeof value.owner !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value.date) || !Number.isFinite(value.at) || Date.now()-value.at<0 || Date.now()-value.at>120000) return;
    window.dispatchEvent(new CustomEvent('health365:exercise-saved', { detail: { owner: value.owner, date: value.date } }));
  } catch { /* Sinal inválido não é registro. */ }
});
