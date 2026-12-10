import {expect,test} from "@playwright/test";
const base="/shuomi/#";
test("legacy store URL resolves to the existing My Stores screen",async({page})=>{
 await page.goto(base+"/workbench/stores/mine");
 await expect(page.locator('[data-store-center-showcase="stores"]')).toBeVisible();
 await expect(page.getByRole("heading",{name:"我的店铺"})).toBeVisible();
 await expect(page.locator('[data-invalid-showcase-route]')).toHaveCount(0);
});
test("current My Projects tab survives legacy cleanup",async({page})=>{
 await page.goto(base+"/workbench/ai/projects/mine");
 await expect(page.locator('[data-project-showcase="true"]')).toBeVisible();
 await expect(page.locator('[data-invalid-showcase-route]')).toHaveCount(0);
});
test("unsupported paths show a clear error rather than an invented business page",async({page})=>{
 await page.goto(base+"/workbench/stores/mystery-old-screen");
 await expect(page.getByRole("status",{name:"无效业务入口"})).toBeVisible();
 await expect(page.getByRole("heading",{name:"当前入口未接入演示业务页面"})).toBeVisible();
 await expect(page.getByText("未登记的页面：/workbench/stores/mystery-old-screen")).toBeVisible();
 await expect(page.getByText("示例项目")).toHaveCount(0);
 await page.getByRole("button",{name:"返回运营驾驶舱"}).click();
 await expect(page.locator('main[data-route="/workbench"]')).toBeVisible();
});
test("store deep link remains on a real store module",async({page})=>{
 await page.goto(base+"/workbench/stores?preview=1&storeId=SIM-ADMIN-01");
 await expect(page.locator('[data-store-center-showcase="stores"]')).toBeVisible();
 await expect(page.locator('[data-invalid-showcase-route]')).toHaveCount(0);
});

test("assessment and archive routes resolve to registered task pages",async({page})=>{
 for(const route of ["evaluating","archived"]){
  await page.goto(base+"/workbench/ai/tasks/"+route);
  await expect(page.locator("[data-task-center-preview]")).toBeVisible();
  await expect(page.locator("[data-invalid-showcase-route]")).toHaveCount(0);
 }
});

test("Pages section tabs update the shell route and preserve browser history",async({page})=>{
 await page.goto(base+"/workbench/listing");
 const tabs=page.getByRole("navigation",{name:"刊登管理分类"});
 await expect(tabs.getByRole("button",{name:"刊登总览",exact:true})).toHaveAttribute("aria-current","page");
 await tabs.getByRole("button",{name:"待上传",exact:true}).click();
 await expect(page).toHaveURL(/#\/workbench\/listing\/waiting$/);
 await expect(page.locator('main[data-route="/workbench/listing/waiting"]')).toBeVisible();
 await expect(tabs.getByRole("button",{name:"待上传",exact:true})).toHaveAttribute("aria-current","page");
 await tabs.getByRole("button",{name:"待补全",exact:true}).click();
 await expect(page).toHaveURL(/#\/workbench\/listing\/missing$/);
 await expect(page.locator('main[data-route="/workbench/listing/missing"]')).toBeVisible();
 await page.goBack();
 await expect(page.locator('main[data-route="/workbench/listing/waiting"]')).toBeVisible();
 await expect(tabs.getByRole("button",{name:"待上传",exact:true})).toHaveAttribute("aria-current","page");
 await page.goForward();
 await expect(page.locator('main[data-route="/workbench/listing/missing"]')).toBeVisible();
 await page.reload();
 await expect(page.locator('main[data-route="/workbench/listing/missing"]')).toBeVisible();
 await expect(tabs.getByRole("button",{name:"待补全",exact:true})).toHaveAttribute("aria-current","page");
});
