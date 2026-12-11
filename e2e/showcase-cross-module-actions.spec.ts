import {expect,test} from "@playwright/test";
const base="/shuomi/#/workbench";
async function projectAction(row:import("@playwright/test").Locator,name:string){
 const menu=row.locator("details").filter({hasText:"更多"});
 if(await menu.count()&&await menu.getAttribute("open")===null)await menu.locator("summary").click();
 await row.getByRole("button",{name,exact:true}).click();
}

test("task and project creation produce visible local drafts",async({page})=>{
 await page.goto(base+"/ai/tasks");
 await page.getByRole("button",{name:/新建任务/}).click();
 await expect(page).toHaveURL(/chat\/new\?preview=1&taskMode=task/);
 await page.locator("#chat-new-prompt").fill("演示自定义任务");
 await page.getByRole("button",{name:"确认任务草案",exact:true}).click();
 await page.getByRole("region",{name:"会话内确认任务"}).getByRole("button",{name:/^(保存任务草案|确认创建任务)$/}).click();
 const taskLink=page.getByRole("link",{name:"查看刚创建的任务",exact:true});
 await expect(taskLink).toBeVisible();
 const href=await taskLink.getAttribute("href");
 expect(href).toMatch(/^#\/workbench\/ai\/tasks\?preview=1&taskId=[\da-f-]+$/i);
 await page.reload();
 await expect(taskLink).toHaveAttribute("href",href!);
 await taskLink.click();
 await expect(page).toHaveURL(url=>url.hash===href);
 const createdTask=page.getByRole("dialog",{name:"任务详情",exact:true});
 await expect(createdTask).toBeVisible();
 await expect(createdTask).toContainText("演示自定义任务");
 const backToChat=createdTask.getByRole("button",{name:"返回原会话消息",exact:true});
 await expect(backToChat).toBeVisible();
 await backToChat.click();
 await expect(page).toHaveURL(/chat\/new\?.*conversationId=.*messageId=/);
 const origin=new URLSearchParams(new URL(page.url()).hash.split("?")[1]);
 expect(origin.get("conversationId")).toBeTruthy();
 expect(origin.get("messageId")).toMatch(/^\d+$/);
 await expect(page.locator("#preview-chat-message-"+origin.get("messageId"))).toContainText("演示自定义任务");
 await expect(page.getByRole("link",{name:"查看刚创建的任务",exact:true})).toHaveAttribute("href",href!);
 await page.goto(base+"/ai/tasks/evaluating");
 const taskRow=page.locator("[data-task-state]").filter({hasText:"演示自定义任务"});
 await expect(taskRow.getByText("演示自定义任务",{exact:true})).toBeVisible();
 await expect(taskRow.getByText("待启动",{exact:true})).toBeVisible();
 await expect(taskRow.getByRole("button")).toHaveCount(1);
 await page.goto(base+"/ai/projects");
 await page.getByRole("button",{name:/新建项目/}).click();
 await expect(page).toHaveURL(/chat\/new\?preview=1&projectMode=create/);
 await page.locator("#chat-new-prompt").fill("制定增长目标和阶段安排");
 await page.getByRole("button",{name:"生成项目计划",exact:true}).click();
 const project=page.getByRole("region",{name:"会话内确认任务"});
 await project.getByRole("button",{name:"查看／调整计划",exact:true}).click();
  await project.getByRole("button",{name:"修改名称",exact:true}).click();
 await project.getByRole("textbox",{name:"项目名称"}).fill("演示增长项目");
 await expect(project.getByLabel("项目执行计划")).toBeVisible();
 await project.getByRole("button",{name:"确认创建项目",exact:true}).click();
 await expect(page.getByText(/已创建本地演示项目：演示增长项目/)).toBeVisible();
 await expect(page.getByText(/项目尚未启动/)).toBeVisible();
 const projectLink=page.getByRole("link",{name:"查看项目",exact:true});
 const createdId=new URLSearchParams((await projectLink.getAttribute("href"))?.split("?")[1]).get("projectId");
 expect(createdId).toBeTruthy();
 const monitor=await page.context().newPage();
 try{
  await monitor.goto("/shuomi/admin/#workbench/projects");
  const monitored=monitor.locator("#tablearea tr").filter({hasText:"项目 "+createdId});
  await expect(monitored).toContainText("待启动");
  await monitored.getByRole("button",{name:"查看",exact:true}).click();
  await expect(monitor.locator("#dialog")).toContainText("projectId="+encodeURIComponent(createdId!));
  await expect(monitor.locator("#dialog")).not.toContainText("演示增长项目");
  await monitor.getByRole("button",{name:"前往原会话处理",exact:true}).click();
  await expect(monitor.locator("#locate-status")).toContainText("原会话已接收定位请求");
  await expect(page).toHaveURL(new RegExp("projectId="+encodeURIComponent(createdId!)));
  await expect(page.getByRole("dialog",{name:"项目详情"})).toBeVisible();
  await expect(page.getByRole("dialog",{name:"项目详情"})).toContainText("演示增长项目");
  await page.getByRole("dialog",{name:"项目详情"}).getByRole("button",{name:"关闭",exact:true}).last().click();
 }finally{await monitor.close()}
 const startTasks=()=>page.evaluate(id=>JSON.parse(sessionStorage.getItem("shuomi-task-center-clean-v1:SM-ENT-000001:admin")||"[]").filter((t:{projectId?:string;id:string})=>t.projectId===id&&t.id.startsWith("project-step:"+id+":")),createdId);
 expect(await startTasks()).toHaveLength(0);
 await expect(page.getByRole("button",{name:"启动项目",exact:true})).toHaveCount(0);
 await page.goto(base+"/ai/projects/active");
 const row=page.locator("tr").filter({hasText:"演示增长项目"});
 await expect(row).toBeVisible();
 await expect(row.getByText("待启动",{exact:true})).toBeVisible();
 await expect(row.getByRole("button")).toHaveCount(1);
 await projectAction(row,"查看详情");
 const detail=page.getByRole("dialog",{name:"项目详情"});
 await expect(detail.locator("[data-evaluation-detail]")).toBeVisible();
 await expect(detail.getByRole("button",{name:"重新评估",exact:true})).toBeVisible();
 await detail.getByRole("button",{name:"重新评估",exact:true}).click();
 await expect(detail.getByRole("region",{name:"评估结论"})).not.toContainText("系统尚未接入执行服务");
 await expect(detail.getByRole("heading",{name:"需要处理的问题",exact:true})).toBeVisible();
 expect(await startTasks()).toHaveLength(0);
 await expect(detail.getByRole("button",{name:"启动项目",exact:true})).toHaveCount(0);
 await expect(detail.getByRole("button",{name:"查看缺失来源",exact:true})).toHaveCount(0);
 await expect(detail.getByRole("button",{name:"生成最终报告",exact:true})).toHaveCount(0);
 await detail.getByRole("button",{name:"关闭",exact:true}).last().click();
 await expect(row.getByRole("button",{name:"查看详情",exact:true})).toBeEnabled();
 await expect(row.getByRole("button",{name:"复制项目",exact:true})).toHaveCount(0);
 await expect(row.getByRole("button",{name:"归档项目",exact:true})).toHaveCount(0);

});

test("uploaded products preserve seeded listings through filtering, reset, and reload",async({page})=>{
 await page.goto(base+"/listing/uploaded");
 const main=page.locator("[data-showcase-uploaded]");
 await expect(main).toBeVisible();
 await expect(main).toContainText("共 2 条记录");
 await expect(main.getByRole("button",{name:"查看商品"})).toHaveCount(2);
 const batch=main.getByRole("button",{name:"选择刊登批次"});
 await expect(batch).toBeVisible();
 await batch.click();
 const picker=page.getByRole("dialog",{name:"选择商品批次与版本"});
 await expect(picker).toBeVisible();
 await expect(picker).toContainText("硕米优选 · 服装采集测试批次");
 await picker.getByRole("button",{name:"取消"}).click();
 await expect(picker).not.toBeVisible();
 await main.getByRole("textbox",{name:"搜索已上传商品"}).fill("不存在的商品 SKU");
 await main.getByRole("button",{name:"确认"}).click();
 await expect(main).toContainText("暂无已上传商品记录");
 await expect(main.getByRole("button",{name:"查看商品"})).toHaveCount(0);
 await main.getByRole("button",{name:"重置"}).click();
 await expect(batch).toContainText("全部批次");
 await expect(main.getByRole("textbox",{name:"搜索已上传商品"})).toHaveValue("");
 await expect(main).toContainText("共 2 条记录");
 await page.reload();
 await expect(main).toContainText("共 2 条记录");
});

test("agent activation status is shared with my agents",async({page})=>{
 await page.goto(base+"/agents/market");
 const card=page.locator('[class*="agentCards"] article').filter({hasText:"商品优化智能体"});
 await expect(card.getByRole("button",{name:"停用"})).toBeVisible();
 await card.getByRole("button",{name:"停用"}).click();
 await expect(card.getByRole("button",{name:"启用"})).toBeVisible();
 await page.getByRole("button",{name:"我的智能体"}).click();
 await expect(page.getByText("已启用智能体 1")).toBeVisible();
});


test("billing filters support scalable search, multiple types and custom dates",async({page})=>{
 await page.goto(base+"/plans/orders");
 const filter=page.getByRole("region",{name:"账单筛选"});
 await expect(filter.getByRole("textbox",{name:"搜索账单"})).toBeVisible();
 const toggle=filter.getByRole("button",{name:"筛选条件"});
 await expect(toggle).toHaveAttribute("aria-expanded","false");
 await expect(filter.getByRole("checkbox")).toHaveCount(0);
 await expect(filter.getByText("订单状态",{exact:true})).toHaveCount(0);
 await toggle.click();
 await expect(toggle).toHaveAttribute("aria-expanded","true");
 await expect(filter.getByRole("group",{name:"快捷时间"}).getByRole("button",{name:"自定义"})).toBeVisible();
 await expect(filter.getByText("订单状态",{exact:true})).toHaveCount(0);
 await filter.getByRole("group",{name:"快捷时间"}).getByRole("button",{name:"自定义"}).click();
 await filter.getByRole("button",{name:"确定",exact:true}).click();
 await expect(filter.getByRole("alert")).toContainText("完整且有效");
 await filter.getByRole("button",{name:"选择账单日期"}).click();
  const billCalendar=filter.getByRole("group",{name:"账单日期范围"});
  await billCalendar.locator('input[type="date"]').first().fill("2026-08-01");
 await billCalendar.locator('input[type="date"]').last().fill("2026-11-30");
  await billCalendar.getByRole("button",{name:"确定"}).click();
 await filter.getByLabel("搜索费用类型").fill("店铺");
 await filter.getByRole("group",{name:"费用类型选项"}).getByRole("checkbox",{name:"店铺服务"}).check();
 await filter.getByLabel("搜索费用类型").fill("");
 await filter.getByRole("group",{name:"费用类型选项"}).getByRole("checkbox",{name:"AI 积分",exact:true}).check();
 await expect(toggle).toContainText("2");
 await filter.getByRole("button",{name:"确定",exact:true}).click();
 await expect(toggle).toHaveAttribute("aria-expanded","false");
 await expect(filter).toContainText("已筛选 2 类条件");
 await expect(filter.getByRole("button",{name:"店铺服务 ×"})).toBeVisible();
 await expect(filter.getByRole("button",{name:"AI 积分 ×",exact:true})).toBeVisible();
 const filteredOrders=page.locator('[data-commerce-unified="plans"] [class*="planOrderColumns"][class*="serviceRow"]');
 await expect(filteredOrders).toHaveCount(2);
 await expect(filteredOrders.filter({hasText:"店铺服务"})).toHaveCount(1);
 await expect(filteredOrders.filter({hasText:"AI 积分"})).toHaveCount(1);
 await filter.getByRole("button",{name:"重置"}).click();
 await expect(filter).not.toContainText("已筛选 2 类条件");
 await expect(toggle).toHaveText("筛选条件");
 await expect(filter.getByRole("button",{name:"导出账单"})).toBeVisible();
});


test("usage filters keep a stable toolbar as stores and dates grow",async({page})=>{
 await page.goto(base+"/plans/usage");
 const area=page.getByRole("region",{name:"用量流水筛选"});
 await expect(area.getByRole("textbox",{name:"搜索流水"})).toBeVisible();
 await expect(area.getByRole("combobox")).toHaveCount(0);
 await area.getByRole("button",{name:"用量筛选条件"}).click();
 await expect(area.getByRole("group",{name:"用量快捷时间"})).toBeVisible();
 await area.getByRole("group",{name:"用量快捷时间"}).getByRole("button",{name:"自定义"}).click();
 await area.getByRole("button",{name:"确定",exact:true}).click();
 await expect(area.getByRole("alert")).toContainText("有效的起止日期");
 await area.getByRole("button",{name:"选择用量日期"}).click();
  const usageCalendar=area.getByRole("group",{name:"用量日期范围"});
  await usageCalendar.locator('input[type="date"]').first().fill("2026-01-01");
 await usageCalendar.locator('input[type="date"]').last().fill("2026-12-31");
  await usageCalendar.getByRole("button",{name:"确定"}).click();
 await area.getByRole("group",{name:"用量变动类型"}).getByRole("button",{name:"扣减"}).click();
 await area.getByRole("button",{name:"确定",exact:true}).click();
 await expect(area.getByRole("button",{name:"用量筛选条件"})).toHaveAttribute("aria-expanded","false");
 await area.getByRole("button",{name:"重置"}).click();
 await area.getByRole("button",{name:"用量筛选条件"}).click();
 await expect(area.getByRole("group",{name:"用量快捷时间"}).getByRole("button",{name:"全部时间"})).toHaveAttribute("aria-pressed","true");
 await expect(area.getByRole("group",{name:"用量变动类型"}).getByRole("button",{name:"全部变动"})).toHaveAttribute("aria-pressed","true");
});


test("V6 admin commercial projection follows existing topup and purchase without duplicate charges",async({page,context})=>{
 const admin=await context.newPage();
 const key="shuomi:admin-commercial-demo-v1:SM-ENT-000001";
 try{
  await admin.goto("/shuomi/admin/#finance/topup");
  await expect(admin.locator("#main")).toContainText("尚无客户端快照");
  await expect(admin.locator("#tablearea tbody tr")).toHaveCount(0);
  await page.goto(base+"/plans/top-up");
  await expect(admin.locator("#tablearea")).toContainText("SIM-WALLET-20261122-10000");
  await page.getByRole("spinbutton",{name:"充值金额（元）",exact:true}).fill("100");
  await page.getByRole("button",{name:"账户充值",exact:true}).click();
  await page.getByRole("button",{name:"确认模拟充值",exact:true}).click();
  await expect(admin.locator("#tablearea")).toContainText("¥100.00");
  await page.getByRole("spinbutton",{name:"购买期数 · 店铺服务",exact:true}).fill("1");
  await page.getByRole("button",{name:"购买续费期数",exact:true}).click();
  await page.getByRole("button",{name:"确认购买并扣除演示余额",exact:true}).click();
  const read=()=>page.evaluate(k=>JSON.parse(JSON.parse(localStorage.getItem(k)!).payload),key);
  await expect.poll(async()=>(await read()).summary.wallet).toBe(8093);
  const projection=await read();
  expect(projection.summary).toMatchObject({wallet:8093,topups:10100,spent:2007,reconciled:true,reconciliationIssues:0});
  await admin.goto("/shuomi/admin/#plans/pricing");
  await expect(admin.locator("#tablearea tbody tr")).toHaveCount(4);
  await expect(admin.locator("#tablearea")).toContainText("¥168/期");
  await expect(admin.locator("#add")).toHaveCount(0);
  await admin.goto("/shuomi/admin/#finance/cost");
  await expect(admin.locator("#tablearea")).toContainText("对账一致");
  await admin.goto("/shuomi/admin/#finance/consumption");
  await expect(admin.locator("#tablearea")).toContainText("¥168.00");
  await admin.goto("/shuomi/admin/#plans/grants");
  await expect(admin.locator("#tablearea")).toContainText("1 期（30 天/期）");
  await admin.goto("/shuomi/admin/#finance/billing");
  await expect(admin.locator("#tablearea tbody tr")).toHaveCount(7);
  await page.reload();
  await expect.poll(async()=>(await read()).summary.wallet).toBe(8093);
  await expect.poll(async()=>(await read()).rows.filter((r:{section:string})=>r.section==="billing").length).toBe(7);
  await expect(admin.locator("#tablearea tbody tr")).toHaveCount(7);
  await admin.goto("/shuomi/admin/#plans/storage");
  await expect(admin.locator("#tablearea")).toContainText("实际演示副本占用");
  await expect(admin.locator("#tablearea")).toContainText("8.00");
  await admin.goto("/shuomi/admin/#stores/renewal");
  await expect(admin.locator("#tablearea")).toContainText("已购 3 期");
  await admin.goto("/shuomi/admin/#customers/enterpriseResources");
  await expect(admin.locator("#tablearea")).toContainText("店铺续费期数");
  await expect(admin.locator("#tablearea")).toContainText("总量 3 / 分配");
  await page.goto(base+"/plans/options");
  await page.evaluate(()=>{const name="V6验收套餐";const release={id:"packages-test-v6",section:"packages",name,description:"仅测试发布目录，不修改计费",fields:["30天","店铺服务","168元"],version:1,updated:new Date().toISOString()};localStorage.setItem("shuomi-admin-public-catalog-v1",JSON.stringify({schema:1,entries:[{id:release.id,section:"packages",active:true,current:release,history:[release]}]}))});
  await page.reload();
  await expect(page.getByRole("heading",{name:"V6验收套餐",exact:true})).toBeVisible();
  await expect(page.getByText("方案标示售价：168元",{exact:true})).toBeVisible();
  await page.evaluate(()=>{const key="shuomi-admin-public-catalog-v1",data=JSON.parse(localStorage.getItem(key)!);data.entries[0].active=false;localStorage.setItem(key,JSON.stringify(data))});
  await page.reload();
  await expect(page.getByRole("heading",{name:"V6验收套餐",exact:true})).toHaveCount(0);
  await expect.poll(async()=>(await read()).summary.wallet).toBe(8093);

 }finally{await admin.close()}
});


test("V6 competing demo wallet purchases cannot overdraw or lose committed entries",async({page,context})=>{
 const second=await context.newPage();
 const key="shuomi-showcase-plans-direct-purchases-v1";
 try{
  for(const client of [page,second]){
   await client.goto(base+"/plans/top-up");
   const card=client.locator("article").filter({has:client.getByRole("heading",{name:"token 积分",exact:true})});
   await card.getByRole("spinbutton",{name:"使用金额（元） · token 积分"}).fill("5000");
   await card.getByRole("button",{name:"使用充值余额",exact:true}).click();
  }
  await Promise.all([page,second].map(client=>client.getByRole("button",{name:"确认购买并扣除演示余额",exact:true}).click()));
  await Promise.all([page,second].map(client=>expect(client.getByRole("dialog",{name:"确认模拟购买"})).toHaveCount(0)));
  const rows=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]"),key);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({amountCny:5000,balanceAfter:3161,tariffVersion:"V1"});
  await expect.poll(async()=>{const texts=await Promise.all([page,second].map(client=>client.locator("body").innerText()));return texts.some(t=>t.includes("钱包余额不足，未执行购买"))}).toBe(true);
 }finally{await second.close()}
});


