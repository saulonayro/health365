import {documentType,readDocx,imageDimensions,positionedContent,checkExtractedText} from './documents.js';

const stopped=signal=>{if(signal?.aborted)throw new DOMException('Leitura cancelada.','AbortError');};
const base=()=>new URL('../assets/vendor/workout-readers/',document.baseURI).href;
const scripts=new Map();
function abortable(promise,signal){
  if(!signal)return promise;stopped(signal);
  return new Promise((resolve,reject)=>{const stop=()=>reject(new DOMException('Leitura cancelada.','AbortError'));signal.addEventListener('abort',stop,{once:true});Promise.resolve(promise).then(resolve,reject).finally(()=>signal.removeEventListener('abort',stop));});
}
async function library(file,globalName){
  if(window[globalName])return window[globalName];
  if(!scripts.has(file))scripts.set(file,new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src=base()+file;script.onload=()=>resolve(window[globalName]);script.onerror=()=>{scripts.delete(file);script.remove();reject(new Error('Não foi possível carregar o leitor local. Reabra a página e tente novamente.'));};document.head.append(script);
  }));return scripts.get(file);
}
export async function recognizeImage(canvas,{signal,onProgress=()=>{},createWorker,assets}={}){
  stopped(signal);onProgress('Preparando o leitor de fotos neste dispositivo…');const Tesseract=createWorker?null:await library('ocr-runtime.min.js','Health365OCR');stopped(signal);
  assets??=base();let worker,rejectError,lastPercent=-1;const rejected=new Promise((_,reject)=>{rejectError=reject;});
  const stop=()=>{Tesseract?.terminateAll();if(worker)void worker.terminate();};signal?.addEventListener('abort',stop,{once:true});
  try{
    const pending=(createWorker??Tesseract.createWorker)('por',1,{
      // AAPT expande assets .gz e remove a extensão no APK. Web conserva gzip.
      workerPath:assets+'ocr-worker.min.js',workerBlobURL:false,corePath:assets+'core',langPath:assets+'lang',cacheMethod:'none',gzip:!(globalThis.window?.Capacitor?.getPlatform?.()==='android'),errorHandler:()=>rejectError(new Error('O leitor não conseguiu reconhecer a imagem. Tente uma foto mais nítida.')),
      logger:event=>{if(!signal?.aborted&&event.status==='recognizing text'){const percent=Math.floor(event.progress*4)*25;if(percent!==lastPercent){lastPercent=percent;onProgress(`Reconhecendo texto: ${percent}%.`);}}}
    });
    pending.then(w=>{if(signal?.aborted)void w.terminate();},()=>{});
    worker=await abortable(Promise.race([pending,rejected]),signal);stopped(signal);
    const {data}=await abortable(Promise.race([worker.recognize(canvas,{}, {text:true,blocks:true}),rejected]),signal);stopped(signal);
    const words=[];for(const block of data.blocks??[])for(const paragraph of block.paragraphs??[])for(const line of paragraph.lines??[])for(const word of line.words??[]){const b=word.bbox;words.push({text:word.text,x:b.x0,y:(b.y0+b.y1)/2,height:b.y1-b.y0});}
    const positioned=positionedContent(words);
    return {...positioned,text:checkExtractedText(data.text||positioned.text),notices:['Reconhecimento automático pode errar nomes e números. Confira tudo com a imagem original, especialmente cargas e repetições.']};
  }finally{signal?.removeEventListener('abort',stop);Tesseract?.terminateAll();if(worker)await worker.terminate();}
}
export async function readPdf(bytes,{signal,onProgress=()=>{},pdf,ocr=recognizeImage,canvasFactory=()=>document.createElement('canvas'),assets}={}){
  documentType('documento.pdf',bytes);stopped(signal);pdf??=await library('pdf.min.js','Health365Pdf');stopped(signal);
  assets??=base();pdf.GlobalWorkerOptions.workerSrc=assets+'pdf-worker.min.js';
  const task=pdf.getDocument({data:bytes,isEvalSupported:false,enableXfa:false,stopAtErrors:true,maxImageSize:20000000,
    disableFontFace:true,isOffscreenCanvasSupported:false,isImageDecoderSupported:false,useWorkerFetch:false,
    cMapUrl:assets+'cmaps/',cMapPacked:true,standardFontDataUrl:assets+'fonts/',wasmUrl:assets+'pdf-wasm/'});
  let protectedPdf=false;task.onPassword=()=>{protectedPdf=true;void task.destroy().catch(()=>{});};
  const stop=()=>{void task.destroy().catch(()=>{});};signal?.addEventListener('abort',stop,{once:true});
  try{
    const doc=await task.promise;stopped(signal);if(doc.numPages>5)throw new Error('Use PDF de até cinco páginas. Separe o arquivo; nenhuma página foi importada.');
    const texts=[],tables=[],notices=[];
    for(let n=1;n<=doc.numPages;n++){
      stopped(signal);onProgress(`Lendo página ${n} de ${doc.numPages}…`);const page=await doc.getPage(n),content=await page.getTextContent();stopped(signal);
      const items=content.items.filter(i=>i.str?.trim()).map(i=>({text:i.str,x:i.transform[4],y:-i.transform[5],height:Math.max(1,Math.abs(i.height))}));
      let result=positionedContent(items);
      if(!result.text.trim()){
        onProgress(`Página ${n} é uma imagem. Reconhecendo o texto…`);
        const v=page.getViewport({scale:1}),scale=Math.min(2,Math.sqrt(2500000/(v.width*v.height)),2400/Math.max(v.width,v.height));
        const viewport=page.getViewport({scale});if(!Number.isFinite(viewport.width*viewport.height)||viewport.width<=0||viewport.height<=0)throw new Error('Dimensões inválidas no PDF.');
        const canvas=canvasFactory();canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
        try{const render=page.render({canvas,canvasContext:canvas.getContext('2d'),viewport});await render.promise;stopped(signal);result=await ocr(canvas,{signal,onProgress});notices.push('Uma ou mais páginas passaram por reconhecimento de imagem; pode haver erros.');}finally{canvas.width=canvas.height=0;}
      }
      if(!result.text.trim())throw new Error(`Não foi possível ler a página ${n}. Envie uma imagem mais nítida. Nenhuma página foi importada.`);
      texts.push(result.text);checkExtractedText(texts.join('\n'));tables.push(...result.tables);page.cleanup();
    }
    return {text:texts.join('\n\n'),tables,notices:[...new Set(notices),'Links, scripts, anexos e formulários do PDF não são executados nem importados.']};
  }catch(error){stopped(signal);if(protectedPdf||error.name==='PasswordException')throw new Error('PDF protegido por senha não é aceito. Exporte uma cópia sem proteção.');throw error;}
  finally{signal?.removeEventListener('abort',stop);await task.destroy().catch(()=>{});}
}
export async function readPhoto(file,bytes,{signal,onProgress=()=>{},ocr=recognizeImage}={}){
  const dimensions=imageDimensions(bytes);stopped(signal);const url=URL.createObjectURL(file),img=new Image();
  try{
    await new Promise((resolve,reject)=>{const cancel=()=>{img.src='';reject(new DOMException('Leitura cancelada.','AbortError'));};signal?.addEventListener('abort',cancel,{once:true});const clean=()=>signal?.removeEventListener('abort',cancel);img.onload=()=>{clean();resolve();};img.onerror=()=>{clean();reject(new Error('Não foi possível abrir a foto. Use JPG ou PNG não corrompido.'));};img.src=url;});stopped(signal);
    if(img.naturalWidth*img.naturalHeight>20000000||!img.naturalWidth)throw new Error('A foto excede os limites de resolução.');
    const ratio=Math.min(1,2400/Math.max(dimensions.width,dimensions.height)),canvas=document.createElement('canvas');canvas.width=Math.round(img.naturalWidth*ratio);canvas.height=Math.round(img.naturalHeight*ratio);
    try{canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);return await ocr(canvas,{signal,onProgress});}finally{canvas.width=canvas.height=0;}
  }finally{img.src='';URL.revokeObjectURL(url);}
}
export async function readUploadedDocument(file,options){
  const bytes=new Uint8Array(await file.arrayBuffer());stopped(options?.signal);const kind=documentType(file.name,bytes);
  const result=kind==='docx'?readDocx(bytes):kind==='pdf'?await readPdf(bytes,options):await readPhoto(file,bytes,options);
  stopped(options?.signal);return result;
}
