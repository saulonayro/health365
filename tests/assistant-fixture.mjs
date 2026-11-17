// Fixtures de conteúdo testam a Prisma depois da autorização. account-controls
// importa a implementação real e exercita a verificação MFA no servidor.
import {createAssistant as realAssistant} from '../server/assistant.mjs';
export {sources,screenQuestion} from '../server/assistant.mjs';
export function createAssistant(config={},dependencies={}) {
  const fetcher=dependencies.fetch||globalThis.fetch;
  return realAssistant(config,{...dependencies,fetch:(url,options)=>url.endsWith('/rest/v1/rpc/account_capabilities')?
    Promise.resolve(Response.json({version:1,mfaAllowed:true,avatarsPrivate:false})):fetcher(url,options)});
}
