// Tempo relatado pelo usuário, não detecção de exercício ou monitoramento clínico.
export function createWorkoutSession({ store, owner, currentUser, client, request, now = Date.now, uuid = () => crypto.randomUUID() }) {
  const key = `health365:workout-session:${owner}`;
  let state = null, sending = false;
  function valid(value) {
    return value?.owner === owner && /^[a-f0-9-]{36}$/i.test(value.id) && Number.isFinite(value.started)
      && value.started >= 0 && Number.isFinite(value.elapsed) && value.elapsed >= 0
      && (value.runningAt === null || Number.isFinite(value.runningAt) && value.runningAt >= value.started)
      && (value.finished === null || Number.isFinite(value.finished) && value.finished >= value.started)
      && !(value.finished !== null && value.runningAt !== null);
  }
  const raw = store.getItem(key);
  if (raw) { try { state = JSON.parse(raw); } catch { throw new Error('Não foi possível ler o cronômetro salvo. Nenhum minuto foi enviado.'); }
    if (!valid(state)) throw new Error('Cronômetro salvo inválido. Nenhum minuto foi enviado.'); }
  function assertCurrent() { if (store.getItem(key) !== (state ? JSON.stringify(state) : null)) throw new Error('O cronômetro mudou em outra guia. Reabra Treinos para carregar a sessão atual.'); }
  function persist(next) { assertCurrent(); store.setItem(key, JSON.stringify(next)); state = next; }
  async function session() { if (!owner || (await request(() => currentUser()))?.id !== owner) throw new Error('Sua sessão mudou. Entre novamente nesta conta.'); assertCurrent(); }
  function elapsed() {
    const stamp = now();
    if (state && (stamp < state.started || state.runningAt !== null && stamp < state.runningAt)) throw new Error('O relógio do aparelho mudou. Confira a data e hora antes de continuar.');
    return state ? state.elapsed + (state.runningAt === null ? 0 : stamp - state.runningAt) : 0;
  }
  return {
    snapshot() { return { state: state && { ...state }, seconds: Math.floor(elapsed()/1000), sending }; },
    async start() { if (state || sending) throw new Error('Conclua a sessão atual primeiro.'); await session(); const stamp = now(); persist({ id: uuid(), owner, started: stamp, elapsed: 0, runningAt: stamp, finished: null }); },
    async pause() { if (!state || state.finished !== null || sending) return; await session(); persist({ ...state, elapsed: elapsed(), runningAt: null }); },
    async resume() { if (!state || state.finished !== null || state.runningAt !== null || sending) return; await session(); elapsed(); persist({ ...state, runningAt: now() }); },
    async discard() {
      if (!state || sending) return;
      if (state.finished !== null) throw new Error('Confirme a conclusão pendente antes de iniciar outra sessão. Ela pode já estar registrada no banco.');
      await session(); store.removeItem(key); state = null;
    },
    async finish() {
      if (!state || sending) return null;
      sending = true;
      try {
        await session();
        if (state.finished === null) {
          const duration = elapsed(), stamp = now();
          if (stamp-state.started > 86400000) throw new Error('Esta sessão ultrapassa 24 horas. Revise o registro manual com cuidado; nenhum minuto foi enviado.');
          persist({ ...state, elapsed: duration, runningAt: null, finished: stamp });
        }
        const seconds = Math.floor(state.elapsed/1000);
        const { data, error } = await request(signal => client.rpc('finish_workout', { p_id: state.id, p_inicio: new Date(state.started).toISOString(), p_fim: new Date(state.finished).toISOString(), p_segundos: seconds }).abortSignal(signal));
        if (error) throw new Error('A conclusão não foi confirmada. Confira a conexão e tente novamente. A integração de Treinos realizados precisa estar instalada no banco.');
        await session();
        if (data?.workoutId !== state.id || typeof data.alreadyCompleted !== 'boolean' || !/^\d{4}-\d{2}-\d{2}$/.test(data.creditedDate) || data.exerciseMinutesAdded !== Math.floor(seconds/60) || !Number.isInteger(data.exerciseMinutesTotal) || data.exerciseMinutesTotal < 0 || data.exerciseMinutesTotal > 1440) throw new Error('A confirmação recebida é inválida. Tente concluir novamente, sem criar outra sessão.');
        store.removeItem(key); state = null; return data;
      } finally { sending = false; }
    }
  };
}
