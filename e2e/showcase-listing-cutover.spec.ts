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
