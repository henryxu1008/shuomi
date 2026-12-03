import {expect,test} from "@playwright/test";
import {seedSourceBackedWorkbench} from "./helpers/source-backed-workbench";

const root="/shuomi/#/workbench";
const scope="SM-ENT-000001:admin";
test.beforeEach(async({page})=>{await seedSourceBackedWorkbench(page);});

async function editInChat(page:import("@playwright/test").Page,kind:"knowledge"|"skill"|"report",request:string){
 await expect(page).toHaveURL(/ai\/chat\/new.*resourceEditToken=/);
 const ref=page.locator('[data-edit-reference="'+kind+'"]');
 await expect(ref).toBeVisible();
 await expect(ref).toContainText("V1");
 await expect(page.getByText("修改上下文",{exact:true})).toBeVisible();
 await expect(page.getByText("确认后保存新版本",{exact:true})).toBeVisible();
 await expect(page.getByRole("dialog",{name:"编辑知识内容"})).toHaveCount(0);
 await expect(page.getByRole("dialog",{name:"编辑技能内容"})).toHaveCount(0);
 await expect(page.getByRole("dialog",{name:"修改报告"})).toHaveCount(0);
 await page.locator("#chat-new-prompt").fill(request);
 await page.getByRole("button",{name:"发送修改要求",exact:true}).click();
 await expect(page.getByText("已保留完整原稿和本次修改要求。当前为本地交互演示，未调用 AI 生成服务；请打开草稿手动调整后确认保存。")).toBeVisible();
 await page.getByRole("button",{name:"查看并修改"}).last().click();
}

test("My Knowledge edits the exact referenced V1 in normal Chat, then stores V2 without a duplicate",async({page})=>{
 await page.goto(root+"/ai/knowledge/mine");
 const before=await page.evaluate(scope=>JSON.parse(sessionStorage.getItem("shuomi-showcase-knowledge-groups-clean-v1:"+scope)||"{}").items.map((r:{id:string;version?:number})=>({id:r.id,version:r.version||1})) as Array<{id:string;version:number}>,scope);
 await page.getByRole("button",{name:/的更多操作/}).first().click();
 await page.getByRole("menuitem",{name:"编辑知识",exact:true}).click();
 await editInChat(page,"knowledge","请更新这份知识库的正文，保留来源信息和原有适用范围。");
 const editor=page.getByRole("dialog",{name:"知识条目编辑与审核"});
 await expect(editor).toBeVisible();
 // A no-op must never be presented as a successful V2.
 await editor.getByRole("button",{name:"确认保存新版本"}).click();
 await expect(editor.getByText("内容未发生变化，未生成新版本")).toBeVisible();
 await editor.getByRole("textbox",{name:"知识正文1"}).fill("更新后的运营检查说明：每一条结论必须与可读取的业务记录对应，执行前重新核对规则和授权。");
 await editor.getByRole("button",{name:"确认保存新版本"}).click();
 await expect(page.getByText(/已保存原知识库 · V2/)).toBeVisible();
 const after=await page.evaluate(scope=>JSON.parse(sessionStorage.getItem("shuomi-showcase-knowledge-groups-clean-v1:"+scope)||"{}").items.map((r:{id:string;version?:number})=>({id:r.id,version:r.version||1})) as Array<{id:string;version:number}>,scope);
 expect(after.map(x=>x.id).sort()).toEqual(before.map(x=>x.id).sort());
 const oldById=new Map(before.map(x=>[x.id,x.version]));
 expect(after.filter(x=>x.version!==oldById.get(x.id)).map(x=>x.version)).toEqual([2]);
});

test("My Skills edits from the More menu in Chat and saves a new version of the same skill",async({page})=>{
 await page.goto(root+"/agents/skills/mine");
 const before=await page.evaluate(scope=>JSON.parse(sessionStorage.getItem("shuomi-preview-personal-skills-clean-v1")||"[]").map((r:{id:string;version?:number})=>({id:r.id,version:r.version||1})) as Array<{id:string;version:number}>,scope);
 await page.getByRole("button",{name:/的更多操作/}).first().click();
 await page.getByRole("menuitem",{name:"编辑技能",exact:true}).click();
 await editInChat(page,"skill","请完善技能的验收规则，其他输入输出及执行边界不要修改。");
 const editor=page.getByRole("dialog",{name:"技能定义编辑与审核"});
 await expect(editor).toBeVisible();
 await editor.getByRole("textbox",{name:"技能验收规则"}).fill("必须验证输入来源、逐步骤执行记录和输出字段；人工未确认时不能自动发布商品。");
 await editor.getByRole("button",{name:"确认保存新版本"}).click();
 await expect(page.getByText(/已保存原技能 · V2/)).toBeVisible();
 const after=await page.evaluate(scope=>JSON.parse(sessionStorage.getItem("shuomi-preview-personal-skills-clean-v1")||"[]").map((r:{id:string;version?:number})=>({id:r.id,version:r.version||1})) as Array<{id:string;version:number}>,scope);
 expect(after.map(x=>x.id).sort()).toEqual(before.map(x=>x.id).sort());
 const oldById=new Map(before.map(x=>[x.id,x.version]));
 expect(after.filter(x=>x.version!==oldById.get(x.id)).map(x=>x.version)).toEqual([2]);
});

test("My Reports revises the existing referenced report in Chat without creating another report",async({page})=>{
 await page.goto(root+"/ai/reports/all");
 const before=await page.evaluate(scope=>JSON.parse(sessionStorage.getItem("shuomi-reports-clean-v1:"+scope)||"{}").reports.map((r:{id:string;version?:number})=>({id:r.id,version:r.version||1})) as Array<{id:string;version:number}>,scope);
 await page.getByRole("button",{name:/的更多操作/}).first().click();
 await page.getByRole("menuitem",{name:"修订报告",exact:true}).click();
 await editInChat(page,"report","请改善报告结论和建议部分，保留原始证据和所有数据来源。");
 const editor=page.getByRole("dialog",{name:"报告编辑与审核"});
 await expect(editor).toBeVisible();
 await editor.getByRole("textbox",{name:"结论与建议"}).fill("根据现有演示记录只能形成待核验建议，实际运营前需要核验平台业务数据和授权。");
 await editor.getByRole("button",{name:"确认保存新版本"}).click();
 await expect(page.getByText(/已保存原报告 · V2/)).toBeVisible();
 const after=await page.evaluate(scope=>JSON.parse(sessionStorage.getItem("shuomi-reports-clean-v1:"+scope)||"{}").reports.map((r:{id:string;version?:number})=>({id:r.id,version:r.version||1})) as Array<{id:string;version:number}>,scope);
 expect(after.map(x=>x.id).sort()).toEqual(before.map(x=>x.id).sort());
 const oldById=new Map(before.map(x=>[x.id,x.version]));
 expect(after.filter(x=>x.version!==oldById.get(x.id)).map(x=>x.version)).toEqual([2]);
});
