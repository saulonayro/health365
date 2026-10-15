import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {read} from './harness.mjs';
const flush=async()=>{for(let i=0;i<16;i++)await new Promise(resolve=>setImmediate(resolve));};
async function setup(scenario) {
    const dom=new JSDOM(read('pages/atividade.html'),{url:'https://localhost/pages/atividade.html?scenario='+scenario,runScripts:'outside-only'}),w=dom.window;
    w.HTMLCanvasElement.prototype.getContext=()=>new Proxy({}, {get:()=>()=>{}});
    let clock=Date.now();w.Date.now=()=>clock;
    const events=[];w.Health365ExerciseSync={announceExerciseConfirmed:(owner,date)=>events.push({owner,date})};
    for(const path of ['tests/ui-fixture.js','assets/js/core/config.js','assets/js/core/supabase-client.js','assets/js/core/data-utils.js','assets/js/core/auth-fields.js','assets/js/features/activity-core.js','assets/js/pages/atividade.js'])w.eval(read(path));
    w.document.dispatchEvent(new w.Event('DOMContentLoaded'));await flush();
    const click=async id=>{w.document.getElementById(id).click();await flush();};
    return {w,events,click,advance:ms=>{clock+=ms;},close:()=>{w.dispatchEvent(new w.Event('pagehide'));w.close();}};
}
test('resposta de início perdida exige consulta, recupera o mesmo registro e não cria outra sessão',async()=>{
    const h=await setup('activity-start-lost');try {
        await h.click('startActivity');assert.equal(h.w.document.getElementById('startActivity').disabled,true);
        const all=await h.w.supabaseClient.from('atividades').select();assert.equal(all.data.length,1);
        assert.match(all.data[0].inicio,/\+00:00$/);
        await h.click('startActivity');assert.equal((await h.w.supabaseClient.from('atividades').select()).data.length,1);
        h.advance(120000);await h.click('refreshActivities');assert.equal(h.w.document.getElementById('stopActivity').disabled,false);
        await h.click('stopActivity');const sessions=(await h.w.supabaseClient.from('atividades').select()).data;
        assert.equal(sessions.length,1);assert.equal(sessions[0].status,'concluida');assert.equal(sessions[0].credito_minutos,2);assert.equal(h.events.length,1);
    }finally{h.close();}
});
test('resposta de conclusão perdida mantém payload congelado e crédito de cinco minutos uma vez',async()=>{
    const h=await setup('activity-finish-lost');try {
        await h.click('startActivity');h.advance(300000);await h.click('stopActivity');
        assert.equal(h.w.document.getElementById('stopActivity').disabled,false);assert.equal(h.events.length,0);
        h.advance(60000);await h.click('stopActivity');assert.equal(h.events.length,1);
        const sessions=(await h.w.supabaseClient.from('atividades').select()).data;
        assert.equal(sessions.length,1);assert.equal(sessions[0].duracao_segundos,300);assert.equal(sessions[0].credito_minutos,5);
        const rows=(await h.w.supabaseClient.from('metricas_diarias').select()).data;
        assert.equal(rows.find(row=>row.data===sessions[0].credito_data).atividade_fisica_minutos,5);
        assert.equal(h.w.document.querySelectorAll('.activity-row').length,1);
        h.w.document.querySelector('.activity-row button').click();await flush();assert.match(h.w.document.getElementById('activityMessage').textContent,/Trajeto recuperado/);
    }finally{h.close();}
});

test('sessão acima de 24 horas permite encerrar acompanhamento sem RPC, crédito ou apagar a atividade',async()=>{
    const h=await setup('activity-native');try {
        await h.click('startActivity');h.advance(86400001);await h.click('stopActivity');
        assert.equal(h.w.document.getElementById('activityTimeRecovery')?.hidden,false);
        assert.match(h.w.document.getElementById('activityMessage').textContent,/24 horas/);
        assert.equal(h.w.document.getElementById('activityDuration').textContent,'--:--:--');
        await h.click('leaveActivity');
        assert.equal(h.w.document.getElementById('leaveActivityConfirm').hidden,false);
        assert.equal(h.w.document.activeElement.id,'keepActivity');
        await h.click('keepActivity');assert.equal(h.w.document.getElementById('startActivity').disabled,true);
        await h.click('leaveActivity');await h.click('confirmLeaveActivity');
        assert.equal(h.events.length,0);assert.equal(h.w.document.getElementById('startActivity').disabled,false);
        const sessions=(await h.w.supabaseClient.from('atividades').select()).data;
        assert.equal(sessions.length,1);assert.equal(sessions[0].status,'em_andamento');assert.equal(sessions[0].credito_minutos,undefined);
        const back=new h.w.Event('health365:before-back',{cancelable:true});h.w.dispatchEvent(back);assert.equal(back.defaultPrevented,false);
        await h.click('startActivity');assert.equal((await h.w.supabaseClient.from('atividades').select()).data.length,2);
    }finally{h.close();}
});

test('relógio corrigido revalida duração antes de enviar; nenhuma duração inválida é congelada para sempre',async()=>{
    const h=await setup('activity-native');try {
        await h.click('startActivity');h.advance(-1000);await h.click('stopActivity');
        assert.equal(h.w.document.getElementById('activityTimeRecovery')?.hidden,false);assert.equal(h.events.length,0);
        h.advance(121000);await h.click('retryActivityClock');
        assert.equal(h.w.document.getElementById('activityTimeRecovery').hidden,true);assert.equal(h.events.length,1);
        const sessions=(await h.w.supabaseClient.from('atividades').select()).data;
        assert.equal(sessions[0].duracao_segundos,120);assert.equal(sessions[0].credito_minutos,2);
    }finally{h.close();}
});

test('resultado incerto da RPC não oferece descarte e preserva o fim válido mesmo após mais de 24 horas',async()=>{
    const h=await setup('activity-finish-lost');try {
        await h.click('startActivity');h.advance(120000);await h.click('stopActivity');
        assert.equal(h.w.document.getElementById('activityTimeRecovery')?.hidden,true);
        h.advance(86400001);await h.click('stopActivity');
        assert.equal(h.events.length,1);const sessions=(await h.w.supabaseClient.from('atividades').select()).data;
        assert.equal(sessions.length,1);assert.equal(sessions[0].duracao_segundos,120);assert.equal(sessions[0].credito_minutos,2);
    }finally{h.close();}
});
