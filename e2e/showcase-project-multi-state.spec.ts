import {expect,test} from "@playwright/test";

async function openProjects(page:import("@playwright/test").Page){
 await page.goto("/shuomi/#/workbench/ai/projects/mine");
 await expect(page.locator('[data-project-showcase="true"]')).toBeVisible();
 await expect(page.locator('tr[data-project-id="suite26-project-pod"]')).toBeVisible();
}
const ids=["pod","growth","listing","finished","archived"].map(x=>"suite26-project-"+x);

test("clean rebuild retains only five newly related demo projects",async({page})=>{
 await openProjects(page);
 for(const id of ids.slice(0,4))await expect(page.locator('tr[data-project-id="'+id+'"]')).toBeVisible();
 for(const old of ["demo-project-shein-growth","demo-project-pod-images","demo-project-selected-sales","demo-project-completed-review","shuomi-growth-shein-us-30d-v1"])
  await expect(page.locator('tr[data-project-id="'+old+'"]')).toHaveCount(0);
 await page.goto("/shuomi/#/workbench/ai/projects/archived");
 await expect(page.locator('tr[data-project-id="suite26-project-archived"]')).toBeVisible();
});

test("new projects have different states while existing store IDs are reused",async({page})=>{
 await openProjects(page);
 const values=await page.evaluate(()=>{
  const org="SM-ENT-000001",member="admin";
  return {
   projects:JSON.parse(sessionStorage.getItem("shuomi-preview-projects-clean-v1:"+org+":"+member)||"[]"),
   tasks:JSON.parse(sessionStorage.getItem("shuomi-task-center-clean-v1:"+org+":"+member)||"[]"),
   knowledge:JSON.parse(sessionStorage.getItem("shuomi-showcase-knowledge-groups-clean-v1:"+org+":"+member)||"{}"),
   skills:JSON.parse(sessionStorage.getItem("shuomi-preview-personal-skills-clean-v1")||"[]"),
   reports:JSON.parse(sessionStorage.getItem("shuomi-reports-clean-v1:"+org+":"+member)||"{}")
  };
 });
 expect(values.projects.map((x:{id:string})=>x.id).sort()).toEqual([...ids].sort());
 expect(values.projects.find((x:{id:string})=>x.id===ids[0])?.status).toBe("进行中");
 expect(values.projects.find((x:{id:string})=>x.id===ids[1])?.status).toBe("待确认");
 expect(values.projects.find((x:{id:string})=>x.id===ids[2])?.status).toBe("待确认");
 expect(values.projects.find((x:{id:string})=>x.id===ids[3])?.status).toBe("已完成");
 expect(values.projects.find((x:{id:string})=>x.id===ids[4])?.status).toBe("已归档");
 expect(values.tasks).toHaveLength(11);
 expect(values.skills).toHaveLength(4);
 expect(values.knowledge.items).toHaveLength(4);
 expect(values.reports.reports).toHaveLength(3);
 expect(values.projects.find((x:{id:string})=>x.id===ids[0])?.links.some((x:{id:string})=>x.id==="SIM-ADMIN-01")).toBeTruthy();
 expect(values.projects.find((x:{id:string})=>x.id===ids[2])?.links.some((x:{id:string})=>x.id==="SIM-ADMIN-03")).toBeTruthy();
 expect(values.projects.find((x:{id:string})=>x.id===ids[0])?.links.some((x:{id:string})=>x.id==="SIM-SDS-POD-TWO-20261126")).toBeTruthy();
 expect(values.projects.find((x:{id:string})=>x.id===ids[3])?.finalAcceptance?.conclusion).toMatch(/模拟|不代表/);
});

test("POD project displays its actual batch, connected skill and original review task",async({page})=>{
 await openProjects(page);
 await page.locator('tr[data-project-id="suite26-project-pod"]').getByRole("button",{name:"查看详情"}).click();
 const detail=page.getByRole("dialog",{name:"项目详情"});
 await expect(detail.getByRole("heading",{name:"项目资源（按需）"})).toBeVisible();
 await expect(detail.getByText("SDS POD · 2款公开目录商品（演示）",{exact:true}).first()).toBeVisible();
 await expect(detail.getByText("POD 印花与SKU关联检查技能（重建演示）").first()).toBeVisible();
 await expect(detail.getByRole("heading",{name:"任务分解与执行"})).toBeVisible();
 await expect(detail.getByText("POD 印花审核（3张）").first()).toBeVisible();
 await expect(detail.getByText("POD 商品图逐SKU审核与刊登准备").first()).toBeVisible();
});

