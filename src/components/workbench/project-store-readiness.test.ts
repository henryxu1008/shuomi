import {describe,it,expect} from "vitest";
import {inspectProjectStoreReadiness} from "./project-store-readiness";
import type {DemoStoreBinding} from "./store-binding-demo";
const store:DemoStoreBinding={id:"store-1",name:"美国站演示店铺",platform:"SHEIN",region:"美国站",type:"全托管",status:"已绑定",createdAt:"2026-11-01",ownerMemberId:"admin",platformStoreId:"SIM-SHEIN-1",serviceExpiresAt:"2027-01-01T00:00:00Z"};
describe("project store check does not claim platform authorization",()=>{
 it("passes only synthetic store prerequisites",()=>{
  const result=inspectProjectStoreReadiness([store],["store-1"],"admin",Date.parse("2026-12-01T00:00:00Z"));
  expect(result.ready).toBe(true);
  expect(result.needsRealAuthorization).toBe(true);
  expect(result.message).toContain("尚未核验");
 });
 it("flags expired or inaccessible stores",()=>{
  expect(inspectProjectStoreReadiness([store],["store-1"],"colleague",Date.parse("2026-12-01T00:00:00Z")).ready).toBe(false);
  expect(inspectProjectStoreReadiness([store],["store-1"],"admin",Date.parse("2027-12-01T00:00:00Z")).ready).toBe(false);
  expect(inspectProjectStoreReadiness([],[],"admin").ready).toBe(false);
 });
});
