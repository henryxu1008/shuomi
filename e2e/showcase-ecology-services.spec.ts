import { expect, test } from "@playwright/test";
const root="/shuomi/#/workbench/services";

test("ecology overview keeps three Figma links, four steps and two guidance cards", async ({page})=>{
 await page.goto(root);
 await expect(page.getByRole("heading",{name:"连接专业服务资源，补齐跨境经营关键环节"})).toBeVisible();
 await expect(page.locator('[data-eco-page="home"] article[class*="homeCard"]')).toHaveCount(3);
 await expect(page.locator('[data-eco-page="home"] [class*="howtoGrid"] article')).toHaveCount(4);
 await expect(page.locator('[data-eco-page="home"] [class*="homeNotes"] article')).toHaveCount(2);
 const routes=[["浏览服务市场","market"],["查看我的服务","mine"],["了解入驻要求","join"]];
 for(const [name,route] of routes){
   await page.getByRole("button",{name}).click();
   await expect(page).toHaveURL(new RegExp("/services/"+route+"\\?preview=1"));
   await expect(page.locator('[data-eco-page="'+route+'"]')).toBeVisible();
   await page.goBack();
   await expect(page.locator('[data-eco-page="home"]')).toBeVisible();
 }
});

test("Shuomi market has exactly three curated fixed price services and functional search/reset",async({page})=>{
 await page.goto(root+"/market");
 const cards=page.locator('article[class*="serviceCard"]');
 await expect(cards).toHaveCount(3);
 for(const [title,price] of [["中国公司注册","¥500.00"],["美国公司注册","¥800.00"],["中国商标注册","¥600.00"]]){
  const card=cards.filter({has:page.getByRole("heading",{name:title,exact:true})});
  await expect(card).toHaveCount(1);
  await expect(card).toContainText(price);
 }
 await page.getByRole("button",{name:"公司注册 2"}).click();
 await expect(cards).toHaveCount(2);
 await page.getByRole("button",{name:"商标注册 1"}).click();
 await expect(cards).toHaveCount(1);
 await page.getByRole("button",{name:"全部服务 3"}).click();
 await page.getByRole("textbox",{name:"搜索服务名称或关键词"}).fill("商标");
 await page.getByRole("button",{name:"确认",exact:true}).click();
 await expect(page.locator('article[class*="serviceCard"]')).toHaveCount(1);
 await expect(page.locator('article[class*="serviceCard"]')).toContainText("商标注册");
 await page.getByRole("button",{name:"重置"}).click();
 await expect(page.locator('article[class*="serviceCard"]')).toHaveCount(3);
});

test("service details and request onboarding save a local demo record and support keyboard close",async({page,context})=>{
 await page.goto(root+"/market");
 const company=page.locator('article[class*="serviceCard"]').filter({has:page.getByRole("heading",{name:"美国公司注册",exact:true})});
 await company.getByRole("button",{name:"查看详情"}).click();
 const modal=page.getByRole("dialog");
 await expect(modal).toContainText("申请资料指导");
 await modal.getByRole("button",{name:"立即购买",exact:true}).click();
 await expect(modal).toContainText("演示申请保存在当前浏览器");
 await expect(modal).toContainText("硕米服务价：¥800.00");
 await expect(modal).toContainText("确认需求后进入统一模拟收银台");
 await modal.getByRole("textbox",{name:/服务地区/}).fill("美国");
 await modal.getByRole("textbox",{name:/需求说明/}).fill("公司注册模拟流程验收");
 await modal.getByRole("textbox",{name:/联系人/}).fill("演示用户");
 await modal.getByRole("textbox",{name:/联系方式/}).fill("demo@example.test");
 await modal.getByRole("button",{name:"提交订单"}).click();
 await expect(page).toHaveURL(/\/services\/mine\?preview=1/);
 await expect(modal).toContainText("办理阶段");
 await expect(modal).toContainText("公司注册模拟流程验收");
 await expect(modal).toContainText("待支付");
 const admin=await context.newPage();
 await admin.goto("/shuomi/admin/#ecosystem/serviceProcurements");
 await expect(admin.getByRole("heading",{name:"服务采购订单"})).toBeVisible();
 await expect(admin.locator("#tablearea")).toContainText("暂无新服务采购订单");
 await modal.getByRole("button",{name:"钱包支付",exact:true}).click();
 await expect(modal).toContainText("支付后余额：¥7361.00");
 await modal.getByRole("button",{name:"确认钱包模拟支付"}).click();
 await expect(modal).toContainText("模拟支付成功");
 await expect(modal).toContainText("待确认");
 const purchase=admin.locator("#tablearea tbody tr");
 await expect(purchase).toHaveCount(1);
 await expect(purchase).toContainText("PO-DEMO-");
 await expect(purchase).toContainText("美国公司注册");
 await expect(purchase).toContainText("¥800.00");
 await expect(purchase).toContainText("¥350.00");
 await expect(purchase).toContainText("¥450.00");
 await expect(purchase).toContainText("待接单");
 await expect(purchase).not.toContainText("demo@example.test");
 await admin.reload();await expect(purchase).toHaveCount(1);
 await admin.close();
 await expect(modal.getByRole("button",{name:"模拟推进至下一阶段"})).toHaveCount(0);
 await page.keyboard.press("Escape");
 await expect(modal).toHaveCount(0);
 await expect(page.locator('[class*="recordRow"]').filter({hasText:"公司注册"}).first()).toBeVisible();
});

