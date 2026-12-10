"use client";
import {useEffect} from "react";
import {readSuite,readMemberReferralPortfolio,type ReferralPortfolio} from "./account/showcase-account-state";
const PREFIX="shuomi:admin-referral-summary-v1:";
const PRIMARY="SM-ENT-000001";
const idOk=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9:_-]{1,180}$/.test(v);
const timeOk=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v)&&Math.abs(v)<=8640000000000000;
const cents=(v:number)=>{const n=Math.round(v*100);if(typeof v!=="number"||!Number.isSafeInteger(n)||n<0||Math.abs(v*100-n)>0.00001)throw Error("invalid amount");return n};
const label=(v:unknown)=>{if(typeof v!=="string"||v.length>160)throw Error("invalid label");return v};
function projectMember(memberId:string,p:ReferralPortfolio){
 if(!idOk(memberId)||[p.referredCustomers,p.referrals,p.withdrawals].some(rows=>!Array.isArray(rows)||rows.length>500||new Set(rows.map(x=>x.id)).size!==rows.length||rows.some(x=>!idOk(x.id))))throw Error("invalid portfolio");
 const customers=p.referredCustomers.map(x=>{if(!timeOk(x.registeredAt))throw Error("invalid date");return {id:x.id,name:label(x.name),at:x.registeredAt,paid:cents(x.storeFeeCny),commission:cents(x.commissionCny)}});
 const earnings=p.referrals.map(x=>{if(!timeOk(x.at)||!["已结算","已提现"].includes(x.status))throw Error("invalid earning");return {id:x.id,at:x.at,referred:label(x.referred),orderId:idOk(x.orderId)?x.orderId:"",amount:cents(x.amount),paid:x.paidCny===undefined?null:cents(x.paidCny),rate:typeof x.rate==="number"&&Number.isFinite(x.rate)&&x.rate>=0&&x.rate<=1?x.rate:null,status:x.status}});
 const withdrawals=p.withdrawals.map(x=>{if(!timeOk(x.at)||!["模拟审核通过","已转入钱包","提现中","已驳回"].includes(x.status))throw Error("invalid withdrawal");return {id:x.id,at:x.at,amount:cents(x.amount),method:x.status==="已转入钱包"?"企业钱包":"收款账户",status:x.status}});
 return {memberId,customers,earnings,withdrawals};
}
export function readPrimaryReferralProjection(){
 const suite=readSuite(true),accepted=suite.members.filter(m=>m.status!=="邀请中");
 if(accepted.length>100||new Set(accepted.map(m=>m.id)).size!==accepted.length)throw Error("成员范围无效");
 return {schema:1,organizationId:PRIMARY,members:accepted.map(m=>projectMember(m.id,m.id==="admin"?suite:readMemberReferralPortfolio(m.id,PRIMARY,true)))};
}
/** Read-only scoped projection. Never export payout account, referral codes,
 * visitor identifiers, audit messages or raw portfolios. Demo only. */
export function useAdminReferralProjection(org:string,member:string,authorized:boolean){
 useEffect(()=>{
  if(!authorized||!idOk(org)||!idOk(member))return;
  const key=PREFIX+org;
  const refresh=()=>{
   try{
    let members:ReturnType<typeof projectMember>[]|null=null;
    try{
     if(org===PRIMARY){
      if(member!=="admin")return;
      members=readPrimaryReferralProjection().members;
     }else members=[projectMember(member,readMemberReferralPortfolio(member,org))];
    }catch{/* unknown data is not zero */}
    const payload=JSON.stringify({schema:1,organizationId:org,members});
    const previous=JSON.parse(localStorage.getItem(key)||"null");
    if(previous?.payload!==payload)localStorage.setItem(key,JSON.stringify({updatedAt:new Date().toISOString(),payload}));
   }catch{/* do not interrupt original business */}
  };
  const storage=(e:StorageEvent)=>{if(e.key===null||e.key.startsWith("shuomi-demo-member-referrals-")||e.key==="shuomi-demo-account-suite-SM-ENT-000001-v1"||e.key.startsWith("shuomi-showcase-plans-direct-purchases"))refresh()};
  const events=["shuomi-suite-updated","shuomi-member-referrals-updated","shuomi-demo-purchases-changed","focus"];
  refresh();window.addEventListener("storage",storage);for(const event of events)window.addEventListener(event,refresh);
  const clock=window.setInterval(refresh,60000);
  return()=>{window.removeEventListener("storage",storage);for(const event of events)window.removeEventListener(event,refresh);window.clearInterval(clock)};
 },[org,member,authorized]);
}
