import {expect,test} from "@playwright/test";

test("knowledge More is compact and opens focused dialogs only for the chosen operation",async({page})=>{
 await page.goto("/shuomi/#/workbench/ai/knowledge/mine");
 const more=page.getByRole("button",{name:/的更多操作/}).first();
 await expect(more).toBeVisible();
 await more.click();
 const menu=page.getByRole("menu");
 await expect(menu).toBeVisible();
 await expect(menu.getByRole("menuitem",{name:"编辑知识"})).toBeVisible();
 await expect(menu.getByRole("menuitem",{name:"移动分组"})).toBeVisible();
 await expect(menu.getByRole("menuitem",{name:"移出知识库"})).toBeVisible();
 await expect(page.getByRole("dialog",{name:"知识库管理"})).toHaveCount(0);
 await menu.getByRole("menuitem",{name:"移动分组"}).click();
 await expect(page.getByRole("dialog",{name:"移动知识库分组"})).toBeVisible();
 await page.getByRole("dialog",{name:"移动知识库分组"}).getByRole("button",{name:"取消",exact:true}).click();
 await more.click();
 await page.getByRole("menuitem",{name:"移出知识库"}).click();
 const confirmation=page.getByRole("alertdialog",{name:"确认移出知识库"});
 await expect(confirmation).toContainText("当前关联");
 await confirmation.getByRole("button",{name:"取消",exact:true}).click();
 await expect(page.getByRole("alertdialog",{name:"确认移出知识库"})).toHaveCount(0);
});
