import { describe, expect, it } from "vitest";
import type { DemoCollectedProduct, DemoCollectionBatch } from "./showcase-collection-batches";
import { adoptLocalTitle, buildLocalTaskArtifact, localProductOptions, verifiedLocalTaskArtifact, defaultLocalProductSteps, canAdvanceSavedLocalArtifact, canApplyLocalArtifactToStep } from "./task-local-outcome";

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

  it("carries the exact adopted title and edition into the downstream SKU image output", () => {
    const selected = ref("second","selected");
    const data = [batch("second",[product("selected",{supplyVersion:"v2",images:["https://example.test/hero.png"],variantCount:2,variantDetails:[
      {sku:"X-S",label:"Small",color:"Black",size:"S",image:"https://example.test/s.png"},
      {sku:"X-M",label:"Medium",color:"Black",size:"M",image:"https://example.test/m.png"},
    ]})])];
    const content = {id:"title",demoScenario:"amazon-title",selectedProducts:[selected]};
    const candidate = buildLocalTaskArtifact(content,data)!;
    const adopted = adoptLocalTitle({...content,localArtifact:candidate},candidate.items[0],data,"now")!;
    const downstream = {id:"images",previousOutputTaskId:"title",demoScenario:"amazon-gallery",selectedProducts:[selected]};
    expect(buildLocalTaskArtifact(downstream,data)).toBeUndefined();
    expect(buildLocalTaskArtifact(downstream,data,candidate)).toBeUndefined();
    const changed = [batch("second",[{...data[0].products[0],supplyVersion:"v3"}])];
    expect(buildLocalTaskArtifact(downstream,changed,adopted)?.items[0]).toMatchObject({status:"blocked"});
    const planned = buildLocalTaskArtifact(downstream,data,adopted)!;
    expect(planned.items[0]).toMatchObject({status:"ready",imagePlan:{skuImages:[
      {sku:"X-S",url:"https://example.test/s.png"}, {sku:"X-M",url:"https://example.test/m.png"},
    ]},input:{taskId:"title",sourceVersion:"v2",adoptedTitle:{taskId:"title",productId:"selected",value:"selected - base"}}});
    expect(verifiedLocalTaskArtifact({...downstream,localArtifact:planned})).toEqual(planned);
  });

  it("does not label a variant arrangement complete if a SKU has no exact image", () => {
    const selection = {id:"imgs",demoScenario:"amazon-gallery",selectedProducts:[ref("picked","a")]};
    const x = batch("picked",[product("a",{images:["https://example.test/hero.png"],variantCount:2,variantDetails:[
      {sku:"X-S",label:"Small",color:"Black",size:"S",image:"https://example.test/s.png"},
      {sku:"X-M",label:"Medium",color:"Black",size:"M",image:""},
    ]})]);
    expect(buildLocalTaskArtifact(selection,[x])?.items[0]).toMatchObject({status:"blocked"});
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

describe("saved local artifact step progression",()=>{
  it("allows each supported step of a verified title plan without accepting custom or business steps",()=>{
    const task={id:"title-plan",demoScenario:"amazon-title",selectedProducts:[ref("second","selected")]};
    const draft=buildLocalTaskArtifact(task,fixtures)!;
    const steps=defaultLocalProductSteps(task.demoScenario)!.map((title,index)=>({title,state:index===0?"completed":"pending"}));
    expect(canAdvanceSavedLocalArtifact({...task,localArtifact:draft,executionSteps:steps})).toBe(false);
    const localArtifact=adoptLocalTitle({...task,localArtifact:draft},draft.items[0],fixtures,"now")!;
    expect(canAdvanceSavedLocalArtifact({...task,localArtifact,executionSteps:steps})).toBe(true);
    expect(canAdvanceSavedLocalArtifact({...task,localArtifact,executionSteps:steps.map((step,index)=>index===1?{...step,state:"completed"}:step)})).toBe(true);
    expect(canAdvanceSavedLocalArtifact({...task,localArtifact,executionSteps:steps.map(step=>({...step,state:"completed"}))})).toBe(false);
    expect(canAdvanceSavedLocalArtifact({...task,localArtifact,executionSteps:steps.map((step,index)=>index===1?{...step,sourceRequired:true}:step)})).toBe(false);
    expect(canAdvanceSavedLocalArtifact({...task,localArtifact,executionSteps:steps.map((step,index)=>index===2?{...step,title:"提交平台"}:step)})).toBe(false);
    expect(canApplyLocalArtifactToStep({...task,executionSteps:[{title:"外部操作",state:"pending",sourceKind:"listing"}]})).toBe(false);
    expect(canApplyLocalArtifactToStep({...task,executionSteps:[{title:"真实平台提交",state:"pending"}]})).toBe(false);
    expect(canAdvanceSavedLocalArtifact({...task,localArtifact,executionSteps:[{title:"真实平台提交",state:"pending"}]})).toBe(false);
    expect(canApplyLocalArtifactToStep(task)).toBe(true);
  });
  it("supports exact legacy gallery plans but not changed steps",()=>{
    const task={id:"gallery",demoScenario:"amazon-gallery",selectedProducts:[ref("picked","a")]};
    const localArtifact=buildLocalTaskArtifact(task,[batch("picked",[product("a",{images:["https://example.test/a.png"]})])])!;
    const executionSteps=["选择已有商品及原始图片","引用轮播图技能规划主图和附图","检查图片方案并提交确认"].map((title,index)=>({title,state:index===0?"completed":"pending"}));
    expect(canAdvanceSavedLocalArtifact({...task,localArtifact,executionSteps})).toBe(true);
    expect(canAdvanceSavedLocalArtifact({...task,localArtifact,executionSteps:executionSteps.map((step,index)=>index===1?{...step,title:"生成真实图片"}:step)})).toBe(false);
  });
});
