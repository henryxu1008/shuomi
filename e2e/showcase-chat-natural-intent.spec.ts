import {expect, test} from "@playwright/test";

const chat="/shuomi/#/workbench/ai/chat/new";
const activeKey="shuomi-chat-outcomes-clean-v1:SM-ENT-000001:admin";

test("natural Chat answer, corrected single task, and exact original message after reload",async({page})=>{
 await page.goto(chat);
 const input=page.getByLabel("描述你的业务目标");
 await input.fill("你好");
 await page.getByRole("button",{name:"发送消息",exact:true}).click();
 await expect(page.getByLabel("聊天记录")).toContainText("我是硕米智能引擎");
 await expect(page.getByLabel("会话内确认任务")).toHaveCount(0);

 const goal="核对待审核商品属性，整理一份缺失资料清单";
 await input.fill(goal);
 await page.getByRole("button",{name:"发送消息",exact:true}).click();
 await page.getByRole("button",{name:"规划多任务项目"}).click();
 await expect(page.getByLabel("项目规划摘要")).toBeVisible();
 await page.getByRole("button",{name:"改为单项任务"}).click();
 await expect(page.getByLabel("任务规划摘要")).toContainText(goal);
 await page.getByRole("button",{name:"确认创建任务",exact:true}).click();
 const link=page.getByRole("link",{name:"查看刚创建的任务"});
 await expect(link).toHaveAttribute("href",/taskId=.+/);
 await expect(page.getByLabel("聊天记录").getByText(goal,{exact:true})).toHaveCount(1);
 const source=await page.evaluate(({activeKey,goal})=>{
   const state=JSON.parse(localStorage.getItem(activeKey)!);
   const message=state.messages.find((row:{role:string;text:string})=>row.role==="user"&&row.text===goal);
   const result=state.messages.find((row:{createdTaskId?:string})=>row.createdTaskId);
   return {conversationId:state.id,messageId:message.id,replySource:result.sourceMessageId,taskId:result.createdTaskId};
 },{activeKey,goal});
 expect(source.replySource).toBe(source.messageId);
 await expect(link).toHaveAttribute("href",new RegExp("taskId="+source.taskId+"$"));
 await page.reload();
 await expect(link).toHaveAttribute("href",new RegExp("taskId="+source.taskId+"$"));
 await link.click();
 await expect(page).toHaveURL(new RegExp("taskId="+source.taskId+"$"));
 const deepLink=chat+"?preview=1&conversationId="+source.conversationId+"&messageId="+source.messageId;
 await page.goto(deepLink);
 await expect(page.locator("#preview-chat-message-"+source.messageId)).toHaveText(new RegExp(goal));
 await expect(link).toHaveAttribute("href",new RegExp("taskId="+source.taskId+"$"));

 await page.goto(chat+"?preview=1&conversationId=missing&messageId="+source.messageId);
 await expect(page.getByText("没有找到当前企业和成员的原会话或消息。不会打开其他会话。")).toBeVisible();
 await expect(link).toHaveCount(0);
});

test("project draft exposes a user-correctable store requirement without claiming execution",async({page})=>{
 await page.goto(chat);
 await page.getByLabel("描述你的业务目标").fill("调研美国站保温杯市场，整理竞品后比较候选并交付清单");
 await page.getByRole("button",{name:"发送消息",exact:true}).click();
 await page.getByRole("button",{name:"规划多任务项目"}).click();
 const scope=page.getByRole("combobox",{name:"项目店铺依赖"});
 await expect(scope).toHaveValue("");
 await scope.selectOption("required");
 await expect(page.getByText("后续执行前需关联有权限的店铺；目前可保存草案。")).toBeVisible();
 await scope.selectOption("none");
 await expect(page.getByText("后续执行前需关联有权限的店铺；目前可保存草案。")).toHaveCount(0);
 await page.getByRole("button",{name:"确认创建项目",exact:true}).click();
 await expect(page.getByLabel("聊天记录")).toContainText("项目尚未启动");
 const projectLink=page.getByRole("link",{name:"查看项目",exact:true});
 await expect(projectLink).toHaveAttribute("href",/projectId=.+/);
 const href=await projectLink.getAttribute("href");
 await page.reload();
 await expect(projectLink).toHaveAttribute("href",href!);
});

