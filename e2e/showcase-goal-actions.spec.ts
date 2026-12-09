import {expect,test} from "@playwright/test";
const root="/shuomi/#/workbench";
async function pickStores(page:import("@playwright/test").Page,names:string[]){
 const create=page.getByRole("dialog",{name:"新建目标"});
 await create.getByRole("button",{name:"选择适用店铺"}).click();
 const picker=page.getByRole("dialog",{name:"选择目标店铺"});
 await expect(picker).toBeVisible();
 for(const name of names){
  await picker.getByRole("textbox",{name:"搜索目标店铺"}).fill(name);
  await picker.getByRole("checkbox",{name:new RegExp(name)}).check();
 }
 await picker.getByRole("button",{name:/确定（/}).click();
}
test("orders goal supports selected bound stores, weekly period, and local draft",async({page})=>{
 await page.goto(root+"/overview/goals");
 await page.getByRole("button",{name:"新建目标"}).click();
 const dialog=page.getByRole("dialog",{name:"新建目标"});
 await expect(dialog).toBeVisible();
 await dialog.getByRole("textbox",{name:"目标名称"}).fill("演示每周订单目标");
 await expect(dialog.getByRole("combobox",{name:"目标指标"}).locator("option")).toHaveText(["订单量","销售额"]);
 await expect(dialog.getByRole("combobox",{name:"目标周期"}).locator("option")).toHaveText(["按周","按月"]);
 await pickStores(page,["管理员演示店铺01","管理员演示店铺02"]);
 await dialog.getByRole("combobox",{name:"目标周期"}).selectOption("每周");
 await dialog.getByRole("spinbutton",{name:"目标值"}).fill("120");
 await dialog.getByRole("button",{name:"添加到演示列表"}).click();
 await expect(dialog).toHaveCount(0);
 await expect(page.getByText("演示每周订单目标",{exact:true})).toBeVisible();
 await expect(page.getByText("未提交正式业务数据")).toBeVisible();
 await page.reload();
 await expect(page.getByText("演示每周订单目标",{exact:true})).toBeVisible();
});
test("sales goals separate different site currencies without automatic conversion",async({page})=>{
 await page.goto(root+"/overview/goals");
 await page.getByRole("button",{name:"新建目标"}).click();
 const dialog=page.getByRole("dialog",{name:"新建目标"});
 await dialog.getByRole("textbox",{name:"目标名称"}).fill("跨站点销售额目标");
 await dialog.getByRole("combobox",{name:"目标指标"}).selectOption("销售额");
 await pickStores(page,["管理员演示店铺01","管理员演示店铺02"]);
 await dialog.getByRole("spinbutton",{name:"目标值 USD"}).fill("2000");
 await dialog.getByRole("spinbutton",{name:"目标值 CAD"}).fill("3000");
 await expect(dialog).toContainText("不同币种不直接相加");
 await dialog.getByRole("button",{name:"添加到演示列表"}).click();
 await expect(dialog).toHaveCount(0);
 await expect(page.getByText("跨站点销售额目标",{exact:true})).toBeVisible();
 await expect(page.getByText("USD 2000 / CAD 3000",{exact:true})).toBeVisible();
});
test("goal cards filter and draft actions edit, activate and delete scoped goals",async({page})=>{
 await page.goto(root+"/overview/goals");
 const cards=page.locator('[class*="goalMetrics"]').getByRole("button");
 const rows=page.locator('[class*="goalTable"] > div[class*="goalRow"]');
 await expect(rows).toHaveCount(3);
 await expect(page.getByRole("button",{name:"调整",exact:true})).toHaveCount(3);
 await expect(rows.filter({hasText:"管理员演示店铺01"})).toContainText("SHEIN · 美国站 · 全托管");
 await cards.filter({hasText:"草稿"}).click();
 await expect(rows).toHaveCount(0);
 await cards.filter({hasText:"全部目标"}).click();
 await expect(rows).toHaveCount(3);
 await page.getByRole("button",{name:"新建目标"}).click();
 await page.keyboard.press("Escape");
 await expect(page.getByRole("dialog",{name:"新建目标"})).toHaveCount(0);
 await page.getByRole("button",{name:"新建目标"}).click();
 const create=page.getByRole("dialog",{name:"新建目标"});
 await create.getByRole("textbox",{name:"目标名称"}).fill("月度订单目标");
 await pickStores(page,["管理员演示店铺01"]);
 await create.getByRole("spinbutton",{name:"目标值"}).fill("300");
 await create.getByRole("button",{name:"添加到演示列表"}).click();
 const goalRow=rows.filter({has:page.getByText("月度订单目标",{exact:true})});
 await expect(rows).toHaveCount(4);
 await cards.filter({hasText:"草稿"}).click();
 await expect(rows).toHaveCount(1);
 await goalRow.getByRole("button",{name:"编辑",exact:true}).click();
 const edit=page.getByRole("dialog",{name:"编辑目标"});
 await expect(edit.getByRole("textbox",{name:"目标名称"})).toHaveValue("月度订单目标");
 await expect(edit.getByRole("spinbutton",{name:"目标值"})).toHaveValue("300");
 await edit.getByRole("spinbutton",{name:"目标值"}).fill("200");
 await edit.getByRole("button",{name:"保存调整"}).click();
 await expect(goalRow).toContainText("200 单");
 await goalRow.getByRole("button",{name:"启用",exact:true}).click();
 await cards.filter({hasText:"已生效"}).click();
 await expect(rows).toHaveCount(4);
 await expect(goalRow.getByRole("button",{name:"调整",exact:true})).toBeVisible();
 await goalRow.getByRole("button",{name:"删除",exact:true}).click();
 const deletion=page.getByRole("dialog",{name:"删除目标"});
 await expect(deletion).toContainText("不影响原始订单与其他目标");
 await deletion.getByRole("button",{name:"确认删除"}).click();
 await expect(rows).toHaveCount(3);
 await page.reload();
 await expect(rows).toHaveCount(3);
 await expect(page.getByText("月度订单目标",{exact:true})).toHaveCount(0);
});

