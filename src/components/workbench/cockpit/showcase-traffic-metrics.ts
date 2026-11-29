// Showcase only: deterministic daily traffic and order-derived GMV.
// These fixed conversion factors are illustrative, not live exchange rates.
const demoRates:Record<string,number>={"US$":7.2,"CA$":5.2,"£":9.3,"€":7.8,"CN¥":1,"¥":1,"￥":1,"CNY":1,"USD":7.2,"CAD":5.2,"GBP":9.3,"EUR":7.8};
export const demoRateNote="演示固定汇率：USD 7.2、CAD 5.2、GBP 9.3、EUR 7.8 元人民币；非实时汇率";
export function localDay(value:Date|string){const d=typeof value==="string"?new Date(value):value;if(!Number.isFinite(d.getTime()))return "";return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")}
export function orderCnyCents(amount:string):number|null{const m=amount.trim().match(/^(US\$|CA\$|£|€|CN¥|¥|￥|CNY|USD|CAD|GBP|EUR)\s*([\d,]+(?:\.\d{1,2})?)$/);if(!m)return null;const n=Number(m[2].replace(/,/g,""));return Number.isFinite(n)?Math.round(n*demoRates[m[1]]*100):null}
export function formatDemoGmv(cents:number){return "¥"+(cents/100).toLocaleString("zh-CN",{minimumFractionDigits:2,maximumFractionDigits:2})}
function seed(value:string){let h=2166136261;for(let i=0;i<value.length;i++){h=Math.imul(h^value.charCodeAt(i),16777619)}return h>>>0}
export type DailyTraffic={storeId:string;day:string;impressions:number;clicks:number};
export function demoTraffic(org:string,stores:{id:string;createdAt:string}[],now=new Date()):DailyTraffic[]{
 const result:DailyTraffic[]=[];
 for(const store of stores){const start=localDay(store.createdAt);for(let i=29;i>=0;i--){const d=new Date(now.getFullYear(),now.getMonth(),now.getDate()-i);const day=localDay(d);if(start&&day<start)continue;const h=seed(org+"|"+store.id+"|"+day);const impressions=350+h%2450;const clicks=Math.round(impressions*(0.025+(h>>>8)%36/1000));result.push({storeId:store.id,day,impressions,clicks})}}
 return result;
}
export function summarizeTraffic(rows:DailyTraffic[]){return rows.reduce((s,r)=>({impressions:s.impressions+r.impressions,clicks:s.clicks+r.clicks}),{impressions:0,clicks:0})}
