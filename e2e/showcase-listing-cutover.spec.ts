import {expect,test,type Page} from "@playwright/test";
import type {ListingRecord} from "../src/components/workbench/listing/listing-transaction-repository";

const scope=["SM-ENT-000001","admin"];
const legacyKey="shuomi:listing-upload-tasks-v1:"+scope.join(":");
const home="/shuomi/";
const path=(route:string)=>home+"#/workbench/"+route;
async function records(page:Page):Promise<ListingRecord[]>{
 return page.evaluate(async scope=>{
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{
   const request=indexedDB.open("shuomi-listing-transaction-v1");
   request.onupgradeneeded=()=>{request.transaction?.abort();reject(Error("Repository has not been initialized"))};
   request.onerror=()=>reject(request.error);request.onsuccess=()=>resolve(request.result);
  });
  try{return await new Promise<ListingRecord[]>((resolve,reject)=>{
   const transaction=db.transaction("records","readonly");
   const request=transaction.objectStore("records").getAll();
   request.onerror=()=>reject(request.error);
   request.onsuccess=()=>resolve((request.result as ListingRecord[]).filter(row=>row.key[0]===scope[0]&&row.key[1]===scope[1]));
  })}finally{db.close()}
 },scope);
}
test("actual Pages cutover keeps ordinary listing intent and projects a simulated receipt through orders and delisting",async({page,context})=>{
 const templateId="cutover-e2e-template";
 await page.addInitScript(({templateId,legacyKey})=>{
  if(sessionStorage.getItem("cutover-e2e-initialized")==="yes")return;
  sessionStorage.setItem("cutover-e2e-initialized","yes");
  sessionStorage.setItem("shuomi:demo-agent-templates-v2:SM-ENT-000001:admin:商品优化智能体",JSON.stringify([{id:templateId,name:"测试模板",createdAt:"2026-11-24",config:{}}]));
  sessionStorage.setItem(legacyKey,"[]");
  if(localStorage.getItem(legacyKey)===null)localStorage.setItem(legacyKey,"[]");
 },{templateId,legacyKey});
 await page.goto(home+"?listingRepository=1#/workbench/listing/waiting");
 await expect(page.getByRole("heading",{name:"切换刊登账本"})).toBeVisible();
 await expect(page.locator('[data-listing-stage="waiting"]')).toHaveCount(0);
 await page.getByRole("button",{name:"已关闭其他页面，确认迁移"}).click();
 const stage=page.locator('[data-listing-stage="waiting"]');
 await expect(stage).toBeVisible();
 const kindle=async()=>(await records(page)).find(row=>row.task.id.startsWith("SHUOMI-AMZ-AI-5:")&&row.task.id.endsWith(":B0CFPJYX7P"));
 await expect.poll(async()=> (await kindle())?.task.demoSubmission?.listingStatus).toBe("已上架");
 const receipt=(await kindle())!;
 expect(receipt.task.demoSubmission?.externalReceiptId).toBeNull();
 await stage.getByRole("button",{name:"选择商品批次与版本",exact:true}).click();
 const picker=page.getByRole("dialog",{name:"选择商品批次与版本"});
 await picker.getByRole("textbox",{name:"搜索批次名称"}).fill("SIM-AMAZON-US-5-20261124");
 await picker.getByRole("button",{name:"确认",exact:true}).click();
 await picker.getByRole("button",{name:/SIM-AMAZON-US-5-20261124/}).click();
 await picker.getByRole("button",{name:"确认使用"}).click();
 await stage.getByRole("button",{name:"请选择店铺",exact:true}).click();
 const target=page.getByRole("dialog",{name:"选择目标平台与店铺"});
 await target.getByLabel("选择目标平台",{exact:true}).selectOption("SHEIN");
 await target.getByLabel("选择目标站点",{exact:true}).selectOption("美国站");
 await target.getByLabel("选择目标店铺类型",{exact:true}).selectOption("全托管");
 await target.getByLabel("选择本次目标店铺",{exact:true}).selectOption("SIM-ADMIN-01");
 await target.getByRole("button",{name:"确认目标店铺",exact:true}).click();
 await stage.getByLabel("启用智能体",{exact:true}).check();
 await stage.getByLabel("选择执行智能体",{exact:true}).selectOption("product.content.agent");
 await stage.getByLabel("执行模板",{exact:true}).selectOption(templateId);
 await stage.getByRole("button",{name:"上传到草稿箱",exact:true}).click();
 const ordinary=async()=>(await records(page)).filter(row=>row.task.id.startsWith("LIST-")&&row.task.templateId===templateId);
 await expect.poll(async()=> (await ordinary()).length).toBe(1);
 expect((await ordinary())[0].task).toMatchObject({sourceVersionId:"original",productCount:7,storeId:"SIM-ADMIN-01",mode:"平台草稿",status:"待执行智能体"});
 expect((await ordinary())[0].task.demoSubmission).toBeUndefined();

 await page.goto(path("listing/uploaded"));
 const uploaded=page.locator("[data-showcase-uploaded]");
 await expect(uploaded).toBeVisible();
 await uploaded.getByRole("textbox",{name:"搜索已上传商品"}).fill("Kindle");
 await uploaded.getByRole("button",{name:"确认",exact:true}).click();
 await expect(uploaded.getByText("已上架（演示）",{exact:true})).toBeVisible();

 await page.goto(path("store-orders"));
 await expect(page.getByText("SIM-ORDER-20261127-001",{exact:true})).toBeVisible();
 await page.goto(path("store-purchases"));
 const purchases=page.locator('[data-store-center-showcase="purchases"]');
 await expect(purchases.getByRole("heading",{name:"采购管理",exact:true})).toBeVisible();
 const purchaseId="SIM-PURCHASE-SIM-AFTERCARE-DEMO-TRANSIT";
 await purchases.getByLabel("搜索采购记录").fill(purchaseId);
 await purchases.getByRole("button",{name:"确认",exact:true}).click();
 const purchase=purchases.getByRole("row").filter({hasText:purchaseId});
 await expect(purchase).toContainText("运输中");
 await purchase.getByRole("button",{name:"查看详情"}).click();
 const purchaseDetail=page.getByRole("dialog",{name:"采购详情"});
 await expect(purchaseDetail).toContainText(purchaseId);
 await purchaseDetail.getByRole("button",{name:"模拟签收完成",exact:true}).click();
 await expect(purchaseDetail).toContainText("已完成");
 await expect(purchaseDetail.getByRole("button",{name:"模拟签收完成",exact:true})).toHaveCount(0);
 await page.reload();
 await expect(purchases).toBeVisible();
 await purchases.getByLabel("搜索采购记录").fill(purchaseId);
 await purchases.getByRole("button",{name:"确认",exact:true}).click();
 await expect(purchase).toContainText("已完成");
 const storeProductId=receipt.task.demoSubmission!.simulatedPlatformProductId!;
 await page.goto(path("store-products")+"?storeId=SIM-ADMIN-01&productId="+encodeURIComponent(storeProductId)+"&sku=B0CFPJYX7P");
 const product=page.getByRole("row").filter({hasText:"B0CFPJYX7P"});
 await expect(product).toContainText("模拟已上架");
 await product.getByRole("button",{name:"下架",exact:true}).click();
 await page.getByRole("button",{name:"确认下架",exact:true}).click();
 await expect(product).toContainText("模拟已下架");
 await expect.poll(async()=> (await kindle())?.task.demoSubmission?.listingStatus).toBe("已下架");
 expect((await kindle())?.task.demoSubmission?.simulatedReceiptId).toBe(receipt.task.demoSubmission?.simulatedReceiptId);

 const second=await context.newPage();
 await second.goto(path("listing/uploaded"));
 const other=second.locator("[data-showcase-uploaded]");
 await expect(other).toBeVisible();
 await other.getByRole("textbox",{name:"搜索已上传商品"}).fill("Kindle");
 await other.getByRole("button",{name:"确认",exact:true}).click();
 await expect(other.getByText("已下架（演示）",{exact:true})).toBeVisible();
 await page.goto(path("store-orders"));
 await expect(page.getByText("SIM-ORDER-20261127-001",{exact:true})).toBeVisible();
 expect(await page.evaluate(key=>[sessionStorage.getItem(key),localStorage.getItem(key)],legacyKey)).toEqual(["[]","[]"]);
 expect((await ordinary()).length).toBe(1);
});