test("V6 bundle checkout is atomic and storage expiry preserves original receipts",async({page,context})=>{
 const key="shuomi-showcase-plans-direct-purchases-v1",projectionKey="shuomi:admin-commercial-demo-v1:SM-ENT-000001";
 await page.clock.setFixedTime(new Date("2026-12-05T00:00:00Z"));
 await page.goto(base+"/plans/top-up");
 await page.getByRole("spinbutton",{name:"购买期数 · 店铺服务",exact:true}).fill("1");
 await page.getByRole("spinbutton",{name:"扩容容量（GiB） · 企业存储",exact:true}).fill("2");
 await page.getByRole("button",{name:"合并购买",exact:true}).click();
 const dialog=page.getByRole("dialog",{name:"确认模拟购买"});
 await expect(dialog).toContainText("¥170.00");
 await dialog.getByRole("button",{name:"确认购买并扣除演示余额"}).click();
 await expect(dialog).toHaveCount(0);
 const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]"),key);
 const original=await read();
 expect(original).toHaveLength(2);
 expect(original[0].bundleId).toBeTruthy();
 expect(original[0].bundleId).toBe(original[1].bundleId);
 expect(original[0].balanceAfter).toBe(7991);
 const projection=()=>page.evaluate(k=>JSON.parse(JSON.parse(localStorage.getItem(k)!).payload),projectionKey);
 await expect.poll(async()=>(await projection()).summary.wallet).toBe(7991);
 await expect.poll(async()=>(await projection()).rows.find((r:{id:string})=>r.id==="storage:capacity")?.fields[2]).toBe("10.00");
 await page.clock.setFixedTime(new Date("2027-01-05T00:00:00Z"));
 await page.reload();
 await expect.poll(async()=>(await projection()).rows.find((r:{id:string})=>r.id==="storage:capacity")?.fields[2]).toBe("5.00");
 const expired=(await projection()).rows.filter((r:{section:string;status:string})=>r.section==="storage"&&r.status==="已到期");
 expect(expired).toHaveLength(2);
 expect(await read()).toEqual(original);
 expect((await projection()).summary).toMatchObject({wallet:7991,reconciled:true});
 const admin=await context.newPage();
 try{await admin.goto("/shuomi/admin/#plans/storage");await expect(admin.locator("#tablearea")).toContainText("已到期");await expect(admin.locator("#tablearea")).toContainText("5.00")}finally{await admin.close()}
});


