import {expect,test} from "@playwright/test";
/** Explicit test-only endpoint; no simulated success in production. */
async function mockOutcomeService(page:import("@playwright/test").Page){
 const jobs=new Map<string,string>();
 await page.addInitScript(()=>{const meta=document.createElement("meta");meta.name="shuomi-outcome-api";meta.content="/shuomi/__e2e_outcomes";if(document.head)document.head.appendChild(meta);else new MutationObserver((_,observer)=>{if(document.head){document.head.appendChild(meta);observer.disconnect();}}).observe(document,{childList:true,subtree:true});});
 await page.route("**/shuomi/__e2e_outcomes**",async route=>{
  if(route.request().method()==="POST"){const {prompt}=route.request().postDataJSON();const jobId=String(jobs.size+1);jobs.set(jobId,prompt);await route.fulfill({json:{jobId}});return;}
  const id=route.request().url().split("/").at(-1)||"";const prompt=jobs.get(id);await route.fulfill({json:prompt?{status:"completed",sections:[{heading:prompt,content:"测试成果：核对业务范围及审核标准。"}]}:{status:"failed",error:"Unknown test job"}});
 });
}

/** Populate only the isolated Playwright tab; the actual workspace stays empty. */
async function seedCollections(page:import("@playwright/test").Page){
 // Open the showcase first so the app can complete its empty-state hydration.
 // Seed the isolated Playwright browser afterwards, then reload so React reads
 // the fixture before any persistence effects run. This never touches user data.
 await page.goto("/shuomi/#/workbench/ai/chat/recent");
 await expect(page.locator('[data-chat-collection-preview="recent"]')).toBeVisible();
 await expect.poll(()=>page.evaluate(()=>sessionStorage.getItem("shuomi-ai-workbench-reset-20261125-v1"))).toBe("done");
 await page.evaluate(()=>{
  localStorage.setItem("shuomi-showcase-chat-history-v2:SM-ENT-000001:admin",JSON.stringify([
   {id:"e2e-conversation-1",title:"一号店转化率下降分析",description:"演示会话",time:"刚刚",favorite:false}
  ]));
 });
 await page.reload();
 await expect(page.getByRole("button",{name:"更多操作：一号店转化率下降分析"})).toBeVisible();
}


test("Figma recent/saved three-dot actions keep demonstration rows in sync",async({page})=>{
 await seedCollections(page);
 const recent=page.locator('[data-chat-collection-preview="recent"]');
 await expect(recent).toBeVisible();
 await recent.getByRole("button",{name:"更多操作：一号店转化率下降分析"}).click();
 await expect(recent.getByRole("menu",{name:"会话操作：一号店转化率下降分析"})).toBeVisible();
 await recent.getByRole("menuitem",{name:"重命名"}).click();
 const rename=recent.getByRole("dialog",{name:"重命名会话"});
 await expect(rename).toBeVisible();
 await rename.getByRole("textbox",{name:"会话名称"}).fill("一号店经营复盘");
 await rename.getByRole("button",{name:"保存"}).click();
 await expect(recent.getByRole("button",{name:"查看会话：一号店经营复盘"})).toBeVisible();

 await recent.getByRole("button",{name:"更多操作：一号店经营复盘"}).click();
 await recent.getByRole("menuitem",{name:"加入收藏会话"}).click();
 await expect(recent.getByText(/已加入收藏会话/)).toBeVisible();
 await page.goto("/shuomi/#/workbench/ai/chat/saved");
 const saved=page.locator('[data-chat-collection-preview="saved"]');
 await expect(saved.getByRole("button",{name:"查看会话：一号店经营复盘"})).toBeVisible();
 await saved.getByRole("button",{name:"更多操作：一号店经营复盘"}).click();
 await saved.getByRole("menuitem",{name:"取消收藏"}).click();
 await expect(saved.getByRole("button",{name:"查看会话：一号店经营复盘"})).toHaveCount(0);
 await page.goto("/shuomi/#/workbench/ai/chat/recent");
 await expect(page.getByRole("button",{name:"查看会话：一号店经营复盘"})).toBeVisible();
 await page.getByRole("button",{name:"更多操作：一号店经营复盘"}).click();
 await page.getByRole("menuitem",{name:"删除会话"}).click();
 const confirmation=page.getByRole("alertdialog",{name:"确认删除会话"});
 await expect(confirmation).toBeVisible();
 await confirmation.getByRole("button",{name:"确认删除"}).click();
 await expect(page.getByRole("button",{name:"查看会话：一号店经营复盘"})).toHaveCount(0);
 await page.reload();
 await expect(page.getByRole("button",{name:"查看会话：一号店经营复盘"})).toHaveCount(0);
});

test("recent/saved action panels inherit light and dark palette",async({page})=>{
 await seedCollections(page);
 // The saved tab must contain an explicitly favorited fixture.
 await page.getByRole("button",{name:"更多操作：一号店转化率下降分析"}).click();
 await page.getByRole("menuitem",{name:"加入收藏会话"}).click();
 await page.goto("/shuomi/#/workbench/ai/chat/saved");
 const root=page.locator('[data-chat-collection-preview="saved"]');
 const toggleLight=page.getByRole("button",{name:"切换浅色主题"});
 if(await toggleLight.isVisible())await toggleLight.click();
 const light=await root.locator('[class*="list"]').first().evaluate(node=>getComputedStyle(node).backgroundColor);
 await expect(root.getByRole("button",{name:/更多操作/}).first()).toBeVisible();
 const toggleDark=page.getByRole("button",{name:"切换深色主题"});
 await toggleDark.click();
 const dark=await root.locator('[class*="list"]').first().evaluate(node=>getComputedStyle(node).backgroundColor);
 expect(light).not.toBe(dark);
});


