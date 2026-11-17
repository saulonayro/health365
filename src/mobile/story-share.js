// Only locally generated 1080×1920 PNGs enter the native sharing boundary.
const ROOT='health365-stories';
const ownedName=/^story-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.png$/i;
export async function validateStoryPng(blob){
 if(blob?.type!=='image/png'||!blob.size||blob.size>5*1024*1024||typeof blob.arrayBuffer!=='function')throw new Error('Use uma imagem PNG de stories de até 5 MB.');
 const bytes=new Uint8Array(await blob.arrayBuffer());
 if(bytes.length<33||![137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))throw new Error('A imagem de stories é inválida.');
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(view.getUint32(8)!==13||String.fromCharCode(...bytes.slice(12,16))!=='IHDR'||view.getUint32(16)!==1080||view.getUint32(20)!==1920)throw new Error('A imagem precisa ter 1080 × 1920 pixels.');
 return bytes;
}
export function createNativeStoryShare({filesystem,share,directory,toBase64,randomUUID=()=>crypto.randomUUID(),now=()=>Date.now()}){
 let busy=false;
 async function cleanup(){
  try{
   const result=await filesystem.readdir({path:ROOT,directory});
   const owned=(result.files||[]).filter(f=>f.type==='file'&&ownedName.test(f.name)&&Number.isFinite(f.mtime)).sort((a,b)=>b.mtime-a.mtime);
   for(const [i,file]of owned.entries())if(i>=20||file.mtime<now()-86400000)await filesystem.deleteFile({path:`${ROOT}/${file.name}`,directory});
  }catch{/* Cache cleanup is best effort, never authority to delete other files. */}
 }
 return {cleanup,async share(blob){
  if(busy)throw new Error('Conclua o compartilhamento aberto antes de tentar novamente.');busy=true;
  try{
   await validateStoryPng(blob);
   const available=await share.canShare();if(!available.value)throw new Error('Compartilhamento indisponível neste aparelho.');
   const id=randomUUID(),name=`story-${id}.png`;if(!ownedName.test(name))throw new Error('Não foi possível preparar a imagem.');
   const data=await toBase64(blob);
   const file=await filesystem.writeFile({path:`${ROOT}/${name}`,directory,data,recursive:true});
   const uri=new URL(file.uri);
   if(uri.protocol!=='file:'||uri.host||uri.search||uri.hash||!uri.pathname.endsWith(`/${ROOT}/${name}`))throw new Error('Referência de imagem inválida.');
   await cleanup();
   await share.share({title:'Minha conquista no Health365',dialogTitle:'Compartilhar minha conquista',files:[file.uri]});
   return {opened:true}; // Does not establish that an Instagram story was posted.
  }catch(error){
   if(error?.message==='Share canceled'||error?.name==='AbortError')throw new DOMException('Compartilhamento cancelado.','AbortError');
   throw new Error('Não foi possível abrir o compartilhamento do Android. Tente novamente.');
  }finally{busy=false;}
 }};
}