test("store picker filters in platform, site and store-type order while keeping selected stores",async({page})=>{
 await page.goto(root+"/overview/goals");
 await page.getByRole("button",{name:"新建目标"}).click();
 await page.getByRole("dialog",{name:"新建目标"}).getByRole("button",{name:"选择适用店铺"}).click();
 const picker=page.getByRole("dialog",{name:"选择目标店铺"});
 await expect(picker.getByRole("combobox",{name:"筛选平台"})).toBeVisible();
 await expect(picker.getByRole("combobox",{name:"筛选站点"})).toBeVisible();
 await expect(picker.getByRole("combobox",{name:"筛选店铺类型"})).toBeVisible();
 await picker.getByRole("combobox",{name:"筛选平台"}).selectOption("SHEIN");
 await picker.getByRole("combobox",{name:"筛选站点"}).selectOption("美国站");
 await picker.getByRole("combobox",{name:"筛选店铺类型"}).selectOption("全托管");
 await expect(picker.getByRole("checkbox",{name:"选择管理员演示店铺01"})).toBeVisible();
 await expect(picker.getByRole("checkbox",{name:"选择管理员演示店铺02"})).toHaveCount(0);
 await picker.getByRole("checkbox",{name:"选择管理员演示店铺01"}).check();
 await picker.getByRole("combobox",{name:"筛选站点"}).selectOption("加拿大站");
 await expect(picker.getByRole("combobox",{name:"筛选店铺类型"})).toHaveValue("全部类型");
 await expect(picker.getByRole("checkbox",{name:"选择管理员演示店铺02"})).toBeVisible();
 await picker.getByRole("button",{name:"重置"}).click();
 await expect(picker.getByRole("combobox",{name:"筛选平台"})).toHaveValue("全部平台");
 await expect(picker.getByRole("checkbox",{name:"选择管理员演示店铺01"})).toBeChecked();
 await expect(picker).toContainText("已选 1 家");
});

