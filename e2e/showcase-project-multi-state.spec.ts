import {expect,test} from "@playwright/test";

async function openProjects(page:import("@playwright/test").Page){
 await page.goto("/shuomi/#/workbench/ai/projects/mine");
 await expect(page.locator('[data-project-showcase="true"]')).toBeVisible();
 await expect(page.locator('tr[data-project-id="demo-project-shein-growth"]')).toBeVisible();
}

test("project fixture statuses and linked resources appear together",async({page})=>{
 await openProjects(page);
 await expect(page.getByRole("button",{name:"最近访问",exact:true})).toHaveCount(0);
 await expect(page.getByRole("button",{name:"管理分组",exact:true})).toHaveCount(0);
 for(const id of ["demo-project-shein-growth","demo-project-pod-images","demo-project-selected-sales","demo-project-completed-review"])
  await expect(page.locator('tr[data-project-id="'+id+'"]')).toBeVisible();
 await page.locator('tr[data-project-id="demo-project-pod-images"]').getByRole("button",{name:"查看详情"}).click();
 const detail=page.getByRole("dialog",{name:"项目详情"});
 await expect(detail).toBeVisible();
 await expect(detail.getByText("待确认").first()).toBeVisible();
 await detail.getByRole("button",{name:"项目资源"}).click();
 await expect(detail.getByText("POD 多变体图片审核流程（演示）")).toBeVisible();
 await detail.getByRole("button",{name:"选择已有店铺"}).click();
 const storePicker=page.getByRole("dialog",{name:"引用已有资源",exact:true});
 await expect(storePicker.getByRole("heading",{name:"选择当前账户店铺"})).toBeVisible();
 await storePicker.getByRole("button",{name:"关闭资源选择"}).click();
 await detail.getByRole("button",{name:"选择商品批次"}).click();
 const batchPicker=page.getByRole("dialog",{name:"引用已有资源",exact:true});
 await expect(batchPicker.getByRole("heading",{name:"选择已有商品批次"})).toBeVisible();
 await batchPicker.getByRole("button",{name:"关闭资源选择"}).click();
 await detail.getByRole("button",{name:"引用已有报告"}).click();
 const picker=page.getByRole("dialog",{name:"引用已有资源",exact:true});
 await expect(picker).toBeVisible();
 await expect(picker.getByRole("heading",{name:"引用已有报告",exact:true})).toBeVisible();
 await picker.getByRole("textbox",{name:"搜索已有资源"}).fill("不存在的报告-验收");
 await expect(picker.getByText("当前账号暂无可引用的记录，请先在对应业务模块检查或创建；不会自动生成虚构数据。")).toBeVisible();
 await picker.getByRole("button",{name:"关闭资源选择"}).click();
 await expect(picker).toHaveCount(0);
 await expect(detail).toBeVisible();
 await expect(detail.getByText("POD 多变体图片审核流程（演示）")).toBeVisible();
 await detail.getByRole("button",{name:"关闭项目详情"}).click();
 await expect(detail).toHaveCount(0);
});

test("unfinished project cannot mark complete; archived detail is read only and restorable",async({page})=>{
 await openProjects(page);
 await page.locator('tr[data-project-id="demo-project-pod-images"]').getByRole("button",{name:"查看详情"}).click();
 const detail=page.getByRole("dialog",{name:"项目详情"});
 await expect(detail.getByRole("combobox",{name:"项目状态"})).toHaveCount(0);
 await expect(detail.getByText(/由关联任务自动计算/)).toBeVisible();
 await detail.getByRole("button",{name:"保存进展"}).click();
 await expect(detail.getByText("待确认",{exact:true}).first()).toBeVisible();
 await detail.getByRole("button",{name:"关闭项目详情"}).click();
 await page.goto("/shuomi/#/workbench/ai/projects/archived");
 const archived=page.locator('tr[data-project-id="demo-project-market-research"]');
 await expect(archived).toBeVisible();
 await archived.getByRole("button",{name:"查看详情"}).click();
 await expect(detail.getByRole("button",{name:"引用已有报告"})).toHaveCount(0);
 await detail.getByRole("button",{name:"恢复项目"}).click();
 await expect(detail.getByRole("button",{name:"确认恢复"})).toBeVisible();
 await detail.getByRole("button",{name:"确认恢复"}).click();
 await expect(page.getByRole("status").getByText(/项目已恢复/)).toBeVisible();
});

