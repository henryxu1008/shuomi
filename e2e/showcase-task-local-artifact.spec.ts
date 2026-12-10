import {expect,test} from "@playwright/test";

const taskRoute="/shuomi/#/workbench/ai/tasks/pending?preview=1&taskId=";
const taskKey="shuomi-task-center-clean-v1:SM-ENT-000001:admin";
const projectKey="shuomi-preview-projects-clean-v1:SM-ENT-000001:admin";
const batchKey="shuomi:demo-collection-batches-v1:SM-ENT-000001";

test("chosen product, human title adoption, and exact SKU image handoff on the original edition", async ({page})=>{
 const platformWrites:string[]=[];
 page.on("request",request=>{if(!["GET","HEAD","OPTIONS"].includes(request.method()))platformWrites.push(request.url());});
 await page.goto("/shuomi/#/workbench/ai/tasks");
 await expect(page.locator("[data-task-center-preview]")).toBeVisible();
 await page.evaluate(({taskKey,projectKey,batchKey})=>{
  const createdAt="2026-12-10T17:00:00Z";
  const projectId="artifact-e2e-project";
  const common={projectId,projectRole:"planned",scope:"无关联",state:"pending",createdAt,startedAt:createdAt,time:"等待处理"};
  sessionStorage.setItem(taskKey,JSON.stringify([
   {...common,id:"artifact-e2e-title",sequence:1,name:"所选商品标题",description:"只优化明确选择的商品",demoScenario:"amazon-title",projectOutput:"title-drafts"},
   {...common,id:"artifact-e2e-images",sequence:2,name:"所选商品图片",description:"检查同一商品的原图与变体",demoScenario:"amazon-gallery",projectOutput:"image-plan",previousOutputTaskId:"artifact-e2e-title"},
  ]));
  sessionStorage.setItem(projectKey,JSON.stringify([{
   id:projectId,name:"本地资料衔接演示",goal:"核对同一原商品的标题与图片",scope:"无关联",storeScope:"none",category:"商品优化",
   status:"进行中",milestone:"标题",started:true,lifecycle:"active",progress:0,reports:[],resources:[],links:[],updated:1,visited:1,
  }]));
  const product=(id:string,sku:string,name:string)=>({id,sku,name,source:"Amazon",status:"演示数据",price:"$10",
   originalTitle:"Old "+id,supplyVersion:"e2e-v2",images:["https://example.test/"+id+"-hero.png"],variantCount:2,variantDetails:[
    {sku:sku+"-S",label:"S",color:"Black",size:"S",image:"https://example.test/"+id+"-s.png"},
    {sku:sku+"-M",label:"M",color:"Black",size:"M",image:"https://example.test/"+id+"-m.png"},
   ]});
  const make=(id:string,p:ReturnType<typeof product>)=>({id,organizationId:"SM-ENT-000001",ownerMemberId:"admin",
   source:"Amazon",method:"fixture",name:id,createdAt,products:[p],status:"已采集 · 待上传",demo:true});
  sessionStorage.setItem(batchKey,JSON.stringify([
   make("artifact-e2e-first",product("not-chosen","SKU-NOT-CHOSEN","Wrong, first item")),
   make("artifact-e2e-second",product("chosen","SKU-CHOSEN","Chosen, exact item")),
  ]));
 },{taskKey,projectKey,batchKey});
 const goto=async(id:string)=>{await page.goto(taskRoute+id);await page.reload();await expect(page.getByRole("dialog",{name:"任务详情"})).toBeVisible();};
 await goto("artifact-e2e-images");
 await expect(page.getByRole("button",{name:"核对并生成本地成果"})).toHaveCount(0);

 await goto("artifact-e2e-title");
 const outcome=page.getByRole("region",{name:"本地商品成果"});
 const run=outcome.getByRole("button",{name:"核对并生成本地成果"});
 await expect(run).toBeDisabled();
 await outcome.getByRole("checkbox",{name:/Chosen, exact item/}).check();
 await run.click();
 await expect(outcome.getByText(/尚待人工采用/)).toBeVisible();
 await expect(outcome.locator("pre")).not.toContainText("not-chosen");
 const persisted=async(id:string)=>page.evaluate(({taskKey,id})=>JSON.parse(sessionStorage.getItem(taskKey)??"[]").find((item:{id:string})=>item.id===id),{taskKey,id});
 await expect.poll(async()=>(await persisted("artifact-e2e-title")).state).toBe("pending");
 await page.reload();
 await outcome.getByRole("button",{name:"采用本地标题建议 · SKU-CHOSEN",exact:true}).click();
 await expect.poll(async()=>(await persisted("artifact-e2e-title")).state).toBe("completed");

 await goto("artifact-e2e-images");
 await expect(outcome.getByText("继续处理前序成果中的 1 款原商品。")).toBeVisible();
 await expect(outcome.getByRole("group",{name:"选择本次商品"})).toHaveCount(0);
 await outcome.getByRole("button",{name:"核对并生成本地成果"}).click();
 await expect(outcome.locator("pre")).toContainText("沿用已采用标题：Chosen - exact item");
 await expect(outcome.locator("pre")).toContainText("SKU-CHOSEN-S、SKU-CHOSEN-M");
 await expect.poll(async()=>(await persisted("artifact-e2e-images")).localArtifact?.items).toEqual([expect.objectContaining({
  status:"ready",batchId:"artifact-e2e-second",productId:"chosen",sourceVersion:"e2e-v2",
  input:{taskId:"artifact-e2e-title",sourceVersion:"e2e-v2",adoptedTitle:expect.objectContaining({value:"Chosen - exact item",productId:"chosen",sourceVersion:"e2e-v2"})},
 })]);
 expect(platformWrites).toEqual([]);
});