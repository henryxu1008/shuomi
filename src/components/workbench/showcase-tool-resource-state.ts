"use client";
export type Tool = { name: string; description: string; category: string; tags: [string,string]; status: "ready" | "development"; color: string };
export const tools: Tool[] = [
  {name:"商品采集插件",description:"采集支持平台的标题、图片和规格，整理数据用于后续商品适配。",category:"采集",tags:["商品采集","我的数据"],status:"ready",color:"#62a9ff"},
  {name:"POD素材管理工具",description:"管理贴图图案与审核流程，按订单检索素材并辅助打印。",category:"图片",tags:["自有素材","官方灵感市场"],status:"ready",color:"#4fd1bd"},
  {name:"自有商品刊登工具",description:"导入并管理自有商品资料，检查必填信息后进行适配。",category:"其他",tags:["自有商品","快速刊登"],status:"ready",color:"#ad8aff"},
  {name:"指纹浏览器",description:"规划隔离店铺登录环境，方便区分不同账号的使用。",category:"环境",tags:["环境隔离","多账号"],status:"development",color:"#4dc7dc"},
  {name:"图片处理工具",description:"规划提供批量裁剪与去背景，减少重复处理图片的工作。",category:"图片",tags:["图片处理","批量优化"],status:"development",color:"#f4bf64"},
  {name:"数据导入工具",description:"规划以表格批量导入资料，按字段规则检查映射内容。",category:"数据",tags:["表格导入","字段映射"],status:"development",color:"#62a9ff"},
  {name:"自动化工具",description:"规划按规则执行重复步骤，方便统一管理流程与任务。",category:"流程",tags:["流程自动化","定时执行"],status:"development",color:"#4fd1bd"},
  {name:"批量刊登工具",description:"规划批量整理并发布商品，辅助选择目标店铺进行刊登。",category:"其他",tags:["批量刊登","多店铺"],status:"development",color:"#ad8aff"},
  {name:"订单处理工具",description:"规划集中查看订单状态，辅助识别待处理与异常订单。",category:"其他",tags:["订单汇总","异常处理"],status:"development",color:"#f38eb3"},
  {name:"库存同步工具",description:"规划汇总多渠道库存变化，辅助识别数量差异与异常。",category:"数据",tags:["库存同步","异常提醒"],status:"development",color:"#4dc7dc"},
];

const legacyKey="shuomi:showcase-tools-demo";
const key=(org:string,member:string)=>legacyKey+":"+encodeURIComponent(org)+":"+encodeURIComponent(member);
export const showcaseToolsChanged="shuomi:showcase-tools-changed";
export function readShowcaseEnabledTools(org:string,member:string):string[]{
 const admin=org==="SM-ENT-000001"&&member==="admin";
 try{const raw=sessionStorage.getItem(key(org,member))??(admin?sessionStorage.getItem(legacyKey):null);
  const value:unknown=raw===null?(admin?["POD素材管理工具"]:[]):JSON.parse(raw);
  return Array.isArray(value)?value.filter((x):x is string=>typeof x==="string"&&tools.some(t=>t.name===x&&t.status==="ready")):[];
 }catch{return []}
}
export function saveShowcaseEnabledTools(org:string,member:string,names:string[]){
 sessionStorage.setItem(key(org,member),JSON.stringify([...new Set(names.filter(name=>tools.some(t=>t.name===name&&t.status==="ready")))]));
 window.dispatchEvent(new CustomEvent(showcaseToolsChanged,{detail:{organizationId:org,memberId:member}}));
}
export function showcaseToolId(name:string){return name==="商品采集插件"?"collection":name==="POD素材管理工具"?"pod":name==="自有商品刊登工具"?"own-product":name}
