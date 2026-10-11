export function returnToWorkoutWeek(day, saved = false) {
  if (!Number.isInteger(day) || day < 0 || day > 6) throw new Error('Dia inválido.');
  window.location.replace(`treinos.html?dia=${day}${saved ? '&salvo=1' : ''}`);
}
