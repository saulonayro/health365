import {zipSync,unzipSync,strToU8,strFromU8} from 'fflate';

export const FILE_LIMIT=1024*1024;
const fail=message=>{throw new Error(message);};
const clean=value=>String(value??'').trim();
const norm=value=>clean(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const aliases={dia:['dia','diasemana','day'],titulo:['treino','titulo','plano','workout'],tipo:['tipo','type'],descanso:['descanso','rest'],nome:['exercicio','exercise','atividade','nome'],series:['series','sets'],repeticoes:['repeticoes','reps','repetitions'],carga_kg:['carga','cargakg','pesokg','weightkg','weight']};
export const HEADERS=['Dia','Treino','Tipo','Descanso','Exercício','Séries','Repetições','Carga (kg)'];
const days=['Domingo','Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira','Sábado'];
export function suggestedDay(text){const key=norm(text);return days.findIndex((day,i)=>[norm(day),norm(day.replace('-feira','')),['dom','seg','ter','qua','qui','sex','sab'][i]].includes(key));}

export function parseDelimited(text) {
  if(typeof text!=='string'||text.length>100000)fail('Cole até 100 mil caracteres.');
  text=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  const first=text.split('\n')[0], delimiter=['\t',';',','].sort((a,b)=>first.split(b).length-first.split(a).length)[0];
  const rows=[];let row=[],cell='',quoted=false,closed=false;
  for(let i=0;i<=text.length;i++){
    const c=text[i];
    if(quoted){if(c===undefined)fail('Há aspas sem fechamento no texto.');if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else{quoted=false;closed=true;}}else cell+=c;}
    else if(c==='"'&&!cell&&!closed)quoted=true;
    else if(c===delimiter||c==='\n'||c===undefined){row.push(cell);cell='';closed=false;if(c!==delimiter){if(row.some(x=>x.trim()))rows.push(row);row=[];}}
    else {if(closed&&!/\s/.test(c))fail('Confira as aspas e os separadores das colunas.');cell+=c;}
    if(cell.length>2000||row.length>30||rows.length>251)fail('Use até 250 linhas de dados, 30 colunas e 2 mil caracteres por célula.');
  }
  return rows;
}

export function groupRows(rows) {
  if(!Array.isArray(rows)||rows.length<2||rows.length>251)fail('Informe cabeçalho e pelo menos um exercício, em até 250 linhas.');
  const header=rows[0].map(norm), mapped={},extra=[];
  header.forEach((name,index)=>{const key=Object.keys(aliases).find(k=>aliases[k].includes(name));if(key){if(mapped[key]!==undefined)fail('Há duas colunas para o mesmo campo. Escolha apenas uma.');mapped[key]=index;}else if(rows.slice(1).some(r=>clean(r[index])))extra.push(index);});
  if(mapped.nome===undefined)fail('Não encontrei a coluna Exercício. Use uma tabela com cabeçalho; baixe o modelo se precisar. Texto corrido ainda não é interpretado.');
  const groups=new Map(), ignored=[];
  rows.slice(1).forEach((cells,i)=>{
    if(cells.length>30||cells.some(c=>typeof c==='object'||clean(c).length>2000))fail(`Linha ${i+2}: conteúdo incompatível.`);
    if(cells.slice(header.length).some(c=>clean(c)))fail(`Linha ${i+2}: há valores sem cabeçalho.`);
    const val=key=>clean(cells[mapped[key]]), rest=val('descanso');
    if(rest&&!/^(?:sim|nao|true|false|1|0)$/i.test(norm(rest)))fail(`Linha ${i+2}: Descanso deve ser Sim ou Não.`);
    const descanso=/^(?:sim|true|1)$/i.test(rest), name=val('nome');
    if(!cells.some(c=>clean(c)))return;
    if(!name&&!descanso)fail(`Linha ${i+2}: informe o exercício ou marque Descanso.`);
    if(descanso&&[name,val('series'),val('repeticoes'),val('carga_kg')].some(Boolean))fail(`Linha ${i+2}: descanso não pode trazer exercícios ou cargas.`);
    const label=val('dia')||val('titulo')||'Treino importado', key=JSON.stringify([val('dia'),val('titulo')]);
    if(!groups.has(key))groups.set(key,{label,titulo:val('titulo')||label,sourceDay:val('dia'),sourceType:val('tipo'),descanso,exercicios:[]});
    const group=groups.get(key);
    if(group.descanso!==descanso||group.sourceType!==val('tipo'))fail(`Linha ${i+2}: o mesmo grupo tem tipos ou descansos diferentes.`);
    if(!descanso)group.exercicios.push({nome:name,series:val('series'),repeticoes:val('repeticoes'),carga_kg:val('carga_kg'),line:i+2});
    for(const j of extra)if(clean(cells[j]))ignored.push(`Linha ${i+2} · ${clean(rows[0][j])||'Coluna sem nome'}: ${clean(cells[j])}`);
    if(group.exercicios.length>30||groups.size>7)fail('Importe até sete grupos, com no máximo 30 exercícios em cada. Nada foi cortado.');
  });
  if(!groups.size)fail('Nenhum treino foi encontrado.');
  return {groups:[...groups.values()],ignored};
}

