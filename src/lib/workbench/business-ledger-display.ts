/** Business-ledger presentation only. Raw records remain available for audit/export. */
const shanghai = new Intl.DateTimeFormat("en-CA", {
 timeZone:"Asia/Shanghai",year:"numeric",month:"2-digit",day:"2-digit",
 hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"
});
/** Historical unzoned ledger strings use the business timezone (UTC+8). */
export function ledgerTimestamp(raw:string):number {
 const value=raw.trim();
 const local=value.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?)?$/);
 if(local){
  const [,y,m,d,h="00",min="00",s="00",ms="0"]=local;
  const iso=y+"-"+m.padStart(2,"0")+"-"+d.padStart(2,"0")+"T"+h.padStart(2,"0")+":"+min+":"+s+"."+ms.padEnd(3,"0")+"+08:00";
  return Date.parse(iso);
 }
 return /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)?Date.parse(value):NaN;
}
export function ledgerTime(raw:string):string {
 const timestamp=ledgerTimestamp(raw);
 if(!Number.isFinite(timestamp))return raw||"—";
 const parts=Object.fromEntries(shanghai.formatToParts(timestamp).map(p=>[p.type,p.value]));
 return parts.year+"-"+parts.month+"-"+parts.day+" "+parts.hour+":"+parts.minute+":"+parts.second;
}
export function ledgerDay(raw:string):string {
 return Number.isFinite(ledgerTimestamp(raw))?ledgerTime(raw).slice(0,10):"";
}
export function ledgerCategory(type:string):string {
 return ({"店铺费用":"店铺服务","token 积分":"AI 积分","数据额度":"数据服务","数据资源":"数据服务","账户充值":"钱包充值"} as Record<string,string>)[type]??type;
}
/** Strip only insignificant decimal zeroes in quantities, never in currency. */
export function compactLedgerQuantity(value:string):string {
 return value.replace(/(\d+)\.(\d+)(?=\s*(?:GiB|MiB|KiB|B)\b)/g,(_match,whole:string,decimal:string)=>{
  const trimmed=decimal.replace(/0+$/,"");return whole+(trimmed?"."+trimmed:"");
 });
}
/** Preserve the actual measurement basis: a historic grant total is not spendable balance. */
export function usageBalancePresentation(raw:string=""):{value:string;basis:string}{
 if(!raw)return {value:"—",basis:"未记录"};
 if(raw.endsWith(" 成员可用"))return {value:compactLedgerQuantity(raw.slice(0,-" 成员可用".length)),basis:"成员可用"};
 if(raw.startsWith("累计到账 "))return {value:compactLedgerQuantity(raw.slice("累计到账 ".length)),basis:"累计"};
 if(raw.startsWith("购买容量 "))return {value:compactLedgerQuantity(raw.slice("购买容量 ".length)),basis:"总量"};
 if(raw.endsWith(" 可分配"))return {value:compactLedgerQuantity(raw.slice(0,-" 可分配".length)),basis:"可分配"};
 if(raw.startsWith("—"))return {value:"—",basis:"未记录"};
 return {value:compactLedgerQuantity(raw),basis:""};
}
const numeric=(value:string)=>value.match(/\d[\d,]*(?:\.\d+)?\s*(?:积分|条数据|条|期|GiB)/g)?.at(-1);
export function usagePresentation(row:readonly string[]):string[] {
 const [time,type,object,detail,change,balance]=row;
 const category=ledgerCategory(type);
 let subject=object,summary="变动";
 if(category==="店铺服务"){
  if(change.startsWith("+")){subject="店铺服务";summary="购买";}
  else{summary=detail.startsWith("续费")?"续费":detail.startsWith("开通")?"开通":"使用";}
 }else if(category==="AI 积分"){
  if(change.startsWith("+")){subject="AI 积分";summary="充值";}
  else{subject=/^硕米 (?:AI|Chat)/.test(object)?"硕米 Chat":object;summary="调用";}
 }else if(category==="数据服务"){
  subject="数据服务";summary=change.startsWith("-")?"交付":"购买";
 }else if(category==="企业存储"){
  subject="企业存储";
  summary=detail.includes("释放模拟交付")?"释放":detail.includes("保存模拟交付")?"存储":detail.includes("赠送")?"赠送":"扩容";
 }else if(category==="钱包充值"){
  subject="企业钱包";summary="充值";
 }
 return [ledgerTime(time),category,subject,summary,compactLedgerQuantity(change),usageBalancePresentation(balance).value];
}
export function orderPresentation(row:readonly string[]):string[] {
 const [time,type,detail,amount,status]=row;
 const category=ledgerCategory(type);
 const q=numeric(detail);
 let summary=detail;
 if(category==="店铺服务")summary=q?"购买 "+q:"购买店铺服务";
 else if(category==="AI 积分")summary=q?"充值 "+q:"充值 AI 积分";
 else if(category==="数据服务")summary=q?"购买 "+q:"购买数据额度";
 else if(category==="企业存储"){const storage=detail.match(/扩容\s*(\d[\d,.]*\s*GiB)/)?.[1]??q;summary=storage?"扩容 "+storage+" · 30 天":"存储扩容";}
 else if(category==="钱包充值")summary="模拟钱包充值";
 else if(category==="商品采购"){const parts=detail.split(" · ");summary=parts.length>=3?parts.slice(1,-1).join(" · "):"商品采购";}
 return [ledgerTime(time),category,summary,amount,status];
}
