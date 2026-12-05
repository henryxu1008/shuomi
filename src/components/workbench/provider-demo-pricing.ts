"use client";
import {quoteProviderOrder,buyerPrice,type MarkupRule,type ProviderKind} from "@/lib/workbench/provider-commerce";
export const providerPricingChanged="shuomi:provider-pricing-demo-changed";
export const providerQuotePrefix="shuomi:provider-pricing-demo-v1:quote:";
const rulePrefix="shuomi:provider-pricing-demo-v1:decision:";
export type DemoProviderQuote={schema:1;organizationId:"SM-ENT-000001";memberId:"admin";kind:ProviderKind;applicationId:string;itemId:string;currency:"CNY";supplierUnitCents:number;id:string};
export function demoQuoteId(kind:ProviderKind,applicationId:string,itemId:string,cents:number){
 return [kind,applicationId,itemId,String(cents)].map(encodeURIComponent).join(":");
}
export function parseDemoCny(value:string):number|null{
 const match=value.trim().match(/^(?:[¥￥]\s*)?(\d+(?:\.\d{1,2})?)(?:\s*元)?(?:\s*\/\s*(?:次|件|项))?$/);
 if(!match)return null;
 const [whole,fraction=""]=match[1].split(".");
 const cents=Number(whole)*100+Number(fraction.padEnd(2,"0"));
 return Number.isSafeInteger(cents)&&cents>0&&cents<=100000000?cents:null;
}
export function makeDemoProviderQuote(org:string,member:string,kind:ProviderKind,applicationId:string,itemId:string,value:string,currency:string="CNY"):DemoProviderQuote|null{
 if(org!=="SM-ENT-000001"||member!=="admin"||currency!=="CNY"||!applicationId||!itemId)return null;
 const cents=parseDemoCny(value);if(cents===null)return null;
 return {schema:1,organizationId:org,memberId:member,kind,applicationId,itemId,currency:"CNY",supplierUnitCents:cents,id:demoQuoteId(kind,applicationId,itemId,cents)};
}
export function projectDemoProviderQuotes(quotes:readonly DemoProviderQuote[]){
 // Separate, explicit demo projection; only scope, opaque IDs and numerical CNY
 // amounts. Do not copy supplier contacts, names, documents or real payment data.
 try{
  for(const q of quotes){
   const k=providerQuotePrefix+q.id,v=JSON.stringify(q);
   if(localStorage.getItem(k)!==v)localStorage.setItem(k,v);
  }
 }catch{/* missing projection does not imply approval */}
}
/** Internal snapshot for the local demo transaction; never render it on buyer pages. */
export function readDemoProviderPrice(q:DemoProviderQuote|null){
 if(!q)return null;
 try{
  const stored=JSON.parse(localStorage.getItem(providerQuotePrefix+q.id)||"null");
  const d=JSON.parse(localStorage.getItem(rulePrefix+q.id)||"null");
  if(stored?.id!==q.id||stored.supplierUnitCents!==q.supplierUnitCents||stored.organizationId!==q.organizationId||stored.memberId!==q.memberId||
     d?.schema!==1||d.quoteId!==q.id||d.supplierUnitCents!==q.supplierUnitCents||d.currency!==q.currency||!d.rule)return null;
  const price=quoteProviderOrder({kind:q.kind,providerId:q.organizationId,itemId:q.itemId,currency:q.currency,quantity:1,supplierUnitCents:q.supplierUnitCents,rules:{item:d.rule as MarkupRule}});
  // Compare admin display against the exact calculation; fail closed if inconsistent.
  if(price.customerCents!==d.customerCents)return null;
  return price;
 }catch{return null}
}
export function readDemoProviderSale(q:DemoProviderQuote|null){
 const price=readDemoProviderPrice(q);return price?buyerPrice(price):null;
}
export function preferredDemoQuotes(org:string,member:string,rows:readonly {id:string;status:string;supply:{currency?:string;skuPrices?:Record<string,{price:string}>};products:readonly {sourceProductId:string}[]}[]){
 return rows.filter(r=>r.status==="已通过").flatMap(r=>Object.entries(r.supply.skuPrices??{}).filter(([key])=>r.products.some(p=>key.startsWith(p.sourceProductId+":"))).map(([key,v])=>makeDemoProviderQuote(org,member,"preferred",r.id,key,v.price,r.supply.currency)).filter((x):x is DemoProviderQuote=>!!x));
}

export type DemoDeliveryTerms={warehouseCountry:string;country:string;inspectionCents:number;packingCents:number;labelingCents:number;freightCents:number;method:string;transitDays:string};
export function validateDemoDeliveryTerms(value:unknown):DemoDeliveryTerms|null{
 if(!value||typeof value!=="object")return null;
 const d=value as DemoDeliveryTerms;
 if(![d.warehouseCountry,d.country,d.method,d.transitDays].every(x=>typeof x==="string"&&x.trim().length>0&&x.length<=100))return null;
 if(![d.inspectionCents,d.packingCents,d.labelingCents,d.freightCents].every(x=>Number.isSafeInteger(x)&&x>=0&&x<=100000000))return null;
 return {warehouseCountry:d.warehouseCountry,country:d.country,inspectionCents:d.inspectionCents,packingCents:d.packingCents,labelingCents:d.labelingCents,freightCents:d.freightCents,method:d.method,transitDays:d.transitDays};
}
export function readDemoDeliveryTerms(q:DemoProviderQuote|null){
 if(!q||q.kind!=="preferred")return null;
 try{const price=readDemoProviderPrice(q);const d=JSON.parse(localStorage.getItem(rulePrefix+q.id)||"null");if(!price||d?.rule?.version!==price.ruleVersion)return null;return validateDemoDeliveryTerms(d.delivery)}catch{return null}
}
