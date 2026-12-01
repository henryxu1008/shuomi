"use client";

/** Dependency-free DOCX export for the browser-only GitHub Pages showcase.
 * Produces a valid ZIP/OOXML document (not an HTML file with a .docx suffix).
 */
type ExportableReport={title:string;type:string;createdAt:number;summary:string;source?:string;projectId?:string};
const escapeXml=(value:string)=>value.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
const cleanName=(name:string)=>name.replace(/[\\/:*?"<>|\u0000-\u001f]/g,"_").slice(0,70)||"硕米报告";
const day=(n:number)=>new Date(n).toLocaleDateString("zh-CN");
const paragraphs=(value:string)=>value.split(/\r?\n/).map(line=>{
 const text=line.trim();
 const heading=/^(?:[一二三四五六七八九十]+、|【[^】]+】|第[一二三四五六七八九十0-9]+[章节部分])/.test(text);
 return '<w:p><w:pPr>'+ (heading?'<w:pStyle w:val="Heading2"/>':'')+'<w:spacing w:after="120" w:line="360" w:lineRule="auto"/></w:pPr><w:r><w:rPr><w:rFonts w:eastAsia="Microsoft YaHei" w:ascii="Calibri"/><w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">'+escapeXml(line||" ")+'</w:t></w:r></w:p>';
}).join("");
function crc32(bytes:Uint8Array){
 let crc=0xffffffff;
 for(const byte of bytes){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
 return (crc^0xffffffff)>>>0;
}
function zipStore(files:{name:string;data:Uint8Array}[]):Blob{
 const encoder=new TextEncoder();
 const local:Uint8Array[]=[];const central:Uint8Array[]=[];let offset=0;
 const u16=(view:DataView,p:number,v:number)=>view.setUint16(p,v,true);
 const u32=(view:DataView,p:number,v:number)=>view.setUint32(p,v>>>0,true);
 for(const file of files){
  const name=encoder.encode(file.name),data=file.data,crc=crc32(data);
  const header=new Uint8Array(30+name.length);const v=new DataView(header.buffer);
  u32(v,0,0x04034b50);u16(v,4,20);u16(v,6,0x0800);u16(v,8,0);u32(v,14,crc);
  u32(v,18,data.length);u32(v,22,data.length);u16(v,26,name.length);header.set(name,30);
  local.push(header,data);
  const record=new Uint8Array(46+name.length);const c=new DataView(record.buffer);
  u32(c,0,0x02014b50);u16(c,4,20);u16(c,6,20);u16(c,8,0x0800);u16(c,10,0);
  u32(c,16,crc);u32(c,20,data.length);u32(c,24,data.length);u16(c,28,name.length);
  u32(c,42,offset);record.set(name,46);central.push(record);
  offset+=header.length+data.length;
 }
 const centralLength=central.reduce((n,r)=>n+r.length,0);
 const tail=new Uint8Array(22),v=new DataView(tail.buffer);
 u32(v,0,0x06054b50);u16(v,8,files.length);u16(v,10,files.length);
 u32(v,12,centralLength);u32(v,16,offset);
 return new Blob([...local,...central,tail] as BlobPart[],{type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"});
}
export function downloadReportDocx(report:ExportableReport){
 const encoder=new TextEncoder();
 const xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
 '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+
 '<w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr><w:r><w:t>'+escapeXml(report.title)+'</w:t></w:r></w:p>'+
 paragraphs("硕米智能引擎 · "+report.type+" · "+day(report.createdAt))+
 (report.source==="demo"?paragraphs("【模拟数据声明】本报告为交互演示，所有模拟指标均非真实业务数据。"):"")+
 paragraphs(report.summary)+
 '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body></w:document>';
 const files=[
 {name:"[Content_Types].xml",data:encoder.encode('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')},
 {name:"_rels/.rels",data:encoder.encode('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')},
 {name:"word/document.xml",data:encoder.encode(xml)}
 ];
 const blob=zipStore(files),url=URL.createObjectURL(blob),anchor=document.createElement("a");
 anchor.href=url;anchor.download=cleanName(report.title)+".docx";document.body.appendChild(anchor);anchor.click();anchor.remove();
 window.setTimeout(()=>URL.revokeObjectURL(url),5000);
}
export function printReportPdf(report:ExportableReport):boolean{
 const frame=document.createElement("iframe");
 frame.setAttribute("aria-hidden","true");
 frame.style.position="fixed";frame.style.width="0";frame.style.height="0";frame.style.border="0";
 const lines=report.summary.replace(/\r\n/g,"\n").split("\n");
 const html=lines.map(line=>{const trimmed=line.trim();if(!trimmed)return "<div class=\"gap\"></div>";return /^(?:[一二三四五六七八九十]+、|【[^】]+】|第[一二三四五六七八九十0-9]+[章节部分])/.test(trimmed)?"<h2>"+escapeXml(trimmed.replace(/^【|】$/g,""))+"</h2>":"<p>"+escapeXml(line)+"</p>"}).join("");
 frame.srcdoc='<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>'+escapeXml(report.title)+'</title><style>@page{size:A4;margin:17mm 18mm}body{font-family:"Microsoft YaHei","PingFang SC",sans-serif;color:#17263a;font-size:11pt;line-height:1.75}h1{font-size:21pt;line-height:1.35}p{margin:0 0 12px}.meta{color:#667085;border-bottom:1px solid #ddd;padding-bottom:12px;margin-bottom:20px}.notice{border:1px solid #bbb;background:#f8f8f8;padding:10px;margin-bottom:14px}article{overflow-wrap:anywhere}article h2{font-size:13pt;margin:16pt 0 6pt;padding-bottom:4pt;border-bottom:1px solid #e4e7ec;break-after:avoid}article p{margin:0 0 6pt;white-space:pre-wrap;line-height:1.75}article .gap{height:6pt}footer{margin-top:24px;border-top:1px solid #ddd;color:#667085;font-size:9pt}</style></head><body><h1>'+escapeXml(report.title)+'</h1><p class="meta">硕米智能引擎 · '+escapeXml(report.type)+' · '+day(report.createdAt)+'</p>'+(report.source==="demo"?'<p class="notice">模拟数据声明：本报告为演示材料，非真实经营结果。</p>':'')+'<article>'+html+'</article><footer>硕米智能引擎 · 报告导出</footer></body></html>';
 document.body.appendChild(frame);
 frame.onload=()=>{try{frame.contentWindow?.focus();frame.contentWindow?.print();}finally{window.setTimeout(()=>frame.remove(),60000)}};
 return true;
}

/** Download a real PDF document directly, without opening the browser print dialog.
 * Canvas rendering preserves Chinese glyphs using the user's installed browser fonts.
 * The resulting PDF contains JPEG page images (so text is not selectable).
 */
export function downloadReportPdf(report:ExportableReport){
 const W=1240,H=1754,margin=90,bottom=1650;
 const canvas=document.createElement("canvas");canvas.width=W;canvas.height=H;
 const ctx=canvas.getContext("2d");
 if(!ctx)throw new Error("当前浏览器不支持 PDF 导出");
 const images:Uint8Array[]=[];
 let y=0;
 const begin=()=>{
  ctx.fillStyle="#fff";ctx.fillRect(0,0,W,H);
  ctx.fillStyle="#182536";ctx.textBaseline="top";
  y=margin;
 };
 const finish=()=>{
  const data=canvas.toDataURL("image/jpeg",.88).split(",")[1];
  const raw=atob(data),bytes=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  images.push(bytes);
 };
 const font=(size:number,bold=false)=>{
  ctx.font=(bold?"700 ":"400 ")+size+'px "Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif';
 };
 const line=(value:string,size=27,bold=false,indent=0)=>{
  const lineHeight=size*1.7;
  font(size,bold);
  const width=W-margin*2-indent;
  let current="";
  const flush=()=>{
   if(y+lineHeight>bottom){finish();begin();font(size,bold)}
   ctx.fillText(current||" ",margin+indent,y);
   y+=lineHeight;
   current="";
  };
  for(const char of value){
   if(ctx.measureText(current+char).width>width&&current)flush();
   current+=char;
  }
  flush();
 };
 begin();
 line(report.title,42,true);y+=12;
 ctx.fillStyle="#56657a";
 line("硕米智能引擎 · "+report.type+" · "+day(report.createdAt),21);
 ctx.fillStyle="#182536";y+=35;
 if(report.source==="demo"){
  line("模拟数据声明：本报告为演示材料，不代表真实经营结果。",20);
  y+=24;
 }
 for(const raw of report.summary.replace(/\r\n/g,"\n").split("\n")){
  if(!raw.trim()){y+=15;continue}
  const isHeading=/^(?:[一二三四五六七八九十]+、|【[^】]+】|第[一二三四五六七八九十0-9]+[章节部分])/.test(raw.trim());
  if(isHeading)y+=16;
  line(raw.trim().replace(/^【|】$/g,""),isHeading?32:26,isHeading);
  if(isHeading)y+=5;
 }
 finish();
 const encoder=new TextEncoder();
 const output:Uint8Array[]=[];
 let total=0;
 const offsets:number[]=[0];
 const add=(bytes:Uint8Array)=>{output.push(bytes);total+=bytes.byteLength};
 const txt=(value:string)=>add(encoder.encode(value));
 txt("%PDF-1.4\n");
 const objectCount=2+images.length*3;
 const object=(n:number,body:string)=>{
  offsets[n]=total;
  txt(n+" 0 obj\n"+body+"\nendobj\n");
 };
 object(1,"<< /Type /Catalog /Pages 2 0 R >>");
 const kids=images.map((_,i)=>(3+i*3)+" 0 R").join(" ");
 object(2,"<< /Type /Pages /Kids ["+kids+"] /Count "+images.length+" >>");
 for(let i=0;i<images.length;i++){
  const n=3+i*3,img=images[i];
  object(n,"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 "+(n+1)+" 0 R >> >> /Contents "+(n+2)+" 0 R >>");
  offsets[n+1]=total;
  txt((n+1)+" 0 obj\n<< /Type /XObject /Subtype /Image /Width "+W+" /Height "+H+" /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length "+img.length+" >>\nstream\n");
  add(img);txt("\nendstream\nendobj\n");
  const commands="q\n595 0 0 842 0 0 cm\n/Im0 Do\nQ\n";
  object(n+2,"<< /Length "+encoder.encode(commands).length+" >>\nstream\n"+commands+"endstream");
 }
 const xref=total;
 txt("xref\n0 "+(objectCount+1)+"\n0000000000 65535 f \n");
 for(let i=1;i<=objectCount;i++)txt(String(offsets[i]).padStart(10,"0")+" 00000 n \n");
 txt("trailer\n<< /Size "+(objectCount+1)+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n");
 const blob=new Blob(output as BlobPart[],{type:"application/pdf"});
 const url=URL.createObjectURL(blob),anchor=document.createElement("a");
 anchor.href=url;anchor.download=cleanName(report.title)+".pdf";document.body.appendChild(anchor);anchor.click();anchor.remove();
 window.setTimeout(()=>URL.revokeObjectURL(url),5000);
}