test("ShuoMi Chat opens composer directly without intro landing or horizontal tabs",async({page})=>{
 await page.setViewportSize({width:1600,height:900});
 await page.goto("/shuomi/#/workbench/ai/chat");
 const composer=page.locator('[data-conversation-composer="stable"]');
 await expect(composer).toBeVisible();
 await expect(page.getByRole("region",{name:"会话入口"})).toHaveCount(0);
 await expect(page.getByRole("navigation",{name:"会话视图"})).toHaveCount(0);
 await expect(composer.getByLabel("描述你的业务目标")).toBeVisible();
 await expect(page.getByRole("complementary",{name:"选择执行方式"})).toBeVisible();
 await expect(page.getByRole("button",{name:"介绍发起任务"})).toBeVisible();
 await expect(page.getByRole("button",{name:"介绍发起项目"})).toBeVisible();
});
test("new chat keeps task and schedule demo inside one conversation and orders task below chat",async({page})=>{
 await page.goto("/shuomi/#/workbench/ai/chat/new");
 const modes=page.getByRole("complementary",{name:"选择执行方式"});
 await expect(modes).toBeVisible();
 const buttons=modes.locator('button[aria-pressed]');
 await expect(buttons).toHaveCount(7);
 await expect(buttons.nth(0)).toContainText("创建会话");
 await expect(buttons.nth(1)).toContainText("发起任务");
 await buttons.nth(1).click();
 await page.getByLabel("描述你的业务目标").fill("核对待审核商品并整理处理方案");
 await page.getByRole("button",{name:"确认任务草案"}).click();
 const inline=page.getByLabel("会话内确认任务");
 await expect(inline).toBeVisible();
 await expect(page.getByRole("dialog",{name:/确认发起任务/})).toHaveCount(0);
 await expect(inline).toContainText("核对待审核商品并整理处理方案");
 await inline.getByRole("button",{name:/^(保存任务草案|确认创建任务)$/}).click();
 await expect(inline).toHaveCount(0);
 const thread=page.getByLabel("聊天记录");
 await expect(thread).toContainText("核对待审核商品并整理处理方案");
 await expect(thread).toContainText("任务中心");
 await page.getByRole("button",{name:"＋ 新建会话"}).click();
 await modes.getByRole("button",{name:"执行定时任务",exact:true}).click();
 await page.getByLabel("描述你的业务目标").fill("每周检查待审核商品");
 await page.getByRole("button",{name:"确认定时计划"}).click();
 const schedule=page.getByLabel("会话内确认任务");
 await schedule.getByRole("button",{name:"查看／调整计划",exact:true}).click();
 await expect(schedule.getByLabel("定时安排")).toBeVisible();
 await expect(page.getByRole("dialog",{name:/确认执行定时任务/})).toHaveCount(0);
 await schedule.getByRole("button",{name:"确认创建定时任务"}).click();
 await expect(thread).toContainText("已保存定时计划到任务中心");
});

test("conversation stays in original composer for all right-hand work modes",async({page})=>{
 await page.goto("/shuomi/#/workbench/ai/chat/new");
 const original=page.url();
 const right=page.getByRole("complementary",{name:"选择执行方式"});
 const area=page.getByRole("region",{name:"新建会话输入区"});
 await expect(right).toBeVisible();
 await right.getByRole("button",{name:"创建会话",exact:true}).click();
 await page.getByLabel("描述你的业务目标").fill("每周汇总商品适配与上传进展");
 await area.getByRole("button",{name:"发送消息"}).click();
 await expect(page.getByRole("region",{name:"会话消息与输入区"})).toBeVisible();
 await expect(right.getByRole("button",{name:"创建会话",exact:true})).toBeVisible();
 await expect(right.getByRole("button",{name:"发起任务",exact:true})).toBeVisible();
 expect(page.url()).toBe(original);
 // Starting a task inside an existing conversation must not discard prior turns.
 await right.getByRole("button",{name:"发起任务",exact:true}).click();
 await page.getByLabel("描述你的业务目标").fill("检查本周刊登异常");
 await page.getByRole("button",{name:"确认任务草案",exact:true}).click();
 await expect(page.getByLabel("会话内确认任务")).toBeVisible();
 await page.getByLabel("会话内确认任务").getByRole("button",{name:/^(保存任务草案|确认创建任务)$/}).click();
 const thread=page.getByLabel("聊天记录");
 await expect(thread).toContainText("每周汇总商品适配与上传进展");
 await expect(thread).toContainText("检查本周刊登异常");
 expect(page.url()).toBe(original);
 // Also use the in-composer project and scheduled-task workflows.
 await right.getByRole("button",{name:"执行定时任务",exact:true}).click();
 await page.getByLabel("描述你的业务目标").fill("每天检查订单");
 await page.getByRole("button",{name:"确认定时计划",exact:true}).click();
 await page.getByLabel("会话内确认任务").getByRole("button",{name:"查看／调整计划",exact:true}).click();
 await expect(page.getByLabel("会话内确认任务").getByLabel("定时安排")).toBeVisible();
 await page.getByLabel("会话内确认任务").getByRole("button",{name:"确认创建定时任务"}).click();
 await expect(thread).toContainText("已保存定时计划到任务中心");
 expect(page.url()).toBe(original);
 await right.getByRole("button",{name:"发起项目",exact:true}).click();
 await page.getByLabel("描述你的业务目标").fill("管理本月商品上新");
 await page.getByRole("button",{name:"生成项目计划",exact:true}).click();
 await page.getByRole("region",{name:"会话内确认任务"}).getByRole("button",{name:"查看／调整计划",exact:true}).click();
  await page.getByRole("button",{name:"修改名称",exact:true}).click();
 await page.getByRole("textbox",{name:"项目名称"}).fill("会话内项目");
 await page.getByLabel("会话内确认任务").getByRole("button",{name:"确认创建项目"}).click();
 await expect(thread).toContainText("会话内项目");
 expect(page.url()).toBe(original);
 for(const [name,action] of [["加入我的知识库","整理知识条目"],["保存为我的技能","生成技能草案"],["加入我的报告","生成报告草案"]]){
  await right.getByRole("button",{name,exact:true}).click();
  await page.getByLabel("描述你的业务目标").fill(name+" 演示主题");
  await page.getByRole("button",{name:action,exact:true}).click();
  await expect(thread).toContainText(name+" 演示主题");
  expect(page.url()).toBe(original);
 }
});

