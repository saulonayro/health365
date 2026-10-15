import {unzipSync,strFromU8} from 'fflate';
import {groupRows,parseDelimited} from './files.js';

export const DOCUMENT_LIMIT=5*1024*1024;
export const DOCUMENT_TEXT_LIMIT=100000;
const fail=message=>{throw new Error(message);};
const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const columns={dia:['dia','day'],titulo:['treino','titulo'],nome:['exercicio','exercicios','exercise','atividade','nome'],series:['series','sets'],repeticoes:['repeticoes','reps'],carga:['carga','pesokg','cargakg']};
const known=value=>Object.keys(columns).find(k=>columns[k].includes(norm(value)));
const tags=(node,name)=>[...node.getElementsByTagNameNS('*',name)];
export function tabularText(rows){return rows.map(row=>row.map(v=>`"${String(v??'').replace(/"/g,'""')}"`).join(';')).join('\n');}
export function checkExtractedText(text){if(typeof text!=='string'||text.length>DOCUMENT_TEXT_LIMIT)fail('O texto extraído excede 100 mil caracteres. Separe o documento em arquivos menores.');return text;}
export function documentType(name,bytes){
  const ext=String(name).split('.').pop().toLowerCase();
  if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>DOCUMENT_LIMIT)fail('Use um documento ou foto de até 5 MB, não vazio.');
  const starts=signature=>signature.every((n,i)=>bytes[i]===n);
  if(ext==='docx'&&starts([80,75,3,4]))return 'docx';
  if(ext==='pdf'&&starts([37,80,68,70,45]))return 'pdf';
  if(['jpg','jpeg'].includes(ext)&&starts([255,216,255]))return 'image';
  if(ext==='png'&&starts([137,80,78,71,13,10,26,10]))return 'image';
  fail('Formato inválido. Use DOCX, PDF, JPG ou PNG reais. DOC, DOCM, HEIC, SVG e arquivos protegidos não são aceitos.');
}
function parseXml(text,Parser){
  if(/<!DOCTYPE|<!ENTITY/i.test(text))fail('O documento contém XML não permitido.');
  const doc=new Parser().parseFromString(text,'application/xml');
  if(tags(doc,'parsererror').length)fail('O DOCX contém XML inválido.');return doc;
}
export function readDocx(bytes,Parser=globalThis.DOMParser){
  documentType('documento.docx',bytes);let total=0,count=0;const names=new Set();
  const files=unzipSync(bytes,{filter:e=>{
    total+=e.originalSize;if(++count>250||e.originalSize>8*1024*1024||total>25*1024*1024||e.originalSize>Math.max(2048,e.size*250)||/\\|(^|\/)\.\.(\/|$)|^\//.test(e.name)||names.has(e.name))fail('DOCX compactado fora dos limites.');names.add(e.name);
    if(/vbaProject|activeX|embeddings/i.test(e.name))fail('Macros e objetos incorporados não são aceitos.');
    return /^(?:\[Content_Types\]\.xml|word\/document\.xml|word\/_rels\/document\.xml\.rels)$/i.test(e.name);
  }});
  if(!files['word/document.xml']||!files['[Content_Types].xml'])fail('Estrutura DOCX incompleta.');
  const types=parseXml(strFromU8(files['[Content_Types].xml']),Parser);
  if(!tags(types,'Override').some(n=>n.getAttribute('ContentType')==='application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml'))fail('O arquivo não é um DOCX comum.');
  const doc=parseXml(strFromU8(files['word/document.xml']),Parser),body=tags(doc,'body')[0];if(!body)fail('O DOCX não contém texto principal.');
  if(tags(body,'altChunk').length||tags(body,'object').length)fail('O DOCX contém conteúdo incorporado não suportado. Exporte uma cópia simples.');
  const paragraph=p=>[...p.getElementsByTagNameNS('*','r')].map(run=>[...run.children].map(n=>n.localName==='t'?n.textContent:['tab','br','cr'].includes(n.localName)?'\t':'').join('')).join('');
  const blocks=[],tables=[];let ignoredMedia=tags(body,'drawing').length+tags(body,'pict').length;
  for(const node of body.children){
    if(node.localName==='p')blocks.push(paragraph(node));
    else if(node.localName==='tbl'){
      if(tags(node,'tbl').length)fail('Tabelas aninhadas não são suportadas. Separe-as em tabelas simples.');
      const rows=[...node.children].filter(n=>n.localName==='tr').map(row=>[...row.children].filter(n=>n.localName==='tc').map(cell=>{
        if(tags(cell,'vMerge').length||tags(cell,'gridSpan').some(n=>Number(n.getAttributeNS(n.namespaceURI,'val'))>1))fail('Separe células mescladas do DOCX antes de importar.');
        return tags(cell,'p').map(paragraph).join(' ').trim();
      }));
      if(rows.length>251||rows.some(row=>row.length>30||row.some(v=>v.length>2000)))fail('Use tabelas de até 250 linhas de dados e 30 colunas.');
      blocks.push(rows.map(r=>r.join('\t')).join('\n'));tables.push(rows);
    }else if(node.localName!=='sectPr')fail('Há blocos de conteúdo não suportados. Exporte uma cópia simples.');
  }
  const text=checkExtractedText(blocks.join('\n'));if(!text.trim())fail('Não encontrei texto no DOCX. Para uma ficha em imagem, envie a foto em JPG ou PNG.');
  const notices=['Lido somente o corpo principal do DOCX; cabeçalhos, rodapés, comentários e revisões não são importados.'];
  if(ignoredMedia)notices.push('Imagens dentro do DOCX não foram lidas. Envie-as separadamente como JPG ou PNG.');
  if(files['word/_rels/document.xml.rels']){
    const rels=parseXml(strFromU8(files['word/_rels/document.xml.rels']),Parser);
    if(tags(rels,'Relationship').some(n=>n.getAttribute('TargetMode')==='External'))notices.push('Links externos não foram abertos nem importados.');
  }
  return {text,tables,notices};
}

// Só recupera colunas quando um cabeçalho e posições explícitas estão presentes.
// O conteúdo completo continua disponível para conferência, inclusive o que não couber na tabela.
export function positionedContent(items){
  const valid=items.filter(w=>typeof w.text==='string'&&w.text.trim()&&[w.x,w.y,w.height].every(Number.isFinite));
  if(valid.length>15000)fail('Há texto demais para uma única importação.');
  valid.sort((a,b)=>a.y-b.y||a.x-b.x);const lines=[];
  for(const item of valid){const last=lines.at(-1);if(last&&Math.abs(last.y-item.y)<=Math.max(2,Math.min(last.height,item.height)*.55)){last.items.push(item);}else lines.push({y:item.y,height:item.height,items:[item]});}
  for(const line of lines)line.items.sort((a,b)=>a.x-b.x);
  const text=checkExtractedText(lines.map(l=>l.items.map(w=>w.text).join(' ')).join('\n'));
  let header=null,rows=[],tables=[];
  for(const line of lines){
    const candidates=line.items.map(w=>({...w,key:known(w.text)})).filter(w=>w.key);
    if(candidates.some(w=>w.key==='nome')&&candidates.length>=2&&new Set(candidates.map(w=>w.key)).size===candidates.length){
      if(rows.length>1)tables.push(rows);header=candidates;rows=[header.map(w=>w.key==='nome'?'Exercício':w.key==='carga'?'Carga (kg)':w.text)];continue;
    }
    if(!header)continue;const row=header.map(()=>[]);
    for(const word of line.items){let index=0;for(let i=1;i<header.length;i++)if(word.x>=header[i].x-8)index=i;row[index].push(word.text);}
    rows.push(row.map(v=>v.join(' ')));
  }
  if(rows.length>1)tables.push(rows);return {text,tables};
}
export function extractionDraft(result){
  checkExtractedText(result.text);const candidates=[];
  for(const rows of result.tables??[]){try{groupRows(rows);candidates.push(rows);}catch{/* Texto permanece exposto; não é descartado nem gravado. */}}
  if(!candidates.length){
    // Texto com delimitadores explícitos pode vir de Word, PDF ou OCR; sem NLP ou prescrição.
    try{const rows=parseDelimited(result.text);groupRows(rows);candidates.push(rows);}catch{}
  }
  return {text:result.text,tables:candidates,notices:result.notices??[]};
}
export function imageDimensions(bytes){
  const type=documentType(bytes[0]===137?'foto.png':'foto.jpg',bytes);if(type!=='image')fail('Imagem inválida.');
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);let width,height;
  if(bytes[0]===137){if(bytes.length<24)fail('PNG incompleto.');width=view.getUint32(16);height=view.getUint32(20);}
  else{let pos=2;while(pos+8<bytes.length){if(bytes[pos++]!==255)continue;const marker=bytes[pos++];if([216,217].includes(marker))continue;const size=view.getUint16(pos);if(size<2||pos+size>bytes.length)fail('JPEG incompleto.');if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)){height=view.getUint16(pos+3);width=view.getUint16(pos+5);break;}pos+=size;}}
  if(!width||!height||width>10000||height>10000||width*height>20000000)fail('Use uma foto de até 20 megapixels e 10 mil pixels por lado.');return {width,height};
}