test("my services has four Figma records, status tabs, search, reset, progress drawer",async({page})=>{
 await page.goto(root+"/mine");
 await expect(page.getByRole("heading",{name:"我的服务",exact:true})).toBeVisible();
 const rows=page.locator('[class*="recordRow"]');
 await expect(rows).toHaveCount(4);
 await page.getByRole("button",{name:"待确认 1"}).click();
 await expect(rows).toHaveCount(1);
 await expect(rows).toContainText("商标注册");
 await page.getByRole("button",{name:"全部服务 4"}).click();
 await page.getByRole("textbox",{name:"搜索服务名称或服务编号"}).fill("SV-20260801");
 await page.getByRole("button",{name:"确定",exact:true}).click();
 await expect(rows).toHaveCount(1);
 await rows.first().getByRole("button",{name:"查看进度"}).click();
 const drawer=page.getByRole("dialog");
 await expect(drawer).toContainText("登记资料审核中");
 await expect(drawer).toContainText("办理阶段");
 await page.keyboard.press("Escape");
 await expect(drawer).toHaveCount(0);
 await page.getByRole("button",{name:"重置"}).click();
 await expect(rows).toHaveCount(4);
});

test("provider application saves local demo information and supports review progression",async({page})=>{
 await page.goto(root+"/join");
 await expect(page.getByRole("heading",{name:"申请加入",exact:true})).toBeVisible();
 await expect(page.locator('[class*="joinStep"]')).toHaveCount(4);
 await expect(page.getByText("预计 3–7 个工作日")).toBeVisible();
 await page.getByRole("button",{name:"提交入驻申请"}).click();
 const drawer=page.getByRole("dialog");
 await expect(drawer).toContainText("演示入驻申请保存在当前浏览器");
 await drawer.getByRole("textbox",{name:/机构名称/}).fill("演示服务机构");
 await drawer.getByRole("textbox",{name:/联系人及联系方式/}).fill("演示用户 demo@example.test");
 await drawer.getByRole("textbox",{name:/覆盖地区/}).fill("美国");
 await drawer.getByRole("textbox",{name:/资质与服务能力说明/}).fill("演示服务能力及交付流程");
 await drawer.getByRole("button",{name:"提交入驻申请"}).click();
 await expect(drawer).toContainText("演示服务机构");
 await expect(drawer).toContainText("待审核");
 await drawer.getByRole("button",{name:"模拟审核通过"}).click();
 await expect(drawer).toContainText("审核通过");
 await drawer.getByRole("button",{name:"返回申请资料"}).click();
 await expect(drawer).toContainText("申请资料");
 await page.keyboard.press("Escape");
 await expect(drawer).toHaveCount(0);
});

test("centered Vuexy layouts at 1440 and 2560 do not overflow or clip key content",async({page})=>{
 for(const [width,height] of [[1440,900],[2560,1440]]){
  await page.setViewportSize({width,height});
  for(const route of ["","/market","/mine","/join"]){
   await page.goto(root+route);
   const pageBox=page.locator("[data-eco-page]");
   const bounds=await pageBox.boundingBox();
   expect(bounds).not.toBeNull();
   expect(bounds!.width).toBeLessThanOrEqual(1741);
   const dim=await page.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
   expect(dim.scroll,route+":"+width).toBeLessThanOrEqual(dim.width+2);
   if(width===2560){expect(bounds!.x).toBeGreaterThan(350);expect(width-bounds!.x-bounds!.width).toBeGreaterThan(250);}
   if(route==="/market"){
     const tops=await page.locator('article[class*="serviceCard"]').evaluateAll(nodes=>nodes.map(el=>el.getBoundingClientRect().top));
     expect(tops).toHaveLength(3);
     for(const top of tops)expect(Math.abs(top-tops[0]),"all services share one row at "+width).toBeLessThan(2);
     const grid=page.getByRole("region",{name:"服务列表"});
     const tracks=await grid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(/\s+/).length);
     expect(tracks).toBe(4);
     const firstWidth=await grid.locator("article").first().evaluate(el=>el.getBoundingClientRect().width);
     await page.getByRole("button",{name:"公司注册 2"}).click();
     await expect(grid.locator("article")).toHaveCount(2);
     expect(await grid.locator("article").first().evaluate(el=>el.getBoundingClientRect().width)).toBeCloseTo(firstWidth,0);
     await page.getByRole("button",{name:"全部服务 3"}).click();
     await expect(grid.locator("article")).toHaveCount(3);
   }

   if(route==="")await page.screenshot({path:"test-results/ecology-home-"+width+".png",fullPage:true});
   if(width===2560&&route==="/market")await page.screenshot({path:"test-results/ecology-market-2560.png",fullPage:true});
  }
 }
});


