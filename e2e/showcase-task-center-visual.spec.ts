import {expect,test} from "@playwright/test";
import {seedSourceBackedWorkbench} from "./helpers/source-backed-workbench";
async function taskAction(row:import("@playwright/test").Locator,name?:string){
 const menu=row.locator("details");
 if(await menu.count()&&await menu.getAttribute("open")===null)await menu.locator("summary").click();
 const action=row.getByRole("button",{name:name??"查看详情",exact:true});
 await expect(action).toBeEnabled();
 await action.click();
}
const routes=["","/evaluating","/running","/pending","/completed","/errors","/scheduled"];
// Seed only the isolated Playwright browser session. Real user data remains empty.
async function seedTaskTestData(page:import("@playwright/test").Page){
 await page.goto("/shuomi/#/workbench/ai/tasks");
 await expect(page.locator("[data-task-center-preview]")).toBeVisible();
 await page.evaluate(()=>{
  const now="演示时间";
  const rows=[
   {id:"e2e-evaluating",name:"测试评估中任务",description:"等待资源核查",scope:"演示店铺",state:"pending",resourceIds:["e2e-missing-resource"],evaluationRequired:true,time:now},
   {id:"e2e-pending",name:"美国站潜力商品分析",description:"等待审核",scope:"美国站",state:"pending",startedAt:"2026-12-02T22:28:00.000Z",time:now},
   {id:"e2e-running",name:"测试进行中任务",description:"执行中",scope:"演示店铺",state:"running",progress:30,time:now},
   {id:"e2e-completed",name:"测试已完成任务",description:"已完成",scope:"演示店铺",state:"completed",progress:100,time:now},
   {id:"e2e-error",name:"测试异常任务",description:"授权异常",scope:"演示店铺",state:"errors",time:now},
   {id:"e2e-plan",name:"每日店铺经营简报",description:"演示定时计划",scope:"演示店铺",state:"scheduled",frequency:"每天 08:30",time:now}
  ];
  sessionStorage.setItem("shuomi-task-center-clean-v1:SM-ENT-000001:admin",JSON.stringify(rows));
 });
 await page.reload();
}
test("task center dual theme surfaces, grid alignment and modal visibility",async({page})=>{
 await seedTaskTestData(page);
 test.setTimeout(120000);
 for(const theme of ["dark","light"]){
  for(const route of routes){
   await page.setViewportSize({width:1920,height:1080});
   await page.goto("/shuomi/#/workbench/ai/tasks"+route);
   const toggle=page.getByRole("button",{name:theme==="light"?"切换浅色主题":"切换深色主题"});
   if(await toggle.isVisible())await toggle.click();
   const root=page.locator("[data-task-center-preview]");
   await expect(root).toBeVisible();
   if(route===""){
    await expect(root.getByRole("heading",{name:"让硕米帮你执行任务，而不只是回答问题"})).toBeVisible();
    const cards=root.locator('[class*="guideCapabilities"] > article');
    await expect(cards).toHaveCount(4);
    await expect(root.locator('[class*="taskTable"]')).toHaveCount(0);
    continue;
   }
   const header=root.locator('[class*="taskColumns"]').first(), row=root.locator('[class*="taskRow"]').first();
   await expect(header).toBeVisible();await expect(row).toBeVisible();
   // Fractional CSS grid pixels may differ by <0.1px between row and header
   // due to browser subpixel rounding; compare geometry, not formatted strings.
   const layout=await header.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" ").map(Number.parseFloat));
   const rowLayout=await row.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" ").map(Number.parseFloat));
   expect(rowLayout).toHaveLength(layout.length);
   for(let i=0;i<layout.length;i++)expect(Math.abs(rowLayout[i]-layout[i])).toBeLessThan(0.5);
   for(const cell of [header,row,root.locator('[class*="taskSearch"]').first()]){
    const bg=await cell.evaluate(el=>getComputedStyle(el).backgroundColor);
    const rgb=bg.match(/\d+/g)?.slice(0,3).map(Number)??[];
    expect(rgb.length).toBe(3);
    if(theme==="light")expect(Math.min(...rgb),route+" "+bg).toBeGreaterThan(220);
    else expect(Math.max(...rgb),route+" "+bg).toBeLessThan(130);
   }
   const controls=root.locator('form[class*="taskSearch"] input,form[class*="taskSearch"] select,form[class*="taskSearch"] button');
   const heights=await controls.evaluateAll(nodes=>nodes.map(n=>Math.round(n.getBoundingClientRect().height)));
   expect(Math.max(...heights)-Math.min(...heights)).toBeLessThanOrEqual(1);
   await taskAction(row);
   const modal=page.getByRole("dialog");await expect(modal).toBeVisible();
   if(route==="/evaluating"){
    await expect(modal.locator('[data-evaluation-layout="three"]')).toBeVisible();
    const assessmentPanels=modal.locator('[data-evaluation-layout="three"] [class*="columns"] > *');
    await expect(assessmentPanels).toHaveCount(3);
    const panelStyle=await assessmentPanels.evaluateAll(nodes=>nodes.map(node=>{
     const r=node.getBoundingClientRect(),style=getComputedStyle(node);
     return {y:r.top,border:style.borderTopWidth,bg:style.backgroundColor};
    }));
    expect(new Set(panelStyle.map(x=>x.bg)).size).toBe(1);
    expect(panelStyle.every(x=>x.border!=="0px")).toBe(true);
    expect(Math.max(...panelStyle.map(x=>x.y))-Math.min(...panelStyle.map(x=>x.y))).toBeLessThan(3);
    await expect(modal.getByRole("heading",{name:"下一步安排",exact:true})).toBeVisible();
    await expect(modal.locator('[class*="results"] summary').filter({hasText:"评估历史"})).toBeVisible();
    await expect(modal.getByRole("heading",{name:"任务目标",exact:true})).toBeVisible();
    await expect(modal.getByRole("heading",{name:"任务执行步骤",exact:true})).toBeVisible();
    await expect(modal.getByRole("heading",{name:"关联资源",exact:true})).toBeVisible();
    await expect(modal.getByRole("heading",{name:"评估结论",exact:true})).toBeVisible();
    await expect(modal.getByRole("heading",{name:"需要处理的问题",exact:true})).toBeVisible();
    await expect(modal.getByRole("heading",{name:"评估进度",exact:true})).toHaveCount(0);
   }else{
    const detailPanels=modal.locator('[class*="taskDetailColumns"] > *');
    await expect(detailPanels).toHaveCount(3);
    const geometry=await detailPanels.evaluateAll(nodes=>nodes.map(node=>{
     const r=node.getBoundingClientRect(),style=getComputedStyle(node);
     return {left:r.left,right:r.right,top:r.top,border:style.borderTopWidth,radius:style.borderTopLeftRadius};
    }));
    expect(geometry.every(x=>x.border!=="0px"&&x.radius!=="0px")).toBe(true);
    expect(geometry[1].left-geometry[0].right).toBeGreaterThanOrEqual(10);
    expect(geometry[2].left-geometry[1].right).toBeGreaterThanOrEqual(10);
    await expect(modal.getByRole("heading",{name:"基础信息",exact:true})).toBeVisible();
    await expect(modal.getByRole("heading",{name:"任务摘要",exact:true})).toBeVisible();
    await expect(modal.locator("[data-task-steps]")).toBeVisible();
   }
   const uncovered=await modal.evaluate(el=>{const r=el.getBoundingClientRect();const top=document.elementFromPoint(r.x+r.width/2,r.y+20);return !!top&&el.contains(top)});
   expect(uncovered).toBeTruthy();
   const bg=await modal.evaluate(el=>getComputedStyle(el).backgroundColor);
   const rgb=bg.match(/\d+/g)?.slice(0,3).map(Number)??[];
   if(theme==="light")expect(Math.min(...rgb)).toBeGreaterThan(220);else expect(Math.max(...rgb)).toBeLessThan(130);
   await page.keyboard.press("Escape");await expect(modal).toHaveCount(0);
  }
 }
});

