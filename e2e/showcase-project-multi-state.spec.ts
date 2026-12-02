import {expect,test} from "@playwright/test";
const root="/shuomi/#/workbench";
const ids=["pod","growth","paused","stopped","finished","archived"].map(x=>"suite-review-project-"+x);
const scope="SM-ENT-000001:admin";
const openProjects=async(page:import("@playwright/test").Page)=>{
 await page.goto(root+"/ai/projects/mine");
 await expect(page.locator('[data-project-showcase="true"]')).toBeVisible();
};
test("v8 source-backed AI showcase resets once without deleting business data",async({page})=>{
 await openProjects(page);
 const before=await page.evaluate(()=>{
  const scope="SM-ENT-000001:admin";
  const rows=(prefix:string)=>JSON.parse(sessionStorage.getItem(prefix+scope)||"[]");
  return {
   marker:sessionStorage.getItem("shuomi-ai-workbench-verified-reset-v8:"+scope),
   projects:rows("shuomi-preview-projects-clean-v1:"),
   tasks:rows("shuomi-task-center-clean-v1:"),
   history:JSON.parse(localStorage.getItem("shuomi-showcase-chat-history-v2:"+scope)||"[]"),
   active:localStorage.getItem("shuomi-chat-outcomes-clean-v1:"+scope)
  };
 });
 expect(before.marker).toBe("done");
 expect(before.projects).toHaveLength(6);
 expect(before.tasks).toHaveLength(19);
 expect(before.history).toHaveLength(2);
 expect(before.history.filter((row:{favorite:boolean})=>row.favorite)).toHaveLength(1);
 expect(before.active).toBeNull();
 await page.reload();
 await expect(page.locator('[data-project-showcase="true"]')).toBeVisible();
 const after=await page.evaluate(()=>{
  const scope="SM-ENT-000001:admin";
  return {projects:JSON.parse(sessionStorage.getItem("shuomi-preview-projects-clean-v1:"+scope)||"[]").length,
          tasks:JSON.parse(sessionStorage.getItem("shuomi-task-center-clean-v1:"+scope)||"[]").length,
          history:JSON.parse(localStorage.getItem("shuomi-showcase-chat-history-v2:"+scope)||"[]").length};
 });
 expect(after).toEqual({projects:6,tasks:19,history:2});
});
test("six freshly rebuilt project cases are connected to real existing demo store IDs",async({page})=>{
 await openProjects(page);
 const snapshot=await page.evaluate((scope)=>{
  const raw=(key:string)=>JSON.parse(sessionStorage.getItem(key)||"null");
  return {projects:raw("shuomi-preview-projects-clean-v1:"+scope),tasks:raw("shuomi-task-center-clean-v1:"+scope),
   knowledge:raw("shuomi-showcase-knowledge-groups-clean-v1:"+scope),skills:raw("shuomi-preview-personal-skills-clean-v1"),
   reports:raw("shuomi-reports-clean-v1:"+scope)};
 },scope);
 expect(snapshot.projects.map((p:{id:string})=>p.id).sort()).toEqual([...ids].sort());
 expect(snapshot.tasks).toHaveLength(19);
 expect(snapshot.knowledge.items).toHaveLength(4);
 expect(snapshot.skills).toHaveLength(4);
 expect(snapshot.reports.reports).toHaveLength(3);
 expect(new Set(snapshot.projects.map((p:{status:string})=>p.status))).toEqual(new Set(["待确认","进行中","已完成","已归档"]));
 expect(["completed","pending","scheduled","revision"].every(state=>snapshot.tasks.some((task:{state:string})=>task.state===state))).toBe(true);
 expect(snapshot.tasks.every((t:{executionSteps?:unknown[]})=>Array.isArray(t.executionSteps)&&t.executionSteps.length>0)).toBe(true);
 expect(snapshot.projects.every((p:{links:{kind:string;id:string}[]})=>p.links.some(l=>l.kind==="store"&&/^SIM-ADMIN-/.test(l.id)))).toBe(true);
 expect(snapshot.reports.reports.filter((r:{projectReportRole:string})=>r.projectReportRole==="final")).toHaveLength(2);
 expect(snapshot.reports.reports.filter((r:{projectReportRole:string})=>r.projectReportRole==="reference")).toHaveLength(1);
 for(const id of ids.slice(0,5))await expect(page.locator('tr[data-project-id="'+id+'"]')).toBeVisible();
 await page.goto(root+"/ai/projects/archived");
 await expect(page.locator('tr[data-project-id="'+ids[5]+'"]')).toBeVisible();
});
test("project detail shows selected-task resources and only final report in completed project",async({page})=>{
 await openProjects(page);
 await expect(page.locator('tr[data-project-id="suite-review-project-pod"]').locator("summary")).toHaveCount(0);
 await page.locator('tr[data-project-id="suite-review-project-pod"]').getByRole("button",{name:"查看详情",exact:true}).click();
 const detail=page.getByRole("dialog",{name:"项目详情"});
 await expect(detail.getByRole("heading",{name:"当前任务资源"})).toBeVisible();
 const taskRows=detail.locator("[data-task-id]");
 await expect(taskRows).toHaveCount(4);
 await expect(taskRows.nth(0)).toContainText("已完成");
 await expect(taskRows.nth(1)).toContainText("待确认");
 await expect(taskRows.nth(1)).toHaveAttribute("data-step","current");
 await expect(taskRows.nth(1).getByRole("button",{name:"查看缺失来源"})).toBeVisible();
 await expect(taskRows.nth(1).getByTestId("project-task-operation")).toHaveCount(1);
 for(const index of [2,3]){
  await expect(taskRows.nth(index)).toContainText("待执行");
  await expect(taskRows.nth(index)).toHaveAttribute("data-step","future");
  await expect(taskRows.nth(index).getByRole("button",{name:"查看进度"})).toHaveCount(0);
  await expect(taskRows.nth(index).getByTestId("project-task-operation")).toHaveCount(0);
 }
 await expect(detail.getByRole("button",{name:"查看任务结果"})).toHaveCount(0);
 await expect(detail.getByRole("button",{name:"查看详情"})).toHaveCount(0);
 await expect(detail.getByText("最终验收")).toHaveCount(0);
 await expect(detail.getByRole("button",{name:"生成最终报告"})).toHaveCount(0);
 await taskRows.nth(2).click();
 await expect(taskRows.nth(2)).toHaveAttribute("data-selected","true");
 await expect(detail.getByText("POD 印花与产品图审核规范（演示）")).toBeVisible();
 await expect(detail.getByRole("heading",{name:"项目成果"})).toBeVisible();
 await expect(detail.getByText(/最终报告 ·/)).toHaveCount(0);
 await detail.getByRole("button",{name:"关闭",exact:true}).last().click();
  await openProjects(page);
  await expect(page.locator('tr[data-project-id="suite-review-project-finished"]')).toBeVisible();
  const finished=page.locator('tr[data-project-id="suite-review-project-finished"]');
  await finished.locator("summary").click();
  await finished.getByRole("button",{name:"查看详情",exact:true}).click();
 const result=page.getByRole("dialog",{name:"项目详情"});
 await expect(result.getByText("最终报告 · 加拿大站绑定身份核验内部报告（演示）")).toBeVisible();
 await expect(result.getByRole("button",{name:"查看报告",exact:true})).toBeVisible();
 await expect(result.getByRole("button",{name:"生成最终报告"})).toHaveCount(0);
 await expect(result.getByRole("button",{name:"查看任务结果"})).toHaveCount(0);
 await expect(result.getByRole("button",{name:"项目管理"})).toBeVisible();
});
test("task center scenario states are reachable without creating unexpected records",async({page})=>{
 for(const tab of ["running","pending","completed","errors","scheduled"]){
  await page.goto(root+"/ai/tasks/"+tab);
  await expect(page.locator("[data-task-center-preview]")).toBeVisible();
  await expect(page.locator('[class*="taskRow"]').first()).toBeVisible();
 }
 const retained=await page.evaluate((scope)=>JSON.parse(sessionStorage.getItem("shuomi-task-center-clean-v1:"+scope)||"[]").length,scope);
 expect(retained).toBe(19);
});