test("POD project routes to source review and reflects recorded rejection after return",async({page})=>{
 await openProjects(page);
 await page.locator('tr[data-project-id="demo-project-pod-images"]').getByRole("button",{name:"查看详情"}).click();
 const detail=page.getByRole("dialog",{name:"项目详情"});
 await detail.getByRole("button",{name:"执行任务"}).click();
 await detail.locator('div[class*="projectCompactRow"]').filter({hasText:"POD 印花审核（3张）"}).getByRole("button",{name:"前往业务处理"}).click();
 await expect(page.getByRole("dialog",{name:"POD素材管理"})).toBeVisible();
 await expect(page.getByRole("button",{name:"全部通过"}).first()).toBeVisible();
 await page.getByRole("button",{name:"退回",exact:true}).first().click();
 await expect(page.getByText(/退回重做 · 原印花与已生成预览均保留/)).toBeVisible();
 await page.getByRole("button",{name:"关闭POD素材管理"}).click();
 await page.goto("/shuomi/#/workbench/ai/projects/mine");
 await page.locator('tr[data-project-id="demo-project-pod-images"]').getByRole("button",{name:"查看详情"}).click();
 await detail.getByRole("button",{name:"执行任务"}).click();
 await expect(detail.getByText(/印花审核 0\/3 张通过/)).toBeVisible();
});

test("selected-market task only completes for a user-created collection record",async({page})=>{
 await openProjects(page);
 await page.locator('tr[data-project-id="demo-project-selected-sales"]').getByRole("button",{name:"查看详情"}).click();
 const detail=page.getByRole("dialog",{name:"项目详情"});
 await detail.getByRole("button",{name:"执行任务"}).click();
 await expect(detail.getByText(/选择SKU并创建采集批次/).first()).toBeVisible();
 await detail.getByRole("button",{name:"关闭项目详情"}).click();
 await page.evaluate(()=>{
  const org="SM-ENT-000001";
  const key="shuomi:demo-collection-batches-v1:"+org;
  const existing=JSON.parse(sessionStorage.getItem(key)||"[]");
  const batch={id:"SIM-SHUOMI-USER-E2E",organizationId:org,ownerMemberId:"admin",source:"硕米优选",method:"演示采集",name:"用户选择的SKU批次",createdAt:"2026-11-29",status:"已采集 · 待上传",demo:true,products:[{id:"selected-item",name:"测试商品",sku:"SMYX-DEMO-001",source:"硕米优选",price:"¥29.00",status:"演示数据"}]};
  sessionStorage.setItem(key,JSON.stringify([batch,...existing]));
  window.dispatchEvent(new CustomEvent("shuomi:demo-batches-updated",{detail:{organizationId:org}}));
 });
 await page.locator('tr[data-project-id="demo-project-selected-sales"]').getByRole("button",{name:"查看详情"}).click();
 await detail.getByRole("button",{name:"执行任务"}).click();
 await expect(detail.locator('div[class*="projectCompactRow"]').filter({hasText:"选择SKU并创建采集批次"}).filter({has:page.locator('[data-task-state="completed"]')})).toBeVisible();
});

test("generic project launches a linked task from its own detail, not a POD-only workflow",async({page})=>{
 await openProjects(page);
 await page.locator('tr[data-project-id="demo-project-selected-sales"]').getByRole("button",{name:"查看详情"}).click();
 const detail=page.getByRole("dialog",{name:"项目详情"});
 await detail.getByRole("button",{name:"执行任务"}).click();
 await detail.getByRole("button",{name:"引用已有任务"}).click();
 await expect(detail.getByRole("dialog",{name:"引用已有任务"})).toBeVisible();
 await detail.getByRole("button",{name:"关闭任务选择"}).click();
 await detail.getByRole("button",{name:"新建关联任务"}).click();
 await expect(page).toHaveURL(/taskMode=task/);
 await expect(page).toHaveURL(/projectId=demo-project-selected-sales/);
});

