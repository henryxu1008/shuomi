"use client";
import {useState} from "react";
export type PurchaseIntent={orderId:string;storeId:string;productId:string;skuId:string;quantity:number;source:string;org:string;member:string;storeName:string;region:string;destinationCountry:string;orderAmount:string;orderCreated:string;pendingPurchaseId?:string};
export type CommerceView={kind:"order";storeId:string;orderId:string}|{kind:"purchase";storeId:string;purchaseId:string}|{kind:"market";intent:PurchaseIntent};
export const commerceKey=(v:CommerceView)=>v.kind==="order"?v.kind+":"+v.storeId+":"+v.orderId:v.kind==="purchase"?v.kind+":"+v.storeId+":"+v.purchaseId:v.kind+":"+v.intent.storeId+":"+v.intent.orderId;
export type CommerceNavigation={open:(v:CommerceView)=>void;complete:(v:CommerceView)=>void;back:()=>void;close:()=>void;canBack:boolean};
export type EmbeddedCommerce={navigation:CommerceNavigation;view:CommerceView};
export function useCommerceNavigation(root?:CommerceView,onCloseRoot?:()=>void){
 const [stack,setStack]=useState<CommerceView[]>([]);
 const navigate=(view:CommerceView,replace:boolean)=>setStack(previous=>{
  if(root&&commerceKey(root)===commerceKey(view))return [];
  const key=commerceKey(view),found=previous.findIndex(v=>commerceKey(v)===key);
  if(found>=0)return previous.slice(0,found+1);
  const next=replace?previous.slice(0,-1):previous;
  return [...next.slice(-2),view];
 });
 const navigation:CommerceNavigation={open:v=>navigate(v,false),complete:v=>navigate(v,true),back:()=>setStack(s=>s.slice(0,-1)),close:()=>{setStack([]);onCloseRoot?.()},canBack:stack.length>1||Boolean(root)};
 return {view:stack.at(-1),navigation};
}