test("archived project has guarded delete entry",async({page})=>{
 await page.goto(root+"/ai/projects/archived");
 const row=page.locator('tr[data-project-id="suite-review-project-archived"]');
 await row.locator("summary").click();
 await expect(row.getByRole("button",{name:"删除",exact:true})).toBeVisible();
 await row.getByRole("button",{name:"删除",exact:true}).click();
 const confirm=page.getByRole("alertdialog",{name:"删除归档项目确认"});
 await expect(confirm).toBeVisible();
 await expect(confirm.getByText(/未完成任务/)).toBeVisible();
 await confirm.getByRole("button",{name:"取消"}).click();
 await expect(row).toBeVisible();
});
test("project resource viewer renders structured knowledge or skill sections",async({page})=>{
 await openProjects(page);
 await page.locator('tr[data-project-id="suite-review-project-pod"]').getByRole("button",{name:"查看详情"}).click();
 const detail=page.getByRole("dialog",{name:"项目详情"});
 const preview=detail.getByRole("button",{name:"查看内容"}).first();
 await expect(preview).toBeVisible();
 await preview.click();
 const reader=page.getByRole("dialog",{name:/查看(知识库|技能|报告)内容/});
 await expect(reader.locator('[class*="projectResourceReaderSection"]').first()).toBeVisible();
 await expect(reader.getByText(/^V\d+$/)).toBeVisible();
});