test("project status is computed from linked actionable tasks rather than static stage labels",async({page})=>{
 await openProjects(page);
 const project=page.locator('tr[data-project-id="demo-project-selected-sales"]');
 await expect(project.getByText("待确认", {exact:true})).toBeVisible();
 await project.getByRole("button",{name:"查看详情"}).click();
 const detail=page.getByRole("dialog",{name:"项目详情"});
 await expect(detail.getByText("待确认",{exact:true}).first()).toBeVisible();
 await expect(detail.getByRole("button",{name:"新建关联任务"})).toBeVisible();
});

test("all project types share the same task, resource and outcome tabs",async({page})=>{
 await openProjects(page);
 for(const id of ["demo-project-shein-growth","demo-project-pod-images","demo-project-selected-sales","demo-project-completed-review","shuomi-growth-shein-us-30d-v1"]){
  const row=page.locator('tr[data-project-id="'+id+'"]');
  await expect(row).toBeVisible();
  await row.getByRole("button",{name:"查看详情"}).click();
  const detail=page.getByRole("dialog",{name:"项目详情"});
  for(const name of ["执行任务","项目资源","项目成果"])await expect(detail.getByRole("button",{name,exact:true})).toBeVisible();
  await detail.getByRole("button",{name:"项目成果",exact:true}).click();
  await expect(detail.getByText("项目产生的成果")).toBeVisible();
  await detail.getByRole("button",{name:"执行任务",exact:true}).click();
  await expect(detail.getByRole("button",{name:"新建关联任务"})).toBeVisible();
  await detail.getByRole("button",{name:"关闭项目详情"}).click();
 }
});

test("unlinking an ordinary task keeps its original execution record and permits relinking",async({page})=>{
 await openProjects(page);
 const key="shuomi-task-center-clean-v1:SM-ENT-000001:admin";
 await page.evaluate((key)=>{
  const stored=JSON.parse(sessionStorage.getItem(key)||"[]");
  const existing=Array.isArray(stored)?stored:[];
  const task={id:"test-unlink-independent-task",name:"可解除的项目测试任务",description:"确认引用不会删除原任务",scope:"通用业务",state:"pending",time:"演示",projectId:"demo-project-selected-sales"};
  sessionStorage.setItem(key,JSON.stringify([task,...existing.filter((item:{id:string})=>item.id!==task.id)]));
 },key);
 await page.reload();
 const row=page.locator('tr[data-project-id="demo-project-selected-sales"]');
 await row.getByRole("button",{name:"查看详情"}).click();
 const detail=page.getByRole("dialog",{name:"项目详情"});
 await detail.getByRole("button",{name:"执行任务"}).click();
 await expect(detail.getByText("可解除的项目测试任务").first()).toBeVisible();
 await detail.locator('div[class*="projectCompactRow"]').filter({hasText:"可解除的项目测试任务"}).last().getByRole("button",{name:"解除关联"}).click();
 const confirm=detail.getByRole("alertdialog",{name:"解除任务关联"});
 await expect(confirm.getByText(/不会取消执行、删除任务或清除历史记录/)).toBeVisible();
 await confirm.getByRole("button",{name:"确认解除"}).click();
 await expect(detail.getByText("可解除的项目测试任务")).toHaveCount(0);
 const preserved=await page.evaluate(key=>(JSON.parse(sessionStorage.getItem(key)||"[]") as Array<{id:string;projectId?:string}>).find(task=>task.id==="test-unlink-independent-task"),key);
 expect(preserved).toBeDefined();
 expect(preserved?.projectId).toBeUndefined();
 await detail.getByRole("button",{name:"引用已有任务"}).click();
 const picker=detail.getByRole("dialog",{name:"引用已有任务"});
 await expect(picker.getByText("可解除的项目测试任务")).toBeVisible();
});