test("project final acceptance is source-aware, and completed sample has simulated evidence",async({page})=>{
 await openProjects(page);
 await page.locator('tr[data-project-id="suite26-project-growth"]').getByRole("button",{name:"查看详情"}).click();
 const detail=page.getByRole("dialog",{name:"项目详情"});
 await expect(detail.getByRole("heading",{name:"项目成果"})).toBeVisible();
 await detail.getByText("项目完成验收",{exact:true}).click();
 await expect(detail.getByText(/尚未完成|需重新确认/).first()).toBeVisible();
 await detail.getByRole("textbox",{name:"最终验收结论"}).fill("验收测试：未完成业务任务不能提前结案");
 await expect(detail.getByRole("button",{name:"确认项目完成",exact:true})).toBeDisabled();
 await detail.getByRole("button",{name:"关闭项目详情"}).click();
 await page.locator('tr[data-project-id="suite26-project-finished"]').getByRole("button",{name:"查看详情"}).click();
 await expect(detail.getByRole("heading",{name:"项目成果"})).toBeVisible();
 await expect(detail.getByText("完成记录",{exact:true})).toBeVisible();
 await expect(detail.getByText(/已完成人工演示资料核对和阶段复盘/)).toBeVisible();
 await expect(detail.getByText("项目完成验收",{exact:true})).toHaveCount(0);
 await expect(detail.getByText("加拿大站商品资料核对阶段验收（模拟）").first()).toBeVisible();
});

test("confirmed project shows one ordered execution list and does not allow mid-flight changes",async({page})=>{
 await openProjects(page);
 await page.locator('tr[data-project-id="suite26-project-listing"]').getByRole("button",{name:"查看详情"}).click();
 const detail=page.getByRole("dialog",{name:"项目详情"});
 await expect(detail.getByRole("heading",{name:"任务分解与执行"})).toBeVisible();
 const steps=detail.locator("section[aria-label=\"任务分解与执行\"]");
 await expect(steps).toBeVisible();
 const rows=detail.locator('[data-task-id]');
 await expect(rows).toHaveCount(2);
 await expect(rows.nth(0).getByText("英国站商品价格库存异常核对")).toBeVisible();
 await expect(rows.nth(0)).toHaveAttribute("data-step","current");
 await expect(rows.nth(0).getByRole("button",{name:"执行"})).toBeVisible();
 await expect(rows.nth(1).getByText("商品字段与刊登规则退回补全")).toBeVisible();
 await expect(rows.nth(1)).toHaveAttribute("data-step","future");
 await expect(rows.nth(1).getByRole("button",{name:"执行"})).toBeDisabled();
 for(const label of ["当前需要处理","新建关联任务","引用已有任务","关联业务记录","解除关联"])
  await expect(detail.getByText(label,{exact:true})).toHaveCount(0);
 await expect(detail.getByRole("heading",{name:"项目资源（按需）"})).toBeVisible();
 await expect(detail.getByRole("button",{name:"解除引用"})).toHaveCount(0);
 await expect(detail.getByRole("button",{name:"选择已有店铺"})).toHaveCount(0);
});


test("refresh keeps the fresh demo instead of restoring the old six fixtures",async({page})=>{
 await openProjects(page);
 await page.reload();
 for(const id of ids.slice(0,4))await expect(page.locator('tr[data-project-id="'+id+'"]')).toBeVisible();
 const count=await page.evaluate(()=>JSON.parse(sessionStorage.getItem("shuomi-preview-projects-clean-v1:SM-ENT-000001:admin")||"[]").length);
 expect(count).toBe(5);
});

test("POD sequence shows completed step, actionable review, and queued downstream image workflow",async({page})=>{
 await openProjects(page);
 await page.locator('tr[data-project-id="suite26-project-pod"]').getByRole("button",{name:"查看详情"}).click();
 const detail=page.getByRole("dialog",{name:"项目详情"});
 const rows=detail.locator("[data-task-id]");
 await expect(rows).toHaveCount(3);
 await expect(rows.nth(0)).toHaveAttribute("data-step","done");
 await expect(rows.nth(1)).toHaveAttribute("data-step","current");
 await expect(rows.nth(1).getByRole("button",{name:"执行"})).toBeVisible();
 await expect(rows.nth(2)).toHaveAttribute("data-step","future");
 await expect(rows.nth(2).getByRole("button",{name:"执行"})).toBeDisabled();
});