test("deleting an archived and fully completed project preserves standalone reports",async({page})=>{
 await page.goto(root+"/ai/projects/archived");
 const project=page.locator('tr[data-project-id="suite-review-project-archived"]');
 await expect(project).toBeVisible();
 const prior=await page.evaluate((scope)=>{
  const reports=JSON.parse(sessionStorage.getItem("shuomi-reports-clean-v1:"+scope)||'{"reports":[]}');
  return reports.reports.filter((report:{projectId?:string})=>report.projectId==="suite-review-project-archived").map((report:{id:string})=>report.id);
 },scope);
 await project.locator("summary").click();
 await project.getByRole("button",{name:"删除",exact:true}).click();
 await page.getByRole("alertdialog",{name:"删除归档项目确认"}).getByRole("button",{name:"确认删除"}).click();
 await expect(project).toHaveCount(0);
 const state=await page.evaluate((scope)=>{
  const read=(prefix:string)=>JSON.parse(sessionStorage.getItem(prefix+scope)||"[]");
  return {projects:read("shuomi-preview-projects-clean-v1:"),tasks:read("shuomi-task-center-clean-v1:"),reports:read("shuomi-reports-clean-v1:")};
 },scope);
 expect(state.projects.some((p:{id:string})=>p.id==="suite-review-project-archived")).toBe(false);
 expect(state.tasks.some((task:{projectId:string})=>task.projectId==="suite-review-project-archived")).toBe(false);
 expect(prior.every((id:string)=>state.reports.reports.some((report:{id:string;projectId?:string})=>report.id===id&&!report.projectId))).toBe(true);
});

test("project detail restores management button with lifecycle actions",async({page})=>{
 await openProjects(page);
 const row=page.locator('tr[data-project-id="suite-review-project-pod"]');
 await row.getByRole("button",{name:"查看详情"}).click();
 const detail=page.getByRole("dialog",{name:"项目详情"});
 const manage=detail.getByRole("button",{name:"项目管理"});
 await expect(manage).toBeVisible();
 await expect(detail.getByRole("button",{name:"修改项目"})).toBeVisible();
 await manage.click();
 await expect(detail.getByRole("menuitem",{name:"暂停项目"})).toBeVisible();
 await detail.getByRole("menuitem",{name:"暂停项目"}).click();
 await manage.click();
 await expect(detail.getByRole("menuitem",{name:"恢复执行"})).toBeVisible();
 await detail.getByRole("menuitem",{name:"恢复执行"}).click();
 await manage.click();
 await expect(detail.getByRole("menuitem",{name:"暂停项目"})).toBeVisible();
});

test("pending project resources and task progress always open a visible reader",async({page})=>{
 await openProjects(page);
 await page.locator('tr[data-project-id="suite-review-project-growth"]').getByRole("button",{name:"查看详情"}).click();
 const detail=page.getByRole("dialog",{name:"项目详情"});
 const resource=detail.getByRole("button",{name:"查看内容"}).first();
 await expect(resource).toBeVisible();
 await resource.click();
 const reader=page.getByRole("dialog",{name:/查看(知识库|技能|报告)内容/});
 await expect(reader).toBeVisible();
 await reader.getByRole("button",{name:"关闭资源内容"}).click();
 await expect(reader).toHaveCount(0);
 await expect(detail.getByRole("button",{name:/^(去确认|查看进度|查看缺失来源)$/}).first()).toBeVisible();
 // Only the next actionable step can offer a progress reader, not future steps.
 await expect(detail.locator('[data-task-id][data-step="future"]').getByRole("button",{name:"查看进度"})).toHaveCount(0);
 await detail.getByRole("button",{name:"关闭",exact:true}).last().click();
 await page.locator('tr[data-project-id="suite-review-project-pod"]').getByRole("button",{name:"查看详情"}).click();
 const podDetail=page.getByRole("dialog",{name:"项目详情"});
 const progress=podDetail.getByRole("button",{name:"查看缺失来源"});
 await expect(progress).toHaveCount(1);
 await expect(podDetail.getByRole("button",{name:"查看进度"})).toHaveCount(0);
});