// Simulate executor-originated events only in the isolated browser fixture.
// The user-facing task detail deliberately has no fake failure/completion controls.
async function executorEvent(page:import("@playwright/test").Page,id:string,change:Record<string,unknown>,event:string){
 await page.evaluate(({id,change,event})=>{
  const key="shuomi-task-center-clean-v1:SM-ENT-000001:admin";
  const rows=JSON.parse(sessionStorage.getItem(key)??"[]");
  const task=rows.find((row:{id:string})=>row.id===id);
  if(!task)throw new Error("Missing executor fixture: "+id);
  Object.assign(task,change,{history:[...(task.history??[]),{time:"演示时间",event}]});
  sessionStorage.setItem(key,JSON.stringify(rows));
 },{id,change,event});
 await page.reload();
}
test("task lifecycle preserves review conversation, handles retry and retains completed result",async({page})=>{
 await seedTaskTestData(page);
 const base="/shuomi/#/workbench/ai/tasks";
 await page.goto(base+"/pending");
 await taskAction(page.locator('[class*="taskRow"]').filter({hasText:"美国站潜力商品分析"}),"去确认");
 let dialog=page.getByRole("dialog");
 await dialog.getByRole("textbox",{name:"处理说明"}).fill("演示：先核对商品筛选规则");
 await dialog.getByRole("button",{name:"发送消息",exact:true}).click();
 await dialog.getByRole("button",{name:"关闭弹窗"}).click();
 await taskAction(page.locator('[class*="taskRow"]').filter({hasText:"美国站潜力商品分析"}),"去确认");
 await expect(page.getByRole("log").getByText("演示：先核对商品筛选规则",{exact:true})).toBeVisible();
 await dialog.getByRole("button",{name:"核查并申请执行",exact:true}).click();
 await expect(dialog).toHaveAccessibleName("任务详情");
 await expect(page.getByText("此任务没有可核对的本地执行方式，尚未生成成果。")).toBeVisible();
 await page.goto(base+"/completed");
 await expect(page.locator('[class*="taskRow"]').filter({hasText:"美国站潜力商品分析"})).toHaveCount(0);
 await executorEvent(page,"e2e-pending",{state:"completed",progress:100,result:"隔离执行器记录的成果",executionCheck:{allowed:true,mode:"ready",findings:[],checkedAt:"2026-12-10T17:00:00Z"}},"执行器报告完成");
 const task=page.locator('[class*="taskRow"]').filter({hasText:"美国站潜力商品分析"});
 await expect(task).toBeVisible();
 await taskAction(task);
 await expect(dialog.getByText("已完成事项",{exact:true}).locator("..")).toContainText("隔离执行器记录的成果");
 await dialog.getByRole("button",{name:"执行记录",exact:true}).click();
 await expect(dialog).toHaveAccessibleName("执行记录");
 await expect(dialog.getByLabel("执行前核查记录")).toContainText("已就绪");
 await expect(dialog.getByText("处理记录",{exact:true})).toBeVisible();
 await expect(dialog.getByText("演示：先核对商品筛选规则",{exact:false})).toBeVisible();
 await dialog.getByRole("button",{name:"返回任务详情",exact:true}).click();
 await expect(dialog.getByText("已完成事项",{exact:true}).locator("..")).toContainText("隔离执行器记录的成果");
 await dialog.getByRole("button",{name:"关闭弹窗"}).click();
 // Inject an isolated executor failure to exercise retry independently.
 await executorEvent(page,"e2e-pending",{state:"errors",progress:0,result:undefined,description:"演示授权异常"},"执行器报告异常");
 await page.goto(base+"/errors");
 await taskAction(task,"去处理");
 const retry=dialog.getByRole("button",{name:"核查并申请重试",exact:true});
 await expect(retry).toBeDisabled();
 await dialog.getByRole("textbox",{name:"处理说明"}).fill("演示：核对阻塞解除");
 await dialog.getByRole("button",{name:"发送消息",exact:true}).click();
 await dialog.getByRole("checkbox",{name:"已核对阻塞解除（演示）"}).check();
 await retry.click();
 await expect(dialog).toHaveAccessibleName("任务详情");
 await expect(page.getByText("此任务没有可核对的本地执行方式，尚未生成成果。")).toBeVisible();
 await page.goto(base+"/completed");
 await expect(task).toHaveCount(0);
 await executorEvent(page,"e2e-pending",{state:"completed",progress:100,result:"隔离执行器记录的成果",executionCheck:{allowed:true,mode:"ready",findings:[],checkedAt:"2026-12-10T17:00:00Z"}},"执行器报告恢复完成");
 await taskAction(task);
 await expect(dialog.getByText("已完成事项",{exact:true}).locator("..")).toContainText("隔离执行器记录的成果");
 await dialog.getByRole("button",{name:"执行记录",exact:true}).click();
 await expect(dialog).toHaveAccessibleName("执行记录");
 await expect(dialog.getByLabel("执行前核查记录")).toContainText("已就绪");
 await expect(dialog.getByText("处理记录",{exact:true})).toBeVisible();
 await expect(dialog.getByText("演示：核对阻塞解除",{exact:false})).toBeVisible();
});
test("schedule exposes an independent executor record in plan history",async({page})=>{
 await seedTaskTestData(page);
 const base="/shuomi/#/workbench/ai/tasks";
 await page.goto(base+"/scheduled");
 const plan=page.locator('[class*="taskRow"]').filter({hasText:"每日店铺经营简报"});
 await taskAction(plan,"查看详情");
 const dialog=page.getByRole("dialog");
 await expect(dialog.getByRole("button",{name:"发起一次演示执行",exact:true})).toHaveCount(0);
 // The scheduler, not the plan detail UI, originates execution records.
 await page.evaluate(()=>{
  const key="shuomi-task-center-clean-v1:SM-ENT-000001:admin";
  const rows=JSON.parse(sessionStorage.getItem(key)??"[]");
  const plan=rows.find((row:{id:string})=>row.id==="e2e-plan");
  if(!plan)throw new Error("Missing schedule fixture");
  rows.unshift({id:"e2e-plan-run",planId:plan.id,name:plan.name+" · 本次执行",scope:plan.scope,description:"演示执行器运行中",state:"running",progress:0,time:"演示时间"});
  sessionStorage.setItem(key,JSON.stringify(rows));
 });
 await page.reload();
 await expect(plan).toBeVisible();
 await page.goto(base+"/running");
 const run=page.locator('[class*="taskRow"]').filter({hasText:"每日店铺经营简报 · 本次执行"});
 await expect(run).toBeVisible();
 await taskAction(run);
 await expect(dialog.getByRole("button",{name:"模拟执行完成",exact:true})).toHaveCount(0);
 await executorEvent(page,"e2e-plan-run",{state:"completed",progress:100,result:"演示经营简报"},"执行器报告完成");
 await page.goto(base+"/scheduled");
 await taskAction(plan,"查看详情");
 await dialog.getByRole("button",{name:"执行记录",exact:true}).click();
 await expect(dialog).toHaveAccessibleName("执行记录");
 await expect(dialog.getByText("周期执行记录",{exact:true})).toBeVisible();
 await dialog.getByRole("button",{name:/每日店铺经营简报 · 本次执行 · 已完成/}).click();
 await expect(dialog).toHaveAccessibleName("任务详情");
 await expect(dialog.getByText("已完成事项",{exact:true}).locator("..")).toContainText("演示经营简报");
 await dialog.getByRole("button",{name:"执行记录",exact:true}).click();
 await expect(dialog.getByText("执行器报告完成",{exact:false})).toBeVisible();
 await dialog.getByRole("button",{name:"返回任务详情",exact:true}).click();
 await expect(dialog.getByText("已完成事项",{exact:true}).locator("..")).toContainText("演示经营简报");
});