test("light theme maintains contrast for service points, filters and details",async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto(root+"/market");
 await page.evaluate(()=>document.documentElement.classList.add("light"));
 const color=await page.locator('[class*="serviceCard"] [class*="points"] li').first().evaluate(el=>getComputedStyle(el).color);
 expect(color).toBe("rgb(111, 107, 125)");
 await page.locator('article[class*="serviceCard"]').first().getByRole("button",{name:"查看详情"}).click();
 await expect(page.getByRole("dialog")).toBeVisible();
 await page.screenshot({path:"test-results/ecology-light-market-1440.png",fullPage:true});
 await page.keyboard.press("Escape");
});

test("admin configures supplier cost independently without publishing other products or activating payment",async({page,context})=>{
 await page.goto("/shuomi/admin/#ecosystem/services");
 const rows=page.locator("#tablearea tbody tr");
 await expect(rows).toHaveCount(3);
 const china=rows.filter({hasText:"中国公司注册"});
 await expect(china).toContainText("¥500.00");
 for(const [name,sale,difference] of [["中国公司注册","¥500.00","¥150.00"],["美国公司注册","¥800.00","¥450.00"],["中国商标注册","¥600.00","¥250.00"]]){
  const row=rows.filter({hasText:name});
  await expect(row).toContainText(sale);
  await expect(row).toContainText("¥350.00");
  await expect(row).toContainText(difference);
  await expect(row).toContainText("供货价已配置 · 待确认交付");
 }
 await china.getByRole("button",{name:"配置供货价"}).click();
 const dialog=page.getByRole("dialog");
 await expect(dialog.getByLabel("供货价（元）")).toHaveValue("350");
 await dialog.getByLabel("供货价（元）").fill("550");
 await dialog.getByLabel("费用包含范围及交付约定").fill("仅演示服务资料整理，不包含第三方费用");
 await dialog.getByRole("button",{name:"保存配置"}).click();
 await expect(dialog.getByRole("alert")).toContainText("不得高于销售价");
 await dialog.getByLabel("供货价（元）").fill("360");
 await expect(dialog.locator("#shuomiServiceDifference")).toHaveText("¥140.00");
 await dialog.getByRole("button",{name:"保存配置"}).click();
 await expect(dialog).not.toBeVisible();
 await expect(china).toContainText("¥360.00");
 await expect(china).toContainText("¥140.00");
 await page.reload();
 await expect(china).toContainText("已配置 · 待接入履约");
 await expect(china).toContainText("¥360.00");
 const buyer=await context.newPage();
 try{
  await buyer.goto(root+"/market");
  const cards=buyer.locator('article[class*="serviceCard"]');
  await expect(cards).toHaveCount(3);
  await expect(cards.filter({has:buyer.getByRole("heading",{name:"中国公司注册",exact:true})})).toContainText("¥500.00");
  await expect(cards.filter({hasText:"¥350.00"})).toHaveCount(0);
  await expect(cards.filter({hasText:"¥360.00"})).toHaveCount(0);
 }finally{await buyer.close()}
});