test("paused and stopped projects show lifecycle statuses matching their operations",async({page})=>{
 await openProjects(page);
 const paused=page.locator('tr[data-project-id="suite-review-project-paused"]');
 await expect(paused.locator('[data-status="已暂停"]')).toBeVisible();
 await expect(paused.locator('[data-status="进行中"]')).toHaveCount(0);
 await expect(paused.getByRole("button",{name:"恢复执行"})).toBeVisible();
 await expect(paused).toContainText("1/2");
 await paused.getByRole("button",{name:"查看详情"}).click();
 const detail=page.getByRole("dialog",{name:"项目详情"});
 await expect(detail.locator('[data-status="已暂停"]')).toBeVisible();
 await detail.getByRole("button",{name:"项目管理"}).click();
 await expect(detail.getByRole("menuitem",{name:"恢复执行"})).toBeVisible();
 await detail.getByRole("menuitem",{name:"恢复执行"}).click();
 // After resume the current business task still needs confirmation; do not
 // manufacture a running state merely because the lifecycle is active again.
 await expect(detail.locator('[data-status="待确认"]')).toBeVisible();
 await expect(detail.locator('[data-status="已暂停"]')).toHaveCount(0);
 await expect(paused.getByRole("button",{name:"恢复执行"})).toHaveCount(0);
 await detail.getByRole("button",{name:"项目管理"}).click();
 await expect(detail.getByRole("menuitem",{name:"暂停项目"})).toBeVisible();
 await detail.getByRole("button",{name:"关闭",exact:true}).last().click();
 const stopped=page.locator('tr[data-project-id="suite-review-project-stopped"]');
 await expect(stopped.locator('[data-status="已停止"]')).toBeVisible();
 await expect(stopped.getByRole("button",{name:"恢复执行"})).toHaveCount(0);
 await stopped.getByRole("button",{name:"查看详情"}).click();
 await expect(detail.locator('[data-status="已停止"]')).toBeVisible();
 await detail.getByRole("button",{name:"项目管理"}).click();
 await expect(detail.getByRole("menuitem",{name:"再次执行"})).toBeVisible();
 await expect(detail.getByRole("menuitem",{name:"复制项目"})).toBeVisible();
});
test("project list filters paused and stopped lifecycles without changing saved task states",async({page})=>{
 await openProjects(page);
 const paused=page.locator('tr[data-project-id="suite-review-project-paused"]');
 const stopped=page.locator('tr[data-project-id="suite-review-project-stopped"]');
 await page.getByRole("button",{name:"已暂停",exact:true}).click();
 await expect(paused).toBeVisible();
 await expect(stopped).toHaveCount(0);
 await page.getByRole("button",{name:"已停止",exact:true}).click();
 await expect(stopped).toBeVisible();
 await expect(paused).toHaveCount(0);
 await page.getByRole("button",{name:"进行中",exact:true}).click();
 await expect(paused).toHaveCount(0);
 await expect(stopped).toHaveCount(0);
 await page.getByRole("button",{name:"全部",exact:true}).click();
 await expect(paused).toBeVisible();
 await expect(stopped).toBeVisible();
 const saved=await page.evaluate(()=>JSON.parse(sessionStorage.getItem("shuomi-preview-projects-clean-v1:SM-ENT-000001:admin")||"[]"));
 expect(saved.find((p:{id:string})=>p.id==="suite-review-project-paused")).toMatchObject({lifecycle:"paused",status:"进行中"});
 expect(saved.find((p:{id:string})=>p.id==="suite-review-project-stopped")).toMatchObject({lifecycle:"stopped",status:"进行中"});
});
test("archived stand-alone task can be restored and removed without touching projects",async({page})=>{
 await page.goto(root+"/ai/tasks/archived");
 const item=page.locator('[data-task-state="completed"]').filter({hasText:"历史内容核验记录"});
 await expect(item).toBeVisible();
 await item.locator("summary").click();
 await item.getByRole("button",{name:"查看详情"}).click();
 await expect(page.getByRole("dialog",{name:"任务详情"})).toBeVisible();
 await page.getByRole("dialog",{name:"任务详情"}).getByRole("button",{name:"关闭弹窗",exact:true}).click();
 await item.locator("summary").click();
 await item.getByRole("button",{name:"恢复任务"}).click();
 await expect(item).toHaveCount(0);
 await page.goto(root+"/ai/tasks/completed");
 await page.getByRole("textbox",{name:"搜索任务名称、店铺或项目"}).fill("历史内容核验记录");
 await page.getByRole("button",{name:"确定"}).click();
 const restored=page.locator('[data-task-state="completed"]').filter({hasText:"历史内容核验记录"});
 await expect(restored).toBeVisible();
 await restored.getByRole("button",{name:"归档任务"}).click();
 await page.goto(root+"/ai/tasks/archived");
 const archived=page.locator('[data-task-state="completed"]').filter({hasText:"历史内容核验记录"});
 await archived.locator("summary").click();
 page.once("dialog",dialog=>dialog.accept());
 await archived.getByRole("button",{name:"删除任务"}).click();
 await expect(archived).toHaveCount(0);
 const stillThere=await page.evaluate(()=>JSON.parse(sessionStorage.getItem("shuomi-preview-projects-clean-v1:SM-ENT-000001:admin")||"[]").length);
 expect(stillThere).toBe(6);
});
test("Chat creates an independent pending task which appears in task center",async({page})=>{
 await page.goto(root+"/ai/chat/new");
 const actions=page.getByRole("complementary",{name:"选择执行方式"});
 await actions.getByRole("button",{name:"发起任务",exact:true}).click();
 await page.getByLabel("描述你的业务目标").fill("核验美国站商品主图和标题，生成一份待确认方案");
 await page.getByRole("button",{name:"确认任务草案"}).click();
 const inline=page.getByLabel("会话内确认任务");
 await expect(inline).toBeVisible();
 await inline.getByRole("button",{name:/^(保存任务草案|确认创建任务)$/}).click();
 const matching=await page.evaluate(()=>{
  const rows=JSON.parse(sessionStorage.getItem("shuomi-task-center-clean-v1:SM-ENT-000001:admin")||"[]");
  return rows.filter((row:{name:string})=>row.name.includes("核验美国站商品主图和标题"));
 });
 expect(matching).toHaveLength(1);
 expect(matching[0]).toMatchObject({state:"pending"});
 expect(matching[0].projectId).toBeUndefined();
 await page.goto(root+"/ai/tasks/pending");
 await expect(page.getByText(/核验美国站商品主图和标题/).first()).toBeVisible();
});