test("seven work modes persist reviewable records without pretending to run an AI service",async({page})=>{
 await page.goto("/shuomi/#/workbench/ai/chat/new");
 const modes=page.getByRole("complementary",{name:"选择执行方式"});
 const input=page.getByLabel("描述你的业务目标");
 const thread=page.getByLabel("聊天记录");
 await modes.getByRole("button",{name:"加入我的知识库",exact:true}).click();
 await input.fill("SHEIN 商品适配规范\n资料原文：商品变体需要核对颜色、尺码和图片匹配，规则以运营人员审核的原始资料为准。");
 await page.getByRole("button",{name:"整理知识条目",exact:true}).click();
 await expect(thread).toContainText("已生成可审核的知识条目交互预览");
 await page.getByRole("button",{name:"查看并修改"}).click();
 const knowledge=page.getByRole("dialog").filter({has:page.getByRole("textbox",{name:"知识名称",exact:true})});
 await expect(knowledge.getByRole("textbox",{name:"知识名称"})).toHaveValue("SHEIN 商品适配规范");
 await expect(knowledge.getByRole("textbox",{name:"知识正文1"})).toHaveValue(/商品变体需要核对颜色/);
 await knowledge.getByRole("textbox",{name:"知识正文1"}).fill("商品变体需核对颜色、尺码和图片匹配；以经审核资料为准。");
 await knowledge.getByRole("button",{name:"确认加入知识库"}).click();
 await page.goto("/shuomi/#/workbench/ai/knowledge/mine");
 await expect(page.getByText("SHEIN 商品适配规范",{exact:true}).first()).toBeVisible();

 await page.goto("/shuomi/#/workbench/ai/chat/new");
 await modes.getByRole("button",{name:"保存为我的技能",exact:true}).click();
 await input.fill("商品图片规格审核");
 await page.getByRole("button",{name:"生成技能草案",exact:true}).click();
 await expect(thread).toContainText("已生成可审核的技能流程交互预览");
 await thread.getByRole("button",{name:"查看并修改"}).last().click();
 await expect(page.getByRole("dialog").filter({has:page.getByRole("textbox",{name:"技能名称",exact:true})}).getByRole("textbox",{name:"技能名称"})).toHaveValue("商品图片规格审核");
 await expect(page.getByRole("dialog").filter({has:page.getByRole("textbox",{name:"技能名称",exact:true})}).getByRole("textbox",{name:"技能输入参数与资源"})).toBeVisible();
 await expect(page.getByRole("dialog").filter({has:page.getByRole("textbox",{name:"技能名称",exact:true})}).getByRole("textbox",{name:"技能输出结构"})).toBeVisible();
 await page.getByRole("button",{name:"确认保存技能"}).click();
 await expect(thread).toContainText("保存技能不会自动运行");

 await modes.getByRole("button",{name:"加入我的报告",exact:true}).click();
 await input.fill("美国站经营表现分析");
 await page.getByRole("button",{name:"生成报告草案",exact:true}).click();
 await expect(thread).toContainText("已生成可审核的报告内容交互预览");
 await thread.getByRole("button",{name:"查看并修改"}).last().click();
 await expect(page.getByRole("dialog").filter({has:page.getByRole("textbox",{name:"报告名称",exact:true})}).getByRole("textbox",{name:"报告名称"})).toHaveValue("美国站经营表现分析");
 await expect.poll(async()=> (await page.getByRole("dialog").filter({has:page.getByRole("textbox",{name:"报告名称",exact:true})}).locator("textarea").evaluateAll(nodes=>nodes.map(node=>(node as HTMLTextAreaElement).value))).join("\n")).toContain("业务数值均为示意，不代表已执行统计");
 await expect(page.getByRole("dialog").filter({has:page.getByRole("textbox",{name:"报告名称",exact:true})}).getByRole("textbox",{name:"数据来源与核验"})).toBeVisible();
 await expect(page.getByRole("dialog").filter({has:page.getByRole("textbox",{name:"报告名称",exact:true})}).getByRole("textbox",{name:"结论与建议"})).toBeVisible();
 await page.getByRole("button",{name:"确认加入报告"}).click();
 await expect(page.getByRole("dialog").filter({has:page.getByRole("button",{name:"确认加入报告"})})).toHaveCount(0);
 await expect(thread).toContainText("已在本次演示中确认加入报告");
 await expect(thread).toContainText("当前为本地演示");
 await page.goto("/shuomi/#/workbench/ai/reports/all");
 const reportRow=page.getByRole("row").filter({hasText:"美国站经营表现分析"}).first();
 await reportRow.getByRole("button",{name:/的更多操作/}).click();
 await page.getByRole("menuitem",{name:"查看报告",exact:true}).click();
 const reportReader=page.getByRole("dialog",{name:"查看报告"});
 await expect(reportReader.getByRole("navigation",{name:"报告章节目录"})).toBeVisible();
 await expect(reportReader.getByText("报告正文",{exact:true})).toBeVisible();
 await expect(reportReader.getByRole("heading",{name:"结论与建议",exact:true})).toBeVisible();
 await expect(reportReader.getByRole("heading",{name:"美国站经营表现分析",exact:true})).toBeVisible();
 const chapterButtons=reportReader.getByRole("navigation",{name:"报告章节目录"}).getByRole("button");
 await expect(chapterButtons.first()).toBeVisible();
 const readerURL=page.url();
 await chapterButtons.last().click();
 await expect(reportReader).toBeVisible();
 await expect(reportReader.locator('section[id^="report-section-"]').last()).toBeInViewport();
 expect(page.url()).toBe(readerURL);
 await expect(reportReader.getByText("来源与说明",{exact:true})).toBeVisible();
 await expect(reportReader.getByRole("button",{name:"下载报告",exact:true})).toBeVisible();
 await reportReader.getByRole("button",{name:"修订报告",exact:true}).click();
 const localReportEditor=page.getByRole("dialog",{name:"修改报告",exact:true});
 await expect(localReportEditor).toBeVisible();
 expect(page.url()).toBe(readerURL);
 await localReportEditor.getByRole("button",{name:"去硕米 Chat 修改",exact:true}).click();
 await expect(page).toHaveURL(/ai\/chat\/new.*resourceEditToken=/);
 await expect(page.locator('[data-edit-reference="report"]')).toContainText("美国站经营表现分析");
 await page.getByRole("button",{name:"查看当前草稿"}).click();
 const reportEditor=page.getByRole("dialog",{name:"报告编辑与审核"});
 await expect(reportEditor.getByRole("textbox",{name:"报告名称"})).toHaveValue("美国站经营表现分析");
 await reportEditor.getByRole("textbox",{name:"分析结果与证据"}).fill("报告正文经人工补充，尚无真实业务指标。");
 await reportEditor.getByRole("button",{name:"确认保存新版本",exact:true}).click();
 await expect(page.getByText(/已保存原报告 · V2/)).toBeVisible();
 await page.goto("/shuomi/#/workbench/ai/reports/all");
 const revisedReportRow=page.getByRole("row").filter({hasText:"美国站经营表现分析"}).first();
 await revisedReportRow.getByRole("button",{name:/的更多操作/}).click();
 await page.getByRole("menuitem",{name:"查看报告",exact:true}).click();
 await expect(page.getByRole("dialog",{name:"查看报告"})).toContainText("报告正文经人工补充");
 await page.getByRole("dialog",{name:"查看报告"}).getByRole("button",{name:"关闭",exact:true}).click();
 await page.goto("/shuomi/#/workbench/ai/chat/new");

 await modes.getByRole("button",{name:"执行定时任务",exact:true}).click();
 await input.fill("每周核对待审核的商品");
 await page.getByRole("button",{name:"确认定时计划",exact:true}).click();
 await page.getByRole("region",{name:"会话内确认任务"}).getByRole("button",{name:"确认创建定时任务"}).click();
 await expect(thread).toContainText("已保存定时计划到任务中心");
 await page.goto("/shuomi/#/workbench/ai/tasks/evaluating");
 const scheduleRow=page.locator('[data-task-state]').filter({hasText:"每周核对待审核的商品"});
 await expect(scheduleRow.getByText("待启动",{exact:true})).toBeVisible();
 const savedPlan=await page.evaluate(()=>JSON.parse(sessionStorage.getItem("shuomi-task-center-clean-v1:SM-ENT-000001:admin")||"[]").find((t:{name:string})=>t.name==="每周核对待审核的商品"));
 expect(savedPlan).toMatchObject({state:"scheduled",paused:true,evaluationRequired:true});
 await expect(scheduleRow.getByRole("button",{name:"查看详情",exact:true})).toBeVisible();
 await scheduleRow.getByRole("button",{name:"查看详情",exact:true}).click();
 await expect(page.getByRole("dialog").getByRole("button",{name:"重新评估",exact:true})).toBeVisible();
});

