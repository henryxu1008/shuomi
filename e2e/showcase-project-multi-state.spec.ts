import {expect,test} from "@playwright/test";

async function openProjects(page:import("@playwright/test").Page){
 await page.goto("/shuomi/#/workbench/ai/projects/mine");
 await expect(page.locator('[data-project-showcase="true"]')).toBeVisible();
 await expect(page.locator('tr[data-project-id="demo-project-shein-growth"]')).toBeVisible();
}

test("project fixture statuses and linked resources appear together",async({page})=>{
 await openProjects(page);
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
 await detail.getByRole("combobox",{name:"项目状态"}).selectOption("已完成");
 await detail.getByRole("button",{name:"保存进展"}).click();
 await expect(page.getByRole("status").getByText(/仍有未完成或待确认/)).toBeVisible();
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