test("V6 finance boundaries preserve existing simulated withdrawals and do not invent refunds or settlement",async({page,context})=>{
 const admin=await context.newPage();
 const key="shuomi:admin-commercial-demo-v1:SM-ENT-000001";
 try{
  await page.goto(base+"/plans/top-up");
  await expect.poll(()=>page.evaluate(k=>localStorage.getItem(k)!==null,key)).toBe(true);
  const before=await page.evaluate(k=>JSON.parse(JSON.parse(localStorage.getItem(k)!).payload),key);
  const withdrawals=before.rows.filter((r:{section:string})=>r.section==="withdrawal");
  expect(withdrawals).toHaveLength(2);
  expect(withdrawals.every((r:{fields:string[];status:string})=>r.fields[1]==="¥50.00"&&r.status==="模拟审核通过")).toBe(true);
  expect(JSON.stringify(before)).not.toContain("ADMIN-DEMO-PAYOUT");
  await admin.goto("/shuomi/admin/#finance/withdrawal");
  await expect(admin.locator("#tablearea tbody tr")).toHaveCount(2);
  await expect(admin.locator("#tablearea")).toContainText("模拟审核通过");
  await expect(admin.locator("#main")).toContainText("不涉及真实打款");
  for(const [section,description] of [["refund","尚未接入退款数据来源"],["settlement","尚未接入服务结算数据来源"]]){
   await admin.goto("/shuomi/admin/#finance/"+section);
   await expect(admin.locator("#tablearea tbody tr")).toHaveCount(0);
   await expect(admin.locator("#tablearea")).toContainText(description);
   await expect(admin.locator("#add")).toHaveCount(0);
  }
  await admin.goto("/shuomi/admin/#finance/payment");
  await expect(admin.locator("#tablearea")).toContainText("无外部支付接口");
  await expect(admin.locator("#add")).toHaveCount(0);
  await expect(admin.locator("#tablearea [data-edit]")).toHaveCount(0);
  await expect(admin.locator("#tablearea [data-toggle]")).toHaveCount(0);
  const after=await page.evaluate(k=>JSON.parse(JSON.parse(localStorage.getItem(k)!).payload),key);
  expect(after.summary.wallet).toBe(before.summary.wallet);
 }finally{await admin.close()}
});