test("chat keeps the original input docked at the bottom before and after send",async({page})=>{
 await page.setViewportSize({width:1600,height:950});
 await page.goto("/shuomi/#/workbench/ai/chat/new");
 const initialURL=page.url();
 const composer=page.locator('[data-conversation-composer="stable"]');
 const input=composer.getByLabel("描述你的业务目标");
 const right=page.getByRole("complementary",{name:"选择执行方式"});
 const messages=composer.getByLabel("聊天记录");
 await expect(composer).toBeVisible();
 await expect(messages).toBeVisible();
 await expect(input).toBeVisible();
 await expect(right.getByRole("button",{name:"创建会话",exact:true})).toBeVisible();
 // Playwright scrolls the bottom action into view on click. Measure the
 // actual dock geometry relative to its card and document, not viewport scroll.
 const send=composer.getByRole("button",{name:"发送消息",exact:true});
 await send.scrollIntoViewIfNeeded();
 const dockGeometry=()=>input.evaluate(el=>{
  const card=el.closest('[data-conversation-composer="stable"]')!;
  const a=el.getBoundingClientRect(),b=card.getBoundingClientRect();
  return {offset:a.y-b.y,bottom:b.bottom-a.bottom,height:a.height,cardHeight:b.height,cardDocumentY:b.y+window.scrollY};
 });
 const before=await dockGeometry();
 await input.fill("每周汇总商品适配与上传进展");
 await composer.getByRole("button",{name:"发送消息"}).click();
 await expect(messages).toContainText("每周汇总商品适配与上传进展");
 await expect(messages.getByRole("status")).toHaveText("演示对话已继续");
 await expect(page.getByRole("dialog",{name:"演示对话已继续"})).toHaveCount(0);
 await expect(input).toBeVisible();
 await expect(right.getByRole("button",{name:"发起任务",exact:true})).toBeVisible();
 expect(page.url()).toBe(initialURL);
 const after=await dockGeometry();
 for(const key of ["offset","bottom","height","cardHeight","cardDocumentY"] as const)
  expect(Math.abs(after[key]-before[key]),key+": "+JSON.stringify({before,after})).toBeLessThan(3);
 await input.fill("继续核对今天的待补全商品");
 await composer.getByRole("button",{name:"发送消息"}).click();
 await expect(messages).toContainText("继续核对今天的待补全商品");
 expect(page.url()).toBe(initialURL);
 const repeated=await dockGeometry();
 for(const key of ["offset","bottom","height","cardHeight","cardDocumentY"] as const)
  expect(Math.abs(repeated[key]-before[key]),key+": "+JSON.stringify({before,repeated})).toBeLessThan(3);
 await right.getByRole("button",{name:"发起任务",exact:true}).click();
 await input.fill("检查今日异常");
 await composer.getByRole("button",{name:"确认任务草案"}).click();
 await expect(messages.getByLabel("会话内确认任务")).toBeVisible();
 await expect(input).toBeVisible();
 await messages.getByLabel("会话内确认任务").getByRole("button",{name:/^(保存任务草案|确认创建任务)$/}).click();
 await expect(messages).toContainText("检查今日异常");
 expect(page.url()).toBe(initialURL);
 await expect(input).toBeVisible();
});

