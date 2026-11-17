// Adaptador Fetch compartilhado com a Edge Function; não serve arquivos.
const allowedOrigins=new Set(['http://localhost:5500','http://127.0.0.1:5500','https://localhost','capacitor://localhost','https://health365-homologacao.pages.dev']);
export function createPrismaGateway(api) {
  return async request => {
    const origin=request.headers.get('origin');
    const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
      ...(allowedOrigins.has(origin)?{'Access-Control-Allow-Origin':origin,'Vary':'Origin'}:{})};
    const send=(status,body)=>new Response(JSON.stringify(body),{status,headers});
    if(origin && !allowedOrigins.has(origin)) return send(403,{message:'Origem não autorizada.'});
    if(request.method==='OPTIONS') return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'POST, GET, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type, apikey, x-client-info'}});
    const action=new URL(request.url).pathname.split('/').filter(Boolean).at(-1);
    if(action==='status' && request.method==='GET') return send(200,api.status());
    if(request.method!=='POST') return send(405,{message:'Método não permitido.'});
    if(!['chat','preferences','settings','history','clear','activity'].includes(action)) return send(404,{message:'Operação indisponível.'});
    if(!origin || !request.headers.get('content-type')?.startsWith('application/json')) return send(403,{message:'Origem ou formato inválido.'});
    const reader=request.body?.getReader(); let bytes=0, parts=[];
    try {
      if(reader) while(true) {
        const {value,done}=await reader.read(); if(done)break; bytes+=value.length;
        if(bytes>(action==='settings'?8192:4096)) {await reader.cancel();return send(413,{message:'Mensagem muito longa.'});} parts.push(value);
      }
      const joined=new Uint8Array(bytes);let offset=0;for(const p of parts){joined.set(p,offset);offset+=p.length;}
      const payload=JSON.parse(new TextDecoder().decode(joined));
      const token=request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1]||'';
      const response=action==='chat'?await api.ask(payload,token,request.signal):await api.manage(action,payload,token,request.signal);
      return send(response.status,response.body);
    } catch {return send(400,{message:'Requisição inválida.'});}
  };
}