test("V7 monitor shows unavailable source before merchant session and replaces placeholder records",async({page,context})=>{
 const admin=await context.newPage();
 const key="shuomi:admin-operations-demo-v1:SM-ENT-000001";
 try{
  await admin.goto("/shuomi/admin/#workbench/projects");
  await expect(admin.locator("#main")).toContainText("尚无客户端运行快照");
  await expect(admin.locator("#tablearea tbody tr")).toHaveCount(0);
  await page.goto(base+"/ai/tasks");
  await expect.poll(()=>page.evaluate(k=>localStorage.getItem(k)!==null,key)).toBe(true);
  await expect(admin.locator("#main")).toContainText("指定客户端会话快照");
  const snapshot=await page.evaluate(k=>JSON.parse(JSON.parse(localStorage.getItem(k)!).payload),key);
  expect(snapshot).toMatchObject({schema:1,organizationId:"SM-ENT-000001",memberId:"admin"});
  expect(snapshot.rows.every((r:{section:string;fields:string[]})=>["projects","tasks","listing","orders","recovery","delivery","calls","shops","toolGrants","agentGrants","serviceOrders"].includes(r.section)&&r.fields.length===3)).toBe(true);
  for(const [module,section] of [["workbench","tasks"],["stores","listing"],["stores","orders"],["system","recovery"],["stores","shops"],["data","delivery"],["ai","calls"],["tools","toolGrants"],["agents","agentGrants"],["ecosystem","serviceOrders"]]){
   await admin.goto("/shuomi/admin/#"+module+"/"+section);
   await expect(admin.locator("#tablearea tbody tr")).toHaveCount(snapshot.rows.filter((r:{section:string})=>r.section===section).length);
   await expect(admin.locator("#tablearea [data-edit]")).toHaveCount(0);
   await expect(admin.locator("#tablearea [data-toggle]")).toHaveCount(0);
  }
 }finally{await admin.close()}
});