test("all seven modes offer 介绍 in a centered dialog, leaving selection and input stable",async({page})=>{
 await page.setViewportSize({width:1600,height:950});
 await page.goto("/shuomi/#/workbench/ai/chat");
 const currentURL=page.url();
 const right=page.getByRole("complementary",{name:"选择执行方式"});
 const composer=page.locator('[data-conversation-composer="stable"]');
 const input=composer.getByLabel("描述你的业务目标");
 const original=await input.boundingBox();
 const chatMode=right.getByRole("button",{name:"创建会话",exact:true});
 await expect(chatMode).toHaveAttribute("aria-pressed","true");
 for(const item of [
  {mode:"创建会话",heading:"创建会话有什么作用？"},
  {mode:"发起任务",heading:"发起任务后如何执行？"},
  {mode:"执行定时任务",heading:"定时任务如何运行？"},
  {mode:"发起项目",heading:"发起项目后如何推进？"},
  {mode:"加入我的知识库",heading:"知识库是什么？建好后怎么用？"},
  {mode:"保存为我的技能",heading:"技能是什么？保存后怎么执行？"},
  {mode:"加入我的报告",heading:"报告是什么？生成后去哪查看？"},
 ]){
  await right.getByRole("button",{name:"介绍"+item.mode}).click();
  const guide=page.getByRole("dialog",{name:item.mode+"功能介绍"});
  await expect(guide).toBeVisible();
  await expect(guide.getByRole("heading",{name:item.heading})).toBeVisible();
  await expect(guide).toContainText("使用流程");
  await expect(guide).toContainText("完成后会得到什么");
  await expect(chatMode).toHaveAttribute("aria-pressed","true");
  expect(page.url()).toBe(currentURL);
  await guide.getByRole("button",{name:"关闭功能介绍"}).click();
  await expect(guide).toHaveCount(0);
  await expect(input).toBeVisible();
  const after=await input.boundingBox();
  expect(Math.abs(after!.y-original!.y)).toBeLessThan(3);
 }
 await right.getByRole("button",{name:"发起项目",exact:true}).click();
 await expect(right.getByRole("button",{name:"发起项目",exact:true})).toHaveAttribute("aria-pressed","true");
 await input.fill("创建一个新品开发项目");
 await expect(input).toHaveValue("创建一个新品开发项目");
 expect(page.url()).toBe(currentURL);
});

test("draft 查看 opens concrete outcome previews and keeps task plans in the conversation",async({page})=>{
 await mockOutcomeService(page);
 await page.goto("/shuomi/#/workbench/ai/chat/new");
 const url=page.url();
 const modes=page.getByRole("complementary",{name:"选择执行方式"});
 const composer=page.locator('[data-conversation-composer="stable"]');
 const thread=composer.getByLabel("聊天记录");
 const input=composer.getByLabel("描述你的业务目标");
 for(const entry of [
  {mode:"加入我的知识库",action:"整理知识条目",detail:"查看并修改",topic:"售后规则知识"},
  {mode:"保存为我的技能",action:"生成技能草案",detail:"查看并修改",topic:"图片审核标准"},
  {mode:"加入我的报告",action:"生成报告草案",detail:"查看并修改",topic:"新品利润分析"},
 ]){
  await modes.getByRole("button",{name:entry.mode,exact:true}).click();
  const previewButtons=thread.getByRole("button",{name:entry.detail});
  const previousPreviewCount=await previewButtons.count();
  await input.fill(entry.topic);
  await composer.getByRole("button",{name:entry.action}).click();
  await expect(thread).toContainText(entry.topic);
  // Wait for this iteration\u0027s generated result; do not reopen an earlier draft.
  await expect(previewButtons).toHaveCount(previousPreviewCount+1);
  await previewButtons.last().click();
  const isKnowledge=entry.mode==="加入我的知识库",isSkill=entry.mode==="保存为我的技能";
  const preview=page.getByRole("dialog").filter({has:page.getByRole("textbox",{name:isKnowledge?"知识名称":isSkill?"技能名称":"报告名称",exact:true})});
  await expect(preview).toBeVisible();
  await expect(preview.getByRole("textbox",{name:isKnowledge?"知识名称":isSkill?"技能名称":"报告名称"})).toHaveValue(entry.topic);
  await expect(preview).toContainText("待审核 · 可编辑");
  await expect(preview.getByRole("button",{name:"继续修改",exact:true})).toHaveCount(0);
   if(entry.mode==="加入我的知识库"){
    await expect(preview.getByRole("textbox",{name:"知识名称"})).toBeVisible();
    await expect(preview.getByRole("textbox",{name:"知识正文2"})).toHaveValue(/来源待核验/);
   }
  expect(page.url()).toBe(url);
  await preview.getByRole("button",{name:"关闭成果预览",exact:true}).click();
  await expect(preview).toHaveCount(0);
  await expect(input).toBeVisible();
 }
 for(const entry of [
  {mode:"发起任务",action:"确认任务草案",topic:"复核商品属性",kind:"任务"},
  {mode:"执行定时任务",action:"确认定时计划",topic:"每周检查异常",kind:"定时任务"},
  {mode:"发起项目",action:"生成项目计划",topic:"新品测试项目",kind:"项目"}
 ]){
  await modes.getByRole("button",{name:entry.mode,exact:true}).click();
  await input.fill(entry.topic);
  await composer.getByRole("button",{name:entry.action}).click();
  const confirmation=thread.getByRole("region",{name:"会话内确认任务"});
  await expect(confirmation).toBeVisible();
  if(entry.kind==="项目"){await confirmation.getByRole("button",{name:"查看／调整计划",exact:true}).click();await expect(confirmation.getByLabel("项目执行计划")).toBeVisible();await expect(confirmation).toContainText("执行准备");await confirmation.getByRole("button",{name:"关闭项目规划",exact:true}).click();continue;}
  if(entry.kind==="任务"){await confirmation.getByRole("button",{name:"查看／调整计划",exact:true}).click();await expect(confirmation).toContainText("任务目标");await expect(confirmation.getByRole("textbox",{name:"执行步骤1",exact:true})).toBeVisible();await confirmation.getByRole("button",{name:"关闭任务规划",exact:true}).click();await expect(confirmation).toHaveCount(0);continue;}
  await confirmation.getByRole("button",{name:"查看／调整计划",exact:true}).click();
  await expect(confirmation.getByLabel("定时安排")).toBeVisible();
  await expect(confirmation).toContainText(entry.topic);
  await expect(confirmation).toContainText("执行准备");
  await expect(input).toBeVisible();
  expect(page.url()).toBe(url);
  await confirmation.getByRole("button",{name:"关闭定时规划"}).click();
  await expect(confirmation).toHaveCount(0);
 }
 await modes.getByRole("button",{name:"创建会话",exact:true}).click();
 await input.fill("普通对话不需要草案详情");
 await composer.getByRole("button",{name:"发送消息"}).click();
 await expect(thread).toContainText("普通对话不需要草案详情");
 await expect(thread.getByRole("button",{name:"查看并修改"})).toHaveCount(3);
 await expect(input).toBeVisible();
 expect(page.url()).toBe(url);
});