test("ecology payment choice is reset when reopening an unpaid order",async({page})=>{
 await page.goto(root+"/market");
 const card=page.locator('article[class*="serviceCard"]').filter({has:page.getByRole("heading",{name:"中国公司注册",exact:true})});
 await card.getByRole("button",{name:"查看详情"}).click();
 const modal=page.getByRole("dialog");
 await modal.getByRole("button",{name:"立即购买",exact:true}).click();
 await modal.getByRole("textbox",{name:/服务地区/}).fill("中国");
 await modal.getByRole("textbox",{name:/需求说明/}).fill("支付方式切换验收");
 await modal.getByRole("textbox",{name:/联系人/}).fill("演示用户");
 await modal.getByRole("textbox",{name:/联系方式/}).fill("demo@example.test");
 await modal.getByRole("button",{name:"提交订单"}).click();
 await expect(page).toHaveURL(/\/services\/mine\?preview=1/);
 await expect(modal.getByRole("button",{name:"扫码支付",exact:true})).toHaveAttribute("aria-pressed","true");
 await modal.getByRole("button",{name:"钱包支付",exact:true}).click();
 await expect(modal.getByRole("button",{name:"钱包支付",exact:true})).toHaveAttribute("aria-pressed","true");
 await page.keyboard.press("Escape");
 await expect(modal).toHaveCount(0);
 const row=page.locator('[class*="recordRow"]').filter({hasText:"中国公司注册"});
 await row.getByRole("button",{name:"去支付",exact:true}).click();
 await expect(modal.getByRole("button",{name:"扫码支付",exact:true})).toHaveAttribute("aria-pressed","true");
 await expect(modal.getByRole("button",{name:"钱包支付",exact:true})).toHaveAttribute("aria-pressed","false");
 await expect(modal.getByRole("button",{name:"支付宝",exact:true})).toHaveAttribute("aria-pressed","true");
 await expect(modal.getByRole("button",{name:"模拟支付成功",exact:true})).toBeEnabled();
 // Simulate an interrupted demo order write after a durable wallet receipt.
 const key="shuomi:eco-demo-requests-v2:SM-ENT-000001:admin";
 const pending=await page.evaluate(k=>localStorage.getItem(k),key);
 expect(pending).toBeTruthy();
 await modal.getByRole("button",{name:"钱包支付",exact:true}).click();
 await modal.getByRole("button",{name:"确认钱包模拟支付"}).click();
 await expect(modal).toContainText("模拟支付成功");
 const paid=await page.evaluate(k=>localStorage.getItem(k),key);
 expect(paid).not.toBe(pending);
 const receiptId="ECO-WALLET-"+JSON.parse(pending!)[0].id;
 const readReceipts=()=>page.evaluate(id=>Object.keys(localStorage).flatMap(k=>{
   try{const rows=JSON.parse(localStorage.getItem(k)||"null");return Array.isArray(rows)?rows.filter(r=>r?.id===id):[]}catch{return []}
 }),receiptId);
 const receipts=await readReceipts();
 expect(receipts).toHaveLength(1);
 await page.evaluate(({key,pending})=>localStorage.setItem(key,pending!),{key,pending});
 await page.reload();
 await row.getByRole("button",{name:"去支付",exact:true}).click();
 await expect(modal).toContainText("已有钱包扣款凭证");
 await expect(modal.getByRole("button",{name:"扫码支付",exact:true})).toBeDisabled();
 await modal.getByRole("button",{name:"确认钱包模拟支付"}).click();
 await expect(modal).toContainText("模拟支付成功");
 expect(await readReceipts()).toEqual(receipts);
});