test("migrated missing-field listing requires completion and manual review before a local simulated receipt",async({page})=>{
 const taskId="WB13-LIST-CUTOVER-REVIEW";
 const field="演示商品规格";
 const original={
  id:taskId,organizationId:scope[0],memberId:scope[1],source:"采集批次",batchId:"SIM-AMAZON-US-5-20261124",batchName:"Amazon 美国站 · 7个真实商品（模拟采集）",sourceVersionId:"original",sourceVersionLabel:"原始版本",productIds:["CUTOVER-REVIEW-SKU"],productCount:1,missingCount:1,storeId:"SIM-ADMIN-01",storeName:"管理员演示店铺01",platform:"SHEIN",region:"美国站",storeType:"全托管",rule:"演示规则",agentId:"product.content.agent",agentName:"商品优化智能体",templateId:"historical-template",mode:"直接上传到平台",status:"待补全",createdAt:"2026-12-11T00:00:00Z",demo:true,
  demoProduct:{sourceName:"Historical original product",sourceDescription:"Historical source description",sourceImages:[],optimizedName:"Cutover review product",optimizedDescription:"Local simulation only",optimizedImages:[],missingFields:[field],agentRun:"模拟已优化"}
 };
 const raw=JSON.stringify([original]);
 await page.addInitScript(({legacyKey,raw})=>{
  if(sessionStorage.getItem("cutover-review-seeded")==="yes")return;
  sessionStorage.setItem("cutover-review-seeded","yes");
  sessionStorage.setItem(legacyKey,raw);
  if(localStorage.getItem(legacyKey)===null)localStorage.setItem(legacyKey,raw);
 },{legacyKey,raw});
 const current=async()=> (await records(page)).find(row=>row.task.id===taskId);
 await page.goto(home+"?listingRepository=1#/workbench/listing/missing?taskId="+taskId);
 await page.getByRole("button",{name:"已关闭其他页面，确认迁移"}).click();
 const missing=page.getByRole("dialog",{name:"查看并补全"});
 await expect(missing).toBeVisible();
 await expect.poll(async()=> (await current())?.version).toBe(1);
 await missing.getByRole("button",{name:"提交检查",exact:true}).click();
 await expect.poll(async()=> (await current())?.task.status).toBe("待补全");
 const input=missing.getByRole("textbox",{name:field,exact:true});
 await input.pressSequentially("Demo specification");
 await expect(input).toHaveValue("Demo specification");
 await input.fill("Reviewed demo specification");
 await missing.getByRole("button",{name:"提交检查",exact:true}).click();
 await expect.poll(async()=> (await current())?.task.status).toBe("待审核");
 expect((await current())?.version).toBe(2);
 expect((await current())?.task.textEdits?.legacyMissingValues?.[field]).toBe("Reviewed demo specification");
 expect((await current())?.task.demoSubmission).toBeUndefined();
 await page.goto(path("listing/review")+"?taskId="+taskId);
 const review=page.getByRole("dialog",{name:"审核智能体建议"});
 await expect(review).toBeVisible();
 await review.getByLabel("商品标题",{exact:true}).fill("Reviewed cutover product");
 await review.getByRole("button",{name:"审核通过",exact:true}).click();
 await expect.poll(async()=> (await current())?.task.status).toBe("待平台提交");
 const approved=(await current())!;
 expect(approved.version).toBe(3);
 expect(approved.task.demoProduct?.reviewedAt).toBeTruthy();
 expect(approved.task.demoSubmission).toBeUndefined();
 // The same editor must remain open after approval for a distinct user confirmation.
 await expect(review).toBeVisible();
 await expect(review.getByRole("button",{name:"确认模拟提交",exact:true})).toBeVisible();
 await review.getByRole("button",{name:"确认模拟提交",exact:true}).click();
 await expect.poll(async()=> (await current())?.task.status).toBe("模拟已提交");
 const submitted=(await current())!;
 expect(submitted.version).toBe(4);
 expect(submitted.task.demoSubmission).toMatchObject({reviewedAt:approved.task.demoProduct!.reviewedAt,externalReceiptId:null,listingStatus:"未上架",simulatedReceiptId:"SIM-RECEIPT-"+taskId});
 expect(submitted.task.demoProduct?.sourceName).toBe(original.demoProduct.sourceName);
 expect(submitted.task.demoProduct?.sourceDescription).toBe(original.demoProduct.sourceDescription);
 expect(submitted.task.textEdits?.title).toBe("Reviewed cutover product");
 expect(await page.evaluate(key=>[sessionStorage.getItem(key),localStorage.getItem(key)],legacyKey)).toEqual([raw,raw]);
 await page.goto(path("listing/uploaded"));
 const uploaded=page.locator("[data-showcase-uploaded]");
 await expect(uploaded).toBeVisible();
 await uploaded.getByRole("textbox",{name:"搜索已上传商品"}).fill("Reviewed cutover product");
 await uploaded.getByRole("button",{name:"确认",exact:true}).click();
 await expect(uploaded.getByText("未上架（演示）",{exact:true})).toBeVisible();
});

