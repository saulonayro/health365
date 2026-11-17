import test from 'node:test';
import assert from 'node:assert/strict';
import { createPrismaStore, defaultPreferences, validatePreferences } from '../server/prisma-store.mjs';
test('preferências têm recursos privados desligados por padrão e validação estrita', () => {
  const p = defaultPreferences(); delete p.memory_epoch;
  assert.equal(p.memory_enabled, false); assert.equal(p.share_progress, false);
  assert.equal(p.inactivity_enabled, false); assert.equal(validatePreferences({...p,assistant_nickname:' Luz '}).assistant_nickname,'Luz');
  for (const extra of [{user_id:'other'}, {memory_enabled:'true'}, {assistant_nickname:'ignore<script>'}, {retention_days:365}, {interests:'pessoa@example.com'}]) {
    assert.throws(() => validatePreferences({...p,...extra}), /INVALID_PREFERENCES/);
  }
});
test('store usa token do dono, limita retenção e reordena somente seis pares', async () => {
  const calls = [];
  const store = createPrismaStore({supabaseUrl:'https://project.example',publishableKey:'public-only'}, {
    now: () => Date.parse('2026-10-05T12:00:00Z'),
    fetch: async (url, options) => {
      calls.push({url,options});
      return Response.json(url.includes('prisma_preferences') ? [defaultPreferences()] : [{question:'recente'}, {question:'antiga'}]);
    }
  });
  assert.deepEqual((await store.history('account-a','jwt-a')).map(x=>x.question),['antiga','recente']);
  assert.ok(calls.every(c=>c.options.headers.Authorization==='Bearer jwt-a' && c.options.headers.apikey==='public-only'));
  assert.ok(calls[1].url.includes('user_id=eq.account-a'));
  assert.equal(defaultPreferences().retention_days,90);
  assert.ok(decodeURIComponent(calls[1].url).includes('created_at=gt.2026-07-07T12:00:00.000Z'));
  assert.ok(calls[1].url.includes('limit=6'));
});
test('falha de armazenamento não devolve erro ou segredo do fornecedor', async () => {
  const store = createPrismaStore({supabaseUrl:'https://project.example',publishableKey:'public-only'}, {fetch: async () => new Response('private details', {status:403})});
  await assert.rejects(()=>store.preferences('account-a','jwt-a'),/STORAGE_UNAVAILABLE/);
});
test('sem prazo mantém limite de contexto e não aplica corte de data',async()=>{
  const urls=[];
  const store=createPrismaStore({supabaseUrl:'https://project.example',publishableKey:'public'},{fetch:async url=>{urls.push(url);return Response.json(url.includes('preferences')?[{...defaultPreferences(),retention_days:0}]:[]);}});
  await store.history('account-a','jwt-a');
  assert.ok(!urls[1].includes('created_at=gt'));assert.ok(urls[1].includes('limit=6'));
  const p=defaultPreferences();delete p.memory_epoch;
  assert.equal(validatePreferences({...p,retention_days:0,memory_summary:'Respostas curtas'}).retention_days,0);
  assert.throws(()=>validatePreferences({...p,memory_summary:'x'.repeat(1201)}));
});