test("V7 monitors meter receipts and copy retention without exposing payload",async({page,context})=>{
 const admin=await context.newPage();
 try{
  await page.goto(base+"/plans/usage");
  await page.evaluate(()=>{
   const at=new Date().toISOString(),member="admin";
   const events=[{id:"V7-DATA-TEST",at,member,kind:"data",object:"test",detail:"fixture",sourceId:"V7-DATA-TEST",delta:-3,balance:49997},{id:"V7-AI-TEST",at,member,kind:"ai",object:"test",detail:"fixture",sourceId:"V7-AI-TEST",delta:-20,balance:9999980}];
   localStorage.setItem("shuomi:demo-meter-v1:SM-ENT-000001",JSON.stringify({events,copies:{"V7-DATA-TEST":"PRIVATE-FIXTURE-PAYLOAD"}}));
   window.dispatchEvent(new Event("shuomi:demo-meter-changed"));
  });
  await admin.goto("/shuomi/admin/#data/delivery");
  await expect(admin.locator("#tablearea")).toContainText("V7-DATA-TEST");
  await expect(admin.locator("#tablearea")).toContainText("已交付 3 条");
  await expect(admin.locator("#tablearea")).toContainText("本地副本保留");
  await expect(admin.locator("#tablearea")).not.toContainText("PRIVATE-FIXTURE-PAYLOAD");
  await admin.goto("/shuomi/admin/#ai/calls");
  await expect(admin.locator("#tablearea")).toContainText("V7-AI-TEST");
  await expect(admin.locator("#tablearea")).toContainText("模拟调用成功");
  await page.evaluate(()=>{
   const key="shuomi:demo-meter-v1:SM-ENT-000001",meter=JSON.parse(localStorage.getItem(key)!);
   delete meter.copies["V7-DATA-TEST"];localStorage.setItem(key,JSON.stringify(meter));window.dispatchEvent(new Event("shuomi:demo-meter-changed"));
  });
  await admin.goto("/shuomi/admin/#data/delivery");
  await expect(admin.locator("#tablearea")).toContainText("副本未保留");
  await expect(admin.locator("#tablearea")).toContainText("V7-DATA-TEST");
 }finally{await admin.close()}
});