for(const refundCost of [false,true])test("platform ecology purchase requires qualified supplier and Shuomi approval before buyer acceptance · "+(refundCost?"refund cost closure":"normal delivery"),async({page,context})=>{
 test.setTimeout(120000);
 const base="/shuomi/#/workbench";
 await page.goto(base+"/services/join");
 await page.getByRole("button",{name:"提交入驻申请",exact:true}).click();
 const modal=page.getByRole("dialog");
 await modal.getByRole("textbox",{name:/机构名称/}).fill("演示注册办理机构");
 await modal.getByRole("textbox",{name:/联系人及联系方式/}).fill("演示机构 supplier@example.test");
 await modal.getByRole("textbox",{name:/覆盖地区/}).fill("中国");
 await modal.getByRole("textbox",{name:/资质与服务能力说明/}).fill("演示注册服务");
 await modal.getByRole("button",{name:"提交入驻申请",exact:true}).click();
 await modal.getByRole("button",{name:"模拟审核通过",exact:true}).click();
 await modal.getByRole("checkbox",{name:/我已阅读并同意合作规则/}).check();
 await modal.getByRole("button",{name:"确认签署协议"}).click();
 await expect(modal.getByRole("textbox",{name:/服务价格/})).toHaveCount(0);
 await expect(modal.getByRole("button",{name:"前往申请承接服务"})).toBeVisible();
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem("shuomi:eco-demo-provider-v1:SM-ENT-000001:admin")!).offer??null)).toBeNull();
 await modal.getByRole("button",{name:"关闭",exact:true}).click();
 await page.goto(base+"/my-supply/ecology");
 const qualificationWorkspace=page.locator("[data-my-supply]");
 await qualificationWorkspace.getByRole("button",{name:"申请承接服务",exact:true}).click();
 const application=qualificationWorkspace.getByRole("dialog",{name:"申请承接服务"});
 await application.getByRole("checkbox",{name:/中国公司注册/}).check();
 await application.getByLabel("服务能力及资质说明").fill("演示注册服务承接资格");
 await application.getByRole("button",{name:"提交审核"}).click();
 await qualificationWorkspace.getByRole("dialog",{name:"申请记录"}).getByRole("button",{name:"关闭"}).click();
 const qualificationAdmin=await context.newPage();
 try{
  await qualificationAdmin.goto("/shuomi/admin/#ecosystem/ecologyQualifications");
  const review=qualificationAdmin.getByRole("row").filter({hasText:"中国公司注册"});
  await review.getByRole("button",{name:"去审核"}).click();
  await qualificationAdmin.locator("#qualificationNote").fill("资质通过");
  await qualificationAdmin.getByRole("button",{name:"审核通过",exact:true}).click();
  const qualification=qualificationWorkspace.getByRole("row").filter({hasText:"中国公司注册"});
  await expect(qualification).toContainText("待确认结算价");
  await qualification.getByRole("button",{name:"查看详情"}).click();
  const q=qualificationWorkspace.getByRole("dialog",{name:"承接服务详情"});
  await q.getByRole("button",{name:"确认结算价"}).click();
  await expect(q).toContainText("可接单");
  await q.getByRole("button",{name:"关闭"}).click();
 }finally{await qualificationAdmin.close()}
 await page.goto(root+"/market");
 const card=page.locator('article[class*="serviceCard"]').filter({has:page.getByRole("heading",{name:"中国公司注册",exact:true})});
 await card.getByRole("button",{name:"查看详情"}).click();
 await modal.getByRole("button",{name:"立即购买",exact:true}).click();
 await modal.getByRole("textbox",{name:/服务地区/}).fill("中国");
 await modal.getByRole("textbox",{name:/需求说明/}).fill("客户私密资料 DEMO-PRIVATE");
 await modal.getByRole("textbox",{name:/联系人/}).fill("演示客户");
 await modal.getByRole("textbox",{name:/联系方式/}).fill("buyer@example.test");
 await modal.getByRole("button",{name:"提交订单"}).click();
 await expect(modal).toContainText("待支付");
 const supplier=await context.newPage(),admin=await context.newPage();
 try{
  await supplier.goto(base+"/my-supply/ecology");
  const workspace=supplier.locator("[data-my-supply]");
  await workspace.getByRole("button",{name:"订单管理",exact:true}).click();
  const row=workspace.getByRole("row").filter({hasText:"中国公司注册"});
  await expect(row).toHaveCount(0);
  await modal.getByRole("button",{name:"模拟支付成功",exact:true}).click();
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("PO-DEMO-");
  await expect(row).toContainText("¥350.00");
  await expect(row).not.toContainText("¥500.00");
  await admin.goto("/shuomi/admin/#ecosystem/serviceProcurements");
  const dispatchRow=admin.locator("#tablearea tbody tr");
  await dispatchRow.getByRole("button",{name:"派单管理"}).click();
  await admin.locator("#ecoDispatchNote").fill("暂缓分配，等待平台核对");
  await admin.getByRole("button",{name:"暂停派单",exact:true}).click();
  await expect(dispatchRow).toContainText("暂停派单");
  await expect(row).toHaveCount(0);
  await dispatchRow.getByRole("button",{name:"派单管理"}).click();
  await expect(admin.getByRole("dialog")).toContainText("暂缓分配，等待平台核对");
  await admin.locator("#ecoDispatchNote").fill("核验承接资格后指定");
  await admin.getByRole("button",{name:"指定承接方",exact:true}).click();
  await expect(dispatchRow).toContainText("已指定待接单");
  await expect(row).toHaveCount(1);
  const reserved=await page.evaluate(()=>JSON.parse(localStorage.getItem("shuomi:eco-demo-requests-v2:SM-ENT-000001:admin")||"[]")[0].procurement);
  expect(reserved.assignee).toBeUndefined();
  expect(reserved.dispatchHistory.map((d:{mode:string})=>d.mode)).toEqual(["paused","reserved"]);
  await row.getByRole("button",{name:"去处理"}).click();
  const detail=supplier.getByRole("dialog",{name:"供应记录详情"});
  await expect(detail).not.toContainText("buyer@example.test");
  await expect(detail).not.toContainText("DEMO-PRIVATE");
  await expect(detail).not.toContainText("¥500.00");
  await detail.getByRole("button",{name:"接单（演示）"}).click();
  await expect(row).toContainText("服务中");
  await expect(dispatchRow).toContainText("已承接");
  await expect(dispatchRow.getByRole("button",{name:"派单管理"})).toHaveCount(0);
  if(refundCost){
   await modal.getByRole("button",{name:"申请售后",exact:true}).click();
   await modal.getByLabel("申请退款金额（元）").fill("500");
   await modal.getByLabel("售后原因").fill("已接单但取消办理");
   await modal.getByRole("button",{name:"提交售后申请"}).click();
   await workspace.getByRole("button",{name:"售后管理",exact:true}).click();
   const afterRow=workspace.getByRole("table").getByRole("row").filter({hasText:"AF-DEMO-"});
   await afterRow.getByRole("button",{name:"去处理"}).click();
   const panel=workspace.getByRole("region",{name:"供货售后处理"});
   await panel.getByLabel("处理说明").fill("已发生50元演示办理费用");
   await panel.getByRole("button",{name:"同意售后"}).click();
   await admin.goto("/shuomi/admin/#finance/aftercare");
   const fr=admin.locator("#tablearea tbody tr");
   await fr.getByRole("button",{name:"去审核"}).click();
   await admin.locator("#afterSupplier").fill("300");
   await admin.locator("#afterNote").fill("供应商保留50元已发生服务成本");
   await admin.getByRole("button",{name:"确认退款方案"}).click();
   await expect(fr).toContainText("待退款");
   await fr.getByRole("button",{name:"去退款"}).click();
   await admin.getByRole("button",{name:"确认模拟退款成功"}).click();
   await expect(modal).toContainText("已全额退款");
   await admin.goto("/shuomi/admin/#finance/settlement");
   await admin.locator("#settleDays").fill("0");
   await admin.locator("#settleNote").fill("验收专用：0天保障期");
   await admin.getByRole("button",{name:"确认演示协议"}).click();
   const orderKey="shuomi:eco-demo-requests-v2:SM-ENT-000001:admin",ledgerKey="shuomi:provider-settlement-demo-v1:SM-ENT-000001:admin";
   const position=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||"{}").positions?.ecology?.[0],ledgerKey);
   await expect.poll(position).toMatchObject({heldCents:5000,availableCents:0,netCents:5000,reason:"全额退款，服务成本待核准"});
   await expect.poll(()=>page.evaluate(k=>{const v=JSON.parse(localStorage.getItem(k)||"{}");return {days:v.terms?.ecology?.days,pending:!!v.command,error:v.error??null}},ledgerKey)).toEqual({days:0,pending:false,error:null});
   await admin.goto("/shuomi/admin/#ecosystem/serviceProcurements");
   await admin.reload();
   await expect(admin.getByRole("heading",{name:"服务采购订单",exact:true})).toBeVisible();
   const refundedPurchase=admin.locator("#tablearea tbody tr");
   await expect(refundedPurchase).toHaveCount(1);
   await expect(refundedPurchase).toContainText("已关闭");
   await expect(refundedPurchase).toContainText("¥50.00");
   await refundedPurchase.getByRole("button",{name:"核准服务成本"}).click();
   await admin.locator("#ecoRefundDecisionNote").fill("已核验50元演示费用依据");
   await admin.getByRole("button",{name:"确认审核"}).click();
   await expect.poll(position).toMatchObject({heldCents:0,availableCents:5000,netCents:5000});
   await expect(admin.locator("#tablearea")).toContainText("成本已核准");
   await expect(admin.getByRole("button",{name:"核准服务成本"})).toHaveCount(0);
   const saved=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]")[0],orderKey);
   expect(saved.commerce.fulfillment).toBe("pending");
   expect(saved.commerce.acceptedAt).toBeUndefined();
   expect(saved.procurement.costClosures).toHaveLength(1);
   await admin.goto("/shuomi/admin/#ecosystem/ecologyQualifications");
   await admin.getByRole("row").filter({hasText:"中国公司注册"}).getByRole("button",{name:"查看",exact:true}).click();
   const quality=admin.locator('[aria-label="履约质量统计"]');
   await expect(quality.locator("dd").nth(0)).toHaveText("1");
   await expect(quality.locator("dd").nth(1)).toHaveText("0");
   await expect(quality.locator("dd").nth(2)).toHaveText("1");
   await expect(quality.locator("dd").nth(3)).toHaveText("1/1（100.0%）");
   await expect(quality.locator("dd").nth(4)).toHaveText("暂无有效样本");
   await admin.locator("#qualificationClose").click();

   await admin.goto("/shuomi/admin/#finance/settlement");
   await admin.getByRole("button",{name:"确认本期模拟结算"}).click();
   await expect.poll(()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||"{}").books?.ecology?.statements?.at(-1)?.payableCents,ledgerKey)).toBe(5000);
   return;
  }
  await row.getByRole("button",{name:"去处理"}).click();
  await expect(detail.getByRole("button",{name:"提交交付（演示）"})).toBeDisabled();
  await admin.goto("/shuomi/admin/#ecosystem/serviceProcurements");
  await admin.getByRole("button",{name:"核验办理资料"}).click();
  await admin.locator("#ecoMaterialChecked").check();
  await admin.getByRole("button",{name:"确认中转"}).click();
  await detail.getByLabel("交付成果说明").fill("第一次演示成果");
  await detail.getByRole("button",{name:"提交交付（演示）"}).click();
  await expect(row).toContainText("待硕米审核");
  await workspace.getByLabel("当前板块状态",{exact:true}).getByRole("button",{name:/待硕米审核/}).click();
  await expect(row).toHaveCount(1);
  await workspace.getByLabel("当前板块状态",{exact:true}).getByRole("button",{name:/待硕米审核/}).click();
  await expect(modal.getByRole("button",{name:"确认验收（演示）"})).toHaveCount(0);
  await admin.goto("/shuomi/admin/#ecosystem/serviceProcurements");
  const purchase=admin.locator("#tablearea tbody tr");
  await expect(purchase).toHaveCount(1);
  await expect(purchase).toContainText("¥150.00");
  await purchase.getByRole("button",{name:"审核交付"}).click();
  await expect(admin.getByRole("dialog")).toContainText("第一次演示成果");
  await admin.locator("#ecoDeliveryNote").fill("补充演示成果说明");
  await admin.getByRole("button",{name:"退回重做"}).click();
  await expect(row).toContainText("服务中");
  await row.getByRole("button",{name:"去处理"}).click();
  await expect(detail).toContainText("补充演示成果说明");
  await detail.getByLabel("交付成果说明").fill("第二次演示成果");
  await detail.getByRole("button",{name:"提交交付（演示）"}).click();
  await expect(purchase).toContainText("待硕米审核");
  await purchase.getByRole("button",{name:"审核交付"}).click();
  await admin.locator("#ecoDeliveryNote").fill("演示审核通过");
  await admin.getByRole("button",{name:"审核通过并交付"}).click();
  await expect(modal).toContainText("第二次演示成果");
  await expect(modal).not.toContainText("第一次演示成果");
  await expect(row).toContainText("待客户验收");
  await workspace.getByLabel("当前板块状态",{exact:true}).getByRole("button",{name:/待客户验收/}).click();
  await expect(row).toHaveCount(1);
  await workspace.getByLabel("当前板块状态",{exact:true}).getByRole("button",{name:/待客户验收/}).click();
  await modal.getByRole("button",{name:"确认验收（演示）"}).click();
  await expect(row).toContainText("已完成");
  await expect(purchase).toContainText("已完成");
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem("shuomi:eco-demo-requests-v2:SM-ENT-000001:admin")||"[]"));
  expect(saved).toHaveLength(1);
  expect(saved[0].procurement).toMatchObject({saleId:saved[0].id,supplierCents:35000,status:"已完成",assignee:{organizationId:"SM-ENT-000001",memberId:"admin",offerId:expect.stringMatching(/^ECO-QUAL-/)}});
  expect(saved[0].procurement.deliveries.map((d:{status:string})=>d.status)).toEqual(["已退回","已通过"]);
  expect(saved[0].commerce).toMatchObject({fulfillment:"completed",price:{supplierCents:35000,customerCents:50000,platformDifferenceCents:15000}});
  await admin.goto("/shuomi/admin/#ecosystem/ecologyQualifications");
  await admin.getByRole("row").filter({hasText:"中国公司注册"}).getByRole("button",{name:"查看",exact:true}).click();
  const quality=admin.locator('[aria-label="履约质量统计"]');
  await expect(quality).toContainText("已承接订单");
  await expect(quality.locator("dd").nth(0)).toHaveText("1");
  await expect(quality.locator("dd").nth(1)).toHaveText("1");
  await expect(quality.locator("dd").nth(3)).toHaveText("0/1（0.0%）");
  await expect(quality.locator("dd").nth(4)).toHaveText("0/1（0.0%）");
  await expect(quality.locator("dd").nth(6)).toContainText("不计算");
 }finally{await supplier.close();await admin.close()}
});