test("project list excludes scheduled plans from its completion denominator",async({page})=>{
 await openProjects(page);
 const row=page.locator('tr[data-project-id="demo-project-shein-growth"]');
 const progress=row.getByText(/^\d+\/\d+ 项执行任务已完成$/);
 await expect(progress).toBeVisible();
 const match=(await progress.innerText()).match(/^(\d+)\/(\d+)/);
 expect(match).not.toBeNull();
 const completed=Number(match![1]),total=Number(match![2]);
 expect(total).toBeGreaterThan(0);
 const key="shuomi-task-center-clean-v1:SM-ENT-000001:admin";
 await page.evaluate(key=>{
  const existing=JSON.parse(sessionStorage.getItem(key)||"[]");
  const task={name:"进度统计验收",description:"验证有限任务和定时计划分别计数",scope:"通用业务",time:"演示",projectId:"demo-project-shein-growth"};
  sessionStorage.setItem(key,JSON.stringify([...existing,{...task,id:"test-progress-plan",name:"进度验收定时计划",state:"scheduled",frequency:"每天",paused:false}]));
  window.dispatchEvent(new CustomEvent("shuomi-project-tasks-changed",{detail:{organizationId:"SM-ENT-000001",memberId:"admin"}}));
 },key);
 await expect(progress).toHaveText(completed+"/"+total+" 项执行任务已完成");
 await page.evaluate(key=>{
  const existing=JSON.parse(sessionStorage.getItem(key)||"[]");
  sessionStorage.setItem(key,JSON.stringify([...existing,{id:"test-progress-finite",name:"进度验收一次性任务",description:"已完成的有限任务",scope:"通用业务",time:"演示",projectId:"demo-project-shein-growth",state:"completed"}]));
  window.dispatchEvent(new CustomEvent("shuomi-project-tasks-changed",{detail:{organizationId:"SM-ENT-000001",memberId:"admin"}}));
 },key);
 await expect(progress).toHaveText((completed+1)+"/"+(total+1)+" 项执行任务已完成");
 await row.getByRole("button",{name:"查看详情"}).click();
 const detail=page.getByRole("dialog",{name:"项目详情"});
 await expect(detail.getByText((completed+1)+"/"+(total+1)+" 项完成",{exact:true})).toBeVisible();
 await detail.getByRole("button",{name:"执行任务",exact:true}).click();
 await expect(detail.getByText("进度验收定时计划",{exact:true})).toBeVisible();
 await expect(detail.getByText("进度验收一次性任务",{exact:true})).toBeVisible();
 await expect(detail.getByText("已完成 "+(completed+1)+" / 共 "+(total+1)+" 项 · 定时计划与经营监控单独管理",{exact:true})).toBeVisible();
});

test("any project can link original listing, order and operating-analysis sources without duplicating review",async({page})=>{
 await openProjects(page);
 await page.locator('tr[data-project-id="demo-project-selected-sales"]').getByRole("button",{name:"查看详情"}).click();
 const detail=page.getByRole("dialog",{name:"项目详情"});
 await detail.getByRole("button",{name:"执行任务",exact:true}).click();
 await detail.getByRole("button",{name:"关联业务记录"}).click();
 const picker=detail.getByRole("dialog",{name:"关联业务记录"});
 await expect(picker).toBeVisible();
 for(const label of ["商品刊登","订单履约","经营目标","经营分析"])
  await expect(picker.getByRole("button",{name:label,exact:true})).toBeVisible();
 await picker.getByRole("button",{name:"经营分析",exact:true}).click();
 await expect(picker.getByRole("textbox",{name:"搜索业务记录"})).toBeVisible();
 const candidates=picker.getByRole("button",{name:"关联",exact:true});
 if(await candidates.count()){
  await candidates.first().click();
  await expect(picker).toHaveCount(0);
  await expect(detail.getByText(/经营分析 · /).first()).toBeVisible();
 }else{
  await expect(picker.getByText(/当前没有符合条件的业务记录/)).toBeVisible();
 }
});

