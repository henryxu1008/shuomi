import {expect,test} from "@playwright/test";

async function projectAction(row:import("@playwright/test").Locator,name:string){
 const menu=row.locator("details").filter({hasText:"更多"});
 if(await menu.getAttribute("open")===null)await menu.locator("summary").click();
 await row.getByRole("button",{name,exact:true}).click();
}
async function openProjects(page:import("@playwright/test").Page){
 await page.goto("/shuomi/#/workbench/ai/projects/mine");
 await expect(page.locator('[data-project-showcase="true"]')).toBeVisible();
 await expect(page.locator('tr[data-project-id="suite26-project-pod"]')).toBeVisible();
}
const ids=["pod","growth","listing","finished","archived","execution"].map(x=>"suite26-project-"+x);

test("clean rebuild retains only six newly related demo projects",async({page})=>{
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
 expect(values.projects.find((x:{id:string})=>x.id===ids[5])?.status).toBe("进行中");
 expect(values.tasks).toHaveLength(13);
 expect(values.tasks.find((t:{id:string})=>t.id==="suite26-task-execution-check")?.state).toBe("running");
 expect(values.tasks.filter((t:{projectId:string})=>t.projectId==="suite26-project-execution").map((t:{state:string})=>t.state)).toEqual(["running","pending"]);
 expect(values.skills).toHaveLength(4);
 expect(values.knowledge.items).toHaveLength(4);
 expect(values.reports.reports).toHaveLength(5);
 expect(values.reports.reports.filter((r:{projectReportRole?:string})=>r.projectReportRole==="final").map((r:{projectId:string})=>r.projectId).sort()).toEqual(["suite26-project-archived","suite26-project-finished"]);
 expect(values.reports.reports.filter((r:{projectReportRole?:string})=>r.projectReportRole==="reference")).toHaveLength(3);
 expect(values.projects.find((x:{id:string})=>x.id===ids[0])?.links.some((x:{id:string})=>x.id==="SIM-ADMIN-01")).toBeTruthy();
 expect(values.projects.find((x:{id:string})=>x.id===ids[2])?.links.some((x:{id:string})=>x.id==="SIM-ADMIN-03")).toBeTruthy();
 expect(values.projects.find((x:{id:string})=>x.id===ids[0])?.links.some((x:{id:string})=>x.id==="SIM-SDS-POD-TWO-20261126")).toBeTruthy();
 expect(values.projects.find((x:{id:string})=>x.id===ids[3])?.finalAcceptance?.conclusion).toMatch(/模拟|不代表/);
});

test("POD project displays its actual batch, connected skill and original review task",async({page})=>{
 await openProjects(page);
 await projectAction(page.locator('tr[data-project-id="suite26-project-pod"]'),"查看详情");
 const detail=page.getByRole("dialog",{name:"项目详情"});
 await expect(detail.getByRole("heading",{name:"当前任务资源"})).toBeVisible();
 const batch=detail.locator('[class*="projectWorkspaceResource"]').filter({hasText:"SDS POD · 2款公开目录商品（演示）"});
 await expect(batch).toBeVisible();
 await expect(batch.getByText("商品批次",{exact:true})).toBeVisible();
 await expect(batch.getByRole("button",{name:"查看内容"})).toHaveCount(0);
 const skill=detail.locator('[class*="projectWorkspaceResource"]').filter({hasText:"POD 印花与SKU关联审核技能（演示）"});
 await expect(skill).toBeVisible();
 await expect(skill.getByText("技能",{exact:true})).toBeVisible();
 await expect(skill.getByRole("button",{name:"查看内容"})).toBeEnabled();
 await detail.locator("[data-task-id]").last().click();
 await expect(detail.locator('[class*="projectWorkspaceResource"]').filter({hasText:"POD 商品图与印花审核参考资料（历史演示）"})).toBeVisible();
 await expect(detail.getByRole("button",{name:"查看报告"})).toHaveCount(0);
 await expect(detail.getByRole("heading",{name:"任务分解与执行"})).toBeVisible();
 await expect(detail.getByText("POD 印花审核（3张）").first()).toBeVisible();
 await expect(detail.getByText("POD 商品图逐SKU审核与刊登准备").first()).toBeVisible();
 // A later task can be internally pending, but must appear as "not started"
 // until the preceding print review has actually completed.
 const stages=detail.locator('[data-task-id]');
 await expect(stages).toHaveCount(3);
 await expect(stages.nth(0).locator('[data-task-state]')).toHaveText("已完成");
 await expect(stages.nth(1).locator('[data-task-state]')).toHaveText("待确认");
 await expect(stages.nth(2).locator('[data-task-state]')).toHaveText("待开始");
 await expect(stages.nth(1).getByTestId("project-task-operation")).toBeEnabled();
 await expect(stages.nth(2).getByTestId("project-task-operation")).toBeDisabled();
});