for(const refund of [500,100,200])test("unassigned paid ecology purchase refund is platform responsibility · "+refund,async({page,context})=>{
 test.setTimeout(120000);
 await page.goto(root+"/market");
 const card=page.locator('article[class*="serviceCard"]').filter({has:page.getByRole("heading",{name:"中国公司注册",exact:true})});
 await card.getByRole("button",{name:"查看详情"}).click();
 const modal=page.getByRole("dialog");
 await modal.getByRole("button",{name:"立即购买",exact:true}).click();
 await modal.getByRole("textbox",{name:/服务地区/}).fill("中国");
 await modal.getByRole("textbox",{name:/需求说明/}).fill("未接单退款演示");
 await modal.getByRole("textbox",{name:/联系人/}).fill("演示客户");
 await modal.getByRole("textbox",{name:/联系方式/}).fill("demo@example.test");
 await modal.getByRole("button",{name:"提交订单"}).click();
 await modal.getByRole("button",{name:"模拟支付成功",exact:true}).click();
 await modal.getByRole("button",{name:"申请售后",exact:true}).click();
 await modal.getByLabel("申请退款金额（元）").fill(String(refund));
 await modal.getByLabel("售后原因").fill("尚未分配采购");
 await modal.getByRole("button",{name:"提交售后申请"}).click();
 const aftercareKey="shuomi:provider-aftercare-demo-v1:SM-ENT-000001:admin";
 await expect.poll(()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]").at(-1)?.status,aftercareKey)).toBe("admin_pending");
 const admin=await context.newPage();
 try{
  await admin.goto("/shuomi/admin/#finance/aftercare");
  const row=admin.locator("#tablearea tbody tr");
  await expect(row).toHaveCount(1);
  await row.getByRole("button",{name:"去审核"}).click();
  await admin.locator("#afterAmount").fill(String(refund));
  await admin.locator("#afterSupplier").fill(String(Math.min(350,refund)));
  await admin.locator("#afterNote").fill("错误责任分配测试");
  await admin.getByRole("button",{name:"确认退款方案"}).click();
  await expect.poll(()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]").at(-1)?.adminError,aftercareKey)).toContain("未分配采购不得扣减供应商款项");
  await expect(row).toContainText("待平台审核");
  await row.getByRole("button",{name:"去审核"}).click();
  await admin.locator("#afterSupplier").fill("0");
  await admin.locator("#afterNote").fill("硕米承担未接单退款");
  await admin.getByRole("button",{name:"确认退款方案"}).click();
  await expect(row).toContainText("待退款");
  await row.getByRole("button",{name:"去退款"}).click();
  await admin.getByRole("button",{name:"确认模拟退款成功"}).click();
  await expect(modal).toContainText(refund===500?"已全额退款":"退款后待平台重新确认采购");
  await admin.goto("/shuomi/admin/#ecosystem/serviceProcurements");
  const purchase=admin.locator("#tablearea tbody tr");
  await expect(purchase).toContainText(refund===500?"已关闭":"退款后待重新确认采购");
  await expect(purchase).toContainText("尚未分配");
  const values=await purchase.getByRole("cell").allTextContents();
  expect(values.slice(6,11)).toEqual(["¥"+refund.toFixed(2),"¥0.00","¥"+(500-refund).toFixed(2),"尚未分配","待分配"]);
  if(refund===100){await purchase.getByRole("button",{name:"重新确认采购"}).click();await admin.locator("#ecoRefundDecisionNote").fill("剩余400元覆盖原350元供货价");await admin.getByRole("button",{name:"确认审核"}).click();await expect(purchase).not.toContainText("退款后待重新确认采购");await expect(purchase.getByRole("button",{name:"重新确认采购"})).toHaveCount(0);const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem("shuomi:eco-demo-requests-v2:SM-ENT-000001:admin")||"[]"));expect(saved).toHaveLength(1);expect(saved[0].procurement.refundReconfirmations).toHaveLength(1);expect(saved[0].procurement.supplierCents).toBe(35000);expect(saved[0].procurement.assignee).toBeUndefined();}else await expect(purchase.getByRole("button",{name:"重新确认采购"})).toHaveCount(0);
  const saleId=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]").at(-1).source.id,aftercareKey);
  const ledger=await page.evaluate(()=>JSON.parse(localStorage.getItem("shuomi:provider-settlement-demo-v1:SM-ENT-000001:admin")||"{}"));
  expect((ledger.positions?.ecology??[]).some((p:{orderId:string})=>p.orderId===saleId)).toBe(false);
  expect((ledger.books?.ecology?.lines??[]).some((p:{orderId:string})=>p.orderId===saleId)).toBe(false);
 }finally{await admin.close()}
});