test("goal cards preserve the original number blocks and compact themed deletion dialog",async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto(root+"/overview/goals");
 for(const theme of ["dark","light"]){
  const toggle=page.getByRole("button",{name:theme==="dark"?"切换深色主题":"切换浅色主题"});if(await toggle.isVisible())await toggle.click();
  const card=page.locator('[class*="goalMetrics"] article').first();
  const number=card.locator("button > strong"),label=card.locator("button > span");
  await expect(number).toHaveCSS("font-size","28px");await expect(number).toHaveCSS("width","64px");await expect(number).toHaveCSS("height","52px");
  const a=await number.boundingBox(),b=await label.boundingBox();expect(a).not.toBeNull();expect(b).not.toBeNull();expect(b!.x-a!.x-a!.width).toBeLessThan(22);expect(b!.x-a!.x-a!.width).toBeGreaterThan(10);
  await page.getByRole("button",{name:"删除",exact:true}).first().click();
  const dialog=page.getByRole("dialog",{name:"删除目标"});await expect(dialog).toBeVisible();
  await expect(dialog).toHaveCSS("background-color",theme==="dark"?"rgb(47, 51, 73)":"rgb(255, 255, 255)");
  expect((await dialog.boundingBox())!.width).toBeLessThanOrEqual(460);
  await dialog.getByRole("button",{name:"取消",exact:true}).click();await expect(dialog).toHaveCount(0);
 }
});

test("multiple linked goal stores use a fixed-height row and a scoped searchable dialog",async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto(root+"/overview/goals");
 await page.getByRole("button",{name:"新建目标"}).click();
 const create=page.getByRole("dialog",{name:"新建目标"});
 await create.getByRole("textbox",{name:"目标名称"}).fill("多店铺紧凑目标");
 await pickStores(page,["管理员演示店铺01","管理员演示店铺02","管理员演示店铺03"]);
 await create.getByRole("spinbutton",{name:"目标值"}).fill("100");
 await create.getByRole("button",{name:"添加到演示列表"}).click();
 const rows=page.locator('[class*="goalTable"] > div[class*="goalRow"]');
 const multi=rows.filter({hasText:"多店铺紧凑目标"});
 const single=rows.filter({hasText:"管理员演示店铺01"}).first();
 await expect(multi.getByRole("button",{name:"查看多店铺紧凑目标关联的3家店铺"})).toBeVisible();
 await expect(multi).not.toContainText("管理员演示店铺02");
 for(const width of [1440,2560]){
  await page.setViewportSize({width,height:900});
  expect((await multi.boundingBox())!.height).toBe(72);
  expect((await single.boundingBox())!.height).toBe(72);
 }
 for(const theme of ["dark","light"]){
  const toggle=page.getByRole("button",{name:theme==="dark"?"切换深色主题":"切换浅色主题"});
  if(await toggle.isVisible())await toggle.click();
  await multi.getByRole("button",{name:"查看多店铺紧凑目标关联的3家店铺"}).click();
  const dialog=page.getByRole("dialog",{name:"关联店铺",exact:true});
  await expect(dialog).toBeVisible();
  await expect(dialog.locator("tbody tr")).toHaveCount(3);
  await expect(dialog).toHaveCSS("background-color",theme==="dark"?"rgb(47, 51, 73)":"rgb(255, 255, 255)");
  await dialog.getByRole("searchbox",{name:"搜索关联店铺"}).fill("加拿大站");
  await expect(dialog.locator("tbody tr")).toHaveCount(1);
  await expect(dialog.locator("tbody tr")).toContainText("管理员演示店铺02");
  await dialog.getByRole("searchbox",{name:"搜索关联店铺"}).fill("不存在的店铺");
  await expect(dialog.getByRole("status")).toContainText("暂无匹配");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
 }
 await multi.getByRole("button",{name:"编辑",exact:true}).click();
 const edit=page.getByRole("dialog",{name:"编辑目标"});
 await expect(edit).toBeVisible();
 await edit.getByRole("button",{name:"选择适用店铺"}).click();
 const picker=page.getByRole("dialog",{name:"选择目标店铺"});
 for(const name of ["管理员演示店铺01","管理员演示店铺02","管理员演示店铺03"]){
  await picker.getByRole("textbox",{name:"搜索目标店铺"}).fill(name);
  await expect(picker.getByRole("checkbox",{name:new RegExp(name)})).toBeChecked();
 }
});
