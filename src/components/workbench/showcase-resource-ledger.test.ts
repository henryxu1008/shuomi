import {describe,it,expect} from "vitest";
import {buildShowcaseResourceLedger} from "./showcase-resource-ledger";
import type {DemoPurchase} from "./showcase-purchases";
import type {DemoStoreBinding} from "./store-binding-demo";
const purchase:DemoPurchase={id:"p",at:"2026-12-04 12:00",type:"token 积分",quantity:10,amountCny:10,detail:"100000积分",balanceAfter:8151,status:"模拟购买成功"};
const store={id:"s",name:"测试店铺",ownerMemberId:"admin",serviceEvents:[{id:"s:period:1",at:"2026-12-04T12:00:00.000Z",kind:"续费"}]} as DemoStoreBinding;
describe("demo resource ledger",()=>{
 it("reads existing grants and new purchases once without converting credits into consumption",()=>{const r=buildShowcaseResourceLedger("SM-ENT-000001",[purchase],[store],true,"admin",Date.parse("2026-12-05T00:00:00Z"));expect(r.rows).toHaveLength(7);expect(r.rows.find(x=>x[3].includes(" · p"))?.[4]).toBe("+100,000 积分");expect(r.rows.find(x=>x[2]==="测试店铺")?.[4]).toBe("-1 期");expect(r.storeFeesThisMonth).toBe(0);expect(r.storageUsedGiB).toBeNull();});
 it("does not expose enterprise payments or another member's store records to subaccounts",()=>{expect(buildShowcaseResourceLedger("SM-ENT-000001",[purchase],[store],false,"member").rows).toEqual([]);expect(buildShowcaseResourceLedger("other",[],[],true,"admin").rows).toEqual([]);});
});