for(const scenario of [
 {name:"store-independent research",goal:"调研美国站收纳盒市场，比较竞品并交付清单",scope:"none"},
 {name:"store-dependent listing",goal:"将现有商品资料刊登到目标店铺，核对提交回执",scope:"required"},
] as const){
 test(scenario.name+" requires explicit plan confirmation and keeps the exact Chat project",async({page})=>{
  const writes:string[]=[];
  page.on("request",request=>{if(!["GET","HEAD","OPTIONS"].includes(request.method()))writes.push(request.url())});
  await page.goto(chat);
  await page.getByLabel("描述你的业务目标").fill(scenario.goal);
  await page.getByRole("button",{name:"发送消息",exact:true}).click();
  await page.getByRole("button",{name:"规划多任务项目"}).click();
  const dependency=page.getByRole("combobox",{name:"项目店铺依赖"});
  await expect(dependency).toHaveValue("");
  await dependency.selectOption(scenario.scope);
  await page.getByRole("button",{name:"确认创建项目",exact:true}).click();
  const link=page.getByRole("link",{name:"查看项目",exact:true});
  await expect(link).toBeVisible();
  const href=(await link.getAttribute("href"))!;
  const projectId=new URLSearchParams(href.split("?")[1]).get("projectId")!;
  expect(projectId).toBeTruthy();
  const snapshot=()=>page.evaluate(id=>{
   const rows=JSON.parse(sessionStorage.getItem("shuomi-preview-projects-clean-v1:SM-ENT-000001:admin")??"[]");
   const tasks=JSON.parse(sessionStorage.getItem("shuomi-task-center-clean-v1:SM-ENT-000001:admin")??"[]");
   return {project:rows.find((row:{id:string})=>row.id===id),tasks:tasks.filter((row:{projectId?:string})=>row.projectId===id)};
  },projectId);
  const initial=await snapshot();
  expect(initial.project).toMatchObject({goal:scenario.goal,storeScope:scenario.scope,started:false});
  expect(initial.tasks).toHaveLength(0);
  await page.reload();
  await expect(link).toHaveAttribute("href",href);
  await link.click();
  const detail=page.getByRole("dialog",{name:"项目详情"});
  await expect(detail).toBeVisible();
  const reevaluate=detail.getByRole("button",{name:"重新评估",exact:true});
  const confirm=detail.getByRole("button",{name:"确认执行方案",exact:true});
  await reevaluate.click();
  if(scenario.scope==="required"){
   await expect(detail.getByRole("strong").filter({hasText:/^尚未关联目标店铺$/})).toBeVisible();
   await expect(confirm).toHaveCount(0);
   expect((await snapshot()).tasks).toHaveLength(0);
   await detail.getByRole("button",{name:"选择店铺",exact:true}).first().click();
   const picker=page.locator('[data-shared-chat-reference-picker="stores"]');
   await picker.getByRole("checkbox",{name:"管理员演示店铺01",exact:true}).check();
   await picker.getByRole("button",{name:"确认关联",exact:true}).click();
   // Automatic reevaluation is allowed; authorization to start is not.
   await expect.poll(async()=> (await snapshot()).project.evaluationHistory?.at(-1)?.outcome).toBe("passed");
   const checked=await snapshot();
   expect(checked.project.evaluationAwaitingConfirmation).toBe(true);
   expect(checked.project.evaluationConfirmedAt).toBeFalsy();
   expect(checked.project.started).toBe(false);
   expect(checked.tasks).toHaveLength(0);
  }
  await expect(confirm).toBeVisible();
  expect((await snapshot()).project.started).toBe(false);
  expect((await snapshot()).tasks).toHaveLength(0);
  await confirm.click();
  await expect.poll(async()=> (await snapshot()).project.started).toBe(true);
  const started=await snapshot();
  expect(started.tasks.length).toBeGreaterThan(0);
  expect(started.tasks.every((task:{projectId:string;state:string;storeIds?:string[]})=>
   task.projectId===projectId&&task.state==="pending"&&JSON.stringify(task.storeIds??[])===JSON.stringify(scenario.scope==="required"?["SIM-ADMIN-01"]:[])
  )).toBe(true);
  await page.reload();
  await expect(detail).toBeVisible();
  expect((await snapshot()).tasks.map((task:{id:string})=>task.id)).toEqual(started.tasks.map((task:{id:string})=>task.id));
  expect(writes).toEqual([]);
 });
}