function xml(text,Parser=globalThis.DOMParser){
  if(!Parser||/<!DOCTYPE|<!ENTITY/i.test(text))fail('XML não permitido.');
  const doc=new Parser().parseFromString(text,'application/xml');if(doc.getElementsByTagName('parsererror').length)fail('O Excel contém XML inválido.');return doc;
}
const tags=(node,name)=>[...node.getElementsByTagNameNS('*',name)];
export function readXlsx(bytes,Parser=globalThis.DOMParser){
  if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>FILE_LIMIT)fail('Use um Excel de até 1 MB.');
  let expanded=0,count=0,files;const names=new Set();
  try {files=unzipSync(bytes,{filter:entry=>{
    count++;expanded+=entry.originalSize;
    if(names.has(entry.name))fail('Há entradas duplicadas no arquivo.');names.add(entry.name);
    if(count>80||entry.originalSize>2*1024*1024||expanded>5*1024*1024||entry.originalSize>Math.max(2048,entry.size*250)||/\\|(^|\/)\.\.(\/|$)|^\//.test(entry.name))fail('Arquivo compactado fora dos limites.');
    if(/vbaProject|macro|externalLinks|embeddings|activeX/i.test(entry.name))fail('Macros, vínculos e objetos incorporados não são aceitos.');
    return /\.(?:xml|rels)$/i.test(entry.name);
  }});}catch(error){fail(`Não foi possível abrir este Excel: ${error.message}`);}
  if(Object.values(files).reduce((total,data)=>total+data.length,0)>5*1024*1024)fail('Arquivo descompactado fora dos limites.');
  const part=name=>{if(!files[name])fail('Estrutura Excel incompleta.');return xml(strFromU8(files[name]),Parser);};
  for(const [name,data]of Object.entries(files))if(name.endsWith('.rels')&&tags(xml(strFromU8(data),Parser),'Relationship').some(r=>r.getAttribute('TargetMode')==='External'))fail('Vínculos externos não são aceitos.');
  const workbook=part('xl/workbook.xml'),rels=tags(part('xl/_rels/workbook.xml.rels'),'Relationship');
  const strings=files['xl/sharedStrings.xml']?tags(part('xl/sharedStrings.xml'),'si').map(si=>tags(si,'t').map(t=>t.textContent).join('')):[];
  return tags(workbook,'sheet').map(sheet=>{
    if(sheet.getAttribute('state')&&sheet.getAttribute('state')!=='visible')fail('Há abas ocultas. Exporte somente as abas visíveis desejadas.');
    const rel=rels.find(r=>r.getAttribute('Id')===sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id'));
    const target=rel?.getAttribute('Target');if(!target||/\.\.|\\/.test(target))fail('Referência de aba inválida.');
    const path=target.startsWith('/xl/')?target.slice(1):`xl/${target}`;
    const doc=part(path);if(tags(doc,'f').length||tags(doc,'mergeCell').length)fail('Fórmulas e células mescladas não são aceitas. Exporte uma cópia só com valores.');
    const seen=new Set();
    const rows=tags(doc,'row').map(row=>{const values=[];for(const cell of tags(row,'c')){
      const ref=cell.getAttribute('r')?.match(/^([A-Z]+)(\d+)$/);if(!ref)fail('Célula sem endereço.');
      if(seen.has(ref[0]))fail('Há células com endereços duplicados.');seen.add(ref[0]);
      let col=0;for(const char of ref[1])col=col*26+char.charCodeAt(0)-64;if(col>30)fail('Use até 30 colunas.');
      const type=cell.getAttribute('t'),value=tags(cell,'v')[0]?.textContent??'';
      if(type==='e')fail('A planilha contém uma célula de erro.');
      if(type==='s'&&!/^\d+$/.test(value))fail('Índice de texto inválido.');
      values[col-1]=type==='s'?strings[Number(value)]:type==='inlineStr'?tags(cell,'t').map(t=>t.textContent).join(''):value;
      if(values[col-1]===undefined||String(values[col-1]).length>2000)fail('Célula inválida ou extensa demais.');
    }return Array.from({length:values.length},(_,i)=>values[i]??'');}).filter(row=>row.some(c=>clean(c)));
    if(rows.length>251)fail('Use até 250 linhas de dados.');return {name:sheet.getAttribute('name'),rows};
  });
}

const esc=value=>{const text=String(value);if(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(text))fail('Um texto contém caracteres incompatíveis com Excel. Revise o treino antes de exportar.');return text.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));};
export function writeXlsx(plans){
  const rows=[HEADERS];
  for(const p of plans){for(const e of p.descanso?[{}]:p.exercicios)rows.push([days[p.dia_semana],p.titulo,p.tipo==='academia'?'Academia':'Outra atividade',p.descanso?'Sim':'Não',e.nome??'',e.series??'',e.repeticoes??'',e.carga_kg??'']);}
  const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const sheet=`<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="${ns}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${[20,28,20,14,36,12,16,16].map((width,i)=>`<col min="${i+1}" max="${i+1}" width="${width}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.map((row,i)=>`<row r="${i+1}" ht="24" customHeight="1">${row.map((v,j)=>`<c r="${String.fromCharCode(65+j)}${i+1}" s="${i===0?1:0}" ${typeof v==='number'?'':'t="inlineStr"'}>${typeof v==='number'?`<v>${v}</v>`:`<is><t xml:space="preserve">${esc(v)}</t></is>`}</c>`).join('')}</row>`).join('')}</sheetData><autoFilter ref="A1:H${rows.length}"/></worksheet>`;
  const content={
    '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
    '_rels/.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml':`<workbook xmlns="${ns}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Treinos" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
    'xl/styles.xml':`<styleSheet xmlns="${ns}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0F766E"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    'xl/worksheets/sheet1.xml':sheet
  };
  return zipSync(Object.fromEntries(Object.entries(content).map(([k,v])=>[k,strToU8(v)])),{level:6});
}