test("V7 scoped ecology order progress reaches admin and private or foreign records stay hidden",async({page,context})=>{
 const admin=await context.newPage();
 try{
  await page.goto(base+"/services/market");
  await page.locator("article").filter({has:page.getByRole("heading",{name:"美国公司注册",exact:true})}).getByRole("button",{name:"查看详情",exact:true}).click();
  await page.getByRole("dialog").getByRole("button",{name:"立即购买",exact:true}).click();
  await page.getByLabel("服务地区").fill("美国");
  await page.getByLabel("需求说明").fill("PRIVATE-V7-DETAIL");
  await page.getByLabel("联系人").fill("PRIVATE-V7-CONTACT");
  await page.getByLabel("联系方式").fill("private@example.invalid");
  await page.getByRole("button",{name:"提交订单",exact:true}).click();
  const key="shuomi:eco-demo-requests-v2:SM-ENT-000001:admin";
  await expect.poll(()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]").length,key)).toBe(1);
  const id=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!)[0].id,key);
  await admin.goto("/shuomi/admin/#ecosystem/serviceOrders");
  const row=admin.locator("#tablearea tr").filter({hasText:id});
  await expect(row).toContainText("待支付");
  await expect(row).not.toContainText("供货 ¥350.00");
  await page.getByRole("dialog").getByRole("button",{name:"模拟支付成功"}).click();
  await expect(row).toContainText("待确认");
  await expect(row).toContainText("供货 ¥350.00");
  await expect(row).toContainText("销售 ¥800.00");
  await page.evaluate(()=>{
   const foreign={id:"FOREIGN-V7-ORDER",service:"foreign",status:"待确认",updated:"2026-12-05"};
   localStorage.setItem("shuomi:eco-demo-requests-v2:OTHER:admin",JSON.stringify([foreign]));
   localStorage.setItem("shuomi:eco-demo-requests-v1",JSON.stringify([{...foreign,id:"LEGACY-UNSCOPED"}]));
   window.dispatchEvent(new Event("shuomi:ecology-orders-changed"));
  });
  await admin.reload();
  await expect(admin.locator("#tablearea tbody tr")).toHaveCount(1);
  await expect(admin.locator("#tablearea")).not.toContainText("FOREIGN-V7-ORDER");
  await expect(admin.locator("#tablearea")).not.toContainText("LEGACY-UNSCOPED");
  const snapshot=await page.evaluate(()=>localStorage.getItem("shuomi:admin-operations-demo-v1:SM-ENT-000001"));
  expect(snapshot).not.toContain("PRIVATE-V7");
  expect(snapshot).not.toContain("private@example.invalid");
  await admin.goto("/shuomi/admin/#tools/toolGrants");
  await expect(admin.locator("#tablearea")).toContainText("POD素材管理工具");
  await admin.goto("/shuomi/admin/#agents/agentGrants");
  await expect(admin.locator("#tablearea")).toContainText("POD刊登智能体");
 }finally{await admin.close()}
});


