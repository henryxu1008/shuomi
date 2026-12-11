import type {ListingScope} from "./listing-transaction-repository";

/** Durable per-scope fence shared by upgraded tabs. Old deployed bundles do
 * not honor this fence: the operator must close them before initial import. */
export const listingCutoverKey=(scope:ListingScope)=>"shuomi:listing-cutover-v1:"+JSON.stringify([scope.organizationId,scope.memberId]);
export function assertLegacyListingAccess(scope:ListingScope){
 if(typeof window==="undefined")return;
 if(localStorage.getItem(listingCutoverKey(scope))!==null)throw Error("刊登账本已进入迁移或已切换，禁止旧账本访问");
}