test("business examples fill complete prompts and create project resource drafts in the original conversation",async({page})=>{
 await page.goto("/shuomi/#/workbench/ai/chat/new");
 const right=page.getByRole("complementary",{name:"选择执行方式"});
 const input=page.getByLabel("描述你的业务目标");
 await right.getByRole("button",{name:"执行定时任务",exact:true}).click();
 await right.getByRole("button",{name:/每周跟踪美国杯子价格/}).click();
 await expect(input).toHaveValue(/每周一09:00/);
 await page.getByRole("button",{name:"确认定时计划",exact:true}).click();
 await page.getByRole("region",{name:"会话内确认任务"}).getByRole("button",{name:"查看／调整计划",exact:true}).click();
 await expect(page.getByLabel("执行频率")).toHaveValue("weekly");
 await page.getByRole("region",{name:"会话内确认任务"}).getByRole("button",{name:"关闭定时规划"}).click();
 await right.getByRole("button",{name:"发起项目",exact:true}).click();
 await right.getByRole("button",{name:/亚马逊T恤商品优化项目/}).click();
 await page.getByRole("button",{name:"生成项目计划",exact:true}).click();
 // Review resource creation before the project exists. The Amazon example needs two skills, not a knowledge base.
 const proposal=page.getByRole("region",{name:"会话内确认任务"});
 await proposal.getByRole("button",{name:"查看／调整计划",exact:true}).click();
  const resourceSection=proposal.getByLabel("关联资源");
 const names=["亚马逊高质量标题技能","亚马逊高转化轮播图技能"];
 await expect(resourceSection.getByText(/^知识库 ·/)).toHaveCount(0);
 await expect(resourceSection.getByRole("button",{name:"选择店铺",exact:true})).toHaveCount(0);
 for(const name of names){
  const line=resourceSection.locator('[class*="projectResourceLine"]').filter({hasText:name});
  if(await line.count()){
   await line.getByRole("button",{name:"AI 创建",exact:true}).click();
   const draft=proposal.getByLabel("AI创建资源草案");
   await expect(draft.getByLabel("资源名称")).toHaveValue(name);
   await expect(draft.getByLabel("草案内容")).not.toHaveValue("");
   await draft.getByRole("button",{name:"确认保存并引用",exact:true}).click();
   await expect(line).toHaveCount(0);
  }
 }
 await expect(resourceSection).toContainText("店铺依赖尚待核对");
 await proposal.getByLabel("项目店铺依赖").selectOption("none");
 await expect(resourceSection).toContainText("当前已选资源已匹配");
 await expect(resourceSection.getByRole("button",{name:"选择店铺",exact:true})).toHaveCount(0);
 await proposal.getByRole("button",{name:"确认创建项目"}).click();
 const thread=page.getByLabel("聊天记录");
 await expect(thread).toContainText("已创建本地演示项目");
 const links=await page.evaluate(()=>JSON.parse(sessionStorage.getItem("shuomi-preview-projects-clean-v1:SM-ENT-000001:admin")||"[]")[0].links);
 expect(links.filter((l:{kind:string})=>l.kind==="skill").map((l:{label:string})=>l.label)).toEqual(expect.arrayContaining(names));
 expect(links.every((l:{id:string})=>Boolean(l.id))).toBe(true);
 await right.getByRole("button",{name:"加入我的报告",exact:true}).click();
 await right.getByRole("button",{name:/美国热门印花元素报告/}).click();
 await page.getByRole("button",{name:"生成报告草案",exact:true}).click();
 await thread.getByRole("button",{name:"查看并修改"}).last().click();
 await page.getByRole("button",{name:"确认加入报告"}).click();
 await expect(page.getByRole("dialog").filter({has:page.getByRole("button",{name:"确认加入报告"})})).toHaveCount(0);
 await expect(thread).toContainText("已在本次演示中确认加入报告");
 const updated=await page.evaluate(()=>JSON.parse(sessionStorage.getItem("shuomi-preview-projects-clean-v1:SM-ENT-000001:admin")||"[]")[0].links);
 expect(updated.map((l:{kind:string})=>l.kind)).toEqual(expect.arrayContaining(["skill","report"]));
});

