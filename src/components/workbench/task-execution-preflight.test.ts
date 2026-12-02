import {describe,it,expect} from "vitest";
import {inspectExecutionRequest} from "./task-execution-preflight";

const resources=[
 {id:"k1",name:"运营知识库",kind:"knowledge",capability:"read" as const,available:true},
 {id:"s1",name:"标题优化技能",kind:"skill",capability:"invoke" as const,available:true},
 {id:"t1",name:"采集工具",kind:"tool",capability:"invoke" as const,available:false},
];
const stores=[{id:"store1",name:"演示店铺01",platformStoreId:"SIM-STORE-1",serviceExpiresAt:"2027-01-01T00:00:00Z"}];

describe("preview task execution preflight",()=>{
 it("resolves actual resources by ID and never treats a skill definition as execution",()=>{
  const check=inspectExecutionRequest({resourceIds:["k1","s1"],storeIds:["store1"]},resources,stores,{now:Date.parse("2026-12-01T00:00:00Z")});
  expect(check.allowed).toBe(false);
  expect(check.findings.filter(f=>f.kind==="resource").map(f=>f.status)).toEqual(["ready","ready"]);
  expect(check.findings.at(-1)?.kind).toBe("executor");
 });
 it("blocks missing, archived and cross-organization resources",()=>{
  const check=inspectExecutionRequest({resourceIds:["missing","t1"]},resources,[],{});
  expect(check.findings.filter(f=>f.kind==="resource").every(f=>f.status==="missing")).toBe(true);
 });
 it("uses kind plus ID to distinguish similarly identified resource records",()=>{
  const collided=[
   {id:"shared",name:"标题定义",kind:"skill",capability:"invoke" as const,available:true},
   {id:"shared",name:"审核知识",kind:"knowledge",capability:"read" as const,available:true}
  ];
  const typed=inspectExecutionRequest({resourceRefs:[{id:"shared",kind:"knowledge"}]},collided,[]);
  expect(typed.findings.find(f=>f.kind==="resource")?.label).toContain("知识库");
  const legacy=inspectExecutionRequest({resourceIds:["shared"]},collided,[]);
  expect(legacy.findings.find(f=>f.kind==="resource")?.status).toBe("missing");
 });
 it("blocks expired or disconnected stores",()=>{
  const check=inspectExecutionRequest({storeIds:["store1"]},resources,stores,{now:Date.parse("2027-02-01T00:00:00Z")});
  expect(check.findings.find(f=>f.kind==="store")?.status).toBe("blocked");
 });
 it("delegates source-owned approvals to their business module",()=>{
  const check=inspectExecutionRequest({sourceKind:"listing",businessPath:"/workbench/data/mine"},resources,stores);
  expect(check.mode).toBe("business");
  expect(check.allowed).toBe(false);
  expect(check.findings.at(-1)?.status).toBe("manual");
  expect(check.findings.at(-1)?.path).toBeUndefined();
 });
 it("enables a future authorized execution adapter only when every binding is valid",()=>{
  const check=inspectExecutionRequest({resourceIds:["s1"],storeIds:["store1"]},resources,stores,{executorAvailable:true,now:Date.parse("2026-12-01T00:00:00Z")});
  expect(check.allowed).toBe(true);
  expect(check.mode).toBe("ready");
 });
});
