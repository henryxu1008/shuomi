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
 await filter.getByRole("group",{name:"费用类型选项"}).getByRole("checkbox",{name:"token 积分"}).check();
 await expect(toggle).toContainText("2");
 await filter.getByRole("button",{name:"确定",exact:true}).click();
 await expect(toggle).toHaveAttribute("aria-expanded","false");
 await expect(filter).toContainText("已筛选 2 类条件");
 await expect(filter.getByRole("button",{name:"店铺服务 ×"})).toBeVisible();
 await expect(filter.getByRole("button",{name:"token 积分 ×"})).toBeVisible();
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
