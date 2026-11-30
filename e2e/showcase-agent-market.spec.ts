import { test, expect } from "@playwright/test";
const base = "/shuomi/#/workbench/agents";
test("market shows all eight agents, filters, reset and centered desktop layout", async ({ page }) => {
  await page.setViewportSize({ width: 2560, height: 1440 });
  await page.goto(base + "/market");
  await expect(page.getByRole("heading", { name: "智能体市场", exact: true })).toBeVisible();
  const cards = page.locator('[class*="agentCards"] article');
  await expect(cards).toHaveCount(8);
  const content = await page.locator('[class*="agentMarketReference"]').boundingBox();
  expect(content).not.toBeNull();
  expect(content!.width).toBeLessThanOrEqual(1741);
  expect(content!.x).toBeGreaterThan(250);
  await page.getByRole("button", { name: "商品", exact: true }).click();
  await expect(cards).toHaveCount(1);
  await page.locator('[class*="agentFilters"] input').fill("POD");
  await expect(cards).toHaveCount(0);
  await page.getByRole("button", { name: "重置" }).click();
  await expect(cards).toHaveCount(8);
});
test("market introduction opens and closes a dialog", async ({ page }) => {
  await page.goto(base + "/market");
  await page.getByRole("button", { name: "介绍", exact: true }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
test("my agents model settings opens and closes a dialog", async ({ page }) => {
  await page.goto(base + "/mine");
  await expect(page.getByRole("heading", { name: "我的智能体", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "模型设置", exact: true }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
test("customization has working request and progress entry points", async ({ page }) => {
  await page.goto(base + "/custom");
  await expect(page.getByRole("heading", { name: "智能体定制", exact: true })).toBeVisible();
  await page.getByRole("navigation", { name: "智能体定制页面" }).getByRole("button", { name: "提交需求" }).click();
  await expect(page).toHaveURL(/agents\/custom\/new/);
  await expect(page.getByLabel("需求名称")).toBeVisible();
  await page.getByRole("navigation", { name: "智能体定制页面" }).getByRole("button", { name: "查看进度" }).click();
  await expect(page).toHaveURL(/agents\/custom\/progress/);
});


test("model setting selection is saved in this preview and can be reopened", async ({ page }) => {
  await page.goto(base + "/mine");
  await page.getByRole("button", { name: "模型设置", exact: true }).first().click();
  const modal = page.getByRole("dialog");
  await expect(modal).toContainText("官方模型");
  await expect(modal).toContainText("自定义模型");
  await modal.getByRole("button", { name: /自定义模型/ }).click();
  await expect(modal.getByRole("heading", { name: "自定义模型" })).toBeVisible();
  await modal.getByRole("button", { name: "测试连接" }).click();
  await expect(modal.getByRole("status")).toContainText("请填写");
  await modal.getByRole("textbox", { name: "模型服务商" }).fill("演示供应商");
  await modal.getByRole("textbox", { name: "模型名称" }).fill("demo-model");
  await modal.getByLabel("API Key").fill("demo-key-not-real");
  await modal.getByRole("button", { name: "测试连接" }).click();
  await expect(modal.getByRole("status")).toContainText("尚未连接模型服务");
  await modal.getByRole("button", { name: "保存并启用" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "模型设置", exact: true }).first().click();
  await expect(page.getByRole("dialog").getByRole("button", { name: /自定义模型/ })).toHaveAttribute("aria-pressed", "true");
});
test("customization request requires consent, confirms demo-only save and shows progress", async ({ page }) => {
  await page.goto(base + "/custom/new");
  await page.getByLabel("需求名称").fill("测试智能体需求");
  await page.getByLabel("主要使用场景").selectOption({label:"商品与供应链管理"});
  await page.getByLabel("希望智能体完成什么？").fill("核对商品数据并整理结果");
  await page.getByLabel("联系人", { exact: true }).fill("测试员");
  await page.getByLabel("手机或微信").fill("demo-contact");
  const submit = page.locator("form").getByRole("button", { name: "提交定制需求" });
  await expect(submit).toBeDisabled();
  await page.getByRole("checkbox").check();
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect(page.getByRole("dialog")).toContainText("不会向硕米平台真实提交");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(submit).toBeFocused();
  await submit.click();
  await page.getByRole("dialog").getByRole("button", { name: "取消" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await submit.click();
  await page.getByRole("dialog").getByRole("button", { name: "确认保存演示记录" }).click();
  await expect(page).toHaveURL(/agents\/custom\/progress/);
  await expect(page.getByText("测试智能体需求")).toBeVisible();
  await expect(page.getByText(/本地演示需求/)).toBeVisible();
});
test("intelligent market submenus can be reached via sidebar navigation", async ({ page }) => {
  await page.goto(base + "/market");
  await page.getByRole("link", { name: "我的智能体", exact: true }).click();
  await expect(page).toHaveURL(/agents\/mine/);
  await page.getByRole("link", { name: "智能体定制", exact: true }).click();
  await expect(page).toHaveURL(/agents\/custom$/);
  await page.getByRole("navigation", { name: "智能体定制页面" }).getByRole("button", { name: "查看进度" }).click();
  await expect(page).toHaveURL(/agents\/custom\/progress/);
});
test("market cards and customization page do not overflow the desktop viewport", async ({ page }) => {
  for (const route of ["/market", "/mine", "/custom", "/custom/new", "/custom/progress"]) {
    await page.setViewportSize({ width: 2560, height: 1440 });
    await page.goto(base + route);
    const dimensions = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
    expect(dimensions.scroll, route).toBeLessThanOrEqual(dimensions.client + 2);
  }
});

test("enter use opens Figma-based skill, knowledge and image configuration without creating a real task",async({page})=>{
 await page.goto(base+"/mine");
 await expect(page.getByRole("button",{name:"进入使用"}).first()).toBeVisible();
 // Initialize the rebuilt workspace first, then append a current-member skill without replacing its existing records.
 await page.getByRole("button",{name:"进入使用"}).first().click();
 const dialog=page.getByRole("dialog",{name:"商品优化智能体"});
 await expect(dialog).toContainText("步骤 1 · 选择技能（可选）");
 await expect(dialog).toContainText("步骤 2 · 选择知识库（可选）");
 await expect(dialog).toContainText("步骤 3 · 配置图片优化（按需）");
 await dialog.getByRole("button",{name:"选择技能"}).click();
 const skillPicker=page.getByRole("dialog",{name:"选择技能"});
 await expect(skillPicker.getByRole("checkbox",{name:"价格库存及商品适配复核技能（重建演示）"})).toBeVisible();
 await page.evaluate(()=>{const key="shuomi-preview-personal-skills-clean-v1";const rows=JSON.parse(sessionStorage.getItem(key)||"[]");sessionStorage.setItem(key,JSON.stringify([...rows,{id:"e2e-title-skill",name:"商品标题规范优化",description:"当前账号已保存的个人标题优化技能"}]));});
 await skillPicker.getByRole("button",{name:"刷新列表"}).click();
 await expect(skillPicker.getByRole("checkbox",{name:"商品标题规范优化"})).toBeVisible();
 await skillPicker.getByRole("checkbox",{name:"商品标题规范优化"}).check();
 await skillPicker.getByRole("button",{name:"完成选择"}).click();
 await dialog.getByRole("button",{name:"选择知识库"}).click();
 const knowledgePicker=page.getByRole("dialog",{name:"选择知识库"});
 await expect(knowledgePicker).toContainText("当前展示站点尚未连接正式知识库服务");
 await expect(knowledgePicker.getByRole("checkbox",{name:"商品价格库存与刊登审核规范（重建演示）"})).toBeVisible();
 await knowledgePicker.getByRole("button",{name:"确认选择"}).click();
 await dialog.getByRole("button",{name:"开启"}).click();
 await dialog.getByRole("button",{name:"保存为模板"}).click();
 await expect(dialog.getByRole("status")).toContainText("请先配置图片处理范围与要求");
 await dialog.getByRole("button",{name:"设置",exact:true}).click();
 const imageSettings=page.getByRole("dialog",{name:"AI图片优化设置"});
 await expect(imageSettings).toContainText("共用视觉素材");
 await expect(imageSettings).toContainText("优化方式");
 await expect(imageSettings).toContainText("图片策略");
 await expect(imageSettings).toContainText("配置对象");
 await expect(imageSettings).toContainText("共用来源");
 // Official task examples are only rendered when the official plan is selected.
 await imageSettings.getByRole("button",{name:/^官方方案/}).click();
 await imageSettings.getByRole("button",{name:"清空"}).click();
 await expect(imageSettings.getByRole("checkbox",{name:"主图第1张"})).not.toBeChecked();
 await imageSettings.getByRole("button",{name:"全选"}).click();
 await expect(imageSettings.getByRole("checkbox",{name:"主图第1张"})).toBeChecked();
 // Shared visual assets follow the selected shared source, not the configuration tab.
 await imageSettings.getByRole("button",{name:/以详情图为准/}).click();
 await expect(imageSettings.getByRole("checkbox",{name:"详情图第3张"})).toBeChecked();
 await expect(imageSettings.getByRole("button",{name:"查看详情图第1张示例"})).toContainText("核心购买理由");
 await imageSettings.getByRole("checkbox",{name:"详情图第3张"}).uncheck();
 await expect(imageSettings.getByRole("button",{name:/共用视觉素材/})).toHaveAttribute("aria-pressed","true");
 await imageSettings.getByRole("button",{name:/以主图为准/}).click();
 await expect(imageSettings.getByRole("checkbox",{name:"主图第3张"})).not.toBeChecked();
 await expect(imageSettings.getByRole("button",{name:"查看主图第1张示例"})).toContainText("商品识别主图");
 await imageSettings.getByRole("button",{name:"全选"}).click();
 await imageSettings.getByRole("button",{name:"自定义指令"}).click();
 await imageSettings.getByRole("button",{name:"删除"}).last().click();
 await imageSettings.getByRole("combobox",{name:"任务 1 图片位置"}).selectOption("1");
 await imageSettings.getByRole("textbox",{name:"任务 1 优化要求"}).fill("只优化主图，不修改商品规格");
 await imageSettings.getByRole("button",{name:"确认选择"}).click();
 await expect(imageSettings).toHaveCount(0);
 await dialog.getByRole("button",{name:"预览优化范围"}).click();
 await expect(dialog.getByRole("status")).toContainText("商品标题规范优化");
 await dialog.getByRole("button",{name:"保存为模板"}).click();
 const saveName=page.getByRole("dialog",{name:"保存智能体模板"});
 await saveName.getByRole("textbox",{name:"模板名称"}).fill("商品优化示例模板");
 await saveName.getByRole("button",{name:"保存模板"}).click();
 await expect(dialog).toHaveCount(0);
 await expect(page.getByRole("status")).toContainText("已保存为模板");
 await page.getByRole("button",{name:"进入使用"}).first().click();
 const reopened=page.getByRole("dialog",{name:"商品优化智能体"});
 await expect(reopened).toContainText("已启用 1 项");
 await reopened.getByRole("button",{name:"选择知识库"}).click();
 await expect(page.getByRole("dialog",{name:"选择知识库"})).toContainText("当前展示站点尚未连接正式知识库服务");
 await page.getByRole("dialog",{name:"选择知识库"}).getByRole("button",{name:"取消"}).click();
 await reopened.getByRole("button",{name:"查看模板"}).click();
 const templates=page.getByRole("dialog",{name:"模板管理"});
 await expect(templates).toContainText("商品优化示例模板");
 await templates.getByRole("button",{name:"重命名"}).click();
 await templates.getByRole("textbox",{name:"重命名模板"}).fill("已修改商品优化模板");
 await templates.getByRole("button",{name:"保存",exact:true}).click();
 await expect(templates).toContainText("已修改商品优化模板");
 // Built-in and user-created templates both expose "查看配置".
 // Scope to the renamed user template instead of relying on document order.
 const renamedTemplate=templates.locator("article").filter({hasText:"已修改商品优化模板"});
 await expect(renamedTemplate).toHaveCount(1);
 await renamedTemplate.getByRole("button",{name:"查看配置",exact:true}).click();
 await expect(templates.getByRole("region",{name:"配置详情：已修改商品优化模板"})).toContainText("商品标题规范优化");
 await templates.getByRole("button",{name:"关闭",exact:true}).click();
 await expect(reopened.getByRole("status")).toContainText("商品标题规范优化");
 await page.keyboard.press("Escape");
 await page.getByRole("button",{name:"进入使用"}).last().click();
 const pod=page.getByRole("dialog",{name:"POD刊登智能体"});
 await expect(pod).toContainText("步骤 4 · 贴图素材");
 await expect(pod).toContainText("步骤 5 · 生成数量");
 await pod.getByRole("button",{name:/混合模式/}).click();
 const hybrid=page.getByRole("dialog",{name:"混合模式设置"});
 await expect(hybrid.getByLabel("共用视觉素材同步应用对象")).toContainText("主图 ✓");
 await expect(hybrid.getByLabel("共用视觉素材同步应用对象")).toContainText("详情图 ✓");
 await expect(hybrid.getByText("最终图片编排 · 主图及详情图共用")).toBeVisible();
 await expect(hybrid.getByRole("button",{name:"添加第 1 张图片"})).toBeVisible();
 await hybrid.getByRole("button",{name:"添加第 1 张图片"}).click();
 const addImage=page.getByRole("dialog",{name:"添加图片"});
 await expect(addImage).toContainText("预设指令AI重构");
 await expect(addImage.getByLabel("图片来源").getByRole("button")).toHaveCount(4);
 await expect(addImage.getByText("图片位置自动匹配")).toBeVisible();
 await expect(addImage.getByRole("button",{name:"确认应用"})).toBeDisabled();
 await addImage.getByRole("button",{name:"预设指令AI重构"}).click();
 await expect(addImage.getByLabel("预设指令设计图示例").getByRole("button")).toHaveCount(8);
 await expect(addImage.getByRole("img",{name:"商品识别主图设计图示例"})).toBeVisible();
 await addImage.getByRole("button",{name:/01 · 商品识别主图/}).click();
 await expect(hybrid).toBeVisible();
 await hybrid.getByRole("button",{name:"保存组合"}).click();
 await expect(hybrid).toHaveCount(0);
 await pod.getByRole("button",{name:/图片裂变模式/}).click();
 const split=page.getByRole("dialog",{name:"图片裂变模式"});
 await split.getByRole("button",{name:"大胆裂变"}).click();
 await split.getByRole("button",{name:/上传图片 \/ 从素材库选择/}).click();
 await page.getByRole("dialog",{name:"选择参考素材"}).getByRole("button",{name:/本地上传/}).click();
 await split.locator('input[type="file"]').setInputFiles({name:"pod-reference.png",mimeType:"image/png",buffer:Buffer.from("reference")});
 await split.getByRole("button",{name:"保存配置"}).click();
 await expect(split).toHaveCount(0);
 await pod.getByRole("button",{name:"增加生成数量"}).click();
 await pod.getByRole("button",{name:"预览配置"}).click();
 await expect(pod.getByRole("status")).toContainText("4 个");
 await page.keyboard.press("Escape");
 await expect(page.getByRole("dialog")).toHaveCount(0);
});


test("My Agents model and Enter Use dialogs are viewport-centered on desktop and mobile",async({page})=>{
 for(const viewport of [{width:1440,height:900},{width:2560,height:1440},{width:390,height:844}]){
  await page.setViewportSize(viewport);
  await page.goto(base+"/mine");
  const centered=async()=>{
   const modal=page.getByRole("dialog");
   await expect(modal).toBeVisible();
   const box=await modal.boundingBox();
   expect(box).not.toBeNull();
   expect(Math.abs(box!.x+box!.width/2-viewport.width/2),"horizontal center").toBeLessThanOrEqual(3);
   const centerOffset=box!.y+box!.height/2-viewport.height/2;
   expect(Math.abs(centerOffset),"vertical center offset: "+centerOffset+"px; y="+box!.y+"; height="+box!.height+"; viewport="+viewport.height).toBeLessThanOrEqual(3);
   expect(box!.x).toBeGreaterThanOrEqual(8);
   expect(box!.y).toBeGreaterThanOrEqual(8);
   expect(box!.x+box!.width).toBeLessThanOrEqual(viewport.width-8);
   expect(box!.y+box!.height).toBeLessThanOrEqual(viewport.height-8);
  };
  await page.getByRole("button",{name:"模型设置"}).first().click();
  await centered();
  await page.getByRole("dialog").getByRole("button",{name:/自定义模型/}).click();
  await centered();
  await page.keyboard.press("Escape");
  await page.getByRole("button",{name:"进入使用"}).first().click();
  await centered();
  await page.keyboard.press("Escape");
  await page.getByRole("button",{name:"进入使用"}).last().click();
  await centered();
  await page.keyboard.press("Escape");
 }
});

test("POD image, material and language subdialogs match Figma and preserve configuration",async({page})=>{
 await page.goto(base+"/mine");
 await page.getByRole("button",{name:"进入使用"}).last().click();
 const pod=page.getByRole("dialog",{name:"POD刊登智能体"});
 await pod.getByRole("button",{name:/AI重构模式/}).click();
 const ai=page.getByRole("dialog",{name:"AI重构图片设置"});
 await ai.getByRole("button",{name:"分别优化"}).click();
 await ai.getByRole("button",{name:/语言：已关闭/}).click();
 const language=page.getByRole("dialog",{name:"选择生图语言"});
 await expect(language).toContainText("选择生图语言");
 await language.getByRole("button",{name:"英语",exact:true}).click();
 await expect(ai).toBeVisible();
 await ai.getByRole("button",{name:/背景：已关闭/}).click();
 const background=page.getByRole("dialog",{name:"统一图片底色"});
 await background.getByRole("button",{name:"白色背景",exact:true}).click();
 await background.getByRole("button",{name:"确认选择"}).click();
 await expect(ai).toBeVisible();
 await ai.getByRole("button",{name:"确认选择"}).click();
 await expect(ai).toHaveCount(0);
 await pod.getByRole("button",{name:/自定义指令模式/}).click();
 const custom=page.getByRole("dialog",{name:"自定义指令模式"});
 await custom.getByRole("textbox",{name:"生成指令"}).fill("透明背景的简洁印花，适合胸前印刷");
 await custom.getByRole("button",{name:"保存配置"}).click();
 await pod.getByRole("button",{name:"保存为模板"}).click();
 const podName=page.getByRole("dialog",{name:"保存智能体模板"});
 await podName.getByRole("textbox",{name:"模板名称"}).fill("POD演示模板");
 await podName.getByRole("button",{name:"保存模板"}).click();
 await expect(pod).toHaveCount(0);
 await page.getByRole("button",{name:"进入使用"}).last().click();
 await expect(page.getByRole("dialog",{name:"POD刊登智能体"})).toContainText("自定义指令已填写");
});

test("POD hybrid editing supports direct drag sorting, source selection and restore",async({page})=>{
 await page.goto(base+"/mine");
 await page.getByRole("button",{name:"进入使用"}).last().click();
 const pod=page.getByRole("dialog",{name:"POD刊登智能体"});
 await pod.getByRole("button",{name:/混合模式/}).click();
 const hybrid=page.getByRole("dialog",{name:"混合模式设置"});
 await hybrid.getByRole("button",{name:"添加第 1 张图片"}).click();
 const addFirst=page.getByRole("dialog",{name:"添加图片"});
 await addFirst.getByRole("button",{name:"预设指令AI重构"}).click();
 await expect(addFirst.getByRole("button",{name:"官方图片",exact:true})).toHaveCount(0);
 await expect(addFirst.getByRole("button",{name:"AI 渲染图片",exact:true})).toHaveCount(0);
 await expect(addFirst.getByLabel("预设指令设计图示例").getByRole("button")).toHaveCount(8);
 await addFirst.getByRole("button",{name:"01 · 商品识别主图"}).click();
 await expect(hybrid).toBeVisible();
 await hybrid.getByRole("button",{name:"添加第 2 张图片"}).click();
 const addSecond=page.getByRole("dialog",{name:"添加图片"});
 await addSecond.getByRole("button",{name:"预设指令AI重构"}).click();
 await addSecond.getByRole("button",{name:"02 · 核心购买理由"}).click();
 await expect(hybrid).toBeVisible();
 await expect(hybrid.getByRole("button",{name:"智能排序"})).toHaveCount(0);
 await expect(hybrid.getByRole("button",{name:"多选调整"})).toHaveCount(0);
 const first=hybrid.getByLabel("图片位置 1").first();
 const second=hybrid.getByLabel("图片位置 2").first();
 await expect(first).toContainText("AI·商品识别主图");
 await expect(second).toContainText("AI·");
 await first.dragTo(second);
 await expect(hybrid.getByLabel("图片位置 1").first()).toContainText("AI·");
 await expect(hybrid.getByLabel("图片位置 2").first()).toContainText("AI·商品识别主图");
 await expect(hybrid.getByRole("button",{name:/调整第 [0-9]+ 张图片/})).toHaveCount(0);
 await hybrid.getByRole("button",{name:"添加第 2 张图片"}).click();
 const replaceImage=page.getByRole("dialog",{name:"添加图片"});
 await expect(replaceImage.getByRole("button",{name:"移除第 2 张图片"})).toBeVisible();
 await replaceImage.getByRole("button",{name:"取消"}).click();
 await hybrid.getByLabel("图片位置 2").first().dragTo(hybrid.getByLabel("图片位置 1").first());
 await expect(hybrid.getByLabel("图片位置 1").first()).toContainText("AI·商品识别主图");
 await hybrid.getByRole("button",{name:"恢复上次顺序"}).click();
 const restore=page.getByRole("dialog",{name:"恢复上次顺序？"});
 await expect(restore).toContainText("恢复上次顺序？");
 await restore.getByRole("button",{name:"确认选择"}).click();
 await expect(hybrid).toBeVisible();
 await hybrid.getByRole("button",{name:"保存组合"}).click();
 await expect(hybrid).toHaveCount(0);
 await expect(pod).toBeVisible();
});

test("POD Figma listing workflow uses store selection, nested product picker and honest execution guard",async({page})=>{
 await page.goto(base+"/mine");
 await page.getByRole("button",{name:"进入使用"}).last().click();
 const pod=page.getByRole("dialog",{name:"POD刊登智能体"});
 await pod.getByRole("button",{name:"创建POD刊登任务"}).click();
 const task=page.getByRole("dialog",{name:"创建 POD 刊登任务"});
 await expect(task).toContainText("步骤 1 · 选择刊登店铺");
 await expect(task).toContainText("步骤 2 · 选择商品");
 await task.getByRole("button",{name:/从我的选品选择/}).click();
 const picker=page.getByRole("dialog",{name:"选择POD商品"});
 await expect(picker).toContainText("我的选品接口尚未接入");
 await expect(picker.getByRole("checkbox")).toHaveCount(0);
 await picker.getByRole("button",{name:"取消"}).click();
 await expect(picker).toHaveCount(0);
 await task.getByRole("button",{name:"突出POD设计"}).click();
 await expect(task.getByRole("textbox",{name:"刊登补充要求"})).toHaveValue("突出POD设计");
 await task.getByRole("button",{name:"生成刊登方案"}).click();
 await expect(task.getByRole("status")).toContainText("请先选择有有效服务期");
 await task.getByRole("button",{name:"查看 POD 模板配置"}).click();
 await expect(task).toHaveCount(0);
 await expect(pod.getByRole("button",{name:"保存为模板"})).toBeVisible();
});
test("product optimizer knowledge picker opens its Figma second-level selector",async({page})=>{
 await page.goto(base+"/mine");
 await page.getByRole("button",{name:"进入使用"}).first().click();
 const product=page.getByRole("dialog",{name:"商品优化智能体"});
 await product.getByRole("button",{name:"选择知识库"}).click();
 await expect(page.getByRole("dialog",{name:"选择知识库"})).toBeVisible();
});


test("my agents header and both card columns match the user-marked Vuexy filter surface",async({page})=>{
 await page.setViewportSize({width:1700,height:900});
 await page.goto(base+"/mine");
 const dark=page.getByRole("button",{name:"切换深色主题"});
 if(await dark.isVisible())await dark.click();
 const root=page.locator('[class*="agentsPreview"]');
 const toolbar=root.locator('[class*="agentMineToolbar"]');
 const header=root.locator('header').first();
 const sections=root.locator('[class*="agentMine"] > article > section');
 const asides=root.locator('[class*="agentMine"] > article > aside');
 await expect(toolbar).toBeVisible();
 await expect(sections).toHaveCount(2);
 await expect(asides).toHaveCount(2);
 for(const item of [header,...await sections.all(),...await asides.all()]){
  const background=await item.evaluate(el=>getComputedStyle(el).backgroundColor);
  expect(background).toBe("rgb(47, 51, 73)");
 }
 const light=page.getByRole("button",{name:"切换浅色主题"});
 if(await light.isVisible())await light.click();
 for(const item of [header,...await sections.all(),...await asides.all()]){
  const background=await item.evaluate(el=>getComputedStyle(el).backgroundColor);
  expect(background).toBe("rgb(255, 255, 255)");
 }
});
test("POD assistant keeps generated images and copied prompts inside chat with image zoom",async({page,context})=>{
 await context.grantPermissions(["clipboard-read","clipboard-write"]);
 await page.goto(base+"/mine");
 await page.getByRole("button",{name:"进入使用"}).last().click();
 const pod=page.getByRole("dialog",{name:"POD刊登智能体"});
 const chat=pod.getByRole("log",{name:"POD助手聊天记录"});
 const draft=pod.getByRole("textbox",{name:"POD助手补充要求"});
 await expect(chat).toBeVisible();
 await draft.fill("111");
 await pod.getByRole("button",{name:"生成印花图（演示）"}).click();
 await expect(chat.locator('[data-pod-message="artwork"]')).toHaveCount(1);
 await expect(chat.getByRole("img",{name:/本地示意印花图/})).toBeVisible();
 await expect(pod.locator('[class*="podArtworkPreview"]')).toHaveCount(0);
 await chat.getByRole("button",{name:/放大印花图/}).click();
 const zoom=pod.getByRole("dialog",{name:"POD图片放大预览"});
 await expect(zoom.getByRole("img",{name:"本地演示印花图"})).toBeVisible();
 await zoom.getByRole("button",{name:"关闭图片预览"}).click();
 await expect(zoom).toHaveCount(0);
 await expect(chat.getByRole("img",{name:/本地示意印花图/})).toBeVisible();
 await chat.getByRole("button",{name:"加入我的素材库"}).click();
 await expect(chat.getByRole("button",{name:"已加入我的素材库"})).toBeDisabled();
 await chat.getByRole("button",{name:"重新设计"}).click();
 await expect(draft).toHaveValue("111");
 await pod.getByLabel("上传POD印花参考图").setInputFiles({
  name:"reference.png",mimeType:"image/png",
  buffer:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9oO3Vd0AAAAASUVORK5CYII=","base64")
 });
 await expect(chat.locator('[data-pod-message="reference"]')).toHaveCount(1);
 await pod.getByRole("button",{name:"整理图片指令"}).click();
 const prompt=chat.locator('[data-pod-message="prompt"]');
 await expect(prompt).toHaveCount(1);
 await expect(prompt).toContainText("111");
 await prompt.getByRole("button",{name:"复制指令"}).click();
 await expect(pod.getByRole("status")).toContainText("指令已复制");
 expect(await page.evaluate(()=>navigator.clipboard.readText())).toBe("111");
 await prompt.getByRole("button",{name:"继续编辑"}).click();
 await expect(draft).toHaveValue("111");
 await prompt.getByRole("button",{name:"应用到步骤 4"}).click();
 await expect(pod.getByRole("status")).toContainText("已将指令应用");
 await expect(chat.locator('[data-pod-message="artwork"]')).toHaveCount(1);
});

test("POD conversation and prompt editor grow together to the bottom of the assistant panel",async({page})=>{
 for(const viewport of [{width:1440,height:900},{width:2560,height:1440},{width:720,height:900}]){
  await page.setViewportSize(viewport);
  await page.goto(base+"/mine");
  await page.getByRole("button",{name:"进入使用"}).last().click();
  const dialog=page.getByRole("dialog",{name:"POD刊登智能体"});
  const assistant=dialog.locator('aside[class*="useHelp"]');
  const thread=dialog.getByRole("log",{name:"POD助手聊天记录"});
  const input=dialog.getByRole("textbox",{name:"POD助手补充要求"});
  const actions=assistant.locator('[class*="podChatComposer"] [class*="podHelpActions"]');
  const [panelBox,threadBox,inputBox,actionsBox]=await Promise.all([assistant.boundingBox(),thread.boundingBox(),input.boundingBox(),actions.boundingBox()]);
  for(const box of [panelBox,threadBox,inputBox,actionsBox])expect(box).not.toBeNull();
  expect(threadBox!.width).toBeGreaterThan(200);
  expect(Math.abs(threadBox!.x-inputBox!.x)).toBeLessThan(4);
  expect(Math.abs(threadBox!.width-inputBox!.width)).toBeLessThan(20);
  expect(threadBox!.y+threadBox!.height).toBeLessThan(inputBox!.y);
  expect(inputBox!.y+inputBox!.height).toBeLessThanOrEqual(actionsBox!.y+2);
  expect(actionsBox!.y+actionsBox!.height).toBeLessThanOrEqual(panelBox!.y+panelBox!.height+2);
  if(viewport.width>820){
   expect(threadBox!.height).toBeGreaterThanOrEqual(245);
   expect(inputBox!.height).toBeGreaterThan(165);
   // The lower editor and controls actually occupy the assistant's available height.
   expect(panelBox!.y+panelBox!.height-(actionsBox!.y+actionsBox!.height)).toBeLessThan(115);
  }else{
   expect(inputBox!.height).toBeGreaterThanOrEqual(158);
  }
  await dialog.getByRole("button",{name:"生成印花图（演示）"}).scrollIntoViewIfNeeded();
  await expect(dialog.getByRole("button",{name:"整理图片指令"})).toBeVisible();
  await page.keyboard.press("Escape");
 }
});
