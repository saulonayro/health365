import assert from 'node:assert/strict';
import { temporaryPostgres, readSql } from './temporary-postgres.mjs';
const db = await temporaryPostgres();
const A = '10000000-0000-4000-8000-000000000001', B = '20000000-0000-4000-8000-000000000002';
let passed = 0;
async function check(name, run) { await run(); console.log(`PASS ${++passed}: ${name}`); }
async function as(uid, sql, params = [], role = 'authenticated') {
  const client = await db.connect();
  try {
    await client.query('begin'); await client.query(`set local role ${role}`);
    await client.query("select set_config('request.jwt.claim.sub',$1,true)",[uid || '']);
    const result = await client.query(sql,params); await client.query('commit'); return result;
  } catch (e) { await client.query('rollback'); throw e; } finally { await client.end(); }
}
const exercises = JSON.stringify([{ nome: 'Agachamento', series: 3, repeticoes: 12 }]);
const insert = (owner, target = owner, day = 1, value = exercises) => as(owner,
  "insert into public.treinos_semanais(user_id,dia_semana,titulo,tipo,exercicios) values($1,$2,'Treino A','academia',$3::jsonb) returning *",[target,day,value]);
try {
  await db.admin.query(await readSql('tests/sql/platform-fixture.sql'));
  await check('extensão compila em PostgreSQL real', async () => { await db.admin.query(await readSql('supabase/sql/07-treinos-semanais.sql')); });
  for (const id of [A,B]) await db.admin.query('insert into auth.users(id) values($1)',[id]);
  await check('cada conta cria e consulta somente seu cronograma', async () => {
    await insert(A); await insert(B);
    const rows = (await as(A,'select * from public.treinos_semanais')).rows;
    assert.equal(rows.length,1); assert.equal(rows[0].user_id,A); assert.equal(rows[0].revision,1);
    await assert.rejects(() => insert(A,B,2),e=>e.code==='42501');
  });
  await check('anônimo não lê ou grava; cliente não pode excluir ou mudar dono/revisão', async () => {
    await assert.rejects(() => as(null,'select * from public.treinos_semanais',[],'anon'),e=>e.code==='42501');
    await assert.rejects(() => as(null,"insert into public.treinos_semanais(user_id,dia_semana,titulo,tipo,descanso) values($1,3,'Descanso','academia',true)",[A],'anon'),e=>e.code==='42501');
    for (const sql of ['delete from public.treinos_semanais','update public.treinos_semanais set revision=100',"update public.treinos_semanais set user_id='20000000-0000-4000-8000-000000000002'"]) {
      await assert.rejects(()=>as(A,sql),e=>e.code==='42501');
    }
    assert.equal((await as(A,"update public.treinos_semanais set titulo='Outro treino' where user_id=$1",[B])).rowCount,0);
  });
  await check('revisão do servidor detecta edição concorrente', async () => {
    const row = (await as(A,"update public.treinos_semanais set titulo='Treino B' where user_id=$1 and dia_semana=1 and revision=1 returning *",[A])).rows[0];
    assert.equal(row.revision,2);
    assert.equal((await as(A,"update public.treinos_semanais set titulo='Texto antigo' where user_id=$1 and dia_semana=1 and revision=1",[A])).rowCount,0);
  });
  await check('dia único e limites de exercícios/séries/repetições são impostos no banco', async () => {
    await assert.rejects(()=>insert(A),e=>e.code==='23505');
    for (const value of ['[]','{}',JSON.stringify([{nome:'A',series:3,repeticoes:12}]),JSON.stringify([{nome:'Teste',series:0,repeticoes:12}]),JSON.stringify([{nome:'Teste',series:2.5,repeticoes:12}]),JSON.stringify([{nome:'Teste',series:3,repeticoes:1001}]),JSON.stringify([{nome:'Teste',series:3,repeticoes:12,extra:'x'}]),JSON.stringify(Array(31).fill({nome:'Teste',series:3,repeticoes:12}))]) {
      await assert.rejects(()=>insert(A,A,2,value),e=>e.code==='23514');
    }
    await assert.rejects(()=>insert(A,A,7),e=>e.code==='23514');
  });
  await check('descanso não contém exercícios; atividade livre aceita campos opcionais', async () => {
    await as(A,"update public.treinos_semanais set descanso=true,exercicios='[]' where user_id=$1",[A]);
    await assert.rejects(()=>as(A,'update public.treinos_semanais set exercicios=$1::jsonb',[exercises]),e=>e.code==='23514');
    await as(A,"insert into public.treinos_semanais(user_id,dia_semana,titulo,tipo,exercicios) values($1,2,'Caminhada','outro','[{\"nome\":\"Caminhada\",\"series\":null,\"repeticoes\":null}]')",[A]);
  });
  await check('cargas opcionais: migração conserva registros e rejeita perda por cliente antigo', async () => {
    await db.admin.query(await readSql('supabase/sql/09-carga-treinos.sql'));
    assert.equal((await as(B,'select exercicios from public.treinos_semanais')).rows[0].exercicios[0].carga_kg,undefined);
    const loaded = JSON.stringify([{nome:'Supino',series:3,repeticoes:10,carga_kg:1.25}]);
    await as(B,'update public.treinos_semanais set exercicios=$1::jsonb',[loaded]);
    assert.equal((await as(B,'select exercicios from public.treinos_semanais')).rows[0].exercicios[0].carga_kg,1.25);
    await assert.rejects(()=>as(B,'update public.treinos_semanais set exercicios=$1::jsonb',[exercises]),e=>e.code==='P0001');
    for (const load of [-1,1000.01,1.001,'20',true]) await assert.rejects(()=>insert(A,A,3,JSON.stringify([{nome:'Supino',series:3,repeticoes:10,carga_kg:load}])),e=>e.code==='23514');
    await as(B,'update public.treinos_semanais set exercicios=$1::jsonb',[JSON.stringify([{nome:'Supino',series:3,repeticoes:10,carga_kg:null}])]);
    await as(B,'update public.treinos_semanais set exercicios=$1::jsonb',[exercises]);
  });
  console.log(`Treinos SQL: ${passed} verificações aprovadas em banco descartável, sem usuários reais.`);
} finally { await db.stop(); }