test("source-backed project milestones and reusable data version follow the actual listing receipt",async({page})=>{
 const taskId="WB13-LIST-US-REVIEW",projectId="wb13-project-listing";
 const projectPath=path("ai/projects/mine")+"?preview=1&projectId="+projectId;
 const reviewPath=path("listing/review")+"?taskId="+taskId;
 const current=async()=> (await records(page)).find(row=>row.task.id===taskId);
 await page.goto(home+"?listingRepository=1#/workbench/ai/projects/mine?preview=1&projectId="+projectId);
 await page.getByRole("button",{name:"已关闭其他页面，确认迁移"}).click();
 const project=page.getByRole("dialog",{name:"项目详情"});
 await expect(project).toBeVisible();
 await expect.poll(async()=> (await current())?.task.status).toBe("待审核");
 await expect(project.locator('[data-task-id="wb13-task-listing-1"]')).toHaveAttribute("data-step","done");
 await expect(project.locator('[data-task-id="wb13-task-listing-2"]')).toHaveAttribute("data-step","current");
 await expect(project.locator('[data-task-id="wb13-task-listing-3"]')).toHaveAttribute("data-step","future");
 const original=(await current())!;
 expect(original.task.demoSubmission).toBeUndefined();

 await page.goto(reviewPath);
 const review=page.getByRole("dialog",{name:"审核智能体建议"});
 await expect(review).toBeVisible();
 await review.getByLabel("商品标题",{exact:true}).fill("Project reviewed listing product");
 await review.getByRole("button",{name:"审核通过",exact:true}).click();
 await expect.poll(async()=> (await current())?.task.status).toBe("待平台提交");
 expect((await current())?.task.demoSubmission).toBeUndefined();
 await page.goto(projectPath);
 await expect(project).toBeVisible();
 await expect(project.locator('[data-task-id="wb13-task-listing-2"]')).toHaveAttribute("data-step","done");
 await expect(project.locator('[data-task-id="wb13-task-listing-3"]')).toHaveAttribute("data-step","current");

 await page.goto(reviewPath);
 await expect(review).toBeVisible();
 await review.getByRole("button",{name:"确认模拟提交",exact:true}).click();
 await expect.poll(async()=> (await current())?.task.status).toBe("模拟已提交");
 const submitted=(await current())!;
 expect(submitted.task.demoSubmission).toMatchObject({externalReceiptId:null,listingStatus:"未上架",simulatedReceiptId:"SIM-RECEIPT-"+taskId});
 expect(submitted.task.productIds).toEqual(original.task.productIds);
 await page.goto(projectPath);
 await expect(project).toBeVisible();
 await expect(project.locator('[data-task-id="wb13-task-listing-3"]')).toHaveAttribute("data-step","done");
 await expect(project.getByText("3/3 项完成",{exact:true})).toBeVisible();

 await page.goto(path("data/mine"));
 const mine=page.locator("[data-my-data-owner]");
 await expect(mine).toBeVisible();
 await mine.getByRole("button",{name:/展开批次版本 Amazon 美国站/}).click();
 const versions=mine.getByRole("region",{name:/数据版本 Amazon 美国站/});
 await expect(versions.getByText("V2 · SHEIN 美国站优化版",{exact:true})).toBeVisible();
 await versions.getByRole("button",{name:"查看商品",exact:true}).click();
 const version=page.getByRole("dialog",{name:"优化版本商品详情"});
 await expect(version.getByText("Project reviewed listing product",{exact:true}).first()).toBeVisible();
 await expect(version.getByRole("row").filter({hasText:"Project reviewed listing product"})).toContainText("未上架（演示）");
 await page.goto(path("ai/chat/new"));
 await expect(page.getByLabel("描述你的业务目标")).toBeVisible();
 await page.getByLabel("描述你的业务目标").fill("核对已保存的商品资料");
 await page.getByRole("button",{name:"发送消息",exact:true}).click();
 await expect(page.getByLabel("聊天记录")).toContainText("核对已保存的商品资料");
});