test("project completion follows actual task states without a second approval and retains simulated results",async({page})=>{
 await openProjects(page);
 const growth=page.locator('tr[data-project-id="suite26-project-growth"]');
 await expect(growth.locator('[data-status]')).toHaveText("待确认");
 await projectAction(growth,"查看详情");
 const detail=page.getByRole("dialog",{name:"项目详情"});
 await expect(detail.getByRole("heading",{name:"项目成果"})).toBeVisible();
 await expect(detail.locator('[data-status]')).toHaveText("待确认");
 await expect(detail.getByText("0/2 项完成",{exact:false})).toBeVisible();
 await expect(detail.getByRole("button",{name:"生成最终报告（可选）",exact:true})).toHaveCount(0);
 await expect(detail.getByText("项目完成验收",{exact:true})).toHaveCount(0);
 await expect(detail.getByRole("button",{name:"确认项目完成",exact:true})).toHaveCount(0);
 // Rehearse task-center state transitions in this isolated browser session.
 // The project itself is not edited and no final acceptance is injected.
 const setTaskState=async(id:string,state:"completed"|"revision"|"running")=>page.evaluate(({id,state})=>{
  const key="shuomi-task-center-clean-v1:SM-ENT-000001:admin";
  const rows=JSON.parse(sessionStorage.getItem(key)||"[]");
  if(!rows.some((t:{id:string})=>t.id===id))throw new Error("Missing task "+id);
  sessionStorage.setItem(key,JSON.stringify(rows.map((t:{id:string})=>t.id===id?{...t,state,progress:state==="completed"?100:0,result:"模拟任务状态回写"}:t)));
  window.dispatchEvent(new Event("shuomi-project-tasks-changed"));
 },{id,state});
 await setTaskState("suite26-task-growth-authorize","completed");
 await expect(detail.locator('[data-status]')).toHaveText("待确认");
 await setTaskState("suite26-task-growth-diagnose","running");
 await expect(detail.locator('[data-status]')).toHaveText("进行中");
 await expect(detail.getByText("1/2 项完成",{exact:false})).toBeVisible();
 await expect(detail.getByRole("button",{name:"生成最终报告（可选）",exact:true})).toHaveCount(0);
 await setTaskState("suite26-task-growth-diagnose","completed");
 await expect(detail.locator('[data-status]')).toHaveText("已完成");
 await expect(detail.getByText("2/2 项完成",{exact:false})).toBeVisible();
 await expect(growth.locator('[data-status]')).toHaveText("已完成");
 await expect(detail.getByRole("button",{name:"生成最终报告（可选）",exact:true})).toBeEnabled();
 await setTaskState("suite26-task-growth-authorize","revision");
 await expect(detail.locator('[data-status]')).toHaveText("待确认");
 await expect(growth.locator('[data-status]')).toHaveText("待确认");
 await detail.getByRole("button",{name:"关闭项目详情"}).click();
 const finished=page.locator('tr[data-project-id="suite26-project-finished"]');
 await expect(finished.locator('[data-status]')).toHaveText("已完成");
 await projectAction(finished,"查看详情");
 await expect(detail.getByRole("heading",{name:"项目成果"})).toBeVisible();
 await expect(detail.locator('[data-status]')).toHaveText("已完成");
 await expect(detail.getByText("2/2 项完成",{exact:false})).toBeVisible();
 await expect(detail.getByText("项目完成验收",{exact:true})).toHaveCount(0);
 await expect(detail.getByRole("button",{name:"确认项目完成",exact:true})).toHaveCount(0);
 const reportTitle="最终报告 · 加拿大站商品资料最终验收报告（模拟）";
 const reportCard=detail.locator('[class*="projectWorkspaceResult"]').filter({has:page.getByText(reportTitle,{exact:true})});
 await expect(reportCard).toHaveCount(1);
 await expect(reportCard.getByText(reportTitle,{exact:true})).toBeVisible();
 await expect(reportCard.getByRole("button",{name:"查看报告",exact:true})).toBeEnabled();
 await reportCard.getByRole("button",{name:"查看报告",exact:true}).click();
 const reportPreview=page.getByRole("dialog",{name:"项目关联资源具体内容"});
 await expect(reportPreview).toContainText("加拿大站商品资料最终验收报告（模拟）");
 await reportPreview.getByRole("button",{name:"关闭资源内容"}).click();
 await expect(detail.getByLabel("任务分解与执行").getByText(reportTitle,{exact:true})).toHaveCount(0);
 const task=detail.locator('[data-task-id="suite26-task-finished-content"]');
 await task.getByRole("button",{name:"查看结果",exact:true}).click();
 const result=page.getByRole("dialog",{name:"任务实际执行结果"});
 await expect(result).toBeVisible();
 await expect(result).toContainText("标题、属性和SKU描述的模拟检查记录已保存。");
 await expect(result).toContainText("已完成");
 await result.getByRole("button",{name:"关闭任务结果"}).click();
 await expect(result).toHaveCount(0);
 await expect(detail).toBeVisible();
});

