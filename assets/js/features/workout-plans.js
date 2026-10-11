// Planejamento semanal não é atividade realizada: este módulo nunca escreve métricas.
export const WORKOUT_DAYS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
export function validateWorkout(value) {
  if (!Number.isInteger(value?.dia_semana) || value.dia_semana < 0 || value.dia_semana > 6) throw new Error('Escolha um dia da semana.');
  if (!['academia', 'outro'].includes(value.tipo) || typeof value.descanso !== 'boolean') throw new Error('Escolha o tipo de treino.');
  const titulo = String(value.titulo ?? '').trim();
  if (titulo.length < 2 || titulo.length > 80) throw new Error('Nomeie o treino com 2 a 80 caracteres.');
  const exercicios = value.descanso ? [] : value.exercicios;
  if (!Array.isArray(exercicios) || (!value.descanso && !exercicios.length) || exercicios.length > 30) throw new Error('Adicione de 1 a 30 exercícios ou marque descanso.');
  function count(value, maximum, name) {
    if ((value === '' || value === null || value === undefined) && valueKind === 'outro') return null;
    const number = Number(value);
    if (!Number.isInteger(number) || number < 1 || number > maximum) throw new Error(`Informe ${name} entre 1 e ${maximum}.`);
    return number;
  }
  const valueKind = value.tipo;
  return { dia_semana: value.dia_semana, titulo, tipo: value.tipo, descanso: value.descanso,
    exercicios: exercicios.map(item => {
      const nome = String(item?.nome ?? '').trim();
      if (nome.length < 2 || nome.length > 120) throw new Error('Nomeie cada exercício com 2 a 120 caracteres.');
      const exercise = { nome, series: count(item.series, 50, 'séries'), repeticoes: count(item.repeticoes, 1000, 'repetições') };
      // Ausência mantém o contrato dos modelos educativos e dos registros antigos.
      if (Object.hasOwn(item, 'carga_kg')) {
        const raw = item.carga_kg;
        const load = raw === null || raw === '' ? null : Number(raw);
        if (load !== null && (typeof raw === 'boolean' || !Number.isFinite(load) || load < 0 || load > 1000 || Math.abs(load * 100 - Math.round(load * 100)) > 1e-8)) throw new Error('Informe a carga em kg entre 0 e 1000, com até duas casas decimais, ou deixe em branco.');
        exercise.carga_kg = load;
      }
      return exercise;
    }) };
}

function coded(code, message) { const error = new Error(message); error.code = code; return error; }
export function createWorkoutRepository({ client, owner, currentUser, request }) {
  const columns = 'user_id,dia_semana,titulo,tipo,descanso,exercicios,revision,updated_at';
  async function session() {
    if (!owner || (await request(() => currentUser()))?.id !== owner) throw coded('SESSION', 'Sua sessão mudou. Entre novamente para consultar seus treinos.');
  }
  async function run(query) {
    await session();
    const response = await request(signal => query().abortSignal(signal));
    await session();
    if (response.error?.code === '23505') throw coded('CONFLICT', 'Este dia já foi alterado em outra tela. Consulte a versão salva antes de continuar.');
    if (response.error) throw response.error;
    return response.data;
  }
  return {
    async list() {
      const rows = await run(() => client.from('treinos_semanais').select(columns).eq('user_id', owner).order('dia_semana').limit(7));
      if (!Array.isArray(rows) || rows.length > 7 || new Set(rows.map(row => row.dia_semana)).size !== rows.length || rows.some(row => row.user_id !== owner || !Number.isInteger(row.revision) || row.revision < 1)) throw new Error('Não foi possível confirmar os treinos da sua conta.');
      rows.forEach(validateWorkout);
      return rows;
    },
    async save(value, revision = null) {
      const plan = validateWorkout(value);
      if (revision !== null && (!Number.isInteger(revision) || revision < 1)) throw new Error('Consulte novamente o cronograma antes de salvar.');
      const row = await run(() => revision === null
        ? client.from('treinos_semanais').insert({ ...plan, user_id: owner }).select(columns).single()
        : client.from('treinos_semanais').update({ titulo: plan.titulo, tipo: plan.tipo, descanso: plan.descanso, exercicios: plan.exercicios })
          .eq('user_id', owner).eq('dia_semana', plan.dia_semana).eq('revision', revision).select(columns).maybeSingle());
      if (!row) throw coded('CONFLICT', 'O treino mudou em outra tela. Consulte a versão salva antes de continuar.');
      if (row.user_id !== owner || row.dia_semana !== plan.dia_semana || row.revision !== (revision ?? 0) + 1) throw new Error('A gravação ainda não foi confirmada. Consulte o cronograma.');
      validateWorkout(row);
      return row;
    }
  };
}
