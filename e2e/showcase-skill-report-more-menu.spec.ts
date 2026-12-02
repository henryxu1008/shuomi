import {seedSourceBackedWorkbench} from "./helpers/source-backed-workbench";
import {expect,test} from "@playwright/test";
const base="/shuomi/#/workbench";
test.beforeEach(async({page},info)=>{
 if(info.title==="All three resource areas expose archived as the final tab"||info.title==="Knowledge skill and report references prefill distinct Chat prompts")return;
 await seedSourceBackedWorkbench(page);
});
test("My Skills More uses a compact menu and a separate group dialog",async({page})=>{
 await page.goto(base+"/agents/skills/mine");
 const more=page.getByRole("button",{name:/的更多操作/}).first();
 await expect(more).toBeVisible();
 await more.click();
 const menu=page.getByRole("menu");
 await expect(menu).toBeVisible();
 await expect(menu.getByRole("menuitem",{name:"查看技能"})).toBeVisible();
 await expect(menu.getByRole("menuitem",{name:"移动分组"})).toBeVisible();
 await expect(page.getByRole("dialog",{name:"技能更多操作"})).toHaveCount(0);
 await menu.getByRole("menuitem",{name:"移动分组"}).click();
 const move=page.getByRole("dialog",{name:"移动技能分组"});
 await expect(move).toBeVisible();
 await move.getByRole("button",{name:"取消"}).click();
 await more.click();
 await expect(page.getByRole("menu")).toBeVisible();
 await page.getByRole("button",{name:"关闭技能操作菜单"}).click();
 await expect(page.getByRole("menu")).toHaveCount(0);
});
test("My Reports More uses a compact menu and a focused delete dialog",async({page})=>{
 await page.goto(base+"/ai/reports/all");
 const more=page.getByRole("button",{name:/的更多操作/}).first();
 await expect(more).toBeVisible();
 await more.click();
 const menu=page.getByRole("menu");
 await expect(page.getByRole("button",{name:"引用"}).first()).toBeVisible();
 await expect(menu.getByRole("menuitem",{name:"查看报告"})).toBeVisible();
 await expect(menu.getByRole("menuitem",{name:"下载报告"})).toBeVisible();
 await expect(menu.getByRole("menuitem",{name:"修订报告"})).toBeVisible();
 await expect(menu.getByRole("menuitem",{name:"版本记录"})).toBeVisible();
 await expect(page.getByRole("dialog",{name:"报告管理"})).toHaveCount(0);
 await expect(menu.getByRole("menuitem",{name:"移动分组"})).toBeVisible();
 await page.getByRole("menuitem",{name:"归档报告"}).click();
 const removal=page.getByRole("alertdialog",{name:"删除报告确认"});
 await expect(removal).toBeVisible();
 await removal.getByRole("button",{name:"取消"}).click();
 await expect(page.getByRole("alertdialog",{name:"删除报告确认"})).toHaveCount(0);
});

test("Opening report More keeps the full report page visible",async({page})=>{
 await page.goto(base+"/ai/reports/all");
 const heading=page.getByText("全部报告",{exact:true}).first();
 await expect(heading).toBeVisible();
 const more=page.getByRole("button",{name:/的更多操作/}).first();
 await more.click();
 const backdrop=page.getByRole("button",{name:"关闭报告操作菜单"});
 await expect(backdrop).toBeVisible();
 await expect(backdrop).toHaveCSS("background-color","rgba(0, 0, 0, 0)");
 await expect(heading).toBeVisible();
 await expect(page.getByRole("columnheader",{name:"报告名称"})).toBeVisible();
 await page.getByRole("menuitem",{name:"版本记录"}).click();
 await expect(backdrop).toHaveCount(0);
 await expect(page.getByRole("dialog",{name:"报告版本记录"})).toBeVisible();
});

test("Reports includes deleted recycle bin and export is download only",async({page})=>{
 await page.goto(base+"/ai/reports/all");
 const more=page.getByRole("button",{name:/的更多操作/}).first();
 await more.click();
 await page.getByRole("menuitem",{name:"下载报告"}).click();
 const download=page.getByRole("dialog",{name:"下载报告"});
 await expect(download.getByText("PDF（.pdf，直接下载）")).toBeVisible();
 await expect(download.getByRole("button",{name:"下载 PDF"})).toBeVisible();
 await expect(download.getByRole("button",{name:/打印/})).toHaveCount(0);
 await download.getByRole("button",{name:"取消"}).click();
 await page.getByRole("navigation",{name:/分类/}).getByText("已归档",{exact:true}).click();
 await expect(page.getByText("已归档报告",{exact:true})).toBeVisible();
});