test("confirmed project shows one ordered execution list and does not allow mid-flight changes",async({page})=>{
 await openProjects(page);
 await projectAction(page.locator('tr[data-project-id="suite26-project-listing"]'),"查看详情");
 const detail=page.getByRole("dialog",{name:"项目详情"});
 await expect(detail.getByRole("heading",{name:"任务分解与执行"})).toBeVisible();
 const steps=detail.locator("section[aria-label=\"任务分解与执行\"]");
 await expect(steps).toBeVisible();
 const rows=detail.locator('[data-task-id]');
 await expect(rows).toHaveCount(2);
 await expect(rows.nth(0).getByText("英国站商品价格库存异常核对")).toBeVisible();
 await expect(rows.nth(0)).toHaveAttribute("data-step","current");
 await expect(rows.nth(0).getByTestId("project-task-operation")).toBeEnabled();
 await expect(rows.nth(1).getByText("商品字段与刊登规则退回补全")).toBeVisible();
 await expect(rows.nth(1)).toHaveAttribute("data-step","future");
 await expect(rows.nth(1).getByTestId("project-task-operation")).toBeDisabled();
 for(const label of ["当前需要处理","新建关联任务","引用已有任务","关联业务记录","解除关联"])
  await expect(detail.getByText(label,{exact:true})).toHaveCount(0);
 await expect(detail.getByRole("heading",{name:"当前任务资源"})).toBeVisible();
 await expect(detail.getByRole("button",{name:"解除引用"})).toHaveCount(0);
 await expect(detail.getByRole("button",{name:"选择已有店铺"})).toHaveCount(0);
});


test("refresh preserves exactly the rebuilt demo project IDs without restoring legacy fixtures",async({page})=>{
 await openProjects(page);
 await page.reload();
 for(const id of ids.slice(0,4))await expect(page.locator('tr[data-project-id="'+id+'"]')).toBeVisible();
 const persistedIds=await page.evaluate(()=>JSON.parse(sessionStorage.getItem("shuomi-preview-projects-clean-v1:SM-ENT-000001:admin")||"[]").map((p:{id:string})=>p.id));
 expect(persistedIds.sort()).toEqual([...ids].sort());
});

