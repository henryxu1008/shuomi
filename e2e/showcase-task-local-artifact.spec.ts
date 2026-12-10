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

test("verified local title and image tasks advance remaining checks without overwriting their artifacts",async({page})=>{
 await page.goto("/shuomi/#/workbench/ai/tasks");
 await expect(page.locator("[data-task-center-preview]")).toBeVisible();
 await page.evaluate(({taskKey,batchKey})=>{
  const createdAt="2026-12-10T17:00:00Z";
  const common={scope:"无关联",state:"pending",createdAt,time:"等待处理"};
  const makeSteps=(id:string,titles:string[])=>titles.map((title,index)=>({id:id+":step:"+(index+1),title,state:index===0?"pending":"scheduled"}));
  const titleSteps=["选择并核对原商品资料","整理本地英文标题建议（未调用技能）","核对已人工采用的标题与原版本"];
  const imageSteps=["选择并核对原商品图片","整理本地 SKU 图片策划（未生成图片）","核对原图及 SKU 对应关系"];
  const titleId="local-three-title",imageId="local-three-image",blockedId="local-three-blocked";
  sessionStorage.setItem(taskKey,JSON.stringify([
   {...common,id:titleId,name:"三步标题任务",demoScenario:"amazon-title",executionSteps:makeSteps(titleId,titleSteps)},
   {...common,id:imageId,name:"三步图片任务",demoScenario:"amazon-gallery",executionSteps:makeSteps(imageId,imageSteps)},
   {...common,id:blockedId,name:"自定义平台步骤",demoScenario:"amazon-gallery",executionSteps:makeSteps(blockedId,[...imageSteps.slice(0,2),"真实平台提交"])},
  ]));
  sessionStorage.setItem(batchKey,JSON.stringify([{id:"three-step-batch",organizationId:"SM-ENT-000001",ownerMemberId:"admin",source:"Amazon",method:"fixture",name:"三步回归批次",createdAt,status:"已采集 · 待上传",demo:true,products:[{id:"three-product",name:"Bottle, blue",originalTitle:"Old bottle",sku:"THREE-SKU",source:"Amazon",status:"演示数据",price:"$12",supplyVersion:"v3",images:["https://example.test/bottle.png"],variantCount:1}]}]));
 },{taskKey,batchKey});
 const persisted=async(id:string)=>page.evaluate(({taskKey,id})=>JSON.parse(sessionStorage.getItem(taskKey)??"[]").find((item:{id:string})=>item.id===id),{taskKey,id});
 const open=async(id:string)=>{await page.goto(taskRoute+id);await page.reload();await expect(page.getByRole("dialog",{name:"任务详情"})).toBeVisible();};
 for(const id of ["local-three-title","local-three-image"]){
  await open(id);
  const panel=page.getByRole("region",{name:"本地商品成果"});
  await panel.getByRole("checkbox",{name:/Bottle, blue/}).check();
  await panel.getByRole("button",{name:"核对并生成本地成果"}).click();
  if(id==="local-three-title"){
   await expect(panel.getByRole("button",{name:"核对下一项本地步骤"})).toHaveCount(0);
   await panel.getByRole("button",{name:"采用本地标题建议 · THREE-SKU",exact:true}).click();
  }
  await expect.poll(async()=>(await persisted(id)).state).toBe("revision");
  const original=(await persisted(id)).localArtifact;
  await page.reload();
  const next=panel.getByRole("button",{name:"核对下一项本地步骤"});
  for(let completed=2;completed<=3;completed++){
   await next.click();
   await expect.poll(async()=>(await persisted(id)).executionSteps.filter((step:{state:string})=>step.state==="completed").length).toBe(completed);
   expect((await persisted(id)).localArtifact).toEqual(original);
  }
  await expect.poll(async()=>(await persisted(id)).state).toBe("completed");
  await expect(next).toHaveCount(0);
 }
 await open("local-three-blocked");
 const panel=page.getByRole("region",{name:"本地商品成果"});
 await panel.getByRole("checkbox",{name:/Bottle, blue/}).check();
 await panel.getByRole("button",{name:"核对并生成本地成果"}).click();
 await expect.poll(async()=>(await persisted("local-three-blocked")).state).toBe("revision");
 await expect(panel.getByRole("button",{name:"核对下一项本地步骤"})).toHaveCount(0);
 expect((await persisted("local-three-blocked")).executionSteps.some((step:{state:string})=>step.state==="completed")).toBe(false);
});