test("resource-only project requires final acceptance evidence and can complete without a report",async({page})=>{
 await openProjects(page);
 await page.evaluate(()=>{
  const key="shuomi-preview-projects-clean-v1:SM-ENT-000001:admin";
  const old=JSON.parse(sessionStorage.getItem(key)||"[]");
  const now=Date.now();
  const project={id:"demo-final-acceptance-e2e",name:"纯知识调研成果验收演示",goal:"验证无业务任务、无报告仍可验收",scope:"知识整理",category:"自定义项目",milestone:"成果核对",progress:0,status:"进行中",updated:now,visited:now,reports:[],resources:[],links:[]};
  sessionStorage.setItem(key,JSON.stringify([project,...old.filter((p:{id:string})=>p.id!==project.id)]));
  window.dispatchEvent(new CustomEvent("shuomi-projects-changed",{detail:{organizationId:"SM-ENT-000001",memberId:"admin"}}));
 });
 const row=page.locator('tr[data-project-id="demo-final-acceptance-e2e"]');
 await row.getByRole("button",{name:"查看详情"}).click();
 const detail=page.getByRole("dialog",{name:"项目详情"});
 await detail.getByRole("button",{name:"项目成果"}).click();
 await expect(detail.getByText("最终成果验收")).toBeVisible();
 const submit=detail.getByRole("button",{name:"确认项目最终完成"});
 await expect(submit).toBeDisabled();
 await detail.getByRole("textbox",{name:"最终验收结论"}).fill("已完成资料整理和来源核对，项目成果符合预定目标");
 await expect(submit).toBeEnabled();
 await submit.click();
 await expect(detail.getByText("最终验收已通过")).toBeVisible();
 await expect(detail.getByText("已完成",{exact:true}).first()).toBeVisible();
});

test("six demo projects reconcile real source IDs without creating fake approvals or replacing custom projects",async({page})=>{
 await openProjects(page);
 const data=await page.evaluate(()=>{
  const org="SM-ENT-000001",member="admin";
  const projects=JSON.parse(sessionStorage.getItem("shuomi-preview-projects-clean-v1:"+org+":"+member)||"[]") as Array<{id:string;links?:Array<{kind:string;id:string}>}>;
  const tasks=JSON.parse(sessionStorage.getItem("shuomi-task-center-clean-v1:"+org+":"+member)||"[]") as Array<{id:string;projectId?:string;sourceKind?:string;state:string}>;
  return {projects,tasks};
 });
 for(const projectId of ["demo-project-shein-growth","demo-project-pod-images","demo-project-selected-sales","demo-project-completed-review","demo-project-market-research","shuomi-growth-shein-us-30d-v1"])
  expect(data.projects.some(p=>p.id===projectId)).toBe(true);
 const pod=data.projects.find(p=>p.id==="demo-project-pod-images")!;
 expect(pod.links?.some(l=>l.kind==="batch"&&l.id==="SIM-SDS-POD-TWO-20261126")).toBe(true);
 expect(pod.links?.some(l=>l.id==="pod-apparel-demo")).toBe(false);
 expect(data.tasks.some(t=>t.id==="demo-flow-pod-product-image-review-v1"&&t.projectId===pod.id&&t.state!=="completed")).toBe(true);
 const selected=data.projects.find(p=>p.id==="demo-project-selected-sales")!;
 expect(selected.links?.some(l=>l.kind==="batch"&&l.id.startsWith("SIM-SHUOMI-"))).toBe(true);
 expect(data.tasks.some(t=>t.id==="demo-flow-selected-sales-verification-v1"&&t.state!=="completed")).toBe(true);
 const growth=data.projects.find(p=>p.id==="demo-project-shein-growth")!;
 expect(growth.links?.some(l=>l.kind==="store"&&l.id==="SIM-ADMIN-01")).toBe(true);
 const archived=data.projects.find(p=>p.id==="demo-project-market-research")!;
 expect(data.tasks.some(t=>t.id==="demo-flow-pod-product-image-review-v1"&&t.projectId===archived.id)).toBe(false);
});
