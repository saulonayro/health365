// Integra os módulos de produção com PostgreSQL real e os consumidores das páginas.
// O adaptador abaixo representa apenas a fronteira Supabase: NÃO testa JWT,
// PostgREST HTTP, Edge Functions ou um aparelho físico.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { temporaryPostgres, readSql } from './temporary-postgres.mjs';
import { harness } from '../harness.mjs';
import { createSleepSync } from '../../assets/js/features/sleep-sync.js';
import { createSession } from '../../assets/js/features/sleep-engine.js';
import { createWorkoutSession } from '../../assets/js/features/workout-session.js';

const db = await temporaryPostgres();
const A = '10000000-0000-4000-8000-000000000001';
const B = '20000000-0000-4000-8000-000000000002';
let passed = 0;
async function check(name, run) { await run(); console.log(`PASS ${++passed}: ${name}`); }
async function as(owner, sql, values = []) {
  const connection = await db.connect();
  try {
    await connection.query('begin');
    await connection.query('set local role authenticated');
    await connection.query("select set_config('request.jwt.claim.sub',$1,true)", [owner]);
    const result = await connection.query(sql, values);
    await connection.query('commit');
    return result.rows;
  } catch (error) { await connection.query('rollback'); throw error; }
  finally { await connection.end(); }
}