test("normal listing route exposes explicit migration without technical URL parameters",async({page})=>{
 await page.goto(path("listing/waiting"));
 await expect(page.locator('[data-listing-stage="waiting"]')).toBeVisible();
 const marker="shuomi:listing-cutover-v1:"+JSON.stringify(scope);
 expect(await page.evaluate(key=>localStorage.getItem(key),marker)).toBeNull();
 await page.getByRole("button",{name:"切换新版刊登账本",exact:true}).click();
 await expect(page.getByRole("heading",{name:"切换刊登账本"})).toBeVisible();
 await expect(page.locator('[data-listing-stage="waiting"]')).toHaveCount(0);
 expect(await page.evaluate(key=>localStorage.getItem(key),marker)).toBeNull();
 await page.getByRole("button",{name:"已关闭其他页面，确认迁移"}).click();
 await expect(page.locator('[data-listing-stage="waiting"]')).toBeVisible();
 await expect.poll(async()=>await page.evaluate(key=>JSON.parse(localStorage.getItem(key)??"null")?.state,marker)).toBe("ready");
 await page.reload();
 await expect(page.locator('[data-listing-stage="waiting"]')).toBeVisible();
 await expect(page.getByRole("button",{name:"切换新版刊登账本",exact:true})).toHaveCount(0);
});