test("chat actions remain fixed and recent saved conversations restore their messages",async({page})=>{
 await page.goto("/shuomi/#/workbench/ai/chat/new");
 const nav=page.getByRole("navigation",{name:"硕米Chat快捷导航"});
 const input=page.getByLabel("描述你的业务目标");
 for(const name of ["＋ 新建会话","最近","收藏"])await expect(nav.getByRole("button",{name,exact:true})).toBeVisible();
 await expect(page.getByText("前往我的项目",{exact:true})).toHaveCount(0);
 await input.fill("固定导航历史验收");
 await page.getByRole("button",{name:"发送消息",exact:true}).click();
 await nav.getByRole("button",{name:"＋ 新建会话",exact:true}).click();
 await expect(page.getByLabel("聊天记录")).not.toContainText("固定导航历史验收");
 await nav.getByRole("button",{name:"最近",exact:true}).click();
 await expect(page.locator('[data-chat-collection-preview="recent"]')).toBeVisible();
 await nav.getByRole("button",{name:"收藏",exact:true}).isVisible();
 await page.getByRole("button",{name:"更多操作：固定导航历史验收"}).click();
 await page.getByRole("menuitem",{name:"加入收藏会话"}).click();
 await nav.getByRole("button",{name:"收藏",exact:true}).click();
 await expect(page.locator('[data-chat-collection-preview="saved"]')).toBeVisible();
 await page.getByRole("button",{name:"查看会话：固定导航历史验收"}).click();
 await page.getByRole("button",{name:"继续会话",exact:true}).click();
 await expect(page.getByLabel("聊天记录")).toContainText("固定导航历史验收");
 await expect(nav.getByRole("button",{name:"最近",exact:true})).toBeVisible();
});

test("project proposal is clear and creation stays separate from starting",async({page})=>{
 await page.goto("/shuomi/#/workbench/ai/chat/new");
 const modes=page.getByRole("complementary",{name:"选择执行方式"});
 await modes.getByRole("button",{name:"发起项目",exact:true}).click();
 await modes.getByRole("button",{name:/美国市场杯子选品项目/}).click();
 await page.getByRole("button",{name:"生成项目计划",exact:true}).click();
 const proposal=page.getByRole("region",{name:"会话内确认任务"});
 await proposal.getByRole("button",{name:"查看／调整计划",exact:true}).click();
  for(const text of ["项目任务计划","执行准备"])await expect(proposal).toContainText(text);
 await expect(proposal.getByLabel("项目执行计划")).toBeVisible();
 await expect(proposal.getByRole("button",{name:"选择店铺",exact:true})).toHaveCount(0);
 await expect(proposal.getByRole("checkbox")).toHaveCount(0);
 const knowledgeLine=proposal.getByLabel("关联资源").locator('[class*="projectResourceLine"]').filter({hasText:"知识库 · 美国市场杯子品牌"});
 await expect(knowledgeLine).toBeVisible();
 if(await knowledgeLine.getByRole("button",{name:"AI 创建",exact:true}).count()){
  await knowledgeLine.getByRole("button",{name:"AI 创建",exact:true}).click();
  const draft=proposal.getByLabel("AI创建资源草案");
  await expect(draft.getByLabel("资源名称")).toHaveValue("美国市场杯子品牌");
  await expect(draft.getByLabel("草案内容")).not.toHaveValue("");
  await draft.getByRole("button",{name:"确认保存并引用",exact:true}).click();
  await expect(draft).toHaveCount(0);
 }
 await expect(proposal.getByLabel("关联资源")).toContainText("店铺依赖尚待核对");
 await proposal.getByLabel("项目店铺依赖").selectOption("none");
 await expect(proposal.getByLabel("关联资源")).toContainText("当前已选资源已匹配");
 await expect(proposal.getByRole("button",{name:"选择店铺",exact:true})).toHaveCount(0);
 await proposal.getByLabel("项目执行计划").getByRole("listitem").first().getByRole("button",{name:"修改",exact:true}).click();
 await proposal.getByRole("textbox",{name:"任务1名称",exact:true}).fill("核对美国杯子品牌资料");
 await proposal.getByLabel("项目执行计划").getByRole("listitem").first().getByRole("button",{name:"完成",exact:true}).click();
 await expect(proposal.getByLabel("项目执行计划").getByRole("listitem").first()).toContainText("核对美国杯子品牌资料");
 await proposal.getByRole("button",{name:"确认创建项目"}).click();
 const thread=page.getByLabel("聊天记录");
 await expect(thread).toContainText("尚未启动");
 const project=()=>page.evaluate(()=>JSON.parse(sessionStorage.getItem("shuomi-preview-projects-clean-v1:SM-ENT-000001:admin")||"[]")[0]);
 expect((await project()).started).toBe(false);
 expect((await project()).stages[0].title).toBe("核对美国杯子品牌资料");
 expect((await project()).links).toEqual(expect.arrayContaining([expect.objectContaining({kind:"knowledge",label:"美国市场杯子品牌",id:expect.any(String)})]));
 expect((await project()).evaluationRequired).toBe(true);
 await expect(thread.getByRole("button",{name:"启动项目",exact:true})).toHaveCount(0);
 const savedId=(await project()).id;
 await page.goto("/shuomi/#/workbench/ai/projects/mine?preview=1&projectId="+encodeURIComponent(savedId));
 const detail=page.getByRole("dialog",{name:"项目详情"});
 await expect(detail.locator("[data-evaluation-detail]")).toBeVisible();
 await expect(detail.getByRole("button",{name:"重新评估",exact:true})).toBeVisible();
 await detail.getByRole("button",{name:"重新评估",exact:true}).click();
 await expect(detail).not.toContainText("系统尚未接入执行服务");
 await expect.poll(async()=>Boolean((await project()).evaluationAwaitingConfirmation||(await project()).evaluationRequired)).toBe(true);
 expect((await project()).started).toBe(false);
 expect(await page.evaluate(id=>JSON.parse(sessionStorage.getItem("shuomi-task-center-clean-v1:SM-ENT-000001:admin")||"[]").filter((t:{projectId?:string})=>t.projectId===id).length,savedId)).toBe(0);
});