test("legacy running task without resource snapshot opens compact audit and offers clearly labeled current reference",async({page})=>{
 await openProjects(page);
 await page.evaluate((scope)=>{
  const key="shuomi-task-center-clean-v1:"+scope;
  const tasks=JSON.parse(sessionStorage.getItem(key)||"[]");
  const target=tasks.find((task:{id:string})=>task.id==="suite-review-task-pod-1");
  if(!target)throw new Error("POD source-check task fixture is missing");
  target.resourceSnapshots=[];
  sessionStorage.setItem(key,JSON.stringify(tasks));
 },scope);
 await page.reload();
 await page.locator('tr[data-project-id="suite-review-project-pod"]').getByRole("button",{name:"查看详情"}).click();
 const detail=page.getByRole("dialog",{name:"项目详情"});
 await detail.locator('[data-task-id="suite-review-task-pod-1"]').click();
 await detail.getByRole("button",{name:"查看内容"}).first().click();
 const reader=page.getByRole("dialog",{name:/查看(知识库|技能|报告)内容/});
 await expect(reader).toBeVisible();
 await expect(reader.getByText("执行版本未留存")).toBeVisible();
 await expect(reader).toHaveAttribute("data-compact","true");
 await expect(reader.getByText(/未保存执行时快照/)).toBeVisible();
 await expect(reader.getByText(/\\\\n/)).toHaveCount(0);
 await reader.getByRole("button",{name:"查看当前资源（非执行历史）"}).click();
 await expect(reader.getByText("当前 V1 · 非执行历史",{exact:true})).toBeVisible();
 await expect(reader.getByText(/先审核印花/)).toBeVisible();
});

