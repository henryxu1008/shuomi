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