test("maximize expands both Chat panels and restores the header without losing state",async({page})=>{
 await page.setViewportSize({width:1800,height:1200});
 for(const path of ["/workbench/ai/chat","/workbench/ai/chat/new"]){
  await page.goto("/shuomi/#"+path);
  const workspace=page.locator('[data-chat-expanded]');
  const intro=page.locator('[data-chat-page-intro]');
  const thread=page.getByLabel("聊天记录");
  const sidebar=page.getByRole("complementary",{name:"选择执行方式"});
  const nav=page.getByRole("navigation",{name:"硕米Chat快捷导航"});
  const input=page.getByLabel("描述你的业务目标");
  await expect(intro).toBeVisible();
  await nav.getByRole("button",{name:"＋ 新建会话",exact:true}).click();
  await input.fill("最大化验收对话");
  await page.getByRole("button",{name:"发送消息",exact:true}).click();
  await sidebar.getByRole("button",{name:"发起任务",exact:true}).click();
  await input.fill("保留当前输入");
  const before=await thread.evaluate(el=>el.clientHeight);
  const sideBefore=await sidebar.evaluate(el=>el.clientHeight);
  const url=page.url();
  await nav.getByRole("button",{name:"最大化会话",exact:true}).click();
  await expect(workspace).toHaveAttribute("data-chat-expanded","true");
  await expect(intro).toBeHidden();
  expect(await thread.evaluate(el=>el.clientHeight)).toBeGreaterThan(before);
  expect(await sidebar.evaluate(el=>el.clientHeight)).toBeGreaterThan(sideBefore);
  await expect(input).toHaveValue("保留当前输入");
  await expect(thread).toContainText("最大化验收对话");
  await expect(sidebar.getByRole("button",{name:"发起任务",exact:true})).toHaveAttribute("aria-pressed","true");
  await nav.getByRole("button",{name:"还原会话",exact:true}).click();
  await expect(intro).toBeVisible();
  await expect(workspace).toHaveAttribute("data-chat-expanded","false");
  expect(Math.abs(await thread.evaluate(el=>el.clientHeight)-before)).toBeLessThanOrEqual(2);
  await expect(input).toHaveValue("保留当前输入");
  expect(page.url()).toBe(url);
 }
});

test("wide history preview restores the actual work mode and pending project proposal",async({page})=>{
 await page.setViewportSize({width:1800,height:1100});
 await page.goto("/shuomi/#/workbench/ai/chat/new");
 const nav=page.getByRole("navigation",{name:"硕米Chat快捷导航"});
 const modes=page.getByRole("complementary",{name:"选择执行方式"});
 const input=page.getByLabel("描述你的业务目标");
 await nav.getByRole("button",{name:"＋ 新建会话",exact:true}).click();
 await input.fill("历史功能恢复验收");
 await page.getByRole("button",{name:"发送消息",exact:true}).click();
 await modes.getByRole("button",{name:"发起项目",exact:true}).click();
 await modes.getByRole("button",{name:/美国市场杯子选品项目/}).click();
 await page.getByRole("button",{name:"生成项目计划",exact:true}).click();
 const proposal=page.getByRole("region",{name:"会话内确认任务"});
 await proposal.getByRole("button",{name:"查看／调整计划",exact:true}).click();
  await proposal.getByRole("button",{name:"修改名称",exact:true}).click();
 await proposal.getByRole("textbox",{name:"项目名称"}).fill("恢复项目方案");
 await proposal.getByLabel("项目执行计划").getByRole("listitem").first().getByRole("button",{name:"修改",exact:true}).click();
 await proposal.getByRole("textbox",{name:"任务1名称",exact:true}).fill("恢复后的品牌核对任务");
 await expect(proposal).toContainText("执行准备");
 await nav.getByRole("button",{name:"最近",exact:true}).click();
 await page.getByRole("button",{name:"更多操作：历史功能恢复验收"}).click();
 await page.getByRole("menuitem",{name:"加入收藏会话"}).click();
 for(const view of ["最近","收藏"]){
  await nav.getByRole("button",{name:view,exact:true}).click();
  await page.getByRole("button",{name:"查看会话：历史功能恢复验收"}).click();
  const dialog=page.getByRole("dialog",{name:"查看会话演示"});
  await expect(dialog.getByLabel("历史对话内容")).toContainText("历史功能恢复验收");
  await expect(dialog.getByLabel("历史会话信息")).toContainText("发起项目");
  const bounds=await dialog.boundingBox();expect(bounds!.width).toBeGreaterThan(900);expect(bounds!.width).toBeGreaterThan(bounds!.height);
  if(view==="最近")await dialog.getByRole("button",{name:"返回列表"}).click();
  else await dialog.getByRole("button",{name:"继续会话"}).click();
 }
 await expect(modes.getByRole("button",{name:"发起项目",exact:true})).toHaveAttribute("aria-pressed","true");
 if(await proposal.getByRole("button",{name:"查看／调整计划",exact:true}).isVisible())await proposal.getByRole("button",{name:"查看／调整计划",exact:true}).click();
  if(await proposal.getByRole("button",{name:"修改名称",exact:true}).isVisible()){
  await expect(proposal.getByText("恢复项目方案",{exact:true})).toBeVisible();
  await proposal.getByRole("button",{name:"修改名称",exact:true}).click();
 }
 await expect(proposal.getByRole("textbox",{name:"项目名称"})).toHaveValue("恢复项目方案");
 const restoredStep=proposal.getByLabel("项目执行计划").getByRole("listitem").first();
 if(await restoredStep.getByRole("button",{name:"修改",exact:true}).isVisible())await restoredStep.getByRole("button",{name:"修改",exact:true}).click();
 await expect(restoredStep.getByRole("textbox",{name:"任务1名称",exact:true})).toHaveValue("恢复后的品牌核对任务");
 await restoredStep.getByRole("button",{name:"完成",exact:true}).click();
 await expect(restoredStep).toContainText("恢复后的品牌核对任务");
 await expect(proposal.getByRole("button",{name:"确认创建项目"})).toBeVisible();
 await proposal.getByRole("button",{name:"确认创建项目"}).click();
 await expect(page.getByLabel("聊天记录")).toContainText("恢复项目方案");
 await expect(page.getByLabel("聊天记录")).toContainText("已进入评估中");
 await expect(page.getByLabel("聊天记录").getByRole("button",{name:"启动项目",exact:true})).toHaveCount(0);
 await expect(page.getByLabel("聊天记录").getByRole("link",{name:"查看项目",exact:true})).toBeVisible();
});