test("UK inventory exception deep-link focuses the right SKU and saved demo edit updates source state",async({page})=>{
 await openProjects(page);
 const before=await page.evaluate(async()=>{
  const tasks=JSON.parse(sessionStorage.getItem("shuomi-task-center-clean-v1:SM-ENT-000001:admin")||"[]");
  return tasks.find((task:{id:string})=>task.id==="suite-review-task-stopped-1")?.id;
 });
 expect(before).toBe("suite-review-task-stopped-1");
 await page.goto(root+"/store-products?preview=1&storeId=SIM-ADMIN-03&productId=SIM-SHEIN-ADMIN-03-MERCHANT-0001&sku=UK-CLOG-NAVY");
 const row=page.locator('tr[data-inventory-target="true"]');
 await expect(row).toBeVisible();
 await expect(row).toContainText("UK-CLOG-NAVY");
 await expect(row).toContainText("3");
 await row.getByRole("button",{name:"编辑"}).click();
 const dialog=page.getByRole("dialog",{name:"修改商品售价和库存"});
 await dialog.getByRole("textbox",{name:"编辑商品库存"}).fill("9");
 await dialog.getByRole("button",{name:"保存修改"}).click();
 await expect(page.getByText(/没有向SHEIN平台发送请求/)).toBeVisible();
 await page.goto(root+"/ai/projects/mine");
 const stopped=page.locator('tr[data-project-id="suite-review-project-stopped"]');
 await stopped.getByRole("button",{name:"查看详情"}).click();
 const detail=page.getByRole("dialog",{name:"项目详情"});
 await expect(detail.locator('[data-task-id="suite-review-task-stopped-1"]')).toContainText("已完成");
});

test("project shows task-level progress while detailed execution steps remain in Task Center",async({page})=>{
 await openProjects(page);
 const project=page.locator('tr[data-project-id="suite-review-project-pod"]');
 await project.getByRole("button",{name:"查看详情"}).click();
 const detail=page.getByRole("dialog",{name:"项目详情"});
 const task=detail.locator('[data-task-id="suite-review-task-pod-2"]');
 await task.click();
 await expect(detail.locator("[data-task-steps]")).toHaveCount(0);
 await expect(detail.getByText("任务执行步骤")).toHaveCount(0);
 await expect(task).toHaveAttribute("data-selected","true");
 await expect(detail.getByRole("heading",{name:"当前任务资源"})).toBeVisible();
 await detail.getByRole("button",{name:"关闭",exact:true}).last().click();
 await page.goto(root+"/ai/tasks/pending");
 const row=page.locator('[data-task-state]').filter({hasText:"核对已登记POD印花审核记录"}).first();
 await row.getByRole("button",{name:"查看详情"}).click();
 const taskDialog=page.getByRole("dialog",{name:"任务详情"});
 const taskSteps=taskDialog.locator('[data-task-steps="suite-review-task-pod-2"]');
 await expect(taskSteps).toBeVisible();
 await expect(taskSteps.locator('[data-step-id="suite-review-task-pod-2:step:1"]')).toHaveCount(1);
 await expect(taskDialog.getByText("当前任务资源")).toBeVisible();
 await expect(taskDialog.getByText("任务成果")).toBeVisible();
});

test("project resource badges and names align in one compact column without overflow",async({page})=>{
 await page.setViewportSize({width:1480,height:900});
 await openProjects(page);
 await page.locator('tr[data-project-id="suite-review-project-growth"]').getByRole("button",{name:"查看详情"}).click();
 const dialog=page.getByRole("dialog",{name:"项目详情"});
 const resources=dialog.locator("[data-project-resource]");
 await expect(resources).toHaveCount(4);
 const measurements=await resources.evaluateAll(nodes=>nodes.map(node=>{
  const badge=node.querySelector('[class*="projectResourceKind"]');
  const name=node.querySelector('[class*="projectWorkspaceResourceName"]');
  const row=node.getBoundingClientRect(),tag=badge?.getBoundingClientRect(),label=name?.getBoundingClientRect();
  return {rowWidth:row.width,scrollWidth:node.scrollWidth,badgeX:tag?.x,labelX:label?.x,tagVisible:!!tag&&tag.width>0,labelVisible:!!label&&label.width>0};
 }));
 expect(measurements.every(x=>x.tagVisible&&x.labelVisible&&x.scrollWidth<=x.rowWidth+2)).toBe(true);
 expect(Math.max(...measurements.map(x=>x.badgeX!))-Math.min(...measurements.map(x=>x.badgeX!))).toBeLessThan(2);
 expect(Math.max(...measurements.map(x=>x.labelX!))-Math.min(...measurements.map(x=>x.labelX!))).toBeLessThan(2);
 await expect(dialog.locator("[data-task-steps]")).toHaveCount(0);
});
