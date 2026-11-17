import {achievement,flameColor} from './community.js';
export const STORY_SIZE={width:1080,height:1920};
export function storyModel({streak=null,message='',alias='',includeAlias=false,style='flame'}){
 if(!['flame','light','dark'].includes(style))throw new Error('Escolha um estilo válido.');
 const text=String(message).trim(),name=String(alias).trim();
 if(text.length>160||(!text&&!streak))throw new Error('Escreva uma conquista de até 160 caracteres.');
 if(includeAlias&&(name.length<2||name.length>32))throw new Error('Confira seu apelido público.');
 return {streak:streak?achievement(streak):null,message:text,alias:includeAlias?name:'',style};
}
function lines(ctx,text,width){
 const result=[];let row='';
 for(const word of text.split(/\s+/)){if(!word)continue;let piece='';for(const char of word){if(ctx.measureText(piece+char).width>width){if(row){result.push(row);row='';}result.push(piece);piece=char;}else piece+=char;}const candidate=row?row+' '+piece:piece;if(ctx.measureText(candidate).width>width){result.push(row);row=piece;}else row=candidate;}
 if(row)result.push(row);return result;
}
export async function renderStory(canvas,input){
 const model=storyModel(input);canvas.width=STORY_SIZE.width;canvas.height=STORY_SIZE.height;
 const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Seu aparelho não conseguiu criar a imagem.');
 const color=flameColor(model.streak?.days||1),dark=model.style==='dark';
 ctx.fillStyle=dark?'#161225':model.style==='light'?'#edf6f3':color;ctx.fillRect(0,0,1080,1920);
 ctx.fillStyle=model.style==='flame'?'#fff':dark?'#f2f0fa':'#162a24';
 ctx.textAlign='center';ctx.textBaseline='middle';let fontSize=64,title;
 do{ctx.font=`700 ${fontSize}px "Segoe UI",sans-serif`;title=lines(ctx,model.message||'Celebrando a minha sequência!',880);if(title.length<=4)break;fontSize-=2;}while(fontSize>=36);
 title.forEach((line,i)=>ctx.fillText(line,540,220+i*(fontSize+14)));
 ctx.save();ctx.translate(355,620);ctx.scale(15.4,15.4);
 ctx.fillStyle=model.style==='flame'?'#ffd76c':color;
 const flame=new Path2D('M13 1C17 7 22 10 22 16A10 10 0 0 1 2 16C2 12 5 8 8 6C7 10 9 12 10 12C14 9 15 5 13 1Z');ctx.fill(flame);
 ctx.fillStyle=model.style==='flame'?'#fff2ad':dark?'#f5d69e':'#ffe3a0';ctx.fill(new Path2D('M12 12C15 15 17 17 17 20A5 5 0 0 1 7 20C7 17 10 15 12 12Z'));ctx.restore();
 ctx.fillStyle=model.style==='flame'?'#fff':dark?'#f2f0fa':'#162a24';
 ctx.font='800 150px "Segoe UI",sans-serif';ctx.fillText(model.streak?`${model.streak.days} ${model.streak.days===1?'dia':'dias'}`:'Meu progresso',540,1210,900);
 ctx.font='500 46px "Segoe UI",sans-serif';ctx.fillText('Um dia de cada vez.',540,1350);
 if(model.alias){ctx.font='600 40px "Segoe UI",sans-serif';ctx.fillText(model.alias,540,1470,880);}
 const logo=new Image();logo.src=model.style==='flame'||dark?'../assets/icons/health365-brand.svg':'../assets/icons/health365-brand-ink.svg';await logo.decode();
 ctx.drawImage(logo,310,1620,460,99);
 ctx.font='400 28px "Segoe UI",sans-serif';ctx.fillText('Projeto educacional · Hábitos, não comparações.',540,1780);
 return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Não foi possível gerar o PNG.')),'image/png'));
}
export async function shareStory(blob,navigatorObject=navigator,native=globalThis.window?.Health365StoryShare){
 if(native?.isNative){if(!native.supported)throw new Error('Atualize o APK para compartilhar imagens.');await native.share(blob);return {supported:true,native:true};}
 const file=new File([blob],'minha-conquista-health365.png',{type:'image/png'});
 if(!navigatorObject.canShare?.({files:[file]})||!navigatorObject.share)return {supported:false};
 await navigatorObject.share({files:[file],title:'Minha conquista no Health365'});return {supported:true};
}
