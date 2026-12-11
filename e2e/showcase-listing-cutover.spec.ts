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