test("explicit local product handoff saves the exact typed stages, then launches a scoped plan",async({page})=>{
 const platformWrites:string[]=[];
 page.on("request",request=>{if(!["GET","HEAD","OPTIONS"].includes(request.method()))platformWrites.push(request.url());});
 const goal="把合成样品资料、标题和图片策划交接起来";
 await page.goto(chat);
 await page.getByLabel("描述你的业务目标").fill(goal);
 await page.getByRole("button",{name:"发送消息",exact:true}).click();
 await page.getByRole("button",{name:"规划多任务项目"}).click();
 await page.getByRole("button",{name:"商品资料交接（本地演示）",exact:true}).click();
 await expect(page.getByText("此本地交接不需要店铺，不调用模型或平台。")).toBeVisible();
 await page.getByRole("button",{name:"查看／调整计划",exact:true}).click();
 const taskEdit = page.getByRole("listitem").filter({hasText:"核对商品资料"}).getByRole("button",{name:"修改",exact:true});
 await taskEdit.click();
 await page.getByRole("textbox",{name:"任务1名称"}).fill("核对自有演示商品资料");
 await page.getByRole("button",{name:"返回摘要",exact:true}).click();
 await page.getByRole("button",{name:"确认创建项目",exact:true}).click();
 const project = page.getByRole("link",{name:"查看项目",exact:true});
 await expect(project).toBeVisible();
 const href = (await project.getAttribute("href"))!;
 const projectId = new URLSearchParams(href.split("?")[1]).get("projectId")!;
 const snapshot = () => page.evaluate(id=>{
   const rows=JSON.parse(sessionStorage.getItem("shuomi-preview-projects-clean-v1:SM-ENT-000001:admin")!);
   return rows.find((row:{id:string})=>row.id===id);
 },projectId);
 const saved = await snapshot();
 expect(saved.started).toBe(false);
 expect(saved.storeScope).toBe("none");
 expect(saved.expectedOutcomes).toEqual(["已核对的商品资料","已采用的商品标题","商品轮播图策划"]);
 expect(saved.stages.map(({output,expectedOutcome,storeScope}:{output:string;expectedOutcome:string;storeScope:string})=>[output,expectedOutcome,storeScope])).toEqual([
   ["product-facts",saved.expectedOutcomes[0],"none"],["title-drafts",saved.expectedOutcomes[1],"none"],["image-plan",saved.expectedOutcomes[2],"none"],
 ]);
 expect(saved.stages[0].title).toBe("核对自有演示商品资料");
 await page.reload();
 await expect(project).toHaveAttribute("href",href);
 expect(await snapshot()).toEqual(saved);

 await project.click();
 await page.getByRole("button",{name:"重新评估",exact:true}).click();
 await page.getByRole("button",{name:"确认执行方案",exact:true}).click();
 const started = await snapshot();
 expect(started.started).toBe(true);
 expect(started.stages.map(({taskId}:{taskId:string})=>taskId)).toEqual([1,2,3].map(i=>"project-step:"+projectId+":"+i));
 const tasks=await page.evaluate(id=>{
   const rows=JSON.parse(sessionStorage.getItem("shuomi-task-center-clean-v1:SM-ENT-000001:admin")!);
   return rows.filter((row:{projectId?:string})=>row.projectId===id);
 },projectId);
 expect(tasks.map(({projectOutput,previousOutputTaskId,state}:{projectOutput:string;previousOutputTaskId:string;state:string})=>[projectOutput,previousOutputTaskId??null,state])).toEqual([
   ["product-facts",null,"pending"],["title-drafts",started.stages[0].taskId,"pending"],["image-plan",started.stages[1].taskId,"pending"],
 ]);

 // Seed only isolated product inputs. Every project/task ID and result is made by the UI above/below.
 await page.evaluate(()=>{
   const createdAt="2026-12-10T17:00:00Z";
   const product=(id:string,sku:string,name:string)=>({id,sku,name,source:"Amazon",status:"演示数据",price:"$10",
    originalTitle:"Old "+id,supplyVersion:"e2e-v2",images:["https://example.test/"+id+"-hero.png"],variantCount:2,variantDetails:[
     {sku:sku+"-S",label:"S",color:"Black",size:"S",image:"https://example.test/"+id+"-s.png"},
     {sku:sku+"-M",label:"M",color:"Black",size:"M",image:"https://example.test/"+id+"-m.png"},
    ]});
   const make=(id:string,p:ReturnType<typeof product>)=>({id,organizationId:"SM-ENT-000001",ownerMemberId:"admin",
    source:"Amazon",method:"fixture",name:id,createdAt,products:[p],status:"已采集 · 待上传",demo:true});
   sessionStorage.setItem("shuomi:demo-collection-batches-v1:SM-ENT-000001",JSON.stringify([
    make("artifact-e2e-first",product("not-chosen","SKU-NOT-CHOSEN","Wrong, first item")),
    make("artifact-e2e-second",product("chosen","SKU-CHOSEN","Chosen, exact item")),
   ]));
 });
 const [factsId,titleId,imageId] = started.stages.map(({taskId}:{taskId:string})=>taskId);
 const openTask=async(id:string)=>{
   await page.goto("/shuomi/#/workbench/ai/tasks?preview=1&taskId="+encodeURIComponent(id));
   await page.reload();
   await expect(page.getByRole("dialog",{name:"任务详情"})).toBeVisible();
 };
 const storedTask=async(id:string)=>page.evaluate(taskId=>JSON.parse(sessionStorage.getItem("shuomi-task-center-clean-v1:SM-ENT-000001:admin")??"[]")
   .find((item:{id:string})=>item.id===taskId),id);
 const outcome=page.getByRole("region",{name:"本地商品成果"});
 const run=outcome.getByRole("button",{name:"核对并生成本地成果",exact:true});
 await openTask(imageId);
 await expect(run).toHaveCount(0);
 await openTask(factsId);
 await expect(run).toBeDisabled();
 await outcome.getByRole("checkbox",{name:/Chosen, exact item/}).check();
 await run.click();
 await expect.poll(async()=>(await storedTask(factsId)).state).toBe("completed");
 await expect(outcome.locator("pre")).not.toContainText("SKU-NOT-CHOSEN");

 await openTask(titleId);
 await expect(outcome.getByText("继续处理前序成果中的 1 款原商品。")).toBeVisible();
 await run.click();
 await expect(outcome.getByText(/尚待人工采用/)).toBeVisible();
 await expect.poll(async()=>(await storedTask(titleId)).state).toBe("pending");
 await page.reload();
 await outcome.getByRole("button",{name:"采用本地标题建议 · SKU-CHOSEN",exact:true}).click();
 await expect.poll(async()=>(await storedTask(titleId)).state).toBe("completed");

 await openTask(imageId);
 await expect(outcome.getByText("继续处理前序成果中的 1 款原商品。")).toBeVisible();
 await expect(outcome.getByRole("group",{name:"选择本次商品"})).toHaveCount(0);
 await run.click();
 await expect(outcome.locator("pre")).toContainText("沿用已采用标题：Chosen - exact item");
 await expect.poll(async()=>(await storedTask(imageId)).state).toBe("completed");
 const facts=(await storedTask(factsId)).localArtifact.items[0];
 const title=(await storedTask(titleId)).localArtifact.items[0];
 const image=(await storedTask(imageId)).localArtifact.items[0];
 for(const item of [facts,title,image])expect(item).toEqual(expect.objectContaining({batchId:"artifact-e2e-second",productId:"chosen",sourceVersion:"e2e-v2"}));
 expect(title.input).toEqual(expect.objectContaining({taskId:factsId,sourceVersion:"e2e-v2"}));
 expect(image.input).toEqual(expect.objectContaining({taskId:titleId,sourceVersion:"e2e-v2",adoptedTitle:expect.objectContaining({value:"Chosen - exact item"})}));
 expect(await snapshot()).toEqual(expect.objectContaining({status:"已完成",progress:100}));
 await page.goto("/shuomi/"+href); await page.reload();
 await expect(page.getByRole("dialog",{name:"项目详情"})).toContainText("3/3 项完成");
 await expect(page.getByLabel("待核实的预期成果")).toHaveCount(0);
 const listing=page.getByRole("region",{name:"原商品模拟刊登"});
 const create=listing.getByRole("button",{name:"建立本地刊登草稿"});
 await expect(create).toBeDisabled();
 await listing.getByLabel("SHEIN 演示店铺").selectOption("SIM-ADMIN-01");
 await expect(create).toBeDisabled();
 await listing.getByRole("checkbox",{name:"Chosen - exact item",exact:true}).check();
 await create.click();
 await expect(listing).toContainText("chosen · e2e-v2");
 await expect(listing).toContainText("Chosen - exact item");
 await expect(listing).toContainText("SKU-CHOSEN-S");
 await expect(listing).toContainText("SKU-CHOSEN-M");
 await expect(listing).not.toContainText("SKU-NOT-CHOSEN");
 await expect(listing.getByRole("button",{name:"确认模拟提交（不发布）"})).toHaveCount(0);
 // The generic review list must not mutate an original project draft.
 const listingId="PROJECT-LOCAL-LIST:"+[projectId,"artifact-e2e-second","chosen"].map(encodeURIComponent).join(":");
 const originalDraft=await page.evaluate(id=>JSON.parse(sessionStorage.getItem("shuomi:listing-upload-tasks-v1:SM-ENT-000001:admin")??"[]").find((row:{id:string})=>row.id===id),listingId);
 await page.goto("/shuomi/#/workbench/listing/review");
 await page.reload();
 const filters=page.locator("[data-listing-batch-filter]");
 await filters.getByRole("button",{name:"重置",exact:true}).click();
 await page.getByRole("textbox",{name:"搜索商品",exact:true}).fill("Chosen - exact item");
 await filters.getByRole("button",{name:"确认",exact:true}).click();
 await page.getByRole("button",{name:"返回原项目",exact:true}).click();
 await expect(page.getByRole("dialog",{name:"项目详情"})).toBeVisible();
 expect(await page.evaluate(id=>JSON.parse(sessionStorage.getItem("shuomi:listing-upload-tasks-v1:SM-ENT-000001:admin")??"[]").find((row:{id:string})=>row.id===id),listingId)).toEqual(originalDraft);
 await listing.getByRole("button",{name:"确认本地刊登资料"}).click();
 const submit=listing.getByRole("button",{name:"确认模拟提交（不发布）"});
 const originalBatches=await page.evaluate(()=>sessionStorage.getItem("shuomi:demo-collection-batches-v1:SM-ENT-000001"));
 await page.evaluate(()=>{
  const key="shuomi:demo-collection-batches-v1:SM-ENT-000001";
  const data=JSON.parse(sessionStorage.getItem(key)!);
  data.find((batch:{id:string})=>batch.id==="artifact-e2e-second").products[0].supplyVersion="e2e-v3";
  sessionStorage.setItem(key,JSON.stringify(data));
 });
 await submit.click();
 await expect(listing.getByRole("alert")).toContainText("原商品版本");
 await expect(listing).not.toContainText("本地模拟回执");
 await page.evaluate(data=>sessionStorage.setItem("shuomi:demo-collection-batches-v1:SM-ENT-000001",data!),originalBatches);
 await submit.click();
 await expect(listing).toContainText("SIM-RECEIPT-"+listingId);
 await page.reload();
 await expect(listing).toContainText("SIM-RECEIPT-"+listingId);
 await expect(submit).toHaveCount(0);
 const records=await page.evaluate(id=>JSON.parse(sessionStorage.getItem("shuomi:listing-upload-tasks-v1:SM-ENT-000001:admin")??"[]")
  .filter((row:{id:string})=>row.id===id),listingId);
 expect(records).toEqual([expect.objectContaining({batchId:"artifact-e2e-second",productIds:["chosen"],storeId:"SIM-ADMIN-01",
  demoSubmission:expect.objectContaining({externalReceiptId:null,listingStatus:"未上架",simulatedReceiptId:"SIM-RECEIPT-"+listingId})})]);
 expect(platformWrites).toEqual([]);
});
