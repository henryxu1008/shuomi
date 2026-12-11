import {expect,test} from "@playwright/test";

/** Account-scoped fixture. Real ASIN references, not a live Amazon scrape. */
test("My Data shows five identifiable Amazon US products plus two multi-variant fixture products in an isolated batch",async({page})=>{
 await page.goto("/shuomi/#/workbench/data/mine");
 const mine=page.locator("[data-my-data-owner]");
 await expect(mine).toBeVisible();
 await expect(mine.getByRole("region",{name:"采集批次",exact:true})).toBeVisible();
 const batch=mine.getByText("Amazon 美国站 · 7个真实商品（模拟采集）");
 await expect(batch).toBeVisible();
 const row=mine.getByRole("row").filter({has:page.getByRole("checkbox",{name:"选择批次 Amazon 美国站 · 7个真实商品（模拟采集）",exact:true})});
 await expect(row).toHaveCount(1);
 await expect(row).toContainText("Amazon");
 await expect(row.getByRole("cell").nth(2)).toHaveText("7");
 await row.getByRole("button",{name:"更多"}).click();
 await mine.getByRole("group",{name:/批次操作 Amazon 美国站/}).getByRole("button",{name:"查看商品"}).click();
 const dialog=page.getByRole("dialog",{name:"批次商品"});
 await expect(dialog).toBeVisible();
 await expect(dialog).toContainText("商品数量");
 await expect(dialog).toContainText("7 件");
 await expect(dialog.getByText("CeraVe Moisturizing Cream, Face & Body Moisturizer, 19 oz")).toBeVisible();
 await expect(dialog.getByRole("link",{name:"Amazon 商品链接 · B00TTD9BRC"})).toHaveAttribute("href","https://www.amazon.com/dp/B00TTD9BRC");
 await dialog.getByRole("button",{name:"下一页商品"}).click();
 await expect(dialog.getByText("Amazon Basics AAA Alkaline Batteries, 20-Count, 1.5V")).toBeVisible();
 await expect(dialog.getByRole("link",{name:"品牌商品资料 · AMZ-US-CROCS-10001"})).toHaveAttribute("href","https://www.crocs.com/p/classic-clog/10001.html");
 await expect(dialog.getByRole("link",{name:"品牌商品资料 · AMZ-US-STANLEY-QUENCHER40"})).toBeVisible();
});

for(const templateName of ["测试模板","改名后的优化模板"]){
 test("normal listing submission retains exact batch, template and mode: "+templateName,async({page})=>{
  const templateId="regression-template-id";
  await page.addInitScript(({templateId,templateName})=>{
   sessionStorage.setItem("shuomi:demo-agent-templates-v2:SM-ENT-000001:admin:商品优化智能体",JSON.stringify([{id:templateId,name:templateName,createdAt:"2026-11-24",config:{}}]));
  },{templateId,templateName});
  await page.goto("/shuomi/#/workbench/listing/waiting");
  const stage=page.locator('[data-listing-stage="waiting"]');
  await expect(stage).toBeVisible();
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
  const records=()=>page.evaluate(()=>{
   const rows=JSON.parse(sessionStorage.getItem("shuomi:listing-upload-tasks-v1:SM-ENT-000001:admin")||"[]") as {id:string;batchId:string;sourceVersionId:string;productIds:string[];productCount:number;storeId:string;agentId:string;templateId:string;mode:string;status:string;demoProduct?:unknown;demoSubmission?:unknown}[];
   return rows.filter(row=>row.id.startsWith("LIST-")&&row.batchId==="SIM-AMAZON-US-5-20261124");
  });
  await stage.getByRole("button",{name:"上传到草稿箱",exact:true}).click();
  await expect.poll(async()=> (await records()).length).toBe(1);
  await stage.getByRole("button",{name:"直接上传到平台",exact:true}).click();
  await expect.poll(async()=> (await records()).length).toBe(2);
  const rows=await records();
  expect(rows.map(row=>row.mode).sort()).toEqual(["平台草稿","直接上传到平台"].sort());
  for(const row of rows){
   expect(row).toMatchObject({sourceVersionId:"original",productCount:7,storeId:"SIM-ADMIN-01",agentId:"product.content.agent",templateId,status:"待执行智能体"});
   expect(new Set(row.productIds).size).toBe(7);
   expect(row.demoProduct).toBeUndefined();
   expect(row.demoSubmission).toBeUndefined();
  }
  expect(rows[0].productIds).toEqual(rows[1].productIds);
 });
}
