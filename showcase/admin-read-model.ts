import {readPrimaryReferralProjection} from "../src/components/workbench/admin-referral-projection";
import {readDemoPurchases,demoPurchaseKey,reconcileDemoPurchases} from "../src/components/workbench/showcase-purchases";
export {readPrimaryReferralProjection};
export function inspectWallet(org:string){
 if(!/^(SM-ENT-000001|SIM-ORG-COLLEAGUE-ADMIN)$/.test(org))return null;
 const raw=localStorage.getItem(demoPurchaseKey(org)),rows=readDemoPurchases(org);
 if(raw!==null){const parsed=JSON.parse(raw);if(!Array.isArray(parsed)||parsed.length!==rows.length)throw Error("原始交易记录格式或数量异常")}
 return reconcileDemoPurchases(rows,org);
}
