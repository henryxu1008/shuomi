import {seedSourceBackedWorkbench} from "./helpers/source-backed-workbench";
import {expect,test} from "@playwright/test";
const root="/shuomi/#/workbench";
const ids=["evaluating","errors","pod","growth","paused","stopped","finished","archived"].map(x=>"suite-review-project-"+x);
const scope="SM-ENT-000001:admin";
const openProjects=async(page:import("@playwright/test").Page)=>{
 await page.goto(root+"/ai/projects/mine");
 await expect(page.locator('[data-project-showcase="true"]')).toBeVisible();
};
// Only isolated Playwright contexts can opt into the existing source-backed fixture.
// Production continues to honor the v10 empty-workspace marker.
test.beforeEach(async({page,context},info)=>{
 if(info.title.startsWith("explicit assessment demo")){
  // Opt in the isolated Playwright context, including tabs opened later.
  await context.addInitScript(()=>{
   localStorage.setItem("shuomi:workbench-test-fixtures-v12","done");
   sessionStorage.setItem("shuomi-assessment-demo-opt-in-v11:SM-ENT-000001:admin","done");
  });
  return;
 }
 if(info.title==="new admin demo initializes eight projects once and preserves unmodified business keys"||info.title.startsWith("default administrator source-backed"))return;
 await seedSourceBackedWorkbench(page);
});
test("new admin demo initializes eight projects once and preserves unmodified business keys",async({page})=>{
 await page.goto(root+"/ai/projects/mine");
 await expect(page.locator('[data-project-showcase="true"]')).toBeVisible();
 const read=()=>page.evaluate(()=>{
  const s="SM-ENT-000001:admin";
  const rows=(prefix:string)=>JSON.parse(sessionStorage.getItem(prefix+s)||"[]");
  return {marker:sessionStorage.getItem("shuomi:admin-eight-project-reset-v11:"+s),
   projects:rows("shuomi-preview-projects-clean-v1:"),
   tasks:rows("shuomi-task-center-clean-v1:"),
   backup:localStorage.getItem("shuomi:admin-eight-project-backup-v11:"+s)};
 });
 const before=await read();
 expect(before.marker).toBe("done");
 expect(before.projects).toHaveLength(8);
 expect(before.tasks).toHaveLength(23);
 expect(before.backup).toBeTruthy();
 await page.reload();
 await expect(page.locator('[data-project-showcase="true"]')).toBeVisible();
 const after=await read();
 expect(after.projects.map((p:{id:string})=>p.id)).toEqual(before.projects.map((p:{id:string})=>p.id));
 expect(after.tasks.map((t:{id:string})=>t.id)).toEqual(before.tasks.map((t:{id:string})=>t.id));
 expect(after.backup).toBe(before.backup);
});
test("eight freshly rebuilt project cases are connected to existing scoped demo stores",async({page})=>{
 await openProjects(page);
 const snapshot=await page.evaluate((scope)=>{
  const raw=(key:string)=>JSON.parse(sessionStorage.getItem(key)||"null");
  return {projects:raw("shuomi-preview-projects-clean-v1:"+scope),tasks:raw("shuomi-task-center-clean-v1:"+scope),
   knowledge:raw("shuomi-showcase-knowledge-groups-clean-v1:"+scope),skills:raw("shuomi-preview-personal-skills-clean-v1"),
   reports:raw("shuomi-reports-clean-v1:"+scope)};
 },scope);
 expect(snapshot.projects.map((p:{id:string})=>p.id).sort()).toEqual([...ids].sort());
 expect(snapshot.tasks).toHaveLength(23);
 expect(snapshot.knowledge.items).toHaveLength(5);
 expect(snapshot.skills).toHaveLength(5);
 expect(snapshot.reports.reports).toHaveLength(4);
 expect(new Set(snapshot.projects.map((p:{status:string})=>p.status))).toEqual(new Set(["待确认","进行中","已完成","已归档"]));
 expect(["completed","pending","scheduled","revision"].every(state=>snapshot.tasks.some((task:{state:string})=>task.state===state))).toBe(true);
 expect(snapshot.tasks.every((t:{executionSteps?:unknown[]})=>Array.isArray(t.executionSteps)&&t.executionSteps.length>0)).toBe(true);
 expect(snapshot.projects.every((p:{links:{kind:string;id:string}[]})=>p.links.some(l=>l.kind==="store"&&/^SIM-ADMIN-/.test(l.id)))).toBe(true);
 expect(snapshot.reports.reports.filter((r:{projectReportRole:string})=>r.projectReportRole==="final")).toHaveLength(2);
 expect(snapshot.reports.reports.filter((r:{projectReportRole:string})=>r.projectReportRole==="reference")).toHaveLength(2);
 for(const id of ids.filter(x=>!x.endsWith("-archived")))await expect(page.locator('tr[data-project-id="'+id+'"]')).toBeVisible();
 await page.goto(root+"/ai/projects/archived");
 await expect(page.locator('tr[data-project-id="suite-review-project-archived"]')).toBeVisible();
});
test("project detail shows assessment blockers and only final report in completed project",async({page})=>{
 await openProjects(page);
 const pod=page.locator('tr[data-project-id="suite-review-project-pod"]');
 await expect(pod.locator('[data-status="待确认"]')).toBeVisible();
 await expect(pod.getByRole("button")).toHaveCount(1);
 await pod.getByRole("button",{name:"查看详情",exact:true}).click();
 const detail=page.getByRole("dialog",{name:"项目详情"});
 await expect(detail.locator("[data-evaluation-detail]")).toBeVisible();
 await expect(detail.getByRole("button",{name:"查看缺失来源"})).toHaveCount(0);
 await expect(detail.getByRole("button",{name:"重新评估",exact:true})).toBeVisible();
 await expect(detail.getByTestId("project-task-operation")).toHaveCount(0);
 await detail.getByRole("button",{name:"关闭",exact:true}).last().click();
 const finished=page.locator('tr[data-project-id="suite-review-project-finished"]');
 await finished.locator("summary").click();
 await finished.getByRole("button",{name:"查看详情",exact:true}).click();
 await expect(detail.getByText("最终报告 · 加拿大站绑定身份核验内部报告（演示）")).toBeVisible();
 await expect(detail.getByRole("button",{name:"查看报告",exact:true})).toBeVisible();
 await expect(detail.getByRole("button",{name:"生成最终报告",exact:true})).toHaveCount(0);
 await expect(detail.getByRole("button",{name:"项目管理",exact:true})).toBeVisible();
});

