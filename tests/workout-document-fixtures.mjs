import {zipSync,strToU8} from 'fflate';
import {createRequire} from 'node:module';
export function docxFixture({merged=false,extra=''}={}){
  const rows=[['Exercício','Séries','Repetições','Carga (kg)'],['Supino','3','8–12','20,5']];
  const escape=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;');
  const xml=`<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Ficha trazida pelo usuário</w:t></w:r></w:p><w:tbl>${rows.map(row=>`<w:tr>${row.map(cell=>`<w:tc>${merged?'<w:tcPr><w:gridSpan w:val="2"/></w:tcPr>':''}<w:p><w:r><w:t>${escape(cell)}</w:t></w:r></w:p></w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>${extra}</w:body></w:document>`;
  return zipSync({'[Content_Types].xml':strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),'_rels/.rels':strToU8('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),'word/document.xml':strToU8(xml)});
}
export function photoFixture(){
  const require=createRequire(import.meta.url),pdfRequire=createRequire(require.resolve('pdfjs-dist/package.json'));
  const {createCanvas}=pdfRequire('@napi-rs/canvas'),canvas=createCanvas(1600,600),c=canvas.getContext('2d');
  c.fillStyle='white';c.fillRect(0,0,1600,600);c.fillStyle='black';c.font='bold 44px Arial';c.fillText('FICHA FICTICIA DE TESTE',60,70);
  c.font='38px Arial';for(const [text,x]of [['Exercicio',60],['Series',800],['Repeticoes',1000],['Carga',1320]])c.fillText(text,x,170);
  for(const [i,row]of [['Supino','3','10','20'],['Remada','3','12','15']].entries())for(const [j,x]of [60,800,1000,1320].entries())c.fillText(row[j],x,270+i*100);
  return canvas.toBuffer('image/png');
}
export async function scannedPdfFixture(){
  const require=createRequire(import.meta.url),pdfRequire=createRequire(require.resolve('pdfjs-dist/package.json'));
  const {createCanvas,loadImage}=pdfRequire('@napi-rs/canvas'),image=await loadImage(photoFixture()),canvas=createCanvas(image.width,image.height);canvas.getContext('2d').drawImage(image,0,0);
  const jpeg=canvas.toBuffer('image/jpeg'),draw='q 1600 0 0 600 0 0 cm /Im1 Do Q';
  const objects=[Buffer.from('<< /Type /Catalog /Pages 2 0 R >>'),Buffer.from('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'),Buffer.from('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 1600 600] /Resources << /XObject << /Im1 4 0 R >> >> /Contents 5 0 R >>'),Buffer.concat([Buffer.from(`<< /Type /XObject /Subtype /Image /Width 1600 /Height 600 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`),jpeg,Buffer.from('\nendstream')]),Buffer.from(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`)];
  const parts=[Buffer.from('%PDF-1.4\n')],offsets=[];let length=parts[0].length;
  for(const [i,obj]of objects.entries()){offsets.push(length);const part=Buffer.concat([Buffer.from(`${i+1} 0 obj\n`),obj,Buffer.from('\nendobj\n')]);parts.push(part);length+=part.length;}
  parts.push(Buffer.from(`xref\n0 6\n0000000000 65535 f \n${offsets.map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${length}\n%%EOF`));return new Uint8Array(Buffer.concat(parts));
}
export function pdfFixture(){
  const stream='BT /F1 18 Tf 40 760 Td (Exercicio) Tj 250 0 Td (Series) Tj 100 0 Td (Repeticoes) Tj -350 -35 Td (Supino) Tj 250 0 Td (3) Tj 100 0 Td (10) Tj ET';
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`];
  let text='%PDF-1.4\n',offsets=[0];for(let i=0;i<objects.length;i++){offsets.push(text.length);text+=`${i+1} 0 obj\n${objects[i]}\nendobj\n`;}
  const offset=text.length;text+=`xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${offset}\n%%EOF`;return new TextEncoder().encode(text);
}
