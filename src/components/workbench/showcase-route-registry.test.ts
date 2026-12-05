import {describe,it,expect} from "vitest";
import {canonicalShowcasePath,recognizedShowcasePath,showcaseExplicitRoutes} from "./showcase-route-registry";
import {projectStoreDestination} from "./project-store-destination";
import {resolveProjectOperation} from "./project-operation-router";
describe("Showcase canonical navigation and legacy cleanup",()=>{
 it("preserves actual business tabs and redirects known stale menu aliases",()=>{
  expect(canonicalShowcasePath("/workbench/stores/mine")).toBe("/workbench/stores");
  expect(canonicalShowcasePath("/workbench/store-center/mine")).toBe("/workbench/stores");
  expect(canonicalShowcasePath("/workbench/ai/projects/mine")).toBe("/workbench/ai/projects/mine");
  expect(canonicalShowcasePath("/workbench/ai/tasks/waiting")).toBe("/workbench/ai/tasks/pending");
  expect(canonicalShowcasePath("/workbench/stores/mine/")).toBe("/workbench/stores");
 });
 it("accepts real menu routes but rejects made-up screens",()=>{
  for(const path of ["/workbench/stores","/workbench/my-supply","/workbench/my-supply/preferred","/workbench/my-supply/ecology","/workbench/store-center","/workbench/store-orders","/workbench/ai/tasks/pending","/workbench/ai/tasks/evaluating","/workbench/ai/tasks/archived","/workbench/ai/projects/mine","/workbench/ai/knowledge/mine","/workbench/agents/skills/mine","/workbench/ai/reports/all","/workbench/listing/missing"]){
   expect(recognizedShowcasePath(path)).toBe(true);
  }
  expect(recognizedShowcasePath("/workbench/stores/mine")).toBe(true);
  expect(recognizedShowcasePath("/workbench/unknown-generated-project")).toBe(false);
  expect(recognizedShowcasePath("/workbench/ai/projects/rando-ui-page")).toBe(false);
  expect(recognizedShowcasePath("/workbench/ai/tasks/random/child")).toBe(false);
 });
 it("never routes a store check to an undeclared page",()=>{
  const destination=projectStoreDestination("store-1");
  expect(destination.startsWith("/workbench/stores?")).toBe(true);
  expect(showcaseExplicitRoutes.has(destination.split("?")[0])).toBe(true);
  const stale=resolveProjectOperation({name:"确认美国站经营数据权限",businessPath:"/workbench/stores/mine"},[]);
  expect(stale.mode).toBe("inline");
 });
});