test("task center scenario states are reachable without creating unexpected records",async({page})=>{
 for(const tab of ["evaluating","running","pending","completed","errors","scheduled"]){
  await page.goto(root+"/ai/tasks/"+tab);
  await expect(page.locator("[data-task-center-preview]")).toBeVisible();
  if(tab==="evaluating"||tab==="completed"||tab==="scheduled")await expect(page.locator('[class*="taskRow"]').first()).toBeVisible();
 }
 const retained=await page.evaluate((scope)=>JSON.parse(sessionStorage.getItem("shuomi-task-center-clean-v1:"+scope)||"[]").length,scope);
 expect(retained).toBe(23);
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
test("completed project resource viewer renders structured knowledge or skill sections",async({page})=>{
 await openProjects(page);
 const finished=page.locator('tr[data-project-id="suite-review-project-finished"]');
 await finished.locator("summary").click();
 await finished.getByRole("button",{name:"查看详情",exact:true}).click();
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

test("project detail retains management entry for paused projects",async({page})=>{
 await openProjects(page);
 const row=page.locator('tr[data-project-id="suite-review-project-paused"]');
 await expect(row.getByRole("button",{name:"恢复执行"})).toHaveCount(0);
 await row.getByRole("button",{name:"查看详情"}).click();
 const detail=page.getByRole("dialog",{name:"项目详情"});
 const manage=detail.getByRole("button",{name:"项目管理"});
 await expect(manage).toBeVisible();
 await manage.click();
 await expect(detail.getByRole("menuitem",{name:"恢复执行"})).toBeVisible();
});

test("project assessment issues route to the original linked task detail",async({page})=>{
 await openProjects(page);
 await page.locator('tr[data-project-id="suite-review-project-pod"]').getByRole("button",{name:"查看详情"}).click();
 const detail=page.getByRole("dialog",{name:"项目详情"});
 await expect(detail.locator("[data-evaluation-detail]")).toBeVisible();
 const action=detail.getByRole("button",{name:"前往任务中心处理评估问题",exact:true}).first();
 await expect(action).toBeVisible();
 await action.click();
 await expect(page).toHaveURL(/taskId=suite-review-task-pod-/);
 const task=page.getByRole("dialog",{name:"任务详情"});
 await expect(task).toBeVisible();
 await expect(task.locator("[data-evaluation-detail]")).toBeVisible();
 await expect(task.getByRole("button",{name:"重新评估",exact:true})).toBeVisible();
});

test("paused and stopped projects show lifecycle statuses matching their operations",async({page})=>{
 await openProjects(page);
 const paused=page.locator('tr[data-project-id="suite-review-project-paused"]');
 await expect(paused.locator('[data-status="已暂停"]')).toBeVisible();
 await expect(paused.locator('[data-status="进行中"]')).toHaveCount(0);
 await expect(paused.getByRole("button",{name:"恢复执行"})).toHaveCount(0);
 await expect(paused).toContainText("1/2");
 await paused.getByRole("button",{name:"查看详情"}).click();
 const detail=page.getByRole("dialog",{name:"项目详情"});
 await expect(detail.locator('[data-status="已暂停"]')).toBeVisible();
 await detail.getByRole("button",{name:"项目管理"}).click();
 await expect(detail.getByRole("menuitem",{name:"恢复执行"})).toBeVisible();
 await detail.getByRole("menuitem",{name:"恢复执行"}).click();
 // After resume the current business task still needs confirmation; do not
 // manufacture a running state merely because the lifecycle is active again.
 await expect(paused.locator('[data-status="已暂停"]')).toHaveCount(0);
 await expect(paused.getByRole("button",{name:"恢复执行"})).toHaveCount(0);
 await expect(paused.locator('[data-status="待确认"],[data-status="进行中"]')).toBeVisible();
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
 const stillThere=await page.evaluate(()=>JSON.parse(sessionStorage.getItem("shuomi-preview-projects-clean-v1:SM-ENT-000001:admin")||"[]").map((p:{id:string})=>p.id).sort());
 expect(stillThere).toEqual([...ids].sort());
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
 expect(matching[0]).toMatchObject({state:"pending",evaluationRequired:true});
 expect(matching[0].projectId).toBeUndefined();
 await page.goto(root+"/ai/tasks/evaluating");
 await expect(page.locator("[data-task-state]").filter({hasText:"核验美国站商品主图和标题"}).getByText("待启动",{exact:true})).toBeVisible();
});

test("legacy completed task without resource snapshot never invents the executed version",async({page})=>{
 await page.evaluate(scope=>{
  const key="shuomi-task-center-clean-v1:"+scope;
  const tasks=JSON.parse(sessionStorage.getItem(key)||"[]");
  const target=tasks.find((task:{id:string})=>task.id==="suite-review-task-finished-1");
  if(!target)throw new Error("Completed source-check fixture missing");
  target.resourceSnapshots=[];
  sessionStorage.setItem(key,JSON.stringify(tasks));
 },scope);
 await page.reload();
 const row=page.locator('tr[data-project-id="suite-review-project-finished"]');
 await row.locator("summary").click();
 await row.getByRole("button",{name:"查看详情"}).click();
 const detail=page.getByRole("dialog",{name:"项目详情"});
 await detail.locator('[data-task-id="suite-review-task-finished-1"]').click();
 await detail.getByRole("button",{name:"查看内容"}).first().click();
 const reader=page.getByRole("dialog",{name:/查看(知识库|技能|报告)内容/});
 await expect(reader.getByText("执行版本未留存")).toBeVisible();
 await expect(reader.getByText(/未保存执行时快照/)).toBeVisible();
 await reader.getByRole("button",{name:"查看当前资源（非执行历史）"}).click();
 await expect(reader.getByText("当前 V1 · 非执行历史",{exact:true})).toBeVisible();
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

test("completed project shows task-level progress while detailed execution steps remain in Task Center",async({page})=>{
 await openProjects(page);
 const project=page.locator('tr[data-project-id="suite-review-project-finished"]');
 await project.locator("summary").click();
 await project.getByRole("button",{name:"查看详情"}).click();
 const detail=page.getByRole("dialog",{name:"项目详情"});
 const task=detail.locator('[data-task-id="suite-review-task-finished-1"]');
 await task.click();
 await expect(detail.locator("[data-task-steps]")).toHaveCount(0);
 await expect(task).toHaveAttribute("data-selected","true");
 await expect(detail.getByRole("heading",{name:"当前任务资源"})).toBeVisible();
 await detail.getByRole("button",{name:"关闭",exact:true}).last().click();
 await page.goto(root+"/ai/tasks/completed?taskId=suite-review-task-finished-1&action=inspect");
 const taskDialog=page.getByRole("dialog",{name:"任务详情"});
 await expect(taskDialog.locator('[data-task-steps="suite-review-task-finished-1"]')).toBeVisible();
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

test.describe("fresh browser automatic assessment demo",()=>{
 test.use({storageState:{cookies:[],origins:[]}});
test("explicit assessment demo initializes only with opt-in and is idempotent",async({page})=>{
 await openProjects(page);
 // The opt-in context creates the legacy assessment suite; repeated entry remains idempotent.
 await expect(page.locator('tr[data-project-id^="assessment-v11-project-"]')).toHaveCount(6);
 await expect(page.locator('tr[data-project-id^="suite-review-project-"]')).toHaveCount(0);
 expect(await page.evaluate(()=>localStorage.getItem("shuomi:admin-eight-project-backup-v11:SM-ENT-000001:admin"))).toBeNull();
 await page.goto(root+"/ai/projects/mine?assessmentDemo=1");
 await expect(page.getByRole("status").filter({hasText:"本批演示项目已初始化"})).toBeVisible();
 await expect.poll(()=>page.evaluate(()=>JSON.parse(sessionStorage.getItem("shuomi-preview-projects-clean-v1:SM-ENT-000001:admin")||"[]").filter((p:{id:string})=>p.id.startsWith("assessment-v11-project-")).length)).toBe(6);
 const read=()=>page.evaluate(()=>({
  projects:JSON.parse(sessionStorage.getItem("shuomi-preview-projects-clean-v1:SM-ENT-000001:admin")||"[]"),
  tasks:JSON.parse(sessionStorage.getItem("shuomi-task-center-clean-v1:SM-ENT-000001:admin")||"[]")
 }));
 const before=await read();
 expect(before.projects.find((p:{id:string})=>p.id==="assessment-v11-project-assessment")).toMatchObject({started:false,evaluationRequired:false,evaluationAwaitingConfirmation:true});
 expect(before.tasks.every((t:{projectId?:string;sourceId?:string;sourceStoreId?:string;sourceKind?:string})=>!t.projectId?.startsWith("assessment-v11-")||Boolean(t.sourceId&&t.sourceStoreId&&t.sourceKind))).toBe(true);
 await page.reload();
 await expect(page.getByRole("status").filter({hasText:"本批演示项目已初始化"})).toBeVisible();
 const after=await read();
 expect(after.projects.map((p:{id:string})=>p.id).sort()).toEqual(before.projects.map((p:{id:string})=>p.id).sort());
 expect(after.tasks.map((t:{id:string})=>t.id).sort()).toEqual(before.tasks.map((t:{id:string})=>t.id).sort());
});

test("explicit assessment demo six states, versioned references and exact business navigation",async({page})=>{
 await openProjects(page);
 await expect(page.locator('tr[data-project-id^="assessment-v11-project-"]')).toHaveCount(6);
 const cases=[["assessment","待启动"],["review","待确认"],["running","进行中"],["paused","已暂停"],["stopped","已停止"],["completed","已完成"]];
 for(const [key,status] of cases){
  const row=page.locator('tr[data-project-id="assessment-v11-project-'+key+'"]');
  await expect(row.locator('[data-status="'+status+'"]')).toBeVisible();
 }
 const snapshot=await page.evaluate(scope=>{
  const read=(key:string)=>JSON.parse(sessionStorage.getItem(key)||"null");
  return {projects:read("shuomi-preview-projects-clean-v1:"+scope),tasks:read("shuomi-task-center-clean-v1:"+scope),knowledge:read("shuomi-showcase-knowledge-groups-clean-v1:"+scope).items,skills:read("shuomi-preview-personal-skills-clean-v1"),reports:read("shuomi-reports-clean-v1:"+scope).reports};
 },scope);
 for(const project of snapshot.projects){
  const store=project.links.find((l:{kind:string})=>l.kind==="store");
  expect(store.id).toMatch(/^SIM-ADMIN-/);
  for(const link of project.links.filter((l:{kind:string})=>l.kind!=="store")){
   const rows=link.kind==="knowledge"?snapshot.knowledge:link.kind==="skill"?snapshot.skills:snapshot.reports;
   expect(rows.some((r:{id:string;version:number})=>r.id===link.id&&"V"+r.version===link.version)).toBe(true);
  }
  for(const task of snapshot.tasks.filter((t:{projectId:string})=>t.projectId===project.id)){
   expect(task.sourceStoreId).toBe(store.id);
   expect(task.storeIds).toEqual([store.id]);
   expect(task.executionSteps).toHaveLength(1);
   expect(task.executionSteps[0]).toMatchObject({sourceId:task.sourceId,sourceKind:task.sourceKind,sourceStoreId:store.id});
   for(const ref of task.resourceSnapshots){
    expect(project.links.some((l:{id:string;kind:string;version:string})=>l.id===ref.id&&l.kind===ref.kind&&l.version==="V"+ref.version)).toBe(true);
   }
  }
 }
 const assessment=page.locator('tr[data-project-id="assessment-v11-project-assessment"]');
 await assessment.getByRole("button",{name:"查看详情"}).click();
 const dialog=page.getByRole("dialog",{name:"项目详情"});
 await expect(dialog.locator("[data-evaluation-detail]")).toBeVisible();
 await expect(dialog.locator('[data-evaluation-layout="three"]')).toBeVisible();
 await expect(dialog.getByRole("heading",{name:"下一步安排",exact:true})).toBeVisible();
 await expect(dialog.locator('[data-evaluation-layout="three"]').locator("section").filter({has:page.getByRole("heading",{name:"需要处理的问题",exact:true})}).locator("summary").filter({hasText:"评估历史"})).toBeVisible();
 await expect(dialog.getByRole("heading",{name:"项目目标",exact:true})).toBeVisible();
 await expect(dialog.getByRole("heading",{name:"项目任务分解",exact:true})).toBeVisible();
 await expect(dialog.getByRole("heading",{name:"关联资源",exact:true})).toBeVisible();
 await expect(dialog.getByRole("heading",{name:"评估结论",exact:true})).toBeVisible();
 await expect(dialog.getByRole("heading",{name:"需要处理的问题",exact:true})).toBeVisible();
 await expect(dialog.getByRole("heading",{name:"评估进度",exact:true})).toHaveCount(0);
 await expect(dialog.getByText("核对店铺与商品业务范围",{exact:true})).toBeVisible();
 await expect(dialog.getByText("确认执行条件与处理方式",{exact:true})).toBeVisible();
 await expect(dialog.getByText("商品资料与审核规范（演示）",{exact:true})).toBeVisible();
 await expect(dialog.getByText("无需用户处理",{exact:true})).toBeVisible();
 const history=dialog.locator("details").filter({hasText:"评估历史"});
 await expect(history).not.toHaveAttribute("open","");
 await history.locator("summary").click();
 await expect(history).toHaveAttribute("open","");
 await history.locator("summary").click();
 await expect(dialog.getByRole("region",{name:"评估结论"})).not.toContainText("系统尚未接入执行服务");
 await expect(dialog.getByRole("button",{name:"前往硕米 Chat 完善项目方案",exact:true})).toHaveCount(0);

 await expect(dialog.getByRole("button",{name:"重新评估",exact:true})).toBeVisible();
 await expect(dialog.getByRole("region",{name:"评估结论"})).toContainText("评估通过");
 await expect(assessment.getByText("待启动",{exact:true})).toBeVisible();
 await expect(dialog.getByRole("button",{name:"确认执行方案",exact:true})).toBeEnabled();
 expect(snapshot.projects.find((p:{id:string})=>p.id==="assessment-v11-project-assessment")).toMatchObject({started:false,evaluationRequired:false,evaluationAwaitingConfirmation:true});
 expect(snapshot.tasks.filter((t:{projectId:string})=>t.projectId==="assessment-v11-project-assessment")).toHaveLength(0);
 await dialog.getByRole("button",{name:"关闭",exact:true}).last().click();
 const runningProject=page.locator('tr[data-project-id="assessment-v11-project-running"]');
 await expect(runningProject.getByRole("cell").nth(3)).toContainText("任务2 · ");
 await runningProject.getByRole("button",{name:"查看详情"}).click();
 await expect(dialog.getByText("项目目标",{exact:true})).toBeVisible();
 await expect(dialog.getByText("已取得成果",{exact:true})).toHaveCount(0);
 await expect(dialog.getByText("当前情况",{exact:true})).toBeVisible();
 await expect(dialog.getByText("下一步安排",{exact:true})).toBeVisible();
 await expect(dialog.getByText("已执行任务与历史结果保留，仅修改尚未执行部分",{exact:true})).toBeVisible();
 await expect(dialog.locator('[data-project-resource="knowledge"]').getByText("V1",{exact:true})).toBeVisible();
 await expect(dialog.locator('[data-task-id="assessment-v11-task-running-1"]')).toContainText("已读取店铺绑定记录");
 await expect(dialog.locator('[data-task-id="assessment-v11-task-running-2"]')).not.toContainText("核验并跟踪原业务记录");
 await dialog.locator('[data-task-id="assessment-v11-task-running-2"]').getByRole("button",{name:"查看进度",exact:true}).click();
 const progressDialog=page.getByRole("dialog",{name:"任务执行进度"});
 await expect(progressDialog.getByText("当前情况：",{exact:true})).toBeVisible();
 await expect(progressDialog.getByText("下一步：",{exact:true})).toBeVisible();
 await expect(progressDialog.locator("details")).not.toHaveAttribute("open","");
 await progressDialog.getByRole("button",{name:"关闭任务信息"}).click();

 await dialog.getByRole("button",{name:"关闭",exact:true}).last().click();
 for(const [key,action] of [["paused","恢复执行"],["stopped","再次执行"]]){
  const row=page.locator('tr[data-project-id="assessment-v11-project-'+key+'"]');
  await row.getByRole("button",{name:"查看详情"}).click();
  await dialog.getByRole("button",{name:"项目管理"}).click();
  await expect(dialog.getByText("原因：原记录未填写原因",{exact:true})).toBeVisible();
  await expect(dialog.getByRole("menuitem",{name:action,exact:true})).toBeVisible();
  await dialog.getByRole("button",{name:"关闭",exact:true}).last().click();
 }
 const done=page.locator('tr[data-project-id="assessment-v11-project-completed"]');
 await done.locator("summary").click();
 await done.getByRole("button",{name:"查看详情"}).click();
 await expect(dialog.getByRole("button",{name:"查看报告",exact:true})).toBeVisible();
 await dialog.getByRole("button",{name:"关闭",exact:true}).last().click();
 const review=snapshot.tasks.find((t:{id:string})=>t.id==="assessment-v11-task-review-2");
 expect(review).toBeTruthy();
 await page.locator('tr[data-project-id="assessment-v11-project-review"]').getByRole("button",{name:"查看详情"}).click();
 await dialog.locator('[data-task-id="assessment-v11-task-review-2"]').getByRole("button",{name:"去确认",exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>location.hash)).toMatch(review.sourceKind==="listing"?/\/workbench\/listing/:review.sourceKind==="order"?/\/workbench\/store-orders/:/\/workbench\/tools\/mine/);
 const url=new URL(page.url());
 const params=new URLSearchParams(url.hash.split("?")[1]||"");
 if(review.sourceKind==="listing")expect(params.get("taskId")).toBe(review.sourceId);
 else if(review.sourceKind==="order"){expect(params.get("orderId")).toBe(review.sourceId);expect(params.get("storeId")).toBe(review.sourceStoreId);}
 else {const match=review.sourceId.match(/^pod-print:(.+):V(\d+)$/);expect(match).toBeTruthy();expect(params.get("printId")).toBe(match[1]);expect(params.get("version")).toBe(match[2]);}
});

test("explicit assessment demo returns active project to evaluation after resource invalidation",async({page})=>{
 await openProjects(page);
 await expect(page.locator('tr[data-project-id^="assessment-v11-project-"]')).toHaveCount(6);
 const row=page.locator('tr[data-project-id="assessment-v11-project-running"]');
 await expect(row.locator('[data-status="进行中"]')).toBeVisible();
 // Simulate a user removing the exact referenced knowledge version in an isolated browser session.
 await page.evaluate(scope=>{
  const key="shuomi-showcase-knowledge-groups-clean-v1:"+scope;
  const state=JSON.parse(sessionStorage.getItem(key)||"{}");
  state.items=state.items.filter((r:{id:string})=>r.id!=="assessment-v11-knowledge-operation");
  sessionStorage.setItem(key,JSON.stringify(state));
  window.dispatchEvent(new Event("shuomi-knowledge-changed"));
 },scope);
 await expect(row.locator('[data-status="待确认"]')).toBeVisible();
 await row.getByRole("button",{name:"查看详情"}).click();
 const detail=page.getByRole("dialog",{name:"项目详情"});
 await expect(detail.locator("[data-evaluation-detail]")).toBeVisible();
 await expect(detail.getByRole("button",{name:"前往任务中心处理评估问题"}).first()).toBeVisible();
 await expect(detail.getByRole("button",{name:"查看缺失来源"})).toHaveCount(0);
 const record=await page.evaluate(scope=>{
  const read=(key:string)=>JSON.parse(sessionStorage.getItem(key)||"[]");
  return {project:read("shuomi-preview-projects-clean-v1:"+scope).find((p:{id:string})=>p.id==="assessment-v11-project-running"),prior:read("shuomi-task-center-clean-v1:"+scope).find((t:{id:string})=>t.id==="assessment-v11-task-running-1")};
 },scope);
 expect(record.project.evaluationRequired).toBe(true);
 expect(record.project.evaluationHistory.at(-1).outcome).toBe("blocked");
 expect(record.prior.state).toBe("completed");
 expect(record.prior.resourceSnapshots.some((r:{id:string;version:number})=>r.id==="assessment-v11-knowledge-operation"&&r.version===1)).toBe(true);
});

test("explicit assessment demo preserves current records and restores changed demo state after closing its browser tab",async({page,context})=>{
 await page.addInitScript(()=>{
  const key="shuomi-preview-projects-clean-v1:SM-ENT-000001:admin";
  if(sessionStorage.getItem(key)===null)sessionStorage.setItem(key,JSON.stringify([{id:"user-existing-project",name:"用户已有项目",goal:"保留用户数据",scope:"用户数据",category:"资料核验",milestone:"待评估",progress:0,status:"待确认",started:false,updated:Date.now(),visited:0,links:[],resources:[],reports:[],stages:[]}]));
 });
 await openProjects(page);
 await expect(page.locator('tr[data-project-id="user-existing-project"]')).toBeVisible();
 await expect(page.locator('tr[data-project-id^="assessment-v11-project-"]')).toHaveCount(6);
 const running=page.locator('tr[data-project-id="assessment-v11-project-running"]');
 await running.getByRole("button",{name:"查看详情"}).click();
 const detail=page.getByRole("dialog",{name:"项目详情"});
 await detail.getByRole("button",{name:"项目管理"}).click();
 await detail.getByRole("menuitem",{name:"暂停项目",exact:true}).click();
 await expect(running.locator('[data-status="已暂停"]')).toBeVisible();
 await expect.poll(()=>page.evaluate(()=>JSON.parse(sessionStorage.getItem("shuomi-preview-projects-clean-v1:SM-ENT-000001:admin")||"[]").find((p:{id:string})=>p.id==="assessment-v11-project-running")?.lifecycleReason)).toBe("手动暂停（未填写其他原因）");
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem("shuomi-assessment-demo-v11-durable:SM-ENT-000001:admin")||"{}").collections?.projects?.find((p:{id:string})=>p.id==="assessment-v11-project-running")?.lifecycle)).toBe("paused");
 await page.close();
 const reopened=await context.newPage();
 await openProjects(reopened);
 await expect(reopened.locator('tr[data-project-id^="assessment-v11-project-"]')).toHaveCount(6);
 await expect(reopened.locator('tr[data-project-id="assessment-v11-project-running"] [data-status="已暂停"]')).toBeVisible();
 const data=await reopened.evaluate(()=>{
  const scope="SM-ENT-000001:admin";
  const read=(key:string)=>JSON.parse(sessionStorage.getItem(key)||"null");
  return {tasks:read("shuomi-task-center-clean-v1:"+scope),knowledge:read("shuomi-showcase-knowledge-groups-clean-v1:"+scope)?.items,skills:read("shuomi-preview-personal-skills-clean-v1"),reports:read("shuomi-reports-clean-v1:"+scope)?.reports};
 });
 expect(data.tasks.filter((r:{id:string})=>r.id.startsWith("assessment-v11-"))).toHaveLength(10);
 expect(data.knowledge.filter((r:{id:string})=>r.id.startsWith("assessment-v11-"))).toHaveLength(3);
 expect(data.skills.filter((r:{id:string})=>r.id.startsWith("assessment-v11-"))).toHaveLength(3);
 expect(data.reports.filter((r:{id:string})=>r.id.startsWith("assessment-v11-"))).toHaveLength(1);
});

});

test.describe("fresh browser assessment layout checks",()=>{
 test.use({storageState:{cookies:[],origins:[]}});
test("explicit assessment demo project has consistent three-column panels and no oversized lower blank",async({page})=>{
 await page.setViewportSize({width:1600,height:900});
 await openProjects(page);
 await page.locator('tr[data-project-id="assessment-v11-project-assessment"]').getByRole("button",{name:"查看详情"}).click();
 const dialog=page.getByRole("dialog",{name:"项目详情"});
 const evaluation=dialog.locator('[data-evaluation-layout="three"]');
 await expect(evaluation).toBeVisible();
 const panels=evaluation.locator('[class*="columns"] > *');
 await expect(panels).toHaveCount(3);
 const geometries=await panels.evaluateAll(nodes=>nodes.map(node=>{
  const style=getComputedStyle(node),r=node.getBoundingClientRect();
  return {top:r.top,left:r.left,width:r.width,border:style.borderTopWidth,radius:style.borderTopLeftRadius,bg:style.backgroundColor};
 }));
 expect(geometries.every(x=>x.border!=="0px"&&x.radius!=="0px"&&x.bg!=="rgba(0, 0, 0, 0)")).toBe(true);
 expect(new Set(geometries.map(x=>x.bg)).size).toBe(1);
 expect(Math.max(...geometries.map(x=>x.top))-Math.min(...geometries.map(x=>x.top))).toBeLessThan(3);
 const modal=await dialog.boundingBox();
 expect(modal).not.toBeNull();
 expect(modal!.height).toBeLessThan(790);
 await expect(dialog.getByRole("button",{name:"重新评估"})).toBeVisible();
});

test("explicit assessment demo running project footer groups close, management and edit buttons together",async({page})=>{
 await page.setViewportSize({width:1480,height:880});
 await openProjects(page);
 await page.locator('tr[data-project-id="assessment-v11-project-running"]').getByRole("button",{name:"查看详情"}).click();
 const dialog=page.getByRole("dialog",{name:"项目详情"});
 const actions=dialog.locator('[class*="projectDialogActions"]');
 await expect(actions).toBeVisible();
 const buttons=[
  actions.getByRole("button",{name:"关闭",exact:true}),
  actions.getByRole("button",{name:"项目管理",exact:true}),
  actions.getByRole("button",{name:"修改项目",exact:true})
 ];
 for(const button of buttons)await expect(button).toBeVisible();
 const rects=await Promise.all(buttons.map(b=>b.boundingBox()));
 for(let index=1;index<rects.length;index++){
  expect(rects[index]!.x-(rects[index-1]!.x+rects[index-1]!.width)).toBeGreaterThanOrEqual(0);
  expect(rects[index]!.x-(rects[index-1]!.x+rects[index-1]!.width)).toBeLessThanOrEqual(16);
 }
 const footer=dialog.locator('footer[class*="projectDialogFooter"]');
 const footerRect=await footer.boundingBox();
 expect((footerRect!.x+footerRect!.width)-(rects[2]!.x+rects[2]!.width)).toBeLessThan(45);
});

});
test("stopped unfinished project can be archived and restored without running or erasing tasks",async({page})=>{
 await openProjects(page);
 const id="suite-review-project-stopped";
 const row=page.locator('tr[data-project-id="'+id+'"]');
 await expect(row.locator('[data-status="已停止"]')).toBeVisible();
 const before=await page.evaluate(id=>{
  const tasks=JSON.parse(sessionStorage.getItem("shuomi-task-center-clean-v1:SM-ENT-000001:admin")||"[]");
  return tasks.filter((task:{projectId?:string})=>task.projectId===id).map((task:{id:string;state:string})=>({id:task.id,state:task.state}));
 },id);
 expect(before.length).toBeGreaterThan(0);
 await row.getByRole("button",{name:"查看详情"}).click();
 const dialog=page.getByRole("dialog",{name:"项目详情"});
 await dialog.getByRole("button",{name:"项目管理"}).click();
 const archive=dialog.getByRole("menuitem",{name:"归档项目",exact:true});
 await expect(archive).toBeVisible();
 await archive.click();
 await expect(dialog.getByText(/未完成任务不会被标记为完成/)).toBeVisible();
 await dialog.getByRole("button",{name:"确认归档"}).click();
 await expect(row).toHaveCount(0);
 await page.goto(root+"/ai/projects/archived");
 const archived=page.locator('tr[data-project-id="'+id+'"]');
 await expect(archived).toBeVisible();
 const during=await page.evaluate(id=>{
  const projects=JSON.parse(sessionStorage.getItem("shuomi-preview-projects-clean-v1:SM-ENT-000001:admin")||"[]");
  const tasks=JSON.parse(sessionStorage.getItem("shuomi-task-center-clean-v1:SM-ENT-000001:admin")||"[]");
  return {project:projects.find((p:{id:string})=>p.id===id),tasks:tasks.filter((t:{projectId?:string})=>t.projectId===id).map((t:{id:string;state:string})=>({id:t.id,state:t.state}))};
 },id);
 expect(during.project).toMatchObject({status:"已归档",lifecycle:"stopped"});
 expect(during.tasks).toEqual(before);
 await archived.locator("summary").click();
 await archived.getByRole("button",{name:"恢复项目",exact:true}).click();
 await dialog.getByRole("button",{name:"确认恢复"}).click();
 await page.goto(root+"/ai/projects/mine");
 await expect(page.locator('tr[data-project-id="'+id+'"] [data-status="已停止"]')).toBeVisible();
 const after=await page.evaluate(id=>{
  const projects=JSON.parse(sessionStorage.getItem("shuomi-preview-projects-clean-v1:SM-ENT-000001:admin")||"[]");
  const tasks=JSON.parse(sessionStorage.getItem("shuomi-task-center-clean-v1:SM-ENT-000001:admin")||"[]");
  return {project:projects.find((p:{id:string})=>p.id===id),tasks:tasks.filter((t:{projectId?:string})=>t.projectId===id).map((t:{id:string;state:string})=>({id:t.id,state:t.state}))};
 },id);
 expect(after.project.lifecycle).toBe("stopped");
 expect(after.tasks).toEqual(before);
});

test("an evaluated pre-start project stays 待启动 until explicit confirmation",async({page})=>{
 await openProjects(page);
 const row=page.locator('tr[data-project-id="suite-review-project-evaluating"]');
 await expect(row.locator('[data-status="待启动"]')).toBeVisible();
 await page.getByRole("button",{name:"待启动",exact:true}).click();
 await expect(row).toBeVisible();
 await expect(page.locator('tr[data-project-id="suite-review-project-growth"]')).toHaveCount(0);
 await row.getByRole("button",{name:"查看详情"}).click();
 const dialog=page.getByRole("dialog",{name:"项目详情"});
 await expect(dialog.locator('[data-evaluation-detail]')).toBeVisible();
 await expect(dialog.getByRole("button",{name:"确认执行方案"})).toBeVisible();
 const before=await page.evaluate(()=>JSON.parse(sessionStorage.getItem("shuomi-preview-projects-clean-v1:SM-ENT-000001:admin")||"[]").find((p:{id:string})=>p.id==="suite-review-project-evaluating"));
 expect(before.started).toBe(false);
 expect(before.startedAt).toBeFalsy();
 // Viewing and rechecking the plan is not equivalent to starting the project.
 await dialog.getByRole("button",{name:"重新评估"}).click();
 await expect(row.locator('[data-status="待启动"]')).toBeVisible();
});


test.describe("v13 source-backed administrator workspace",()=>{
 test.use({storageState:{cookies:[],origins:[]}});
 test("default administrator source-backed projects open and process exact business records",async({page})=>{
  await page.goto(root+"/ai/projects/mine");
  await expect(page.locator('[data-project-showcase="true"]')).toBeVisible();
  const rows=page.locator('tr[data-project-id^="wb13-project-"]');
  await expect(rows).toHaveCount(7);
  for(const [key,label] of [["selection","待启动"],["fulfillment","进行中"],["listing","待确认"],["inventory","异常"],["pod","已暂停"],["stopped","已停止"],["finished","已完成"]])await expect(page.locator('tr[data-project-id="wb13-project-'+key+'"] [data-status="'+label+'"]')).toBeVisible();
  const state=await page.evaluate(()=>{const s="SM-ENT-000001:admin";const read=(k:string)=>JSON.parse(sessionStorage.getItem(k)||"null");return {projects:read("shuomi-preview-projects-clean-v1:"+s),tasks:read("shuomi-task-center-clean-v1:"+s),diagnostics:read("shuomi:source-backed-workbench-v13:"+s+":diagnostics"),reports:read("shuomi-reports-clean-v1:"+s),backup:!!localStorage.getItem("shuomi:admin-empty-workbench-backup-v12:"+s)}});
  expect(state.projects).toHaveLength(8);expect(state.diagnostics.skipped).toEqual([]);expect(state.backup).toBe(true);expect(state.reports.reports).toHaveLength(2);
  expect(state.tasks.every((t:{executionSteps?:unknown[]})=>Boolean(t.executionSteps?.length))).toBe(true);
  await page.goto(root+"/ai/tasks/errors");
  const task=page.locator('[data-associated-project="wb13-project-inventory"]');
  await task.getByRole("button",{name:"去处理",exact:true}).click();
  await expect(page).toHaveURL(/store-products.*UK-CLOG-NAVY/);
  const row=page.locator('tr[data-inventory-target="true"]');await expect(row).toContainText("UK-CLOG-NAVY");
  await row.getByRole("button",{name:"编辑"}).click();const dialog=page.getByRole("dialog",{name:"修改商品售价和库存"});
  await dialog.getByRole("textbox",{name:"编辑商品库存"}).fill("9");await dialog.getByRole("button",{name:"保存修改"}).click();
  await page.goto(root+"/ai/projects/mine");
  await expect(page.locator('tr[data-project-id="wb13-project-inventory"] [data-status="已完成"]')).toBeVisible();
  await page.reload();await expect(page.locator('tr[data-project-id^="wb13-project-"]')).toHaveCount(7);
  await page.goto(root+"/ai/projects/archived");await expect(page.locator('tr[data-project-id="wb13-project-archived"]')).toBeVisible();
  await page.goto(root+"/ai/projects/templates");await expect(page.getByRole("heading",{name:"新品开发与选品",exact:true})).toBeVisible();await expect(page.getByRole("heading",{name:"店铺经营增长",exact:true})).toHaveCount(0);
  await page.goto(root+"/ai/knowledge/official");await expect(page.getByRole("heading",{name:"电商运营方法",exact:true})).toBeVisible();await expect(page.getByRole("button",{name:"启用",exact:true})).toHaveCount(1);
 });
 test("default administrator source-backed listing review and submission advance the same source",async({page})=>{
  await page.goto(root+"/ai/tasks/pending");
  const row=page.locator('[data-associated-project="wb13-project-listing"]').filter({hasText:"审核商品资料"});
  await row.getByRole("button",{name:"去确认",exact:true}).click();
  await expect(page).toHaveURL(/listing\/review.*WB13-LIST-US-REVIEW/);
  const review=page.getByRole("dialog",{name:"审核智能体建议"});await expect(review).toBeVisible();
  await review.getByRole("button",{name:"审核通过",exact:true}).click();
  await page.goto(root+"/ai/tasks/pending");
  const submit=page.locator('[data-associated-project="wb13-project-listing"]').filter({hasText:"提交商品刊登"});
  await submit.getByRole("button",{name:"去确认",exact:true}).click();
  await expect(page.getByRole("button",{name:"确认模拟提交",exact:true})).toBeVisible();
  await page.getByRole("button",{name:"确认模拟提交",exact:true}).click();
  await page.goto(root+"/ai/projects/mine");await expect(page.locator('tr[data-project-id="wb13-project-listing"] [data-status="已完成"]')).toBeVisible();
 });

 test("default administrator source-backed evaluation uses the shared Chat store and skill picker",async({page})=>{
  await openProjects(page);
  await page.evaluate(()=>{
   const scope="SM-ENT-000001:admin";
   const pk="shuomi-preview-projects-clean-v1:"+scope,tk="shuomi-task-center-clean-v1:"+scope;
   const need={key:"skill-title",kind:"skill",name:"亚马逊高质量标题技能",reason:"需要选择标题技能"};
   const draft={id:"picker-check-project",name:"资源选择验收项目",goal:"优化商品标题",scope:"",category:"商品开发",milestone:"待启动",progress:0,status:"待确认",updated:Date.now(),visited:Date.now(),reports:[],resources:[],links:[],stages:[{title:"优化标题",detail:"关键词与商品属性",state:"待开始",resourceIds:[]}],started:false,evaluationRequired:true,evaluationNeeds:[need]};
   sessionStorage.setItem(pk,JSON.stringify([draft,...JSON.parse(sessionStorage.getItem(pk)||"[]")]));
   sessionStorage.setItem(tk,JSON.stringify([{id:"picker-check-task",name:"资源选择验收任务",description:"优化商品标题",scope:"",state:"pending",time:"待启动",createdAt:new Date().toISOString(),evaluationRequired:true,evaluationNeeds:[{key:"store",kind:"store",name:"目标店铺",reason:"选择店铺"},need],executionSteps:[{id:"picker-check-step",title:"优化标题",state:"pending"}]},...JSON.parse(sessionStorage.getItem(tk)||"[]")]));
   const sk="shuomi-preview-enabled-skills-clean-v1";sessionStorage.setItem(sk,JSON.stringify([...new Set([...JSON.parse(sessionStorage.getItem(sk)||"[]"),"商品标题整理"])]));
  });
  await page.goto(root+"/ai/projects/mine?projectId=picker-check-project");await page.reload();
  const project=page.getByRole("dialog",{name:"项目详情",exact:true});await expect(project).toBeVisible();
  await project.getByRole("button",{name:"选择店铺",exact:true}).first().click();
  let drawer=page.locator('[data-shared-chat-reference-picker="stores"]');
  await expect(drawer).toBeVisible();await drawer.getByRole("checkbox",{name:"管理员演示店铺01",exact:true}).check();await drawer.getByRole("button",{name:"确认关联",exact:true}).click();
  await expect(project).toBeVisible();
  await project.getByRole("button",{name:"选择技能",exact:true}).click();
  drawer=page.locator('[data-shared-chat-reference-picker="resources"]');await expect(drawer).toBeVisible();
  await drawer.getByRole("checkbox",{name:"商品标题整理",exact:true}).check();await drawer.getByRole("button",{name:"确认引用",exact:true}).click();
  await project.getByRole("button",{name:"重新评估",exact:true}).click();
  await expect(project.getByRole("region",{name:"评估结论"})).toContainText("评估通过");
  await page.goto(root+"/ai/tasks/evaluating?taskId=picker-check-task");
  const task=page.getByRole("dialog",{name:"任务详情",exact:true});await expect(task).toBeVisible();
  await task.getByRole("button",{name:"选择店铺",exact:true}).first().click();
  drawer=page.locator('[data-shared-chat-reference-picker="stores"]');await drawer.getByRole("checkbox",{name:"管理员演示店铺01",exact:true}).check();await drawer.getByRole("button",{name:"确认关联",exact:true}).click();
  await task.getByRole("button",{name:"选择技能",exact:true}).click();
  drawer=page.locator('[data-shared-chat-reference-picker="resources"]');await drawer.getByRole("checkbox",{name:"商品标题整理",exact:true}).check();await drawer.getByRole("button",{name:"确认引用",exact:true}).click();
  await task.getByRole("button",{name:"重新评估",exact:true}).click();await expect(task.getByRole("region",{name:"评估结论"})).toContainText("评估通过");
  const state=await page.evaluate(()=>{const s="SM-ENT-000001:admin";return {project:JSON.parse(sessionStorage.getItem("shuomi-preview-projects-clean-v1:"+s)||"[]").find((p:{id:string})=>p.id==="picker-check-project"),task:JSON.parse(sessionStorage.getItem("shuomi-task-center-clean-v1:"+s)||"[]").find((t:{id:string})=>t.id==="picker-check-task")}});
  expect(state.project.links).toEqual(expect.arrayContaining([expect.objectContaining({id:"SIM-ADMIN-01",kind:"store"}),expect.objectContaining({id:"official:商品标题整理",kind:"skill",version:"V1"})]));
  expect(state.project.stages[0].resourceIds).toEqual(expect.arrayContaining(["SIM-ADMIN-01","official:商品标题整理"]));
  expect(state.task.storeIds).toEqual(["SIM-ADMIN-01"]);expect(state.task.executionSteps[0].resourceVersionIds).toContainEqual({id:"official:商品标题整理",kind:"skill",version:1});
 });

 test("default administrator source-backed paused and stopped tasks have dedicated lists",async({page})=>{
  await page.goto(root+"/ai/tasks/pending");
  await expect(page.locator('[data-task-center-preview="pending"]')).toBeVisible();
  await expect(page.locator('[data-associated-project="wb13-project-listing"]').getByRole("button",{name:"去确认",exact:true})).toBeVisible();
  await expect(page.locator('[data-associated-project="wb13-project-pod"],[data-associated-project="wb13-project-stopped"]')).toHaveCount(0);
  for(const [tab,project,status] of [["paused","pod","已暂停"],["stopped","stopped","已停止"]]){
   await page.getByRole("button",{name:status,exact:true}).click();
   await expect(page.locator('[data-task-center-preview="'+tab+'"]')).toBeVisible();
   const rows=page.locator('[data-associated-project="wb13-project-'+project+'"]');
   await expect(rows).toHaveCount(2);
   await expect(rows.locator('[data-state="'+status+'"]')).toHaveCount(2);
   await expect(rows.getByRole("button",{name:"去确认",exact:true})).toHaveCount(0);
   await expect(rows.getByRole("button",{name:"查看详情",exact:true})).toHaveCount(2);
  }
  await page.goto(root+"/ai/tasks/completed");
  await expect(page.locator('[data-associated-project="wb13-project-pod"] [data-state="已完成"]')).toHaveCount(1);
  await expect(page.locator('[data-associated-project="wb13-project-stopped"] [data-state="已完成"]')).toHaveCount(1);
 });

 test("default administrator source-backed project detail omits duplicate achieved result section",async({page})=>{
  await page.goto(root+"/ai/projects/mine");
  await page.locator('tr[data-project-id="wb13-project-listing"]').getByRole("button",{name:"查看详情",exact:true}).click();
  const detail=page.getByRole("dialog",{name:"项目详情",exact:true});
  await expect(detail.getByText("已取得成果",{exact:true})).toHaveCount(0);
  await expect(detail.getByRole("button",{name:"查看结果",exact:true}).first()).toBeVisible();
  await expect(detail.getByText("当前情况",{exact:true})).toBeVisible();
  await expect(detail.getByText("下一步安排",{exact:true})).toBeVisible();
 });
});