for(const sample of [{id:"chosen",sku:"SKU-CHOSEN",name:"Chosen, exact item",title:"Chosen - exact item"},{id:"second",sku:"SKU-SECOND",name:"Second, exact item",title:"Second - exact item"}]){
 test("migrated project handoff: "+sample.id+" retains exact source and receipt through failure recovery",async({page})=>{
 const platformWrites:string[]=[];
 page.on("request",request=>{if(!["GET","HEAD","OPTIONS"].includes(request.method()))platformWrites.push(request.url());});
 const goal="把合成样品资料、标题和图片策划交接起来";
 await page.goto(home+"?listingRepository=1#/workbench/ai/chat/new");
 await page.getByRole("button",{name:"已关闭其他页面，确认迁移"}).click();
 const legacyBefore=await page.evaluate(key=>[sessionStorage.getItem(key),localStorage.getItem(key)],legacyKey);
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
 await page.evaluate(sample=>{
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
    make("artifact-e2e-second",product(sample.id,sample.sku,sample.name)),
   ]));
 },sample);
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
 await outcome.getByRole("checkbox",{name:new RegExp(sample.name)}).check();
 await run.click();
 await expect.poll(async()=>(await storedTask(factsId)).state).toBe("completed");
 await expect(outcome.locator("pre")).not.toContainText("SKU-NOT-CHOSEN");

 await openTask(titleId);
 await expect(outcome.getByText("继续处理前序成果中的 1 款原商品。")).toBeVisible();
 await run.click();
 await expect(outcome.getByText(/尚待人工采用/)).toBeVisible();
 await expect.poll(async()=>(await storedTask(titleId)).state).toBe("pending");
 await page.reload();
 await outcome.getByRole("button",{name:"采用本地标题建议 · "+sample.sku,exact:true}).click();
 await expect.poll(async()=>(await storedTask(titleId)).state).toBe("completed");

 await openTask(imageId);
 await expect(outcome.getByText("继续处理前序成果中的 1 款原商品。")).toBeVisible();
 await expect(outcome.getByRole("group",{name:"选择本次商品"})).toHaveCount(0);
 await run.click();
 await expect(outcome.locator("pre")).toContainText("沿用已采用标题："+sample.title);
 await expect.poll(async()=>(await storedTask(imageId)).state).toBe("completed");
 const facts=(await storedTask(factsId)).localArtifact.items[0];
 const title=(await storedTask(titleId)).localArtifact.items[0];
 const image=(await storedTask(imageId)).localArtifact.items[0];
 for(const item of [facts,title,image])expect(item).toEqual(expect.objectContaining({batchId:"artifact-e2e-second",productId:sample.id,sourceVersion:"e2e-v2"}));
 expect(title.input).toEqual(expect.objectContaining({taskId:factsId,sourceVersion:"e2e-v2"}));
 expect(image.input).toEqual(expect.objectContaining({taskId:titleId,sourceVersion:"e2e-v2",adoptedTitle:expect.objectContaining({value:sample.title})}));
 expect(await snapshot()).toEqual(expect.objectContaining({status:"已完成",progress:100}));
 await page.goto("/shuomi/"+href); await page.reload();
 await expect(page.getByRole("dialog",{name:"项目详情"})).toContainText("3/3 项完成");
 await expect(page.getByLabel("待核实的预期成果")).toHaveCount(0);
 const listing=page.getByRole("region",{name:"原商品模拟刊登"});
 const create=listing.getByRole("button",{name:"建立本地刊登草稿"});
 await expect(create).toBeDisabled();
 await listing.getByLabel("SHEIN 演示店铺").selectOption("SIM-ADMIN-01");
 await expect(create).toBeDisabled();
 await listing.getByRole("checkbox",{name:sample.title,exact:true}).check();
 await create.click();
 await expect(listing).toContainText(sample.id+" · e2e-v2");
 await expect(listing).toContainText(sample.title);
 await expect(listing).toContainText(sample.sku+"-S");
 await expect(listing).toContainText(sample.sku+"-M");
 await expect(listing).not.toContainText("SKU-NOT-CHOSEN");
 await expect(listing.getByRole("button",{name:"确认模拟提交（不发布）"})).toHaveCount(0);
 // The generic review list must not mutate an original project draft.
 const listingId="PROJECT-LOCAL-LIST:"+[projectId,"artifact-e2e-second",sample.id].map(encodeURIComponent).join(":");
 const readDraft=async()=> (await records(page)).find(row=>row.task.id===listingId);
 const originalDraft=await readDraft();
 expect(originalDraft?.version).toBe(1);
 await page.goto("/shuomi/#/workbench/listing/review");
 await page.reload();
 const filters=page.locator("[data-listing-batch-filter]");
 await filters.getByRole("button",{name:"重置",exact:true}).click();
 await page.getByRole("textbox",{name:"搜索商品",exact:true}).fill(sample.title);
 await filters.getByRole("button",{name:"确认",exact:true}).click();
 await page.getByRole("button",{name:"返回原项目",exact:true}).click();
 await expect(page.getByRole("dialog",{name:"项目详情"})).toBeVisible();
 expect(await readDraft()).toEqual(originalDraft);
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
 const submitted=(await records(page)).filter(row=>row.task.id===listingId);
 expect(submitted).toHaveLength(1);
 expect(submitted[0].version).toBe(3);
 expect(submitted.map(row=>row.task)).toEqual([expect.objectContaining({batchId:"artifact-e2e-second",productIds:[sample.id],storeId:"SIM-ADMIN-01",
  demoSubmission:expect.objectContaining({externalReceiptId:null,listingStatus:"未上架",simulatedReceiptId:"SIM-RECEIPT-"+listingId})})]);
 expect(platformWrites).toEqual([]);
 expect(await page.evaluate(key=>[sessionStorage.getItem(key),localStorage.getItem(key)],legacyKey)).toEqual(legacyBefore);
 });
}