try {
  await db.admin.query(await readSql('tests/sql/platform-fixture.sql'));
  await db.admin.query(await readSql('supabase/sql/01-instalar-health365.sql'));
  await db.admin.query(await readSql('supabase/sql/08-treinos-realizados.sql'));
  for (const owner of [A, B]) {
    await db.admin.query('insert into auth.users(id) values($1)', [owner]);
    await as(owner, "update public.profiles set nome='Conta Teste',data_nascimento='2000-01-01',genero='prefiro_nao_dizer',altura=175,peso=70,meta_agua_ml=2450,perfil_completo=true where id=$1", [owner]);
  }
  const today = (await as(A, "select (now() at time zone 'America/Sao_Paulo')::date::text as date"))[0].date;
  let clock = Date.now(), owner = A, loseReply = false;
  const started = clock - 16 * 60000;
  const creditedDate = (await as(A, "select ($1::timestamptz at time zone 'America/Sao_Paulo')::date::text as date", [new Date(started).toISOString()]))[0].date;
  await as(A, 'insert into public.metricas_diarias(user_id,data,agua_ml,refeicoes_total,refeicoes_saudaveis,atividade_fisica_minutos) values($1,$2,750,4,3,5)', [A, creditedDate]);
  const metricRows = () => as(owner, 'select * from public.metricas_diarias order by data');
  const client = {
    auth: { getUser: async () => ({ data: { user: { id: owner } }, error: null }) },
    from(table) {
      assert.equal(table, 'metricas_diarias');
      let payload;
      const chain = {
        upsert(value, options) { payload = value; assert.equal(options.onConflict, 'user_id,data'); return chain; },
        select() { return chain; }, single() { return chain; }, abortSignal() { return chain; },
        then(yes, no) {
          assert.deepEqual(Object.keys(payload).sort(), ['data', 'horas_sono', 'user_id']);
          return as(owner, 'insert into public.metricas_diarias(user_id,data,horas_sono) values($1,$2,$3) on conflict(user_id,data) do update set horas_sono=excluded.horas_sono returning *', [payload.user_id, payload.data, payload.horas_sono])
            .then(rows => yes({ data: rows[0], error: null }), no);
        }
      };
      return chain;
    },
    rpc(name, payload) {
      assert.equal(name, 'finish_workout');
      return { abortSignal() {
        return as(owner, 'select public.finish_workout($1,$2,$3,$4) as result', [payload.p_id, payload.p_inicio, payload.p_fim, payload.p_segundos])
          .then(rows => {
            if (loseReply) { loseReply = false; throw new Error('Resposta perdida depois do COMMIT'); }
            return { data: rows[0].result, error: null };
          });
      } };
    }
  };
  const screens = ['dashboard', 'historico', 'relatorios'].map(page => {
    const screen = harness(page);
    screen.load(`assets/js/pages/${page}.js`);
    screen.run(`userProfile={id:'${A}',meta_sono:8};`);
    return { page, screen };
  });
  // node-pg devolve DATE como Date; o SDK retorna YYYY-MM-DD. Normalização só na
  // fronteira de leitura para exercer o contrato público das páginas.
  async function wireReads() {
    for (const { page, screen } of screens) {
      // A função pública de leitura aguarda SQL real, sem valores predefinidos.
      screen.client.from = table => {
        assert.equal(table, 'metricas_diarias');
        let date;
        const chain = new Proxy({}, { get(_, key) {
          if (key === 'then') return (yes, no) => metricRows().then(rows => {
            rows = rows.map(row => ({ ...row, data: row.data instanceof Date ? `${row.data.getFullYear()}-${String(row.data.getMonth()+1).padStart(2,'0')}-${String(row.data.getDate()).padStart(2,'0')}` : row.data }));
            return yes({ data: page === 'dashboard' ? rows.find(row => row.data === date) || null : rows, error: null });
          }, no);
          return (...args) => { if (key === 'eq' && args[0] === 'data') date = args[1]; return chain; };
        } });
        return chain;
      };
      await screen.context[page === 'dashboard' ? 'loadMetricasHoje' : page === 'historico' ? 'carregarHistorico' : 'carregarRelatorios'](...(page === 'dashboard' ? [A] : []));
    }
  }
  const state = { activeSession: { ...createSession({ now: started, goalMs: 8 * 3600000, id: randomUUID() }), recordDate: creditedDate } };
  const sync = createSleepSync({ client, getState: () => state, getOwner: () => owner, now: () => clock,
    acknowledge: (_, hours) => { state.activeSession.syncedHours = hours; }, onStatus() {}, onSaved() {} });
  await check('sono ativo grava automaticamente no banco, preservando refeições, água e exercício', async () => {
    await sync();
    const row = (await metricRows())[0];
    assert.equal(Number(row.horas_sono), 0.3);
    assert.equal(row.agua_ml, 750); assert.equal(row.refeicoes_total, 4); assert.equal(row.refeicoes_saudaveis, 3);
    assert.equal(row.atividade_fisica_minutos, 5); assert.ok(state.activeSession); assert.equal(state.activeSession.endedAt, undefined);
  });
  const values = new Map(), store = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
  const options = { store, owner: A, currentUser: async () => ({ id: owner }), client, request: run => run(new AbortController().signal), now: () => clock, uuid: randomUUID };
  let timer = createWorkoutSession(options), result;
  await check('treino restaura o cronômetro, exclui pausas e credita minutos reais', async () => {
    clock = started;
    await timer.start(); clock += 2 * 60000; await timer.pause();
    clock += 5 * 60000;
    timer = createWorkoutSession(options); assert.equal(timer.snapshot().seconds, 120);
    await timer.resume(); clock += 3 * 60000;
    result = await timer.finish();
    assert.equal(result.exerciseMinutesAdded, 5); assert.equal(result.exerciseMinutesTotal, 10);
    assert.equal(timer.snapshot().state, null); assert.equal(values.size, 0);
  });
  await check('resposta perdida após crédito permite retry sem somar duas vezes', async () => {
    await timer.start(); clock += 60000; loseReply = true;
    await assert.rejects(() => timer.finish(), /Resposta perdida/);
    assert.notEqual(timer.snapshot().state, null);
    timer = createWorkoutSession(options);
    result = await timer.finish();
    assert.equal(result.alreadyCompleted, true); assert.equal(result.exerciseMinutesTotal, 11);
    assert.equal((await as(A, 'select count(*)::integer as total from public.treinos_realizados'))[0].total, 2);
    const row = (await metricRows())[0]; assert.equal(Number(row.horas_sono), 0.3); assert.equal(row.agua_ml, 750);
  });
  await check('Início, Histórico e Relatórios leem os totais persistidos sem formulário manual', async () => {
    await wireReads();
    for (const { page, screen } of screens) {
      if (page === 'dashboard') {
        assert.equal(screen.elements.get('exerciseMetric').textContent, today === creditedDate ? '11min' : 'Sem registro');
        assert.equal(screen.elements.get('sleepMetric').textContent, today === creditedDate ? '0.3h' : 'Sem registro');
      } else {
        assert.equal(screen.elements.get('mediaExercicio').textContent, '11min');
        assert.equal(screen.elements.get('mediaSono').textContent, '0.3h');
      }
    }
  });
  await check('outra conta não lê os registros e não conclui o cronômetro do dono', async () => {
    owner = B; assert.equal((await metricRows()).length, 0);
    await assert.rejects(() => timer.start(), /sessão mudou/); assert.equal(values.size, 0);
  });
  console.log(`Automação integrada: ${passed} verificações; módulos reais + PostgreSQL descartável; fronteira Auth/HTTP representada.`);
} finally { await db.stop(); }
