import { createAssistant } from '../../../server/assistant.mjs';
import { createPrismaStore } from '../../../server/prisma-store.mjs';
import { createPrismaGateway } from '../../../server/prisma-gateway.mjs';
const env = Deno.env;
const publicKeys=JSON.parse(env.get('SUPABASE_PUBLISHABLE_KEYS')||'{}');
const privateKeys=JSON.parse(env.get('SUPABASE_SECRET_KEYS')||'{}');
const config={
  apiKey:env.get('GROQ_API_KEY')||'', freeTierConfirmed:env.get('GROQ_FREE_TIER_CONFIRMED')==='true',
  supabaseUrl:env.get('SUPABASE_URL'),publishableKey:publicKeys.default||env.get('SUPABASE_ANON_KEY')||''
};
// Chave administrativa usada APENAS para o orçamento global. Perfil e memória
// continuam usando JWT do usuário e RLS, nunca este cliente privilegiado.
async function budgetRpc(name:string,body:object,signal?:AbortSignal) {
  const secret=privateKeys.default||env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
  if(!secret) throw new Error('BUDGET_NOT_CONFIGURED');
  const response=await fetch(`${config.supabaseUrl}/rest/v1/rpc/${name}`,{
    method:'POST',headers:{apikey:secret,...(secret.startsWith('sb_secret_')?{}:{Authorization:`Bearer ${secret}`}),'Content-Type':'application/json'},
    body:JSON.stringify(body),signal:AbortSignal.any([AbortSignal.timeout(10000),...(signal?[signal]:[])])
  });
  if(!response.ok) throw new Error('BUDGET_UNAVAILABLE');return response.json();
}
const api=createAssistant(config,{store:createPrismaStore(config),budget:{
  claim:(signal?:AbortSignal)=>budgetRpc('prisma_claim_test_budget',{},signal),
  release:(lease:string)=>budgetRpc('prisma_release_test_budget',{p_lease:lease})
}});
Deno.serve(createPrismaGateway(api));