test("ordinary listing stays bound to two non-default batches and denies scheduling without creating a record",async({page})=>{
 const templateId="issue-12-ordinary-template";
 const batchA="ISSUE12-MANUAL-A",batchB="ISSUE12-MANUAL-B";
 const batchKey="shuomi:demo-collection-batches-v1:SM-ENT-000001";
 const templateKey="shuomi:demo-agent-templates-v2:SM-ENT-000001:admin:商品优化智能体";
 const preferenceKey="shuomi:listing-batch-filter-v1:"+scope.join(":");
 const writes:string[]=[];
 page.on("request",request=>{if(!["GET","HEAD","OPTIONS"].includes(request.method()))writes.push(request.url());});
 await page.addInitScript(({templateId,batchA,batchB,batchKey,templateKey,legacyKey})=>{
  if(sessionStorage.getItem(batchKey))return;
  sessionStorage.setItem(legacyKey,"[]");
  if(localStorage.getItem(legacyKey)===null)localStorage.setItem(legacyKey,"[]");
  const make=(id:string,products:string[])=>({id,name:id,organizationId:"SM-ENT-000001",ownerMemberId:"admin",source:"1688",method:"fixture",createdAt:"2026-12-10T00:00:00Z",status:"已采集 · 待上传",demo:true,
   products:products.map(p=>({id:p,sku:p,name:"合成商品 "+p,source:"1688",price:"$10.00",status:"演示数据"}))});
  sessionStorage.setItem(batchKey,JSON.stringify([make(batchA,["ISSUE12-A1"]),make(batchB,["ISSUE12-B1"])]));
  sessionStorage.setItem(templateKey,JSON.stringify([{id:templateId,name:"初始刊登模板",createdAt:"2026-12-10",config:{}},{id:"issue-12-explicit-fixture",name:"测试模板",createdAt:"2026-12-10",config:{}}]));
 },{templateId,batchA,batchB,batchKey,templateKey,legacyKey});
 await page.goto(home+"?listingRepository=1#/workbench/listing/waiting");
 await page.getByRole("button",{name:"已关闭其他页面，确认迁移"}).click();
 const stage=page.locator('[data-listing-stage="waiting"]');
 await expect(stage).toBeVisible();
 const ordinary=async()=>(await records(page)).filter(row=>row.task.templateId===templateId);
 const seeded=async()=>(await records(page)).filter(row=>row.task.id.startsWith("SHUOMI-AMZ-AI-5:")).map(row=>[row.task.id,row.task.demoSubmission?.simulatedReceiptId]).sort();
 await expect.poll(async()=>(await seeded()).find(([id])=>String(id).endsWith(":B0CFPJYX7P"))?.[1]).toBeTruthy();
 const beforeSeed=await seeded();
 async function configure(batch:string){
  await stage.getByRole("button",{name:"选择商品批次与版本",exact:true}).click();
  const picker=page.getByRole("dialog",{name:"选择商品批次与版本"});
  await picker.getByRole("textbox",{name:"搜索批次名称"}).fill(batch);
  await picker.getByRole("button",{name:"确认",exact:true}).click();
  await picker.getByRole("button",{name:new RegExp(batch)}).click();
  await picker.getByRole("button",{name:"确认使用"}).click();
  await stage.getByRole("button",{name:"请选择店铺",exact:true}).click();
  const target=page.getByRole("dialog",{name:"选择目标平台与店铺"});
  await target.getByLabel("选择目标平台",{exact:true}).selectOption("SHEIN");
  await target.getByLabel("选择目标站点",{exact:true}).selectOption("美国站");
  await target.getByLabel("选择目标店铺类型",{exact:true}).selectOption("全托管");
  await target.getByLabel("选择本次目标店铺",{exact:true}).selectOption("SIM-ADMIN-01");
  await target.getByRole("button",{name:"确认目标店铺",exact:true}).click();
  await stage.getByLabel("启用智能体",{exact:true}).check();
  await stage.getByLabel("选择执行智能体",{exact:true}).selectOption("product.content.agent");
  await stage.getByLabel("执行模板",{exact:true}).selectOption(templateId);
 }
 await configure(batchA);
 await stage.getByRole("button",{name:"上传到草稿箱",exact:true}).click();
 await expect.poll(async()=>(await ordinary()).length).toBe(1);
 await page.evaluate(({batchB,batchKey,templateKey})=>{
  const batches=JSON.parse(sessionStorage.getItem(batchKey)!);
  const row=batches.find((batch:{id:string})=>batch.id===batchB);
  row.products.push({...row.products[0],id:"ISSUE12-B2",sku:"ISSUE12-B2",name:"新增合成商品 B2"});
  sessionStorage.setItem(batchKey,JSON.stringify(batches));
  const [template,...others]=JSON.parse(sessionStorage.getItem(templateKey)!);
  sessionStorage.setItem(templateKey,JSON.stringify([{...template,name:"改名后继续使用同一模板"},...others]));
 },{batchB,batchKey,templateKey});
 await page.reload();
 await configure(batchB);
 await expect(stage.getByLabel("执行模板",{exact:true}).locator("option:checked")).toHaveText("改名后继续使用同一模板");
 const prior=(await ordinary())[0];
 await page.evaluate(({batchB,templateId})=>{
  const original=IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put=function(value,key){
   if(this.name==="records"&&value?.task?.batchId===batchB&&value?.task?.templateId===templateId){
    IDBObjectStore.prototype.put=original;
    throw new DOMException("The quota has been exceeded.","QuotaExceededError");
   }
   return original.call(this,value,key);
  };
 },{batchB,templateId});
 await stage.getByRole("button",{name:"直接上传到平台",exact:true}).click();
 await expect(stage.getByRole("status").filter({hasText:"浏览器存储空间不足，本次操作未保存。请释放空间后重试。"})).toBeVisible();
 expect(await ordinary()).toEqual([prior]);
 expect(await seeded()).toEqual(beforeSeed);
 await page.reload();
 expect(await ordinary()).toEqual([prior]);
 await configure(batchB);
 await stage.getByRole("button",{name:"直接上传到平台",exact:true}).click();
 await expect.poll(async()=>(await ordinary()).length).toBe(2);
 const saved=(await ordinary()).map(row=>row.task).sort((a,b)=>a.batchId.localeCompare(b.batchId));
 expect(saved.map(row=>[row.batchId,row.productIds,row.mode])).toEqual([
  [batchA,["ISSUE12-A1"],"平台草稿"],[batchB,["ISSUE12-B1","ISSUE12-B2"],"直接上传到平台"],
 ]);
 for(const row of saved){
  expect(row).toMatchObject({source:"采集批次",sourceVersionId:"original",storeId:"SIM-ADMIN-01",templateId,agentId:"product.content.agent",status:"待执行智能体",productCount:row.productIds.length});
  expect(row.demoProduct).toBeUndefined();
  expect(row.demoSubmission).toBeUndefined();
 }
 await stage.getByRole("button",{name:"设置时间",exact:true}).click();
 const schedule=page.getByRole("dialog",{name:"设置上传时间"});
 await schedule.getByLabel("定时上传日期").fill("2030-12-11");
 await schedule.getByLabel("定时上传时间").fill("10:00");
 await schedule.getByLabel("上架间隔分钟").fill("15");
 await schedule.getByRole("button",{name:"保存上架计划"}).click();
 await stage.getByRole("button",{name:"确认定时上传",exact:true}).click();
 await expect(stage.getByText(/尚未连接正式调度服务.*未创建自动执行任务/)).toBeVisible();
 expect((await ordinary()).map(row=>row.task.id).sort()).toEqual(saved.map(row=>row.id).sort());
 await page.reload();
 await expect(stage).toBeVisible();
 expect((await ordinary()).map(row=>row.task.id).sort()).toEqual(saved.map(row=>row.id).sort());
 expect(await seeded()).toEqual(beforeSeed);
 expect(await page.evaluate(key=>JSON.parse(sessionStorage.getItem(key)!),preferenceKey)).toEqual(["采集批次",batchB,"original"]);
 expect(writes).toEqual([]);
});