test("Report More includes move group and inline create group",async({page})=>{
 await page.goto(base+"/ai/reports/all");
 const more=page.getByRole("button",{name:/的更多操作/}).first();
 await more.click();
 const menu=page.getByRole("menu");
 await expect(menu.getByRole("menuitem",{name:"移动分组"})).toBeVisible();
 await menu.getByRole("menuitem",{name:"移动分组"}).click();
 const dialog=page.getByRole("dialog",{name:"移动报告分组"});
 await expect(dialog.getByRole("combobox",{name:"目标报告分组"})).toBeVisible();
 await expect(dialog.getByRole("textbox",{name:"新报告分组名称"})).toBeVisible();
 await dialog.getByRole("textbox",{name:"新报告分组名称"}).fill("测试报告分组");
 await dialog.getByRole("button",{name:"创建并移动"}).click();
 await expect(dialog).toHaveCount(0);
});
test("Skills move dialog supports creating a group",async({page})=>{
 await page.goto(base+"/agents/skills/mine");
 await page.getByRole("button",{name:/的更多操作/}).first().click();
 await page.getByRole("menuitem",{name:"移动分组"}).click();
 const dialog=page.getByRole("dialog",{name:"移动技能分组"});
 await expect(dialog.getByRole("textbox",{name:"新技能分组名称"})).toBeVisible();
});

test("All three resource areas expose archived as the final tab",async({page})=>{
 for(const [route,tab] of [["/ai/knowledge/mine","已归档"],["/agents/skills/mine","已归档"],["/ai/reports","已归档"]] as const){
  await page.goto(base+route);
  const navigation=page.getByRole("navigation",{name:/分类/});
  await expect(navigation.getByText(tab,{exact:true})).toBeVisible();
 }
});
test("Report archive can be restored from archived tab",async({page})=>{
 await page.goto(base+"/ai/reports");
 const row=page.getByRole("row").filter({has:page.getByRole("button",{name:/的更多操作/})}).first();
 const label=(await row.getByRole("button",{name:/的更多操作/}).getAttribute("aria-label"))!.replace(/的更多操作$/,"");
 await row.getByRole("button",{name:/的更多操作/}).click();
 await page.getByRole("menuitem",{name:"归档报告"}).click();
 await page.getByRole("alertdialog").getByRole("button",{name:"确认归档"}).click();
 await page.getByText("已归档",{exact:true}).first().click();
 const archived=page.getByRole("row").filter({hasText:label.trim()});
 await expect(archived).toBeVisible();
 await archived.getByRole("button",{name:"恢复"}).click();
 await expect(archived).toHaveCount(0);
});

test("Report primary reference opens Chat with an editable prompt",async({page})=>{
 await page.goto(base+"/ai/reports/all");
 await page.getByRole("button",{name:"引用"}).first().click();
 await expect(page.locator("#chat-new-prompt")).toHaveValue(/请引用我的报告《/);
 await expect(page.locator("#chat-new-prompt")).toHaveValue(/我希望你接下来完成：/);
});
test("Knowledge skill and report references prefill distinct Chat prompts",async({page})=>{
 const cases=[
  ["knowledgeMode=reference&knowledgeId=missing&knowledgeName="+encodeURIComponent("美国市场杯子品牌"),"请引用我的知识库《","我的具体需求："],
  ["skillMode=reference&skillName="+encodeURIComponent("亚马逊高质量标题技能"),"请使用我的技能《","我要执行的具体任务："],
  ["reportMode=reference&reportName="+encodeURIComponent("美国热门印花元素报告"),"请引用我的报告《","我希望你接下来完成："]
 ];
 for(const [params,opening,ending] of cases){
  await page.goto(base+"/ai/chat/new?preview=1&"+params);
  const prompt=page.locator("#chat-new-prompt");
  await expect(prompt).toHaveValue(new RegExp(opening));
  await expect(prompt).toHaveValue(new RegExp(ending));
 }
});