test("V7 recovery requires evidence and retains missing records for review",async({page,context})=>{
 const admin=await context.newPage(),key="shuomi-task-center-clean-v1:SM-ENT-000001:admin";
 const projectionKey="shuomi:admin-operations-demo-v1:SM-ENT-000001";
 const readProjection=()=>page.evaluate(k=>JSON.parse(JSON.parse(localStorage.getItem(k)||"null")?.payload||"{}").rows||[],projectionKey);
 try{
  // Initialize the normal workspace, then unmount the task editor before injecting
  // isolated source fixtures. Its mounted state otherwise persists over fixture edits.
  await page.goto(base+"/ai/tasks");
  await expect(page.getByRole("heading",{name:"任务中心",exact:true})).toBeVisible();
  await expect.poll(()=>page.evaluate(k=>localStorage.getItem(k)!==null,projectionKey)).toBe(true);
  await page.goto(base+"/plans/usage");
  await expect(page.getByRole("heading",{name:"流水明细",exact:true})).toBeVisible();
  await page.evaluate(k=>{
   const rows=JSON.parse(sessionStorage.getItem(k)||"[]");
   for(const id of ["V7-RECOVER-TEST","V7-MISSING-TEST"])rows.push({id,name:id,description:"isolated recovery fixture",scope:"通用业务",state:"errors",startedAt:new Date().toISOString(),time:"演示异常",progress:25});
   sessionStorage.setItem(k,JSON.stringify(rows));window.dispatchEvent(new Event("shuomi-project-tasks-changed"));
  },key);
  await expect.poll(async()=>(await readProjection()).filter((r:{id:string;status:string})=>["recovery:task:V7-RECOVER-TEST","recovery:task:V7-MISSING-TEST"].includes(r.id)&&r.status==="需处理").length).toBe(2);
  await admin.goto("/shuomi/admin/#system/recovery");
  const recovered=admin.locator("#tablearea tr").filter({hasText:"任务异常 V7-RECOVER-TEST"});
  const missing=admin.locator("#tablearea tr").filter({hasText:"任务异常 V7-MISSING-TEST"});
  await expect(recovered).toContainText("需处理");
  await expect(missing).toContainText("需处理");
  await page.evaluate(k=>{
   const rows=JSON.parse(sessionStorage.getItem(k)||"[]").filter((t:{id:string})=>t.id!=="V7-MISSING-TEST").map((t:{id:string})=>t.id==="V7-RECOVER-TEST"?{...t,state:"completed",progress:100,result:"隔离验收夹具：来源已完成"}:t);
   sessionStorage.setItem(k,JSON.stringify(rows));window.dispatchEvent(new Event("shuomi-project-tasks-changed"));
  },key);
  await expect.poll(async()=>(await readProjection()).find((r:{id:string})=>r.id==="recovery:task:V7-RECOVER-TEST")?.status).toBe("已恢复");
  await expect.poll(async()=>(await readProjection()).find((r:{id:string})=>r.id==="recovery:task:V7-MISSING-TEST")?.status).toBe("待核对");
  await expect(recovered).toContainText("已恢复");
  await expect(missing).toContainText("待核对");
  await recovered.getByRole("button",{name:"查看",exact:true}).click();
  await expect(admin.locator("#dialog")).toContainText("首次观察");
  await expect(admin.locator("#dialog")).toContainText("原业务记录已提供恢复证据");
  await expect(admin.getByRole("button",{name:"前往原会话处理",exact:true})).toHaveCount(0);
  await admin.getByRole("button",{name:"关闭",exact:true}).last().click();
  await admin.reload();
  await expect(recovered).toContainText("已恢复");
  await expect(missing).toContainText("待核对");
 }finally{await admin.close()}
});