test("POD sequence shows completed step, actionable review, and queued downstream image workflow",async({page})=>{
 await openProjects(page);
 await projectAction(page.locator('tr[data-project-id="suite26-project-pod"]'),"查看详情");
 const detail=page.getByRole("dialog",{name:"项目详情"});
 const rows=detail.locator("[data-task-id]");
 await expect(rows).toHaveCount(3);
 await expect(rows.nth(0)).toHaveAttribute("data-step","done");
 await expect(rows.nth(1)).toHaveAttribute("data-step","current");
 await expect(rows.nth(1).getByTestId("project-task-operation")).toBeEnabled();
 await expect(rows.nth(2)).toHaveAttribute("data-step","future");
 await expect(rows.nth(2).getByTestId("project-task-operation")).toBeDisabled();
});


test("completed projects can be copied or rerun without erasing finished results",async({page})=>{
 await openProjects(page);
 const original=page.locator('tr[data-project-id="suite26-project-finished"]');
 await expect(original.locator('[data-status]')).toHaveText("已完成");
 await expect(original.locator("td").nth(2)).toHaveText("全部任务已完成");
 await projectAction(original,"再次执行");
 const detail=page.getByRole("dialog",{name:"项目详情"});
 await expect(detail).toContainText("第2次执行");
 await expect(detail.getByRole("button",{name:"确认计划并启动"})).toBeEnabled();
 const rerun=await page.evaluate(()=>{
  const key="shuomi-preview-projects-clean-v1:SM-ENT-000001:admin";
  const items=JSON.parse(sessionStorage.getItem(key)||"[]");
  const old=items.find((x:{id:string})=>x.id==="suite26-project-finished");
  const next=items.find((x:{sourceProjectId?:string;reuseMode?:string})=>x.sourceProjectId===old.id&&x.reuseMode==="rerun");
  return {oldStatus:old.status,oldAcceptance:!!old.finalAcceptance,newId:next?.id,newStarted:next?.started,newResultCount:next?.reports?.length,newStages:next?.stages?.map((x:{state:string})=>x.state)};
 });
 expect(rerun.oldStatus).toBe("已完成");
 expect(rerun.oldAcceptance).toBe(true);
 expect(rerun.newId).toBeTruthy();
 expect(rerun.newStarted).toBe(false);
 expect(rerun.newResultCount).toBe(0);
 expect(rerun.newStages).toEqual(["待开始","待开始"]);
 await detail.getByRole("button",{name:"关闭项目详情"}).click();
 await projectAction(original,"复制项目");
 await expect(detail).toContainText("副本");
 const copy=await page.evaluate(()=>{
  const projects=JSON.parse(sessionStorage.getItem("shuomi-preview-projects-clean-v1:SM-ENT-000001:admin")||"[]");
  const tasks=JSON.parse(sessionStorage.getItem("shuomi-task-center-clean-v1:SM-ENT-000001:admin")||"[]");
  const old=projects.find((x:{id:string})=>x.id==="suite26-project-finished");
  const copy=projects.find((x:{sourceProjectId?:string;reuseMode?:string})=>x.sourceProjectId===old.id&&x.reuseMode==="copy");
  return {oldStatus:old.status,oldTaskCount:tasks.filter((x:{projectId:string})=>x.projectId===old.id).length,copyTasks:tasks.filter((x:{projectId:string})=>x.projectId===copy.id).length,copyStarted:copy.started,copyAcceptance:copy.finalAcceptance,copyStages:copy.stages.length};
 });
 expect(copy.oldStatus).toBe("已完成");
 expect(copy.oldTaskCount).toBe(2);
 expect(copy.copyTasks).toBe(0);
 expect(copy.copyStarted).toBe(false);
 expect(copy.copyAcceptance).toBeUndefined();
 expect(copy.copyStages).toBe(2);
});