test("task guide keeps four capability cards aligned and task content within its canvas",async({page})=>{
 test.setTimeout(120000);
 const base="/shuomi/#/workbench/ai/tasks";
 for(const theme of ["dark","light"]){
  for(const [width,height] of [[1366,768],[1440,900],[1536,864],[1920,1080],[2560,1440]]){
   await page.setViewportSize({width,height});
   await page.goto(base);
   const toggle=page.getByRole("button",{name:theme==="light"?"切换浅色主题":"切换深色主题"});
   if(await toggle.isVisible())await toggle.click();
   const root=page.locator("[data-task-center-preview]");
   await expect(root).toBeVisible();
   await expect(root.getByRole("heading",{name:"让硕米帮你执行任务，而不只是回答问题"})).toBeVisible();
   const cards=root.locator('[class*="guideCapabilities"] > article');
   await expect(cards).toHaveCount(4);
   const sizes=await cards.evaluateAll(els=>els.map(el=>{const r=el.getBoundingClientRect();return {w:r.width,h:r.height}}));
   expect(Math.max(...sizes.map(x=>x.w))-Math.min(...sizes.map(x=>x.w))).toBeLessThanOrEqual(2);
   expect(Math.max(...sizes.map(x=>x.h))-Math.min(...sizes.map(x=>x.h))).toBeLessThanOrEqual(2);
   const title=root.locator("h1");
   expect(await title.evaluate(el=>getComputedStyle(el).whiteSpace)).toBe("nowrap");
   expect(await root.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(3);
  }
 }
});

test("new task opens the task-specific new Chat conversation and keeps task guide free of duplicate lists",async({page})=>{
 await page.goto("/shuomi/#/workbench/ai/tasks");
 const root=page.locator("[data-task-center-preview='all']");
 await expect(root.getByRole("heading",{name:"任务中心",exact:true})).toBeVisible();
 await expect(root.getByRole("heading",{name:"任务如何执行",exact:true})).toBeVisible();
 const guideSteps=root.locator('[class*="guideSteps"] > article');
 await expect(guideSteps).toHaveCount(4);
 for(const [i,title] of ["描述需求","规划与评估","确认并执行","跟踪并查看成果"].entries())await expect(guideSteps.nth(i).getByRole("heading",{name:title,exact:true})).toBeVisible();
 await expect(root.locator('[class*="taskStats"]')).toHaveCount(0);
 await expect(root.locator('[class*="taskSearch"]')).toHaveCount(0);
 await expect(root.locator('[class*="taskTable"]')).toHaveCount(0);
 await root.getByRole("button",{name:/新建任务/}).click();
 await expect(page).toHaveURL(/workbench\/ai\/chat\/new/);
 await expect(page.getByRole("button",{name:"发起任务",exact:true})).toHaveAttribute("aria-pressed","true");
});

 test("clean evaluation automatically awaits confirmation without executing task",async({page})=>{
 await seedTaskTestData(page);
 // Seed before the application mounts, so the previous page cannot overwrite the fixture via its persistence effect.
 await page.addInitScript(()=>{if(location.origin==="null")return;const key="shuomi-task-center-clean-v1:SM-ENT-000001:admin",marker="e2e:auto-evaluation:seeded";if(sessionStorage.getItem(marker))return;const rows=JSON.parse(sessionStorage.getItem(key)??"[]");rows.unshift({id:"e2e-auto-evaluation",name:"自动评估通过任务",description:"核对商品资料",scope:"通用业务",state:"pending",progress:0,evaluationRequired:true,time:"演示时间"});sessionStorage.setItem(key,JSON.stringify(rows.filter((r:{id:string},i:number)=>r.id!=="e2e-auto-evaluation"||i===0)));sessionStorage.setItem(marker,"1");});
 await page.reload();await page.goto("/shuomi/#/workbench/ai/tasks/evaluating");
 const row=page.locator('[data-task-state]').filter({hasText:"自动评估通过任务"});
 await expect(row.locator('[data-state="待启动"]')).toBeVisible();await expect(row).toBeVisible();await taskAction(row);
 const dialog=page.getByRole("dialog");await expect(dialog.getByRole("region",{name:"评估结论"})).toContainText("评估通过");await expect(dialog.getByRole("button",{name:"确认执行方案",exact:true})).toBeEnabled();
 const read=()=>page.evaluate(()=>JSON.parse(sessionStorage.getItem("shuomi-task-center-clean-v1:SM-ENT-000001:admin")??"[]").find((r:{id:string})=>r.id==="e2e-auto-evaluation"));
 expect(await read()).toMatchObject({evaluationAwaitingConfirmation:true,state:"pending",progress:0});
 await dialog.getByRole("button",{name:"确认执行方案",exact:true}).click();await expect.poll(async()=> (await read()).evaluationAwaitingConfirmation).toBe(false);expect(await read()).toMatchObject({state:"pending",progress:0});
 expect((await read()).startedAt).toBeTruthy();
 await page.goto("/shuomi/#/workbench/ai/tasks/pending");
 await expect(page.locator('[data-task-state]').filter({hasText:"自动评估通过任务"}).locator('[data-state="待确认"]')).toBeVisible();
 });

test("task tables display a separate associated project column and search tasks by project name",async({page})=>{
 await seedSourceBackedWorkbench(page);
 await page.setViewportSize({width:1800,height:1000});
 const project=await page.evaluate(()=>{
  const key="shuomi-preview-projects-clean-v1:SM-ENT-000001:admin";
  const projects=JSON.parse(sessionStorage.getItem(key)||"[]");
  const selected=projects.find((row:{id:string;name:string})=>row.id&&row.name);
  if(!selected)throw Error("No project exists in the seeded task test scope");
  const taskKey="shuomi-task-center-clean-v1:SM-ENT-000001:admin";
  const tasks=JSON.parse(sessionStorage.getItem(taskKey)||"[]");
  const common={description:"任务列表的项目关联检索测试",scope:"测试店铺",time:"模拟",state:"completed",startedAt:"2026-12-02T13:00:00.000Z"};
  tasks.unshift({...common,id:"task-search-independent",name:"项目检索测试独立任务"});
  tasks.unshift({...common,id:"task-search-associated",name:"项目检索测试关联任务",projectId:selected.id});
  sessionStorage.setItem(taskKey,JSON.stringify(tasks));
  return {id:selected.id,name:selected.name};
 });
 await page.goto("/shuomi/#/workbench/ai/tasks/completed");
 const heading=page.locator('[data-task-columns="standard"][class*="taskColumns"]');
 const row=page.locator('[data-task-state="completed"][data-associated-project="'+project.id+'"]').filter({hasText:"项目检索测试关联任务"});
 await expect(heading).toBeVisible();
 await expect(heading.locator("b")).toHaveText(["任务名称","关联项目","关联范围","开始时间","执行状态","操作"]);
 await expect(row.locator('[class*="projectCell"]')).toHaveText(project.name);
 await expect(row.locator('[class*="scopeCell"]')).toHaveText("无关联");
 const independent=page.locator('[data-task-state="completed"][data-associated-project="none"]').filter({hasText:"项目检索测试独立任务"});
 await expect(independent.locator('[class*="projectCell"]')).toHaveText("无关联");
 const tracks=await heading.evaluate(node=>getComputedStyle(node).gridTemplateColumns.split(" ").length);
 const rowTracks=await row.evaluate(node=>getComputedStyle(node).gridTemplateColumns.split(" ").length);
 expect(tracks).toBe(6);expect(rowTracks).toBe(tracks);
 const box=page.getByRole("textbox",{name:"搜索任务名称、店铺或项目"});
 await box.fill(project.name);
 await page.getByRole("button",{name:"确定",exact:true}).click();
 await expect(row).toBeVisible();
 await expect(independent).toHaveCount(0);
 const matches=page.locator('[data-task-state="completed"]');
 expect(await matches.count()).toBeGreaterThanOrEqual(1);
 for(const ref of await matches.all())expect(await ref.getAttribute("data-associated-project")).toBe(project.id);
 await box.fill("项目检索测试独立任务");await page.getByRole("button",{name:"确定",exact:true}).click();
 await expect(independent).toBeVisible();
 await expect(row).toHaveCount(0);
 await page.goto("/shuomi/#/workbench/ai/tasks/scheduled");
 const scheduleHeading=page.locator('[data-task-columns="scheduled"][class*="taskColumns"]');
 await expect(scheduleHeading.locator("b")).toHaveText(["计划名称与周期","关联项目","关联范围","开始时间","计划状态","下次执行","操作"]);
 await expect(page.locator('[data-task-columns="scheduled"][class*="taskRow"]').first()).toBeVisible();
 const scheduleTracks=await scheduleHeading.evaluate(node=>getComputedStyle(node).gridTemplateColumns.split(" ").length);
 expect(scheduleTracks).toBe(7);
});
