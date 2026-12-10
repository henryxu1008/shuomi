import { describe, expect, it } from "vitest";
import type { DemoCollectedProduct, DemoCollectionBatch } from "./showcase-collection-batches";
import { adoptLocalTitle, buildLocalTaskArtifact, localProductOptions, verifiedLocalTaskArtifact } from "./task-local-outcome";

const product = (id: string, patch: Partial<DemoCollectedProduct> = {}): DemoCollectedProduct => ({
  id, name: id + ", base", sku: "SKU-" + id, source: "Amazon", status: "演示数据", price: "$10", ...patch,
});
const batch = (id: string, products: DemoCollectedProduct[], source: DemoCollectionBatch["source"] = "Amazon"): DemoCollectionBatch => ({
  id, organizationId: "org", ownerMemberId: "member", source, method: "fixture", name: id, createdAt: "2026-12-10T17:00:00Z", products, status: "已采集 · 待上传", demo: true,
});
const ref = (batchId: string, productId: string) => ({batchId,productId});
const fixtures = [batch("first",[product("not-selected")]),batch("second",[product("selected",{supplyVersion:"v2"})])];

describe("local task outcome", () => {
  it("requires a selected batch and product pair, never uses the first product", () => {
    const task = {id:"task-a",demoScenario:"amazon-title"};
    expect(buildLocalTaskArtifact(task,fixtures)).toBeUndefined();
    const wrong = buildLocalTaskArtifact({...task,selectedProducts:[ref("first","selected")]},fixtures);
    expect(wrong?.items).toEqual([expect.objectContaining({status:"blocked",batchId:"first",productId:"selected"})]);
    const exact = buildLocalTaskArtifact({...task,selectedProducts:[ref("second","selected")]},fixtures);
    expect(exact?.items).toEqual([expect.objectContaining({status:"ready",sku:"SKU-selected",sourceVersion:"v2",titleDraft:{original:"selected, base",suggested:"selected - base"}})]);
    expect(verifiedLocalTaskArtifact({...task,selectedProducts:[ref("second","selected")],localArtifact:exact})).toBeUndefined();
  });

  it("does not widen an Amazon selection or accept ambiguous source identities", () => {
    const task = {id:"task-gallery",demoScenario:"amazon-gallery",selectedProducts:[ref("chosen","p")]};
    const unrelated = batch("chosen",[product("p",{images:["https://example.test/1.png"]})],"SDS");
    expect(localProductOptions(task,[unrelated])).toEqual([]);
    expect(buildLocalTaskArtifact(task,[unrelated])?.items[0].status).toBe("blocked");
    const ambiguous = [batch("chosen",[product("p"),product("p")])];
    expect(buildLocalTaskArtifact(task,ambiguous)?.items[0].status).toBe("blocked");
  });

  it("requires explicit title adoption on the original task, product and edition", () => {
    const task = {id:"task-title",demoScenario:"amazon-title",selectedProducts:[ref("second","selected")]};
    const draft = buildLocalTaskArtifact(task,fixtures)!;
    expect(adoptLocalTitle({...task,id:"another",localArtifact:draft},draft.items[0],fixtures,"now")).toBeUndefined();
    const changedEdition = [fixtures[0],batch("second",[product("selected",{supplyVersion:"v3"})])];
    expect(adoptLocalTitle({...task,localArtifact:draft},draft.items[0],changedEdition,"now")).toBeUndefined();
    const adopted = adoptLocalTitle({...task,localArtifact:draft},draft.items[0],fixtures,"now")!;
    expect(adopted.items[0]).toMatchObject({titleApproval:{taskId:task.id,batchId:"second",productId:"selected",sourceVersion:"v2",value:"selected - base"}});
    expect(verifiedLocalTaskArtifact({...task,localArtifact:adopted})).toEqual(adopted);
    expect(verifiedLocalTaskArtifact({...task,selectedProducts:[ref("first","not-selected")],localArtifact:adopted})).toBeUndefined();
  });

  it("repairs only the remaining image work and does not replace an already verified product edition", () => {
    const task = {id:"image-task",demoScenario:"amazon-gallery",selectedProducts:[ref("picked","a"),ref("picked","b")]};
    const first = buildLocalTaskArtifact(task,[batch("picked",[product("a",{supplyVersion:"stable",images:["https://example.test/a.png"]}),product("b")])])!;
    expect(first.items.map(item=>item.status)).toEqual(["ready","blocked"]);
    expect(verifiedLocalTaskArtifact({...task,localArtifact:first})).toBeUndefined();
    const repaired = buildLocalTaskArtifact({...task,localArtifact:first},[batch("picked",[product("b",{images:["https://example.test/b.png"]})])])!;
    expect(repaired.items[0]).toBe(first.items[0]);
    expect(verifiedLocalTaskArtifact({...task,localArtifact:repaired})).toEqual(repaired);
  });

  it("retains explicit adoption while retrying an unfinished companion product", () => {
    const task = {id:"t",demoScenario:"amazon-title",selectedProducts:[ref("second","selected"),ref("third","missing")]};
    const draft = buildLocalTaskArtifact(task,fixtures)!;
    const adopted = adoptLocalTitle({...task,localArtifact:draft},draft.items[0],fixtures,"now")!;
    expect(verifiedLocalTaskArtifact({...task,localArtifact:adopted})).toBeUndefined();
    const repaired = buildLocalTaskArtifact({...task,localArtifact:adopted},[...fixtures,batch("third",[product("missing")])])!;
    expect(repaired.items[0]).toBe(adopted.items[0]);
    expect(repaired.items[1].status).toBe("ready");
    expect(verifiedLocalTaskArtifact({...task,localArtifact:repaired})).toBeUndefined();
  });
});