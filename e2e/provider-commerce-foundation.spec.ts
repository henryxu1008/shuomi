import {test,expect} from "@playwright/test";
import {quoteProviderOrder,buyerPrice,applyConfirmedRefund,orderAmounts,settlementPosition, type MarkupRule,type CommerceOrder} from "../src/lib/workbench/provider-commerce";
const rule:MarkupRule={id:"default",version:"1",mode:"percent",basisPoints:2000,fixedCents:0,fixedBasis:"unit"};
const quote=(rules={platform:rule})=>quoteProviderOrder({kind:"preferred",providerId:"P1",itemId:"S1",currency:"CNY",quantity:10,supplierUnitCents:2000,rules});
const order=():CommerceOrder=>({id:"O1",price:quote(),paid:true,fulfillment:"completed",eligibleAt:"2026-12-10T00:00:00Z",openDispute:false,refunds:[]});
test("provider commerce locks price, resolves precedence, and exposes only the buyer total",()=>{
 const price=quote();
 expect(price).toMatchObject({supplierCents:20000,customerCents:24000,platformDifferenceCents:4000});
 expect(buyerPrice(price)).toEqual({itemId:"S1",currency:"CNY",quantity:10,totalCents:24000});
 const special={...rule,id:"special",mode:"mixed" as const,fixedCents:500,fixedBasis:"order" as const};
 expect(quoteProviderOrder({kind:"ecology",providerId:"P1",itemId:"E1",currency:"CNY",quantity:10,supplierUnitCents:2000,rules:{platform:rule,provider:{...rule,basisPoints:1000},item:special}})).toMatchObject({customerCents:24500,ruleId:"special"});
 expect(price.customerCents).toBe(24000);
 expect(()=>quote({platform:{...rule,basisPoints:-1}})).toThrow();
});
test("provider commerce holds before eligibility and preserves paid statements through partial returns",()=>{
 const original=order();
 const refund={id:"R1",customerCents:4800,supplierCents:4000,reason:"退货2件"};
 const next=applyConfirmedRefund(original,refund);
 expect(orderAmounts(next)).toEqual({customerRefundCents:4800,supplierDeductionCents:4000,customerCents:19200,supplierCents:16000,platformDifferenceCents:3200});
 expect(original.refunds).toHaveLength(0);
 expect(applyConfirmedRefund(next,refund)).toBe(next);
 expect(()=>applyConfirmedRefund(next,{...refund,customerCents:4900})).toThrow();
 expect(()=>applyConfirmedRefund(next,{...refund,id:"R2",customerCents:20000,supplierCents:17000})).toThrow();
 expect(settlementPosition(next,"2026-12-09T23:59:59Z",0)).toMatchObject({availableCents:0,heldCents:16000});
 expect(settlementPosition({...next,openDispute:true},"2026-12-11T00:00:00Z",0)).toMatchObject({availableCents:0,heldCents:16000});
 expect(settlementPosition(next,"2026-12-11T00:00:00Z",0)).toMatchObject({availableCents:16000,heldCents:0});
 expect(settlementPosition(next,"2026-12-11T00:00:00Z",20000)).toMatchObject({availableCents:-4000,heldCents:0});
});
test("provider commerce allocates platform-responsible refunds without deducting supplier",()=>{
 const next=applyConfirmedRefund(order(),{id:"R2",customerCents:1000,supplierCents:0,reason:"平台责任"});
 expect(orderAmounts(next)).toMatchObject({supplierCents:20000,platformDifferenceCents:3000});
 expect(settlementPosition({...next,paid:false},"2026-12-11T00:00:00Z",0).availableCents).toBe(0);
});

for(const destination of ["account","wallet"] as const)test("ecology service access requires approval independently of preferred supplier history · "+destination,async({page,context})=>{
 test.setTimeout(120000);
 const base="/shuomi/#/workbench";
 await page.goto(base+"/my-supply");
 const nav=page.getByRole("navigation",{name:"工作台导航"});
 await expect(nav.getByRole("link",{name:"我的供应",exact:true})).toBeVisible();
 await page.goto(base+"/services/join");
 await page.getByRole("button",{name:"提交入驻申请",exact:true}).click();
 const dialog=page.getByRole("dialog");
 await dialog.getByRole("textbox",{name:/机构名称/}).fill("供应验收机构");
 await dialog.getByRole("textbox",{name:/联系人及联系方式/}).fill("验收 test@example.com");
 await dialog.getByRole("textbox",{name:/覆盖地区/}).fill("美国");
 await dialog.getByRole("textbox",{name:/资质与服务能力说明/}).fill("供应验收服务");
 await dialog.getByRole("button",{name:"提交入驻申请",exact:true}).click();
 await expect(dialog.getByText(/后台审核编号：DEMO-/)).toBeVisible();
 const pendingPage=await context.newPage();
 try{await pendingPage.goto(base+"/my-supply/ecology");await expect(pendingPage.getByText("当前账号未开通生态服务商资格。")).toBeVisible();await expect(pendingPage.getByRole("button",{name:"前往申请加入",exact:true})).toBeVisible()}finally{await pendingPage.close()}
 await dialog.getByRole("button",{name:"模拟审核通过",exact:true}).click();
 await expect(dialog.getByRole("button",{name:"确认签署协议"})).toBeVisible();
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem("shuomi:eco-demo-provider-v1:SM-ENT-000001:admin")||"null")?.status)).not.toBe("已入驻");
 await dialog.getByRole("checkbox",{name:/我已阅读并同意合作规则/}).check();
 await dialog.getByRole("button",{name:"确认签署协议"}).click();
 await expect(dialog.getByRole("textbox",{name:/服务名称/})).toHaveCount(0);
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem("shuomi:eco-demo-provider-v1:SM-ENT-000001:admin")||"null")?.status)).toBe("已入驻");
 // Explicit historical fixture for the legacy priced-order regression only.
 // The current onboarding UI must never require or create this offer.
 await page.evaluate(()=>{const key="shuomi:eco-demo-provider-v1:SM-ENT-000001:admin",join=JSON.parse(localStorage.getItem(key)!);if(join.offer)throw Error("unexpected supplier-created offer");localStorage.setItem(key,JSON.stringify({...join,offerRevision:"legacy-fixture",offer:{name:"供应验收海外仓",price:"¥ 980 / 次",duration:"3 天",description:"验收服务范围"}}));window.dispatchEvent(new Event("shuomi:ecology-catalog-changed"))});
 await expect(nav.getByRole("link",{name:"我的供应",exact:true})).toBeVisible();
 await dialog.getByRole("button",{name:"关闭",exact:true}).click();
 await nav.getByRole("link",{name:"我的供应",exact:true}).click();
 const root=page.locator("[data-my-supply]");
 const ecologyNav=nav.locator('a[href*="/workbench/my-supply/ecology"]');
 const preferredNav=nav.locator('a[href*="/workbench/my-supply/preferred"]');
 await expect(preferredNav).toBeVisible();
 await ecologyNav.click();
 await expect(page).toHaveURL(/\/my-supply\/ecology(?:\?|$)/);
 await expect(root.getByRole("heading",{name:"生态服务",exact:true})).toBeVisible();
 await root.getByRole("button",{name:"承接服务",exact:true}).click();
 await expect(root.getByText("供应验收海外仓",{exact:true})).toBeVisible();
 await expect(root.getByText("¥980.00/次",{exact:true})).toBeVisible();
 await expect(root.getByRole("cell",{name:"已暂停",exact:true})).toBeVisible();
 const reviewId=await page.evaluate(()=>sessionStorage.getItem("shuomi:admin-review-demo-v1:current:providerReview"));
 expect(reviewId).toBeTruthy();
 await page.goto(base+"/services/market");
 await expect(page.getByRole("heading",{name:"供应验收海外仓",exact:true})).toHaveCount(0);
 await expect(page.locator('article[class*="serviceCard"]')).toHaveCount(3);
 const admin=await context.newPage();
 try{
  await admin.goto("/shuomi/admin/#ecosystem/providerReview");
  const row=admin.locator("#tablearea tr").filter({hasText:reviewId!});
  await expect(row).toHaveCount(1);
  await row.getByRole("button",{name:"查看",exact:true}).click();
  await admin.getByRole("button",{name:"设置价格"}).click();
  await admin.locator("#supplier-mode").selectOption("mixed");
  await admin.locator("#supplier-rate").fill("20");
  await admin.locator("#supplier-fixed").fill("5");
  await expect(admin.locator("#supplier-preview")).toContainText("¥1181.00");
  await admin.getByRole("button",{name:"确认核价",exact:true}).click();
  await expect(admin.getByRole("dialog")).toContainText("已核价 ¥1181.00");
  await expect(page.getByRole("heading",{name:"供应验收海外仓",exact:true})).toHaveCount(0);
  await expect(page.locator('article[class*="serviceCard"]')).toHaveCount(3);
  await expect(page.getByText("服务价格：¥ 980 / 次",{exact:true})).toHaveCount(0);
 }finally{await admin.close()}
 // Historical order fixture retains the existing payment and supplier-settlement regression.
 // A previously priced supplier offer no longer appears in the new customer catalog.
 const legacy=await page.evaluate(()=>{
  const join=JSON.parse(localStorage.getItem("shuomi:eco-demo-provider-v1:SM-ENT-000001:admin")!);
  const q=Object.keys(localStorage).filter(k=>k.startsWith("shuomi:provider-pricing-demo-v1:quote:")).map(k=>JSON.parse(localStorage.getItem(k)!)).find(v=>v.applicationId===join.bridgeReviewId&&v.supplierUnitCents===98000);
  const decision=JSON.parse(localStorage.getItem("shuomi:provider-pricing-demo-v1:decision:"+q.id)!);
  return {serviceId:join.id,quote:q,rule:decision.rule,customerCents:decision.customerCents};
 });
 const price=quoteProviderOrder({kind:"ecology",providerId:"SM-ENT-000001",itemId:legacy.quote.itemId,currency:"CNY",quantity:1,supplierUnitCents:legacy.quote.supplierUnitCents,rules:{item:legacy.rule}});
 expect(price.customerCents).toBe(legacy.customerCents);
 const orderId="DEMO-LEGACY-ECOLOGY-"+Date.now();
 await page.evaluate(({orderId,serviceId,price})=>{
  const k="shuomi:eco-demo-requests-v2:SM-ENT-000001:admin",rows=JSON.parse(localStorage.getItem(k)||"[]");
  rows.unshift({id:orderId,service:"供应验收海外仓",serviceId,status:"待支付",progress:"等待模拟支付",updated:"2026-12-07 10:00",action:"去支付",next:"历史服务订单待支付",detail:"验收订单：仓储服务",region:"美国",commerce:{id:orderId,price,paid:false,fulfillment:"pending",eligibleAt:null,openDispute:false,refunds:[]}});
  localStorage.setItem(k,JSON.stringify(rows));
  window.dispatchEvent(new Event("shuomi:ecology-orders-changed"));
 },{orderId,serviceId:legacy.serviceId,price});
 await page.goto(base+"/services/mine");
 await page.reload();
 await expect(page.locator('[class*="recordRow"]').filter({hasText:orderId})).toHaveCount(1);
 await page.locator('[class*="recordRow"]').filter({hasText:orderId}).getByRole("button",{name:"去支付"}).click();
 await expect(dialog).toContainText("待支付");
 const supplier=await context.newPage();
 try{
  await supplier.goto(base+"/my-supply/ecology");
  const workspace=supplier.locator("[data-my-supply]");
  await expect(workspace).toBeVisible();
  await expect(workspace.getByRole("heading",{name:"生态服务",exact:true})).toBeVisible();
  await workspace.getByRole("button",{name:"订单管理",exact:true}).click();
  await expect(workspace.getByText(orderId,{exact:true})).toHaveCount(0);
  await dialog.getByRole("button",{name:"模拟支付成功",exact:true}).click();
  await expect(dialog).toContainText("模拟支付成功");
  await expect(dialog).toContainText("成交价：¥1181.00");
  await expect(dialog.getByRole("button",{name:"模拟推进至下一阶段"})).toHaveCount(0);
  const row=workspace.getByRole("row").filter({hasText:orderId});
  await expect(row).toContainText("¥980.00");
  await expect(row).toContainText("待接单");
  await row.getByRole("button",{name:"去处理"}).click();
  await supplier.getByRole("dialog").getByRole("button",{name:"确认需求（演示）"}).click();
  await expect(row).toContainText("服务中");
  await expect(dialog).toContainText("服务中");
  await row.getByRole("button",{name:"去处理"}).click();
  await supplier.getByRole("dialog").getByRole("button",{name:"提交交付（演示）"}).click();
  await expect(row).toContainText("待客户验收");
  await dialog.getByRole("button",{name:"确认验收（演示）"}).click();
  await expect(row).toContainText("已完成");
  await expect(dialog).toContainText("已完成");
  const saved=await page.evaluate(id=>JSON.parse(localStorage.getItem("shuomi:eco-demo-requests-v2:SM-ENT-000001:admin")||"[]").find((r:{id:string})=>r.id===id),orderId);
  expect(saved.commerce).toMatchObject({id:orderId,paid:true,fulfillment:"completed",eligibleAt:null,price:{supplierCents:98000,customerCents:118100,platformDifferenceCents:20100},payment:{id:"PAY-DEMO-"+orderId,amountCents:118100,demo:true}});
  const settlementAdmin=await context.newPage();
  try{
   await settlementAdmin.goto("/shuomi/admin/#finance/settlement");
   await settlementAdmin.locator("#settleDays").fill("0");
   await settlementAdmin.locator("#settleNote").fill("验收专用：0天演示保障期");
   await expect(settlementAdmin.locator("#settleDays")).toHaveValue("0");
   await expect(settlementAdmin.locator("#settleNote")).toHaveValue("验收专用：0天演示保障期");
   await settlementAdmin.getByRole("button",{name:"确认演示协议"}).click();
   await expect.poll(async()=>settlementAdmin.evaluate(()=>{const v=JSON.parse(localStorage.getItem("shuomi:provider-settlement-demo-v1:SM-ENT-000001:admin")||"null");return {days:v?.terms?.ecology?.days,note:v?.terms?.ecology?.note,error:v?.error??null,pending:!!v?.command}}),{timeout:15000}).toEqual({days:0,note:"验收专用：0天演示保障期",error:null,pending:false});
   await expect(settlementAdmin.getByText(/已确认演示协议/)).toBeVisible();
   await settlementAdmin.getByRole("button",{name:"确认本期模拟结算"}).click();
   await expect(settlementAdmin.locator("#tablearea")).toContainText("¥980.00");
   await expect(settlementAdmin.locator("#tablearea")).toContainText("待申请提现");
   await expect(settlementAdmin.getByRole("button",{name:"确认模拟到账",exact:true})).toHaveCount(0);
   await workspace.getByRole("button",{name:"结算管理",exact:true}).click();
   const cards=workspace.getByLabel("当前板块状态",{exact:true});
   await expect(cards.getByRole("button",{name:/可提现/}).locator("strong")).toHaveText("¥980.00");
   await workspace.getByRole("button",{name:"申请提现",exact:true}).click();
   const wd=workspace.getByRole("dialog",{name:"申请提现"});
   if(destination==="wallet"){
    const key="shuomi-showcase-plans-direct-purchases-v1",before=await supplier.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]"),key);
    await wd.getByRole("radio",{name:/提现到硕米钱包/}).check();
    await wd.getByRole("button",{name:"确认转入钱包"}).click();
    await expect(wd).not.toBeVisible();
    await expect.poll(()=>supplier.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]").filter((r:{creditSource?:{kind:string}})=>r.creditSource?.kind==="ecology").length,key)).toBe(1);
    const after=await supplier.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]"),key);
    expect(after).toHaveLength(before.length+1);expect(after[0]).toMatchObject({type:"收益转入钱包",amountCny:980,status:"模拟收益转入",creditSource:{kind:"ecology"}});
    await expect(settlementAdmin.locator("#tablearea")).toContainText("已模拟到账");
    await workspace.getByRole("button",{name:"申请提现",exact:true}).click();
    await wd.getByRole("radio",{name:/提现到硕米钱包/}).check();
    await expect(wd.getByRole("button",{name:"确认转入钱包"})).toBeDisabled();
    await wd.getByRole("button",{name:"取消",exact:true}).click();
    expect(await supplier.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]"),key)).toEqual(after);
   }else{
   await expect(wd.getByRole("button",{name:"确认申请提现",exact:true})).toBeDisabled();
   await wd.getByRole("button",{name:"前往配置账户",exact:true}).click();
   const payout=workspace.getByRole("dialog",{name:"配置账户"});
   await payout.getByRole("button",{name:"设置支付宝账户",exact:true}).click();
   await payout.getByRole("textbox",{name:"收款人姓名",exact:true}).fill("演示收款人");
   await payout.getByRole("textbox",{name:"支付宝账号",exact:true}).fill("demo-payee-01");
   await payout.getByRole("button",{name:"保存并验证",exact:true}).click();
   await payout.getByRole("button",{name:"去验证",exact:true}).first().click();
   await payout.getByRole("button",{name:"确认模拟验证并保存",exact:true}).click();
   await expect(payout.getByText("默认收款",{exact:true})).toBeVisible();
   await payout.getByRole("button",{name:"关闭",exact:true}).click();
   await workspace.getByRole("button",{name:"申请提现",exact:true}).click();
   await wd.getByRole("button",{name:"确认申请提现",exact:true}).click();
   await expect(wd).not.toBeVisible();
   await expect(cards.getByRole("button",{name:/可提现/}).locator("strong")).toHaveText("¥0.00");
   await expect(cards.getByRole("button",{name:/提现中/}).locator("strong")).toHaveText("¥980.00");
   await workspace.getByRole("button",{name:"申请提现",exact:true}).click();
   await expect(wd.getByRole("button",{name:"确认申请提现",exact:true})).toBeDisabled();
   await wd.getByRole("button",{name:"取消",exact:true}).click();
   await expect(settlementAdmin.locator("#tablearea")).toContainText("提现中");
   await settlementAdmin.getByRole("button",{name:"驳回提现",exact:true}).click();
   await settlementAdmin.locator("#withdrawalRejectReason").fill("模拟资料复核");
   await settlementAdmin.getByRole("button",{name:"确认驳回",exact:true}).click();
   await expect(cards.getByRole("button",{name:/可提现/}).locator("strong")).toHaveText("¥980.00");
   await workspace.getByRole("button",{name:"申请提现",exact:true}).click();
   await wd.getByRole("button",{name:"确认申请提现",exact:true}).click();
   await expect(wd).not.toBeVisible();
   await settlementAdmin.getByRole("button",{name:"确认模拟到账",exact:true}).click();await settlementAdmin.getByRole("button",{name:"确认记录模拟到账",exact:true}).click();
   await expect(settlementAdmin.locator("#tablearea")).toContainText("已模拟到账");await expect(settlementAdmin.locator("#tablearea")).toContainText("PAYOUT-DEMO-ST-DEMO-");
   await expect(settlementAdmin.getByRole("button",{name:"确认模拟到账",exact:true})).toHaveCount(0);
   }
   await expect(cards.getByRole("button",{name:/累计已到账/}).locator("strong")).toHaveText("¥980.00");
   await expect(cards.getByRole("button",{name:/提现中/}).locator("strong")).toHaveText("¥0.00");
   await cards.getByRole("button",{name:/累计已到账/}).click();
   const settlementTabs=workspace.getByLabel("结算记录分类");
   await expect(settlementTabs.getByRole("button",{name:"提现记录"})).toHaveAttribute("aria-pressed","true");
   await expect(workspace.getByRole("row").filter({hasText:"¥980.00"})).toContainText("已到账");
   await expect(workspace.getByRole("button",{name:"导出提现记录",exact:true})).toBeEnabled();
  }finally{await settlementAdmin.close()}
  const after=dialog.getByRole("region",{name:"订单售后"});
  await after.getByRole("button",{name:"申请售后",exact:true}).click();
  await expect(after.getByRole("option",{name:"退货退款"})).toHaveCount(0);
  await after.getByLabel("申请退款金额（元）").fill("100");
  await after.getByLabel("售后原因").fill("服务未满足约定");
  await after.getByRole("button",{name:"提交售后申请"}).click();
  await expect(after).toContainText("待供货商处理");
  await workspace.getByRole("button",{name:"售后管理",exact:true}).click();
  const afterRow=workspace.getByRole("row").filter({hasText:orderId});
  await expect(afterRow).toContainText("待供货商处理");
  await afterRow.getByRole("button",{name:"去处理"}).click();
  const supplyAfter=workspace.getByRole("region",{name:"供货售后处理"});
  await supplyAfter.getByLabel("处理说明").fill("提交平台审核");
  await supplyAfter.getByRole("button",{name:"同意售后"}).click();
  await expect(afterRow).toContainText("待平台审核");
  await expect(after).toContainText("待平台审核");
  const finance=await context.newPage();
  try{
   await finance.goto("/shuomi/admin/#finance/aftercare");
   const fr=finance.getByRole("row").filter({hasText:orderId});
   await fr.getByRole("button",{name:"去审核"}).click();
   await finance.locator("#afterSupplier").fill("60");
   await finance.locator("#afterNote").fill("供货商承担60元，硕米承担40元");
   await finance.getByRole("button",{name:"确认退款方案"}).click();
   await expect(after).toContainText("待退款");
   await expect(fr).toContainText("待退款");
   await fr.getByRole("button",{name:"去退款"}).click();
   await finance.getByRole("button",{name:"确认模拟退款成功"}).click();
   await expect(after).toContainText("模拟退款凭证：REFUND-DEMO-");
   await expect(supplyAfter).toContainText("已扣减供货款：¥60.00");
   await expect(fr).toContainText("已完成");
   await fr.getByRole("button",{name:"查看"}).click();
   await expect(finance.getByRole("dialog")).toContainText("¥1081.00");
   await expect(finance.getByRole("dialog")).toContainText("¥920.00");
   await expect(finance.getByRole("dialog")).toContainText("¥161.00");
  }finally{await finance.close()}
 }finally{await supplier.close()}
 await dialog.getByRole("button",{name:"关闭",exact:true}).click();
 await nav.getByRole("link",{name:"我的供应",exact:true}).click();
 await ecologyNav.click();
 await expect(root.getByRole("heading",{name:"生态服务",exact:true})).toBeVisible();
 await root.getByRole("button",{name:"承接服务",exact:true}).click();
 await expect(root.getByText("¥980.00/次",{exact:true})).toBeVisible();
 await expect(root.getByRole("cell",{name:"已暂停",exact:true})).toBeVisible();
 await expect(root.getByLabel("当前板块状态",{exact:true}).getByRole("button",{name:/已暂停/})).toBeVisible();
 const serviceRow=root.getByRole("row").filter({hasText:"供应验收海外仓"});
 await serviceRow.getByRole("button",{name:"查看详情",exact:true}).click();
 const management=root.getByRole("dialog",{name:"承接服务详情"});
 await expect(management.getByText(/保留历史合作及订单记录/)).toBeVisible();
 await expect(management.getByRole("button",{name:"保存修改"})).toHaveCount(0);
 await expect(management.getByRole("button",{name:"申请变更",exact:true})).toHaveCount(0);
 await management.getByRole("button",{name:"关闭",exact:true}).click();
 await expect(serviceRow).toContainText("供应验收海外仓");
 await page.reload();
 await expect(nav.getByRole("link",{name:"我的供应",exact:true})).toBeVisible();
 await expect(root.getByRole("heading",{name:"生态服务",exact:true})).toBeVisible();
 await root.getByRole("button",{name:"结算管理",exact:true}).click();
 await root.getByRole("button",{name:"费用扣减",exact:true}).click();
 await expect(root.getByText("负向退款调整",{exact:true})).toBeVisible();
 await expect(root.getByRole("table").getByRole("row").filter({hasText:"负向退款调整"}).getByRole("cell",{name:"¥-60.00",exact:true})).toBeVisible();
 await expect(root.getByLabel("当前资金汇总")).toContainText("¥-60.00");
});

test("preferred SKU delivery quote must be complete and paid procurement retains supplier snapshot",async()=>{
 const {validateDemoDeliveryTerms}=await import("../src/components/workbench/provider-demo-pricing");
 const {quotePurchase,isPaidProviderPurchase}=await import("../src/components/workbench/showcase-procurement-model");
 const delivery={warehouseCountry:"中国",country:"美国",inspectionCents:0,packingCents:100,labelingCents:50,freightCents:600,method:"演示物流",transitDays:"5天"};
 expect(validateDemoDeliveryTerms(delivery)).toEqual(delivery);
 expect(validateDemoDeliveryTerms({...delivery,freightCents:undefined})).toBeNull();
 expect(validateDemoDeliveryTerms({...delivery,freightCents:-1})).toBeNull();
 const price=quoteProviderOrder({kind:"preferred",providerId:"SM-ENT-000001",itemId:"P1:1",currency:"CNY",quantity:2,supplierUnitCents:2000,rules:{item:rule}});
 const sku={id:"SKU1",label:"SKU1",color:"白",size:"M",stock:10,price:24};
 const product={id:"OWN-DEMO-P1",name:"验收商品",category:"其他",description:"测试夹具",supplierId:"P",supplierName:"测试",price:24,moq:1,stock:10,dispatch:"2天",origin:"中国",returns:"按规则",quotationCurrency:"CNY",version:"V1",approved:"演示审核通过" as const,images:[],skus:[sku]};
 expect(quotePurchase(product,"SKU1","美国",2)).toBeNull();
 const cost=quotePurchase({...product,serviceFees:{inspection:0,packing:1,labeling:0.5,currency:"CNY"},shippingQuotes:[{country:"美国",freight:6,currency:"CNY",method:"演示物流",transitDays:"5天"}]},"SKU1","美国",2);
 expect(cost?.total).toBe(63);
 const snapshot={schema:1 as const,applicationId:"A1",productId:product.id,skuId:"SKU1",price,delivery,deliveryCents:1500,totalCents:6300,ownerMemberId:"admin"};
 const row={purchaseId:"SIM-P1",purchaseAmountCny:63,purchaseCost:cost!,providerPurchase:snapshot,supplyProductId:product.id,supplySkuId:"SKU1"};
 expect(isPaidProviderPurchase(row,"SM-ENT-000001","admin")).toBe(false);
 const paid={...row,purchasePayment:{id:"SIM-P1",method:"支付宝" as const,paidAt:"2026-12-05T00:00:00Z",amountCny:63,status:"模拟支付成功" as const,demo:true as const}};
 expect(isPaidProviderPurchase(paid,"SM-ENT-000001","admin")).toBe(true);
 expect(isPaidProviderPurchase(paid,"SM-ENT-000002","admin")).toBe(false);
 expect(isPaidProviderPurchase(paid,"SM-ENT-000001","another")).toBe(false);
 expect(isPaidProviderPurchase({...paid,purchaseAmountCny:62},"SM-ENT-000001","admin")).toBe(false);
 expect(paid.providerPurchase.price.supplierCents).toBe(4000);
 expect(paid.providerPurchase.price.platformDifferenceCents).toBe(800);
});

test("aftersales: supplier, return, admin and payment evidence precede immutable negative settlement",async()=>{
 const a=await import("../src/lib/workbench/provider-aftercare");
 const initial=order(), now="2026-12-11T00:00:00Z";
 let c=a.requestAftercare(initial,[],{id:"R-A",kind:"return_refund",reason:"质量问题",requestedCents:6000});
 expect(a.aftercareSettlementCandidate(initial,[c],now,0)).toMatchObject({eligible:false,heldCents:20000,entry:null});
 expect(()=>a.requestAftercare(initial,[c],{id:"R-B",kind:"refund",reason:"重复",requestedCents:1})).toThrow();
 expect(()=>a.recordRefundSuccess(initial,c,"P1",6000)).toThrow();
 expect(()=>a.supplierRespond(c,true,"同意退货")).toThrow();
 c=a.supplierRespond(c,true,"同意退货",{recipient:"演示仓",phone:"DEMO-PHONE",address:"演示退货地址"});
 expect(c.returnAddress?.recipient).toBe("演示仓");
 expect(()=>a.submitReturn(c,"RETURN-1","")).toThrow();
 c=a.submitReturn(c,"RETURN-1","演示物流","测试退货");
 expect(c).toMatchObject({returnCarrier:"演示物流",tracking:"RETURN-1",returnNote:"测试退货"});
 c=a.confirmReturn(c,true,"已验收");
 c=a.decideAftercare(initial,c,{approved:true,customerCents:6000,supplierCents:5000,note:"供货责任"});
 expect(orderAmounts(initial).supplierCents).toBe(20000);
 expect(()=>a.recordRefundSuccess(initial,c,"P1",5999)).toThrow();
 const result=a.recordRefundSuccess(initial,c,"P1",6000);
 expect(result.aftercare.status).toBe("completed");
 expect(orderAmounts(result.order)).toMatchObject({supplierCents:15000,customerCents:18000,platformDifferenceCents:3000});
 expect(a.aftercareSettlementCandidate(result.order,[result.aftercare],now,20000).entry).toMatchObject({amountCents:-5000,kind:"refund_adjustment"});
 expect(a.aftercareSettlementCandidate(result.order,[result.aftercare],now,15000).entry).toBeNull();
 expect(a.recordRefundSuccess(result.order,result.aftercare,"P1",6000).order).toBe(result.order);
 expect(()=>a.recordRefundSuccess(result.order,result.aftercare,"P2",6000)).toThrow();
});
test("aftersales: supplier refusal escalates, rejection releases hold and platform bears its share",async()=>{
 const a=await import("../src/lib/workbench/provider-aftercare");
 const initial=order(),now="2026-12-11T00:00:00Z";
 let c=a.requestAftercare(initial,[],{id:"R-C",kind:"refund",reason:"服务问题",requestedCents:1000});
 c=a.supplierRespond(c,false,"不同意");
 expect(c.status).toBe("admin_pending");
 const rejected=a.decideAftercare(initial,c,{approved:false,customerCents:0,supplierCents:0,note:"凭证不足"});
 expect(a.aftercareSettlementCandidate(initial,[rejected],now,0).entry).toMatchObject({amountCents:20000,kind:"settlement"});
 expect(()=>a.recordRefundSuccess(initial,rejected,"P3",1000)).toThrow();
 c=a.decideAftercare(initial,c,{approved:true,customerCents:1000,supplierCents:0,note:"平台承担"});
 expect(()=>a.recordRefundSuccess(initial,c,"P3",1000,["P3"])).toThrow();
 const result=a.recordRefundSuccess(initial,c,"P3",1000);
 expect(orderAmounts(result.order)).toMatchObject({supplierCents:20000,platformDifferenceCents:3000});
 expect(a.aftercareSettlementCandidate(result.order,[result.aftercare],now,20000).entry).toBeNull();
});

test("settlement book preserves original statement and carries refund deduction forward exactly once",async()=>{
 const b=await import("../src/lib/workbench/provider-settlement");
 const first=order(),now="2026-12-11T00:00:00Z";
 const source={order:first,cases:[]};
 let book=b.closeSettlement(b.emptySettlementBook("P1","preferred","CNY"),[source],{id:"S1",cutoff:now,now});
 expect(book.statements[0]).toMatchObject({positiveCents:20000,payableCents:20000,carryOutCents:0});
 const prior=book.statements[0];
 const refunded=applyConfirmedRefund(first,{id:"R1",customerCents:6000,supplierCents:5000,reason:"退货"});
 const sources=[{order:refunded,cases:[]}];
 book=b.appendRefundAdjustments(book,sources,now);
 expect(book.statements[0]).toEqual(prior);
 expect(book.lines[1]).toMatchObject({amountCents:-5000,kind:"refund_adjustment",refundIds:["R1"]});
 expect(b.appendRefundAdjustments(book,sources,now)).toBe(book);
 book=b.closeSettlement(book,sources,{id:"S2",cutoff:now,now});
 expect(book.statements[1]).toMatchObject({payableCents:0,carryOutCents:5000});
 const second={...first,id:"O2"};
 book=b.closeSettlement(book,[...sources,{order:second,cases:[]}],{id:"S3",cutoff:now,now});
 expect(book.statements[2]).toMatchObject({positiveCents:20000,carryInCents:5000,payableCents:15000,carryOutCents:0});
 expect(b.closeSettlement(book,sources,{id:"S3",cutoff:now,now})).toBe(book);
});

test("procurement delivery refunds are capped separately and never silently deducted from merchandise settlement",async()=>{
 const a=await import("../src/lib/workbench/provider-aftercare");
 const c=await import("../src/lib/workbench/provider-commerce");
 const initial={...order(),deliveryFees:{inspection:100,packing:200,labeling:50,freight:1000}};
 const fees={inspection:100,packing:0,labeling:0,freight:500};
 let af=a.requestAftercare(initial,[],{id:"AF-FEES",kind:"refund",reason:"费用未发生",requestedCents:0,requestedDelivery:fees});
 af=a.supplierRespond(af,true,"同意核验配送费");
 expect(()=>a.decideAftercare(initial,af,{approved:true,customerCents:0,supplierCents:1,note:"无效扣减",deliveryRefunds:fees})).toThrow();
 af=a.decideAftercare(initial,af,{approved:true,customerCents:0,supplierCents:0,note:"配送费独立核算",deliveryRefunds:fees});
 expect(()=>a.recordRefundSuccess(initial,af,"FEE-REF",599)).toThrow();
 const done=a.recordRefundSuccess(initial,af,"FEE-REF",600);
 expect(c.remainingDeliveryFees(done.order)).toEqual({inspection:0,packing:200,labeling:50,freight:500});
 expect(c.orderAmounts(done.order)).toEqual(c.orderAmounts(initial));
 expect(c.totalRemainingCustomerCents(done.order)).toBe(c.totalRemainingCustomerCents(initial)-600);
 expect(()=>a.requestAftercare(done.order,[done.aftercare],{id:"AF-FEES-2",kind:"refund",reason:"重复费用",requestedCents:0,requestedDelivery:fees})).toThrow();
});

test("physical return quantity limits cumulative returned units and allocated merchandise refund",async()=>{
 const a=await import("../src/lib/workbench/provider-aftercare");
 const original=order();
 expect(a.remainingReturnQuantity(original,[])).toBe(10);
 expect(a.returnQuantityCap(original,2,10)).toBe(4800);
 expect(()=>a.requestAftercare(original,[],{id:"Q0",kind:"return_refund",reason:"退两件",requestedCents:4801,returnQuantity:2})).toThrow();
 let c=a.requestAftercare(original,[],{id:"Q1",kind:"return_refund",reason:"退两件",requestedCents:4800,returnQuantity:2});
 c=a.supplierRespond(c,true,"同意",{recipient:"演示仓",phone:"DEMO",address:"演示地址"});
 c=a.submitReturn(c,"DEMO-RETURN","演示物流");
 c=a.confirmReturn(c,true,"验收通过");
 c=a.decideAftercare(original,c,{approved:true,customerCents:4800,supplierCents:4000,note:"同意退两件"});
 const done=a.recordRefundSuccess(original,c,"Q-PAY",4800);
 expect(a.remainingReturnQuantity(done.order,[done.aftercare])).toBe(8);
 expect(()=>a.requestAftercare(done.order,[done.aftercare],{id:"Q2",kind:"return_refund",reason:"超量",requestedCents:1,returnQuantity:9})).toThrow();
 expect(a.remainingReturnQuantity(done.order,[{...done.aftercare,returnQuantity:undefined}])).toBe(0);
 expect(a.remainingReturnQuantity(original,[{...c,status:"rejected"}])).toBe(10);
});

/** Browser fixture only: derived from an existing repository-backed apparel
 * sale and a deterministic test quote. Never migrate or overwrite user orders.
 * The payment/price seed isolates the downstream aftercare browser flow;
 * it is not a test of live checkout or supplier onboarding. */
test("physical procurement browser: pending shipment hold, rejection, return logistics and full refund",async({page,context})=>{
 test.setTimeout(90000);
 const base="/shuomi/#/workbench",storeId="SIM-ADMIN-01",key="shuomi:demo-orders:SM-ENT-000001:"+storeId;
 await page.goto(base+"/store-purchases");
 await expect(page.getByRole("heading",{name:"采购管理",exact:true})).toBeVisible();
 const original=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]").find((o:{id:string;purchaseCost?:unknown;supplyProductId?:string;supplySkuId?:string})=>o.id.startsWith("SIM-APPAREL-ORDER-")&&o.purchaseCost&&o.supplyProductId&&o.supplySkuId),key);
 expect(original).toBeTruthy();
 const price=quoteProviderOrder({kind:"preferred",providerId:"SM-ENT-000001",itemId:original.supplyProductId+":"+original.supplySkuId,currency:"CNY",quantity:2,supplierUnitCents:2000,rules:{platform:rule}});
 const delivery={warehouseCountry:"中国",country:"美国",inspectionCents:100,packingCents:100,labelingCents:50,freightCents:600,method:"演示物流",transitDays:"5天"};
 const deliveryCents=1700,totalCents=price.customerCents+deliveryCents;
 const cost={supplyPrice:24,inspection:1,packing:1,labeling:0.5,freight:6,quantity:2,country:"美国",total:totalCents/100,currency:"CNY"};
 const ids=["SIM-PURCHASE-E2E-HOLD","SIM-PURCHASE-E2E-RETURN"];
 await page.evaluate(({key,original,price,delivery,deliveryCents,totalCents,cost,ids})=>{
  const rows=JSON.parse(localStorage.getItem(key)||"[]");
  const now=new Date().toISOString();
  for(let i=0;i<ids.length;i++){
   if(rows.some((r:{purchaseId?:string})=>r.purchaseId===ids[i]))throw Error("测试编号重复");
   rows.push({...original,id:"SIM-E2E-SALE-"+i,purchaseId:ids[i],stage:i===0?2:4,purchaseStatus:i===0?"待发货":"已完成",purchaseCreatedAt:now,purchaseCompletedAt:i===0?undefined:now,shippedAt:i===0?undefined:now,carrier:i===0?undefined:"演示物流",trackingNumber:i===0?undefined:"SIM-OUTBOUND-01",platformSync:i===0?undefined:"模拟同步成功",purchaseAmountCny:totalCents/100,purchaseCost:cost,purchasePayment:{id:ids[i],method:"支付宝",paidAt:now,amountCny:totalCents/100,status:"模拟支付成功",demo:true},providerPurchase:{schema:1,applicationId:"E2E-FIXTURE",productId:original.supplyProductId,skuId:original.supplySkuId,price,delivery,deliveryCents,totalCents,ownerMemberId:"admin",warehouse:{kind:"supplier",id:"E2E-WH",name:"测试认证自有仓",revision:"E2E-V1"}}});
  }
  localStorage.setItem(key,JSON.stringify(rows));
  window.dispatchEvent(new Event("shuomi:demo-orders-updated"));
 },{key,original,price,delivery,deliveryCents,totalCents,cost,ids});
 const search=page.getByLabel("搜索采购记录");
 const find=async(id:string)=>{await search.fill(id);await page.getByRole("button",{name:"确认",exact:true}).click();return page.getByRole("row").filter({hasText:id})};
 const buyerDialog=page.getByRole("dialog",{name:"采购详情"});
 let row=await find(ids[0]);await expect(row).toContainText("待发货");
 await row.getByRole("button",{name:"查看详情"}).click();
 await buyerDialog.getByRole("button",{name:"申请退款",exact:true}).click();
 const historyDialog=page.getByRole("dialog",{name:"售后详情",exact:true});
 let buyer=historyDialog.getByRole("region",{name:"订单售后"});
 let form=page.getByRole("dialog",{name:"申请退款",exact:true});
 await expect(form).toBeVisible();
 await expect(form.getByLabel("申请退款金额（元）")).toHaveCount(0);
 await expect(form.getByRole("region",{name:"退款费用明细"})).toContainText("待核实，暂不退");
 await form.getByLabel("退款原因",{exact:true}).selectOption("不想要了");
 await form.getByLabel("售后原因").fill("未发货取消采购");
 await form.getByRole("button",{name:"提交申请",exact:true}).click();
 await expect(form).not.toBeVisible();
 await expect(buyerDialog.getByRole("region",{name:"订单售后"})).toHaveCount(0);
 await buyerDialog.getByRole("button",{name:"查看售后",exact:true}).click();
 await expect(buyer).toContainText("待供货商处理");
 await expect(buyerDialog).toContainText("售后中");
 const supplier=await context.newPage(),admin=await context.newPage();
 try{
  await supplier.goto(base+"/store-purchases"); // initialize this tab's store scope
  await supplier.goto(base+"/my-supply");
  const supply=supplier.locator("[data-my-supply]");
  await expect(supply.getByRole("heading",{name:/硕米优选|生态服务/})).toBeVisible();
  const hold=supply.getByRole("row").filter({hasText:ids[0]});
  await expect(hold).toContainText("售后暂停");
  await expect(hold.getByRole("button",{name:"去发货"})).toHaveCount(0);
  await supply.getByRole("button",{name:"售后管理",exact:true}).click();
  await supply.getByRole("row").filter({hasText:ids[0]}).getByRole("button",{name:"去处理"}).click();
  let seller=supply.getByRole("region",{name:"供货售后处理"});
  await seller.getByLabel("处理说明").fill("验收争议转平台");
  await seller.getByRole("button",{name:"提交异议至平台"}).click();
  await expect(buyer).toContainText("待平台审核");
  await admin.goto("/shuomi/admin/#finance/aftercare");
  let ar=admin.getByRole("row").filter({hasText:ids[0]});
  await ar.getByRole("button",{name:"去审核"}).click();
  await admin.locator("#afterNote").fill("演示驳回以验证发货恢复");
  await admin.getByRole("button",{name:"驳回",exact:true}).click();
  await expect(buyer).toContainText("已驳回");
  await supply.getByRole("button",{name:"订单管理",exact:true}).click();
  await expect(supply.getByRole("row").filter({hasText:ids[0]}).getByRole("button",{name:"去发货"})).toBeVisible();
  await historyDialog.getByRole("button",{name:"关闭",exact:true}).click();
  await buyerDialog.getByRole("button",{name:"关闭",exact:true}).last().click();
  row=await find(ids[1]);await expect(row).toContainText("已完成");
  await row.getByRole("button",{name:"查看详情"}).click();
  await buyerDialog.getByRole("button",{name:"申请退款",exact:true}).click();
  buyer=historyDialog.getByRole("region",{name:"订单售后"});
  form=page.getByRole("dialog",{name:"申请退款",exact:true});
  await form.getByLabel("售后类型").selectOption("return_refund");
  await form.getByLabel(/退货数量/).fill("2");
  await expect(form.getByLabel("申请退款金额（元）")).toHaveCount(0);
  await expect(form.getByRole("region",{name:"退款费用明细"})).toContainText("¥48.00");
  await expect(form.getByRole("button",{name:"费用明细",exact:true})).toHaveCount(0);
  await expect(form).toContainText("已发货仅退商品采购价");
  await form.getByLabel("退款原因",{exact:true}).selectOption("商品质量问题");
  await form.getByLabel("售后原因").fill("演示全部退货");
  await form.getByRole("button",{name:"提交申请",exact:true}).click();
  await expect(form).not.toBeVisible();
  await buyerDialog.getByRole("button",{name:"查看售后",exact:true}).click();
  await expect(buyer).toContainText("待供货商处理");
  await supply.getByRole("button",{name:"售后管理",exact:true}).click();
  await supply.getByRole("row").filter({hasText:ids[1]}).getByRole("button",{name:"去处理"}).click();
  seller=supply.getByRole("region",{name:"供货售后处理"});
  await seller.getByLabel("处理说明").fill("同意退货");
  await expect(seller.getByRole("button",{name:"同意退货"})).toBeDisabled();
  await seller.getByLabel("收件人").fill("测试收货仓");
  await seller.getByLabel("联系电话").fill("DEMO-RETURN");
  await seller.getByLabel("退货地址",{exact:true}).fill("演示退货地址");
  await seller.getByRole("checkbox",{name:"保存为常用退货地址"}).check();
  await seller.getByRole("button",{name:"同意退货"}).click();
  await expect(buyerDialog.getByRole("region",{name:"退货处理信息"})).toContainText("测试收货仓");
  await expect(buyer.getByRole("button",{name:"提交退货物流"})).toBeDisabled();
  await buyer.getByLabel("退货物流商").fill("演示物流");
  await buyer.getByLabel("退货运单号").fill("SIM-RETURN-E2E");
  await buyer.getByRole("button",{name:"提交退货物流"}).click();
  await expect(seller).toContainText("SIM-RETURN-E2E");
  await seller.getByLabel("处理说明").fill("两件均已收货");
  await seller.getByRole("button",{name:"确认收货"}).click();
  await expect(buyer).toContainText("待平台审核");
  ar=admin.getByRole("row").filter({hasText:ids[1]});
  await ar.getByRole("button",{name:"去审核"}).click();
  await admin.locator("#afterSupplier").fill("40");
  await admin.locator("#afterNote").fill("全额退款，商品供货款40元，配送费独立核算");
  await admin.getByRole("button",{name:"确认退款方案"}).click();
  await expect(buyer).toContainText("待退款");
  await ar.getByRole("button",{name:"去退款"}).click();
  await admin.getByRole("button",{name:"确认模拟退款成功"}).click();
  await expect(buyer).toContainText("模拟退款凭证：REFUND-DEMO-");
  await expect(buyerDialog).toContainText("已关闭");
  await expect(buyerDialog).toContainText("¥17.00");
  await expect(seller).toContainText("已扣减供货款：¥40.00");
  await historyDialog.getByRole("button",{name:"关闭",exact:true}).click();
  await buyerDialog.getByRole("button",{name:"关闭",exact:true}).last().click();
  await page.reload();
  row=await find(ids[1]);await expect(row).toContainText("已关闭");
 }finally{await supplier.close();await admin.close()}
});

test("repository apparel demonstration preserves the original 60.50 purchase while enabling aftercare only for exact fixture lineage",async()=>{
 const m=await import("../src/components/workbench/showcase-procurement-model");
 const {selectedCatalogFixtures}=await import("../src/components/workbench/showcase-selected-catalog-fixtures");
 const product=selectedCatalogFixtures.find(p=>p.id==="SMYX-DEMO-001")!;
 for(const [n,stage,status] of [[2,2,"待发货"],[8,4,"已完成"]] as const){
  const sku=product.skus[(n-1)%4],id="SIM-APPAREL-ORDER-01-"+String(n).padStart(3,"0");
  const original={id,storeId:"SIM-ADMIN-01",productId:"SIM-SHEIN-ADMIN-01-"+product.id,sku:sku.id,stage,origin:"shuomi",fulfillmentSource:"硕米优选",supplyProductId:product.id,supplySkuId:sku.id,created:"2026-11-28T13:42:00Z",purchaseId:"SIM-PURCHASE-"+id};
  const legacy=m.enrichApparelPurchase(original,"美国");
  const linked=m.linkHistoricalApparelDemo(legacy,"SM-ENT-000001","admin","美国");
  expect(linked).toMatchObject({purchaseStatus:status,purchaseAmountCny:60.5,purchaseId:original.purchaseId,providerPurchase:{totalCents:6050,deliveryCents:3250,price:{supplierCents:2800,customerCents:2800,platformDifferenceCents:0}}});
  expect(m.isPaidProviderPurchase(linked,"SM-ENT-000001","admin")).toBe(true);
  expect(m.linkHistoricalApparelDemo(linked,"SM-ENT-000001","admin","美国")).toBe(linked);
  const modified={...legacy,purchaseAmountCny:61};
  expect(m.linkHistoricalApparelDemo(modified,"SM-ENT-000001","admin","美国")).toBe(modified);
  expect(m.linkHistoricalApparelDemo(legacy,"SM-ENT-000002","admin","美国")).toBe(legacy);
  expect(m.linkHistoricalApparelDemo(legacy,"SM-ENT-000001","other","美国")).toBe(legacy);
 }
});

test("store sales synchronize thirteen append-only source-backed purchase and aftercare scenarios",async({page,context})=>{
 await page.goto("/shuomi/#/workbench/store-orders");
 const key="shuomi:demo-orders:SM-ENT-000001:SIM-ADMIN-01";
 const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]").filter((o:{id:string})=>o.id.startsWith("SIM-AFTERCARE-DEMO-")),key);
 await expect.poll(async()=>(await read()).length).toBe(13);
 const before=await read();
 expect(before.every((o:{id:string;purchaseId:string;created:string;purchaseCreatedAt:string;demoSaleSync?:{kind:string;syncedAt:string};purchasePayment?:{paidAt:string};shippedAt?:string;purchaseCompletedAt?:string})=>o.purchaseId==="SIM-PURCHASE-"+o.id&&o.demoSaleSync?.kind==="SHEIN_DEMO"&&o.created<=o.demoSaleSync.syncedAt&&o.demoSaleSync.syncedAt<=o.purchaseCreatedAt&&(!o.purchasePayment||o.purchaseCreatedAt<=o.purchasePayment.paidAt)&&(!o.shippedAt||!!o.purchasePayment&&o.purchasePayment.paidAt<=o.shippedAt)&&(!o.purchaseCompletedAt||!!o.shippedAt&&o.shippedAt<=o.purchaseCompletedAt))).toBe(true);
 const cases=await page.evaluate(()=>JSON.parse(localStorage.getItem("shuomi:provider-aftercare-demo-v1:SM-ENT-000001:admin")||"[]").filter((c:{id:string})=>c.id.startsWith("AF-DEMO-SCENARIO-")));
 expect(cases).toHaveLength(8);
 expect(new Set(cases.map((c:{status:string})=>c.status)).size).toBe(7);
 expect(cases.every((c:{source:{id:string;originalId:string}})=>before.some((o:{purchaseId:string;id:string})=>o.purchaseId===c.source.id&&o.id===c.source.originalId))).toBe(true);
 await page.getByLabel("搜索订单").fill("SIM-AFTERCARE-DEMO-RETURN");
 await page.getByRole("button",{name:"确认",exact:true}).click();
 const saleRow=page.getByRole("row").filter({hasText:"SIM-AFTERCARE-DEMO-RETURN"});
 await saleRow.getByRole("button",{name:"查看详情"}).click();
 const sale=page.getByRole("dialog",{name:"订单详情"});
 await expect(sale).toContainText("SHEIN 模拟订单同步");
 await expect(sale).toContainText("售后中");
 await sale.getByRole("button",{name:"查看采购",exact:true}).click();
 const linked=page.getByRole("dialog",{name:"采购详情"});
 await expect(linked).toContainText("SIM-PURCHASE-SIM-AFTERCARE-DEMO-RETURN");
 await linked.getByRole("button",{name:"查看售后",exact:true}).click();
 const linkedHistory=page.getByRole("dialog",{name:"售后详情",exact:true});
 await expect(linkedHistory).toContainText("待退货");
 await linkedHistory.getByRole("button",{name:"关闭",exact:true}).click();
 await linked.getByRole("button",{name:"关闭",exact:true}).last().click();
 await expect(linked).not.toBeVisible();
 await expect(sale).not.toBeVisible();
 await expect(page).toHaveURL(/store-orders/);
 await expect(page.getByLabel("搜索订单")).toHaveValue("SIM-AFTERCARE-DEMO-RETURN");
 await page.reload();
 await expect.poll(async()=>(await read()).length).toBe(13);
 expect(await read()).toEqual(before);
 // The pristine fixture has 01-002 at sale stage zero, not a purchase.
 // Reproduce the existing customer's prior paid demo transaction in this
 // isolated test browser; the production initializer must not change it.
 await page.evaluate(k=>{
  const rows=JSON.parse(localStorage.getItem(k)||"[]");
  const o=rows.find((r:{id:string})=>r.id==="SIM-APPAREL-ORDER-01-002");
  if(!o||o.purchaseId||o.supplySkuId!=="SMYX-001-BK-L")throw Error("unexpected original sale fixture");
  Object.assign(o,{stage:2,purchaseId:"SIM-PURCHASE-"+o.id,purchaseStatus:"待发货",purchaseCreatedAt:o.created,purchaseSupplier:"演示供货商 · 织造工厂",purchaseAmountCny:60.5,purchaseCost:{supplyPrice:28,inspection:1.2,packing:1.5,labeling:.8,freight:29,quantity:1,country:"美国",total:60.5,currency:"CNY"},purchasePayment:{id:"SIM-PURCHASE-"+o.id,method:"历史模拟采购",paidAt:o.created,amountCny:60.5,status:"模拟支付成功",demo:true}});
  localStorage.setItem(k,JSON.stringify(rows));
 },key);
 // The linked purchase dialog no longer changes route. Navigate explicitly only for the separate purchase-list migration check.
 await page.goto("/shuomi/#/workbench/store-purchases");
 const search=page.getByLabel("搜索采购记录");
 const dialog=page.getByRole("dialog",{name:"采购详情"});
 for(const suffix of ["01-002","01-005","01-008"]){
  const purchaseId="SIM-PURCHASE-SIM-APPAREL-ORDER-"+suffix;
  await search.fill(purchaseId);await page.getByRole("button",{name:"确认",exact:true}).click();
  const row=page.getByRole("row").filter({hasText:purchaseId});
  await expect(row).toHaveCount(1);
  await row.getByRole("button",{name:"查看详情"}).click();
  await expect(dialog.getByRole("button",{name:"申请退款",exact:true})).toBeVisible();
  await expect(dialog.getByRole("button",{name:"模拟供应商发货"})).toHaveCount(0);
  await expect(dialog).toContainText("¥60.50");
  await expect(dialog.getByRole("region",{name:"默认退货地址"})).toContainText("织造工厂演示退货仓");
  await dialog.getByRole("button",{name:"申请退款",exact:true}).click();
  const request=page.getByRole("dialog",{name:"申请退款",exact:true});
  await expect(request).toBeVisible();
  await expect(request).toContainText("¥28.00");
  await request.getByRole("button",{name:"取消",exact:true}).click();
  await expect(request).not.toBeVisible();
  await dialog.getByRole("button",{name:"关闭",exact:true}).last().click();
 }
 expect(await read()).toEqual(before);
 const admin=await context.newPage();try{await admin.goto("/shuomi/admin/#finance/aftercare");await expect(admin.getByRole("row").filter({hasText:"AF-DEMO-SCENARIO-REVIEW"})).toContainText("待平台审核")}finally{await admin.close()}
});

test("procurement submit and immediate payment are separate and keep the same pending order on resume",async({page})=>{
 test.setTimeout(90000);
 const base="/shuomi/#/workbench",key="shuomi:demo-orders:SM-ENT-000001:SIM-ADMIN-01",id1="SIM-APPAREL-ORDER-01-001",id2="SIM-APPAREL-ORDER-01-002";
 const read=(id:string)=>page.evaluate(({key,id})=>JSON.parse(localStorage.getItem(key)||"[]").find((o:{id:string})=>o.id===id),{key,id});
 await page.goto(base+"/store-orders");
 const openSale=async(id:string,label:string)=>{await expect(page).toHaveURL(/store-orders/);await expect(page.locator("[data-commerce-dialog-host]")).toHaveCount(0);await page.getByLabel("搜索订单").fill(id);await page.getByRole("button",{name:"确认",exact:true}).click();await page.getByRole("row").filter({hasText:id}).getByRole("button",{name:label,exact:true}).click();return page.getByRole("dialog",{name:"优选商品详情"})};
 let product=await openSale(id1,"去采购");
 await expect(product.getByRole("button",{name:"提交采购",exact:true})).toBeVisible();
 await product.getByRole("button",{name:"取消",exact:true}).click();
 await expect(page).toHaveURL(/store-orders/);
 await expect(page.getByLabel("搜索订单")).toHaveValue(id1);
 expect((await read(id1)).purchaseId).toBeUndefined();
 product=await openSale(id1,"去采购");
 await product.getByRole("button",{name:"提交采购",exact:true}).click();
 let detail=page.getByRole("dialog",{name:"采购详情"});
 await expect(detail).toBeVisible();
 await expect(detail).toContainText("待支付");
 await expect(page).toHaveURL(/store-orders/);
 await detail.getByRole("button",{name:"查看订单",exact:true}).click();
 const linkedSale=page.getByRole("dialog",{name:"订单详情"});
 await expect(linkedSale).toContainText(id1);
 await linkedSale.getByRole("button",{name:"查看采购",exact:true}).click();
 await expect(detail).toBeVisible();
 await expect(page.locator("[data-commerce-dialog-host]")).toHaveCount(1);
 await expect(page.getByRole("dialog",{name:"确认支付"})).toHaveCount(0);
 const before=await read(id1);expect(before.purchaseStatus).toBe("待支付");expect(before.purchasePayment).toBeUndefined();
 await detail.getByRole("button",{name:"去支付",exact:true}).click();
 product=page.getByRole("dialog",{name:"优选商品详情"});
 await expect(product.getByRole("button",{name:"提交采购",exact:true})).toHaveCount(0);
 await product.getByRole("button",{name:"继续支付",exact:true}).click();
 let pay=page.getByRole("dialog",{name:"确认支付"});
 await expect(pay).toBeVisible();
 await pay.getByRole("button",{name:"稍后支付",exact:true}).click();
 await expect(detail).toContainText("待支付");
 expect((await read(id1)).purchaseId).toBe(before.purchaseId);
 expect((await read(id1)).purchaseCreatedAt).toBe(before.purchaseCreatedAt);
 await detail.getByRole("button",{name:"关闭",exact:true}).click();
 await expect(detail).not.toBeVisible();
 await expect(page.getByLabel("搜索订单")).toHaveValue(id1);
 product=await openSale(id1,"去支付");
 await product.getByRole("button",{name:"继续支付",exact:true}).click();
 await pay.getByRole("button",{name:"模拟支付成功",exact:true}).click();
 await expect(detail).toContainText("待发货");
 await expect(page).toHaveURL(/store-orders/);
 await detail.getByRole("button",{name:"关闭",exact:true}).click();
 await expect(page.getByLabel("搜索订单")).toHaveValue(id1);
 await expect(page.getByRole("row").filter({hasText:id1})).toContainText("待发货");
 expect((await read(id1)).purchaseId).toBe(before.purchaseId);
 expect((await read(id1)).purchasePayment.amountCny).toBe(60.5);
 product=await openSale(id2,"去采购");
 await product.getByRole("button",{name:"立即支付",exact:true}).click();
 await expect(pay).toBeVisible();
 const second=await read(id2);expect(second.purchaseStatus).toBe("待支付");
 const walletKey="shuomi-showcase-plans-direct-purchases-v1";
 const walletBefore=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]"),walletKey);
 await pay.getByRole("button",{name:"钱包余额"}).click();
 await expect(pay).toContainText("企业钱包可用余额");
 await pay.getByRole("button",{name:"确认钱包支付",exact:true}).click();
 await expect(detail).toContainText("待发货");
 const paid=await read(id2);expect(paid.purchaseId).toBe(second.purchaseId);expect(paid.purchasePayment.method).toBe("钱包余额");
 const walletAfter=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]"),walletKey);
 expect(walletAfter).toHaveLength(walletBefore.length+1);
 expect(walletAfter[0]).toMatchObject({type:"商品采购",amountCny:paid.purchasePayment.amountCny,procurementSource:{purchaseId:paid.purchaseId,orderId:id2}});
 await page.reload();
 expect(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]"),walletKey)).toEqual(walletAfter);
 expect((await read(id2)).purchasePayment.method).toBe("钱包余额");
});

test("delivery refund eligibility is separate from retained paid fees and blocks shipped delivery refunds",async()=>{
 const {purchaseDeliveryRefundLimit,initialPurchaseServices}=await import("../src/components/workbench/showcase-procurement-model");
 const {requestAftercare,decideAftercare,supplierRespond,recordRefundSuccess}=await import("../src/lib/workbench/provider-aftercare");
 const {refundableDeliveryFees,totalRefundableCustomerCents,totalRemainingCustomerCents}=await import("../src/lib/workbench/provider-commerce");
 const fees={inspection:120,packing:150,labeling:80,freight:2900},at="2026-12-05T00:00:00Z";
 const progress=initialPurchaseServices(at);progress.inspection={status:"completed",at};progress.labeling={status:"completed",at};
 expect(purchaseDeliveryRefundLimit({purchaseStatus:"待发货",purchaseServiceProgress:progress},fees)).toEqual({inspection:0,packing:150,labeling:0,freight:2900});
 expect(purchaseDeliveryRefundLimit({purchaseStatus:"待发货"},fees)).toEqual({inspection:0,packing:0,labeling:0,freight:0});
 const shipped={...order(),deliveryFees:fees,deliveryRefundLimit:purchaseDeliveryRefundLimit({purchaseStatus:"运输中",purchaseServiceProgress:progress},fees)};
 expect(refundableDeliveryFees(shipped)).toEqual({inspection:0,packing:0,labeling:0,freight:0});
 expect(()=>requestAftercare(shipped,[],{id:"BAD",kind:"refund",reason:"x",requestedCents:0,requestedDelivery:fees})).toThrow();
 const c=supplierRespond(requestAftercare(shipped,[],{id:"OK",kind:"refund",reason:"x",requestedCents:shipped.price.customerCents}),true,"ok");
 expect(()=>decideAftercare(shipped,c,{approved:true,customerCents:shipped.price.customerCents,supplierCents:shipped.price.supplierCents,deliveryRefunds:fees,note:"x"})).toThrow();
 const approved=decideAftercare(shipped,c,{approved:true,customerCents:shipped.price.customerCents,supplierCents:shipped.price.supplierCents,note:"x"});
 const net=recordRefundSuccess(shipped,approved,"DEMO-R",shipped.price.customerCents).order;
 expect(totalRefundableCustomerCents(net)).toBe(0);
 expect(totalRemainingCustomerCents(net)).toBe(3250);
});

test("buyer refund amount is read-only, derives from supplier service execution and freezes further supplier work",async({page,context})=>{
 test.setTimeout(90000);
 const base="/shuomi/#/workbench",id="SIM-PURCHASE-SIM-AFTERCARE-DEMO-SHIP";
 await page.goto(base+"/store-purchases");
 const search=page.getByLabel("搜索采购记录");
 await search.fill(id);await page.getByRole("button",{name:"确认",exact:true}).click();
 const row=page.getByRole("row").filter({hasText:id});
 await row.getByRole("button",{name:"查看详情"}).click();
 const detail=page.getByRole("dialog",{name:"采购详情"});
 const seller=await context.newPage();
 try{
  await seller.goto(base+"/store-purchases");await seller.goto(base+"/my-supply");
  const root=seller.locator("[data-my-supply]"),srow=root.getByRole("row").filter({hasText:id});
  await srow.getByRole("button",{name:"去发货"}).click();
  const sd=seller.getByRole("dialog",{name:"供应记录详情"});
  await sd.getByRole("checkbox",{name:"质检已发生"}).check();
  await sd.getByRole("checkbox",{name:"贴标已发生"}).check();
  await sd.getByRole("button",{name:"确认服务进度（演示）"}).click();
  await detail.getByRole("button",{name:"申请退款",exact:true}).click();
  const form=page.getByRole("dialog",{name:"申请退款",exact:true}),fees=form.getByRole("region",{name:"退款费用明细"});
  await expect(form).toContainText("¥58.50");
  await expect(fees).toContainText("已发生，不退");
  await expect(fees).toContainText("未发生，可退");
  await expect(fees.getByRole("checkbox")).toHaveCount(0);
  await expect(fees.getByRole("textbox")).toHaveCount(0);
  await form.getByLabel("退款原因",{exact:true}).selectOption("不想要了");
  await form.getByRole("button",{name:"提交申请",exact:true}).click();
  await expect(form).not.toBeVisible();
  await expect(srow).toContainText("售后暂停");
  await expect(srow.getByRole("button",{name:"去发货"})).toHaveCount(0);
  await srow.getByRole("button",{name:"详情",exact:true}).click();
  await expect(sd.getByRole("button",{name:"确认服务进度（演示）"})).toHaveCount(0);
 }finally{await seller.close()}
});

test("order fulfillment status cards, supplier shipping and retry use the same record",async({page,context})=>{
 test.setTimeout(90000);
 const base="/shuomi/#/workbench",key="shuomi:demo-orders:SM-ENT-000001:SIM-ADMIN-01",saleId="SIM-AFTERCARE-DEMO-SHIP",purchaseId="SIM-PURCHASE-"+saleId;
 await page.goto(base+"/store-orders");
 const search=page.getByLabel("搜索订单");
 await search.fill(saleId);await page.getByRole("button",{name:"确认",exact:true}).click();
 const row=page.getByRole("row").filter({hasText:saleId}),cards=page.getByRole("region",{name:"订单状态统计"});
 await expect(cards.getByRole("button")).toHaveCount(6);
 await expect(row).toContainText("待发货");
 await cards.getByRole("button",{name:/待发货/}).click();await expect(row).toBeVisible();
 await cards.getByRole("button",{name:/运输中/}).click();await expect(row).toHaveCount(0);
 await cards.getByRole("button",{name:/全部订单/}).click();
 const supplier=await context.newPage();
 try{
  await supplier.goto(base+"/store-purchases");await supplier.goto(base+"/my-supply");
  const srow=supplier.locator("[data-my-supply]").getByRole("row").filter({hasText:purchaseId});
  await srow.getByRole("button",{name:"去发货"}).click();
  const sd=supplier.getByRole("dialog",{name:"供应记录详情"});
  await sd.getByLabel("物流商",{exact:true}).fill("演示联动物流");
  await sd.getByLabel("运单号",{exact:true}).fill("SIM-SYNC-ORDER-01");
  await sd.getByRole("button",{name:"确认发货（演示）"}).click();
  await expect(row).toContainText("运输中");
  await expect(row.getByRole("button")).toHaveCount(2);
  await expect(row.getByRole("button",{name:"查看物流"})).toHaveCount(0);
  await row.getByRole("button",{name:"查看详情"}).click();
  const detail=page.getByRole("dialog",{name:"订单详情"});
  await expect(detail).toContainText("SIM-SYNC-ORDER-01");
  await expect(detail).toContainText("模拟同步成功");
  await detail.getByRole("button",{name:"关闭",exact:true}).last().click();
  await page.evaluate(({key,saleId})=>{const rows=JSON.parse(localStorage.getItem(key)||"[]");localStorage.setItem(key,JSON.stringify(rows.map((o:{id:string})=>o.id===saleId?{...o,platformSync:"模拟同步失败"}:o)));window.dispatchEvent(new Event("shuomi:demo-orders-updated"))},{key,saleId});
  await page.getByLabel("订单状态",{exact:true}).selectOption("履约异常");
  await expect(row).toContainText("运输中");
  await expect(row).toContainText("同步异常");
  await row.getByRole("button",{name:"去处理",exact:true}).click();
  await detail.getByRole("button",{name:"重新同步",exact:true}).click();
  await expect(detail).toContainText("模拟同步成功");
  await detail.getByRole("button",{name:"关闭",exact:true}).last().click();
  await expect(row).toHaveCount(0);
 }finally{await supplier.close()}
});

test("closed procurement metric reflects real records and filters using the existing status tab",async({page})=>{
 await page.goto("/shuomi/#/workbench/store-purchases");
 const cards=page.getByRole("region",{name:"采购状态统计"}),tabs=page.getByRole("navigation",{name:"采购状态"});
 await expect(cards.getByRole("button")).toHaveCount(6);
 const search=page.getByLabel("搜索采购记录");
 await search.fill("SIM-PURCHASE-SIM-AFTERCARE-DEMO-CANCEL");
 await page.getByRole("button",{name:"确认",exact:true}).click();
 const closed=cards.getByRole("button",{name:/已关闭/});
 await expect(closed).toContainText("1");
 await closed.click();
 await expect(closed).toHaveAttribute("aria-pressed","true");
 await expect(tabs.getByRole("button",{name:/已关闭/})).toHaveAttribute("aria-pressed","true");
 await expect(page.getByRole("row").filter({hasText:"SIM-PURCHASE-SIM-AFTERCARE-DEMO-CANCEL"})).toContainText("已关闭");
 await closed.click();
 await expect(tabs.getByRole("button",{name:/全部采购/})).toHaveAttribute("aria-pressed","true");
});

test("purchase detail opens associated sale in place and returns without resetting filter",async({page})=>{
 await page.goto("/shuomi/#/workbench/store-purchases");
 const search=page.getByLabel("搜索采购记录"),id="SIM-PURCHASE-SIM-AFTERCARE-DEMO-RECEIPT";
 await search.fill(id);await page.getByRole("button",{name:"确认",exact:true}).click();
 await page.getByRole("row").filter({hasText:id}).getByRole("button",{name:"查看详情",exact:true}).click();
 const purchase=page.getByRole("dialog",{name:"采购详情"});
 await expect(purchase.getByRole("button",{name:"关闭",exact:true})).toHaveCount(1);
 await purchase.getByRole("button",{name:"查看订单",exact:true}).click();
 const order=page.getByRole("dialog",{name:"订单详情"});
 await expect(order).toContainText("SIM-AFTERCARE-DEMO-RECEIPT");
 await expect(page).toHaveURL(/store-purchases/);
 await order.getByRole("button",{name:"返回上一级",exact:true}).click();
 await expect(purchase).toBeVisible();
 await purchase.getByRole("button",{name:"关闭",exact:true}).click();
 await expect(search).toHaveValue(id);
 // Closing a nested sale must dismiss the entire stack, not reopen the original purchase.
 await page.getByRole("row").filter({hasText:id}).getByRole("button",{name:"查看详情",exact:true}).click();
 await purchase.getByRole("button",{name:"查看订单",exact:true}).click();
 await order.getByRole("button",{name:"关闭",exact:true}).first().click();
 await expect(order).not.toBeVisible();
 await expect(purchase).not.toBeVisible();
 await expect(page.locator("[data-commerce-dialog-host]")).toHaveCount(0);
 await expect(page).toHaveURL(/store-purchases/);
 await expect(search).toHaveValue(id);
 await search.fill("SIM-PURCHASE-SIM-AFTERCARE-DEMO-SHIP");
 await page.getByRole("button",{name:"确认",exact:true}).click();
 await expect(page.getByRole("row").filter({hasText:"SIM-PURCHASE-SIM-AFTERCARE-DEMO-SHIP"})).toBeVisible();
});

// Platform metrics must not relabel procurement aftercare, cancellations or unpaid orders.
test("platform status cards are independent of unchanged fulfillment dropdown",async({page})=>{
 await page.goto("/shuomi/#/workbench/store-orders");
 const cards=page.getByRole("region",{name:"订单状态统计"}),search=page.getByLabel("搜索订单"),filter=page.getByLabel("订单状态",{exact:true});
 await expect(cards.getByRole("button")).toHaveCount(6);
 await expect(filter.locator("option")).toHaveText(["全部状态","待采购","待支付","待发货","运输中","已完成","售后中","已关闭","履约异常"]);
 const find=async(id:string)=>{await search.fill(id);await page.getByRole("button",{name:"确认",exact:true}).click();return page.getByRole("row").filter({hasText:id})};
 const metric=(label:string)=>cards.getByRole("button",{name:new RegExp(label)}).locator("strong");
 let row=await find("SIM-AFTERCARE-DEMO-PAY");
 await expect(metric("待发货")).toHaveText("1");
 await cards.getByRole("button",{name:/待发货/}).click();
 await expect(row).toContainText("待支付");
 await expect(filter).toHaveValue("全部状态");
 await filter.selectOption("待支付");
 await expect(row).toBeVisible();
 await expect(cards.getByRole("button",{name:/待发货/})).toHaveAttribute("aria-pressed","true");
 await expect(row.locator("td").nth(6)).toHaveText("待发货");
 await expect(row.locator("td").nth(7)).toContainText("待支付");
 await filter.selectOption("全部状态");
 await cards.getByRole("button",{name:/全部订单/}).click();
 row=await find("SIM-AFTERCARE-DEMO-CANCEL");
 await expect(metric("待发货")).toHaveText("1");
 await expect(metric("已关闭")).toHaveText("0");
 row=await find("SIM-AFTERCARE-DEMO-RECEIPT");
 await expect(metric("已完成")).toHaveText("1");
 await expect(metric("售后中")).toHaveText("0");
 await filter.selectOption("售后中");
 await expect(row).toBeVisible();
 await cards.getByRole("button",{name:/已完成/}).click();
 await expect(row).toBeVisible();
 await expect(filter).toHaveValue("售后中");
 // Explicit platform state is independent even when the purchase remains complete.
 await page.evaluate(()=>{const k="shuomi:demo-orders:SM-ENT-000001:SIM-ADMIN-01";const rows=JSON.parse(localStorage.getItem(k)||"[]");localStorage.setItem(k,JSON.stringify(rows.map((o:{id:string})=>o.id==="SIM-AFTERCARE-DEMO-RECEIPT"?{...o,platformOrderStatus:"售后中"}:o)));window.dispatchEvent(new Event("shuomi:demo-orders-updated"))});
 await expect(metric("售后中")).toHaveText("1");
 await expect(metric("已完成")).toHaveText("0");
 await cards.getByRole("button",{name:/售后中/}).click();
 await expect(row).toBeVisible();
});

test("order fulfillment reuses the existing store switch dialog, preserves columns and combines both filters",async({page})=>{
 await page.goto("/shuomi/#/workbench/store-orders");
 const cards=page.getByRole("region",{name:"订单状态统计"}),filter=page.getByLabel("订单状态",{exact:true});
 const table=page.getByRole("table"),search=page.getByLabel("搜索订单"),switcher=page.getByRole("button",{name:"切换店铺",exact:true});
 await expect(table.getByRole("columnheader")).toHaveText(["订单编号 / 时间","商品信息","所属店铺","供货来源","数量","订单金额","平台订单状态","履约状态","操作"]);
 await expect(page.getByLabel("当前订单店铺")).toContainText("全部店铺");
 await expect(page.getByRole("button",{name:"管理我的店铺",exact:true})).toHaveCount(0);
 const before=Number(await cards.getByRole("button",{name:/全部订单/}).locator("strong").innerText());
 await switcher.click();
 const picker=page.getByRole("dialog",{name:"选择已绑定店铺"});
 const storeSearch=picker.getByLabel("搜索店铺名称或平台 ID");
 await storeSearch.fill("SIM-SHEIN-ADMIN-02");
 const choice=picker.getByRole("button").filter({hasText:"平台 ID：SIM-SHEIN-ADMIN-02"});
 await expect(choice).toHaveCount(1);
 await choice.click();
 await expect(picker).not.toBeVisible();
 await expect(page).toHaveURL(/store-orders/);
 await expect(page.getByLabel("当前订单店铺")).toContainText("管理员演示店铺02");
 await expect.poll(async()=>Number(await cards.getByRole("button",{name:/全部订单/}).locator("strong").innerText())).toBeLessThan(before);
 await expect(table.getByRole("row").filter({hasText:"管理员演示店铺01"})).toHaveCount(0);
 await switcher.click();
 await picker.getByRole("button",{name:/全部店铺/}).click();
 await expect(page.getByLabel("当前订单店铺")).toContainText("全部店铺");
 await search.fill("SIM-AFTERCARE-DEMO-PAY");
 await page.getByRole("button",{name:"确认",exact:true}).click();
 const row=table.getByRole("row").filter({hasText:"SIM-AFTERCARE-DEMO-PAY"});
 await filter.selectOption("待支付");
 await cards.getByRole("button",{name:/待发货/}).click();
 await expect(row).toBeVisible();
 await expect(filter).toHaveValue("待支付");
 await cards.getByRole("button",{name:/已完成/}).click();
 await expect(row).toHaveCount(0);
 await expect(filter).toHaveValue("待支付");
 await cards.getByRole("button",{name:/待发货/}).click();
 await expect(row.getByRole("button",{name:"去支付"})).toBeVisible();
 await row.getByRole("button",{name:"查看详情",exact:true}).click();
 const orderDetail=page.getByRole("dialog",{name:"订单详情"});
 await expect(orderDetail.getByText("平台订单状态",{exact:true})).toBeVisible();
 await expect(orderDetail.getByText("履约状态",{exact:true})).toBeVisible();
 await expect(orderDetail.locator("dl > div").filter({has:page.getByText("平台订单状态",{exact:true})}).locator("dd")).toHaveText("待发货");
 await expect(orderDetail.locator("dl > div").filter({has:page.getByText("履约状态",{exact:true})}).locator("dd")).toHaveText("待支付");
 await orderDetail.getByRole("button",{name:"关闭",exact:true}).first().click();
 await filter.selectOption("待采购");
 await expect(row).toHaveCount(0);
 await expect(cards.getByRole("button",{name:/待发货/})).toHaveAttribute("aria-pressed","true");
 await page.getByRole("button",{name:"重置",exact:true}).click();
 await expect(filter).toHaveValue("全部状态");
 await expect(cards.getByRole("button",{name:/全部订单/})).toHaveAttribute("aria-pressed","true");
});

 test("product sync card keeps store information and actions without duplicate store summary",async({page})=>{
 await page.goto("/shuomi/#/workbench/store-products");
 const panel=page.getByRole("region",{name:"店铺商品同步"});
 await expect(panel.getByRole("heading",{name:"选择店铺与同步商品"})).toBeVisible();
 await expect(panel.getByText("管理员演示店铺01",{exact:true})).toHaveCount(1);
 await expect(panel.getByText(/平台店铺 ID：SIM-SHEIN-ADMIN-01/)).toBeVisible();
 await expect(panel.getByText(/最近商品同步：/)).toBeVisible();
 await expect(panel.getByRole("button",{name:"同步商品",exact:true})).toBeEnabled();
 await panel.getByRole("button",{name:/选择店铺/}).click();
 const picker=page.getByRole("dialog",{name:"选择已绑定店铺"});
 await picker.getByLabel("搜索店铺名称或平台 ID").fill("SIM-SHEIN-ADMIN-02");
 await picker.getByRole("button").filter({hasText:"平台 ID：SIM-SHEIN-ADMIN-02"}).click();
 await expect(picker).not.toBeVisible();
 await expect(panel.getByText("管理员演示店铺02",{exact:true})).toHaveCount(1);
 await expect(panel.getByText(/平台店铺 ID：SIM-SHEIN-ADMIN-02/)).toBeVisible();
 await panel.getByRole("button",{name:"同步商品",exact:true}).click();
 await expect(panel.getByRole("status")).toContainText(/模拟同步成功|已保留上次同步记录/);
 await expect(page).toHaveURL(/store-products/);
});



test("preferred supplier gallery uses immutable reviewed SKU snapshots instead of live own-product images",async({page})=>{
 const base="/shuomi/#/workbench";
 const first="/shuomi/assets/selected-market/SMYX-DEMO-001/white-01.png",second="/shuomi/assets/selected-market/SMYX-DEMO-001/white-02.png",changed="/shuomi/assets/selected-market/SMYX-DEMO-002/gray-01.png";
 await page.addInitScript(({first,second,changed})=>{
  const key="shuomi:preferred-applications-demo-v2:SM-ENT-000001:admin";
  const product={sourceProductId:"APPROVED-GALLERY",sku:"LOCKED-1",name:"审核锁定测试商品",image:first,category:"服装",batchId:"GALLERY",versionId:"V1",versionName:"V1",platform:"硕米平台",site:"自有商品库",description:"审核前商品说明",skuCount:1,skuSnapshots:[{id:1,skuCode:"LOCKED-1",name:"审核前变体",images:[first,second]}]};
  sessionStorage.setItem(key,JSON.stringify([{id:"SQ-DEMO-GALLERY",createdAt:"2026-12-01T00:00:00Z",updatedAt:"2026-12-02T00:00:00Z",status:"已通过",reviewNote:"测试",reviewOrigin:"仅演示",secondaryOptimization:"已完成",products:[product],supply:{stock:"20",moq:"1",dispatch:"2天",origin:"中国",pricing:"25",returns:"按规则",currency:"CNY",skuPrices:{"APPROVED-GALLERY:1":{price:"25",quantity:"20",moq:"1"}}}}]));
  localStorage.setItem("shuomi:own-product-records-v1:SM-ENT-000001:admin",JSON.stringify([{id:"APPROVED-GALLERY",batchId:"GALLERY",name:"未经审核的新名称",status:"已入库",skus:[{id:1,skuCode:"UNAPPROVED-1",name:"未经审核的新名称",description:"未经审核",images:[changed]}]}]));
 },{first,second,changed});
 await page.goto(base+"/my-supply/preferred");
 const root=page.locator("[data-my-supply]"),row=root.getByRole("row").filter({hasText:"审核锁定测试商品"});
 await expect(row).toBeVisible();
 await expect(row.getByRole("img")).toHaveAttribute("src",first);
 await row.getByRole("button",{name:"放大查看审核锁定测试商品"}).click();
 const gallery=root.getByRole("dialog",{name:"商品图片预览"});
 await expect(gallery).toContainText("1 / 2");
 await gallery.getByRole("button",{name:"下一张"}).click();
 await expect(gallery.getByRole("img",{name:"审核锁定测试商品 2"})).toHaveAttribute("src",second);
 await gallery.getByRole("button",{name:"放大图片"}).click();
 await expect(gallery.getByRole("button",{name:"缩小图片"})).toBeVisible();
 await gallery.getByRole("button",{name:"关闭",exact:true}).click();
 await row.getByRole("button",{name:"管理",exact:true}).click();
 const detail=root.getByRole("dialog",{name:"供应记录详情"});
 await expect(detail).toContainText("LOCKED-1");
 await expect(detail).toContainText("审核前商品说明");
 await expect(detail).not.toContainText("未经审核的新名称");
 await detail.getByRole("button",{name:"关闭",exact:true}).click();
 await page.goto(base+"/supply/selected");
 await page.getByRole("textbox",{name:"搜索优选商品"}).fill("审核锁定测试商品");
 await page.getByRole("textbox",{name:"搜索优选商品"}).press("Enter");
 await expect(page.getByRole("img",{name:"审核锁定测试商品",exact:true})).toHaveAttribute("src",first);
 await expect(page.getByText("未经审核的新名称",{exact:true})).toHaveCount(0);
});


test("the two existing apparel fixtures belong only to the scoped demo supplier without creating duplicate catalog items or approvals",async({page})=>{
 const {readOwnedApparelSupplyFixtures}=await import("../src/components/workbench/showcase-selected-catalog-fixtures");
 const {fixedCatalogDemoSnapshot}=await import("../src/components/workbench/showcase-procurement-model");
 const owned=readOwnedApparelSupplyFixtures("SM-ENT-000001","admin");
 expect(owned.map(x=>x.product.id)).toEqual(["SMYX-DEMO-001","SMYX-DEMO-002"]);
 expect(readOwnedApparelSupplyFixtures("SM-ENT-000002","admin")).toEqual([]);
 expect(readOwnedApparelSupplyFixtures("SM-ENT-000001","other")).toEqual([]);
 for(const row of owned){
  expect(row.product.skus).toHaveLength(4);
  for(const sku of row.product.skus){
   const snapshot=fixedCatalogDemoSnapshot("SM-ENT-000001","admin",row.product.id,sku.id,"美国",1);
   expect(snapshot).toMatchObject({applicationId:row.applicationId,productId:row.product.id,skuId:sku.id,price:{supplierCents:sku.price*100}});
  }
 }
 await page.goto("/shuomi/#/workbench/my-supply/preferred");
 const root=page.locator("[data-my-supply]");
 await expect(root.getByRole("heading",{name:"硕米优选",exact:true})).toBeVisible();
 for(const {product} of owned){
  const row=root.getByRole("row").filter({hasText:product.name});
  await expect(row).toHaveCount(1);
  await expect(row).toContainText(product.id);
  await expect(row).toContainText("4 个 SKU");
  await expect(row).toContainText("¥"+product.price.toFixed(2));
  await expect(row.getByRole("img",{name:product.name})).toBeVisible();
  await row.getByRole("button",{name:"管理",exact:true}).click();
  const detail=root.getByRole("dialog",{name:"供应记录详情"});
  await expect(detail).toContainText(product.skus[0].id);
  await expect(detail).toContainText(product.skus[3].id);
  await detail.getByRole("button",{name:"关闭",exact:true}).click();
 }
 await expect(root.getByRole("row").filter({hasText:"SMYX-DEMO-003"})).toHaveCount(0);
 await page.reload();
 await expect(root.getByRole("row").filter({hasText:"SMYX-DEMO-001"})).toHaveCount(1);
});


test("existing apparel demo account opens the ecology provider once with approved service and linked pricing",async({page})=>{
 const base="/shuomi/#/workbench";
 await page.goto(base+"/store-orders");
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem("shuomi:demo-orders:SM-ENT-000001:SIM-ADMIN-01")||"[]").some((r:{id:string})=>r.id==="SIM-APPAREL-ORDER-01-002"))).toBe(true);
 await page.goto(base+"/my-supply/ecology");
 const root=page.locator("[data-my-supply]");
 const service=root.getByRole("row").filter({hasText:"SHEIN 店铺运营诊断"});
 await expect(service).toHaveCount(1);
 await expect(service).toContainText("¥300.00/次");
 await expect(service).toContainText("已暂停");
 const key="shuomi:eco-demo-provider-v1:SM-ENT-000001:admin";
 const before=await page.evaluate(k=>localStorage.getItem(k),key);
 await page.reload();
 await expect(service).toHaveCount(1);
 expect(await page.evaluate(k=>localStorage.getItem(k),key)).toBe(before);
 await page.goto(base+"/services/market");
 await expect(page.getByRole("heading",{name:"SHEIN 店铺运营诊断",exact:true})).toHaveCount(0);
 await expect(page.locator('article[class*="serviceCard"]')).toHaveCount(3);
});


test("warehouse ownership is pinned to the purchase snapshot and unknown orders fail closed",async()=>{
 const {fixedCatalogDemoSnapshot,purchaseWarehouse,supplierMayFulfill}=await import("../src/components/workbench/showcase-procurement-model");
 const a=fixedCatalogDemoSnapshot("SM-ENT-000001","admin","SMYX-DEMO-001","SMYX-001-BK-M","美国",1)!;
 const b=fixedCatalogDemoSnapshot("SM-ENT-000001","admin","SMYX-DEMO-002","SMYX-002-BK-M","美国",1)!;
 expect(purchaseWarehouse({providerPurchase:a})?.kind).toBe("platform");
 expect(supplierMayFulfill({providerPurchase:a})).toBe(false);
 expect(supplierMayFulfill({providerPurchase:b})).toBe(true);
 expect(supplierMayFulfill({providerPurchase:{...b,warehouse:undefined}})).toBe(false);
 expect(a.price.supplierCents).toBe(2800);expect(b.price.supplierCents).toBe(6500);
});

test("platform warehouse replenishment requires supplier dispatch and accepted inbound quantity, not requested quantity",async({page,context})=>{
 const base="/shuomi/#/workbench";
 await page.goto(base+"/my-supply/preferred");
 const root=page.locator("[data-my-supply]"),row=root.getByRole("row").filter({hasText:"SMYX-DEMO-001"});
 await row.getByRole("button",{name:"管理",exact:true}).click();
 const detail=root.getByRole("dialog",{name:"供应记录详情"});
 await detail.getByRole("button",{name:"申请补货",exact:true}).click();
 await detail.getByLabel("补货数量 SMYX-001-BK-M",{exact:true}).fill("10");
 await detail.getByLabel("预计发货日期").fill("2099-01-01");
 await detail.getByRole("button",{name:"提交补货申请"}).click();
 await expect(detail).toContainText("待硕米确认");
 const admin=await context.newPage();
 try{
  await admin.goto("/shuomi/admin/#supply/replenishment");
  const arow=admin.getByRole("row").filter({hasText:"纯棉圆领短袖T恤"});
  await expect(arow).toHaveCount(1);
  await arow.getByRole("button",{name:"去确认"}).click();
  await admin.getByRole("button",{name:"确认补货",exact:true}).click();
  await expect(detail).toContainText("待供应商发货");
  await detail.getByLabel("补货物流商").fill("演示物流");
  await detail.getByLabel("补货运单号").fill("DEMO-INBOUND-001");
  await detail.getByRole("button",{name:"确认补货发货"}).click();
  await expect(arow).toContainText("运输中");
  await arow.getByRole("button",{name:"去收货"}).click();
  await admin.getByRole("button",{name:"确认收货"}).click();
  await expect(arow).toContainText("待入库验收");
  await arow.getByRole("button",{name:"去验收"}).click();
  await admin.getByLabel("合格数量 SMYX-001-BK-M").fill("8");
  await admin.locator("#whNote").fill("两件质检不合格");
  await admin.getByRole("button",{name:"确认验收入库"}).click();
  await expect(arow).toContainText("已入库");
  await expect(detail).toContainText("合格 8");
  await detail.getByRole("button",{name:"商品概况",exact:true}).click();
  await expect(detail.getByRole("table").filter({hasText:"累计合格入库"}).getByRole("row").filter({hasText:"SMYX-001-BK-M"})).toContainText("8 件");
  await expect(detail.getByRole("button",{name:"申请补货",exact:true})).toBeVisible();
  await page.reload();
  await expect(row).toHaveCount(1);
  await row.getByRole("button",{name:"管理",exact:true}).click();
  await detail.getByRole("button",{name:"申请补货",exact:true}).click();
  await expect(detail).toContainText("合格 8");
 }finally{await admin.close()}
});

test("warehouse inventory projection separates reservations and physical stock from accepted receipts",async({page})=>{
 await page.goto("/shuomi/#/workbench/store-orders");
 const key="shuomi:demo-orders:SM-ENT-000001:SIM-ADMIN-01";
 await expect.poll(()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]").some((r:{id:string})=>r.id==="SIM-APPAREL-ORDER-01-002"),key)).toBe(true);
 await page.goto("/shuomi/#/workbench/my-supply/preferred");
 const root=page.locator("[data-my-supply]"),row=root.getByRole("row").filter({hasText:"SMYX-DEMO-001"});
 await row.getByRole("button",{name:"管理",exact:true}).click();
 const dialog=root.getByRole("dialog",{name:"供应记录详情"}),table=dialog.getByRole("table").filter({hasText:"累计合格入库"});
 await expect(table).toContainText("订单占用");await expect(table).toContainText("可售库存");
 const sku=table.getByRole("row").filter({hasText:"SMYX-001-BK-L"});
 await expect(sku).toHaveCount(1);
 const actual=Number(await sku.locator("td").nth(3).textContent()),reserved=Number(await sku.locator("td").nth(4).textContent()),available=Number(await sku.locator("td").nth(5).textContent());
 expect(actual).toBeLessThanOrEqual(900);expect(reserved).toBeGreaterThanOrEqual(0);expect(available).toBe(Math.max(0,actual-reserved));
});

test("platform warehouse outbound is processed through original paid purchase, never supplier dispatch",async({page,context})=>{
 const base="/shuomi/#/workbench";await page.goto(base+"/store-orders");await page.goto(base+"/my-supply/preferred");
 await page.getByRole("button",{name:"订单管理",exact:true}).click();
 await page.getByLabel("履约仓库").selectOption("platform");
 await page.getByLabel("当前板块状态",{exact:true}).getByRole("button",{name:/待发货/}).click();
 const seller=page.locator("[data-my-supply]"),r=seller.getByRole("row").filter({hasText:"硕米仓库"}).first();
 await expect(r).toBeVisible();await expect(r.getByRole("button",{name:"去发货"})).toHaveCount(0);
 const id=(await r.locator("td").nth(1).textContent())!.trim();
 const admin=await context.newPage();
 try{
  await admin.goto("/shuomi/admin/#supply/platformOutbound");
  const ar=admin.getByRole("row").filter({hasText:id});
  await ar.getByRole("button",{name:"去出库",exact:true}).click();
  await admin.getByLabel("出库物流商").fill("硕米演示物流");
  await admin.getByLabel("出库运单号").fill("SIM-PLATFORM-OUT-001");
  await admin.getByRole("button",{name:"确认出库发货"}).click();
  await expect(ar).toContainText("运输中");
  await page.getByLabel("当前板块状态",{exact:true}).getByRole("button",{name:/待发货/}).click();
  const sr=seller.getByRole("row").filter({hasText:id});await expect(sr).toContainText("运输中");
  await expect(ar.getByRole("button",{name:"去出库"})).toHaveCount(0);
 }finally{await admin.close()}
});

test("certified self warehouse stock changes preserve reserved quantity and keep history",async({page})=>{
 await page.goto("/shuomi/#/workbench/my-supply/preferred");
 const root=page.locator("[data-my-supply]"),row=root.getByRole("row").filter({hasText:"SMYX-DEMO-002"});
 await row.getByRole("button",{name:"管理",exact:true}).click();
 const detail=root.getByRole("dialog",{name:"供应记录详情"}),table=detail.getByRole("table").filter({hasText:"订单占用"}),sku=table.getByRole("row").filter({hasText:"SMYX-002-BK-M"});
 await sku.getByRole("button",{name:"更新库存",exact:true}).click();
 const before=Number(await sku.locator("td").nth(1).textContent());
 await detail.getByLabel("更新后实际库存").fill(String(before+10));await detail.getByLabel("库存调整原因").fill("演示仓实物盘点");await detail.getByRole("button",{name:"确认更新库存",exact:true}).click();
 await expect(sku.locator("td").nth(1)).toHaveText(String(before+10));await expect(detail).toContainText("演示仓实物盘点");
 await page.reload();await row.getByRole("button",{name:"管理",exact:true}).click();await expect(sku.locator("td").nth(1)).toHaveText(String(before+10));
});

test("pausing demo supply preserves product inventory and can be resumed with recorded reason",async({page})=>{
 await page.goto("/shuomi/#/workbench/my-supply/preferred");
 const root=page.locator("[data-my-supply]"),row=root.getByRole("row").filter({hasText:"SMYX-DEMO-002"});
 await row.getByRole("button",{name:"管理",exact:true}).click();
 const d=root.getByRole("dialog",{name:"供应记录详情"});
 await d.getByRole("button",{name:"暂停供货",exact:true}).click();
 await d.getByLabel("供货变更原因").fill("演示仓盘点");
 await d.getByRole("button",{name:"确认暂停供货",exact:true}).click();
 await expect(row).toContainText("暂停供货");
 await expect(d).toContainText("演示仓盘点");
 await d.getByRole("button",{name:"恢复供货",exact:true}).click();
 await d.getByLabel("供货变更原因").fill("盘点完成");
 await d.getByRole("button",{name:"确认恢复供货",exact:true}).click();
 await expect(row).toContainText("已入选");
 await expect(d).toContainText("盘点完成");
});

test("apparel change remains inactive until review and pricing publication, preserving inventory identity",async({page,context})=>{
 const base="/shuomi/#/workbench";await page.goto(base+"/my-supply/preferred");
 const root=page.locator("[data-my-supply]"),row=root.getByRole("row").filter({hasText:"SMYX-DEMO-002"});
 await row.getByRole("button",{name:"管理",exact:true}).click();
 const detail=root.getByRole("dialog",{name:"供应记录详情"});
 await detail.getByRole("button",{name:"申请变更",exact:true}).click();
 await detail.getByLabel("拟变更名称").fill("宽松连帽卫衣 · V2");
 await detail.getByLabel("拟变更供货价").fill("70");
 await detail.getByLabel("变更原因").fill("演示供货价变更");
 await detail.getByRole("button",{name:"提交变更审核"}).click();
 await expect(row).toContainText("¥65.00");await expect(row).toContainText("变更审核中");
 const admin=await context.newPage();
 try{
  await admin.goto("/shuomi/admin/#supply/apparelVersions");
  const ar=admin.getByRole("row").filter({hasText:"SMYX-DEMO-002"});
  await ar.getByRole("button",{name:"去审核"}).click();await admin.locator("#versionNote").fill("演示审核通过");await admin.getByRole("button",{name:"审核通过",exact:true}).click();
  await expect(ar).toContainText("待核价发布");await expect(row).toContainText("¥65.00");
  await ar.getByRole("button",{name:"去核价"}).click();await admin.locator("#versionRate").fill("20");await admin.getByRole("button",{name:"确认核价发布"}).click();
  await expect(ar).toContainText("已发布");await expect(row).toContainText("¥70.00");await expect(row).toContainText("DEMO-V2");await expect(row).toContainText("宽松连帽卫衣 · V2");
  await expect(detail).toContainText("市场价 ¥84.00");
  await page.reload();await expect(row).toContainText("¥70.00");await expect(row).toContainText("SMYX-DEMO-002");
 }finally{await admin.close()}
});

test("standard ecology qualification requires platform review and supplier price confirmation; legacy service remains historical",async({page,context})=>{
 const base="/shuomi/#/workbench";await page.goto(base+"/store-orders");await page.goto(base+"/my-supply/ecology");
 const root=page.locator("[data-my-supply]"),legacy=root.getByRole("row").filter({hasText:"SHEIN 店铺运营诊断"});
 await expect(legacy).toContainText("已暂停");
 await expect(root.getByRole("button",{name:"新增服务",exact:true})).toHaveCount(0);
 await root.getByRole("button",{name:"申请承接服务",exact:true}).click();
 const d=root.getByRole("dialog",{name:"申请承接服务"});
 await expect(d.getByRole("checkbox")).toHaveCount(3);
 await d.getByRole("checkbox",{name:/中国公司注册/}).check();
 await d.getByLabel("服务能力及资质说明").fill("演示企业注册服务能力");
 await d.getByRole("button",{name:"提交审核",exact:true}).click();
 await expect(root.getByRole("dialog",{name:"申请记录"})).toContainText("待审核");
 await root.getByRole("dialog",{name:"申请记录"}).getByRole("button",{name:"关闭",exact:true}).click();
 const row=root.getByRole("row").filter({hasText:"中国公司注册"});
 await expect(row).toContainText("待审核");
 const admin=await context.newPage();
 try{
  await admin.goto("/shuomi/admin/#ecosystem/ecologyQualifications");
  const ar=admin.getByRole("row").filter({hasText:"中国公司注册"});
  await ar.getByRole("button",{name:"去审核"}).click();
  await admin.locator("#qualificationNote").fill("演示资质通过");
  await admin.getByRole("button",{name:"审核通过",exact:true}).click();
  await expect(ar).toContainText("待确认结算价");
  await expect(row).toContainText("待确认结算价");
  await row.getByRole("button",{name:"查看详情"}).click();
  const details=root.getByRole("dialog",{name:"承接服务详情"});
  await expect(details).toContainText("¥350.00/次");
  await details.getByRole("button",{name:"确认结算价"}).click();
  await expect(details).toContainText("可接单");
  await details.getByRole("button",{name:"关闭",exact:true}).click();
  await expect(ar).toContainText("可接单");
  await ar.getByRole("button",{name:"查看",exact:true}).click();
  await admin.locator("#qualificationNote").fill("演示暂停");
  await admin.getByRole("button",{name:"暂停接单"}).click();
  await expect(row).toContainText("已暂停");
  await expect(legacy).toContainText("已暂停");
  await page.goto(base+"/services/market");await expect(page.getByRole("heading",{name:"SHEIN 店铺运营诊断",exact:true})).toHaveCount(0);await expect(page.locator('article[class*="serviceCard"]')).toHaveCount(3);
 }finally{await admin.close()}
});

test("supplier business notice opens exact original purchase rather than a generic list",async({page})=>{
 const base="/shuomi/#/workbench";await page.goto(base+"/store-orders");await page.goto(base+"/notifications");
 const root=page.locator("[data-showcase-notifications]");
 await root.getByRole("tab",{name:"商家经营触发通知"}).click();
 const id="SIM-PURCHASE-SIM-AFTERCARE-DEMO-SHIP";
 const row=root.getByRole("button").filter({hasText:"自有仓订单待发货"}).filter({hasText:id});
 await expect(row).toHaveCount(1);await expect(row).toBeVisible();await row.click();await root.getByRole("button",{name:"查看原业务记录"}).click();
 const supply=page.locator("[data-my-supply]"),d=supply.getByRole("dialog",{name:"供应记录详情"});
 await expect(d).toContainText(id);await expect(d).toContainText("历史自有演示仓");await expect(d.getByRole("button",{name:"确认发货（演示）"})).toBeVisible();
});

test("supplier SKU gallery filters images and single SKU price changes preserve other variants",async({page,context})=>{
 const base="/shuomi/#/workbench";await page.goto(base+"/my-supply/preferred");
 const root=page.locator("[data-my-supply]"),row=root.getByRole("row").filter({hasText:"SMYX-DEMO-001"});await row.getByRole("button",{name:"管理",exact:true}).click();
 const d=root.getByRole("dialog",{name:"供应记录详情"}),choose=d.getByRole("group",{name:"选择 SKU"});
 await choose.getByRole("button",{name:"白色 / M",exact:true}).click();
 await expect(d.getByRole("button",{name:"放大查看纯棉圆领短袖T恤"}).locator("img")).toHaveAttribute("src",/white-01\.png$/);
 await expect(d.getByRole("button",{name:/查看商品图 \d/})).toHaveCount(4);
 await d.getByRole("button",{name:"查看商品图 2",exact:true}).click();await expect(d.getByRole("button",{name:"放大查看纯棉圆领短袖T恤"}).locator("img")).toHaveAttribute("src",/white-02\.png$/);
 await d.getByRole("button",{name:"申请变更价格",exact:true}).click();await d.getByLabel("拟变更供货价 SMYX-001-WH-M",{exact:true}).fill("32");await d.getByLabel("变更原因").fill("仅白色 M 调价");await d.getByRole("button",{name:"提交变更审核"}).click();
 const admin=await context.newPage();try{
  await admin.goto("/shuomi/admin/#supply/apparelVersions");const ar=admin.getByRole("row").filter({hasText:"SMYX-001-WH-M"});
  await ar.getByRole("button",{name:"去审核"}).click();await admin.locator("#versionNote").fill("同意");await admin.getByRole("button",{name:"审核通过",exact:true}).click();
  await ar.getByRole("button",{name:"去核价"}).click();await admin.locator("#versionRate").fill("20");await admin.getByRole("button",{name:"确认核价发布"}).click();await expect(ar).toContainText("已发布");
  await expect(d).toContainText("¥32.00");await choose.getByRole("button",{name:"黑色 / M",exact:true}).click();await expect(d.getByText("¥28.00",{exact:true})).toBeVisible();
  await page.goto(base+"/supply/selected");await page.locator('[data-selected-product="SMYX-DEMO-001"]').getByRole("button",{name:"查看详情"}).click();
  const market=page.getByRole("dialog",{name:"优选商品详情"});await expect(market.getByText("供货价：¥28.00",{exact:true})).toBeVisible();await market.getByRole("button",{name:"选择变体 白色 / M"}).click();await expect(market.getByText("供货价：¥38.40",{exact:true})).toBeVisible();
 }finally{await admin.close()}
});
test("supplier stock return reserves selected SKU and releases physical stock only after warehouse dispatch",async({page,context})=>{
 const base="/shuomi/#/workbench";await page.goto(base+"/my-supply/preferred");const root=page.locator("[data-my-supply]");await root.getByRole("row").filter({hasText:"SMYX-DEMO-001"}).getByRole("button",{name:"管理",exact:true}).click();
 const d=root.getByRole("dialog",{name:"供应记录详情"});await d.getByRole("group",{name:"选择 SKU"}).getByRole("button",{name:"白色 / L",exact:true}).click();
 const row=d.getByRole("table").filter({hasText:"累计合格入库"}).getByRole("row").filter({hasText:"SMYX-001-WH-L"});const actual=Number(await row.locator("td").nth(3).textContent()),available=Number(await row.locator("td").nth(5).textContent());
 await d.getByRole("button",{name:"申请退货",exact:true}).click();await d.getByLabel("退货数量 SMYX-001-WH-L",{exact:true}).fill("5");await d.getByLabel("退回供应商仓库（演示）").fill("供应商演示退货仓");await d.getByLabel("收货人",{exact:true}).fill("演示收货人");await d.getByLabel("联系电话",{exact:true}).fill("DEMO-123");await d.getByLabel("退货原因").fill("演示退回未售库存");await d.getByRole("button",{name:"提交退货申请"}).click();
 await expect(d.getByRole("heading",{name:"硕米仓库退货记录",exact:true})).toBeVisible();
 await d.getByRole("button",{name:"商品概况",exact:true}).click();
 await expect(row.locator("td").nth(3)).toHaveText(String(actual));await expect(row.locator("td").nth(5)).toHaveText(String(available-5));
 const admin=await context.newPage();try{await admin.goto("/shuomi/admin/#supply/warehouseReturns");const ar=admin.getByRole("row").filter({hasText:"SMYX-001-WH-L"});await ar.getByRole("button",{name:"去审核"}).click();await admin.locator("#whReturnNote").fill("同意退回");await admin.getByRole("button",{name:"审核通过"}).click();await ar.getByRole("button",{name:"去退货"}).click();await admin.locator("#whReturnCarrier").fill("演示物流");await admin.locator("#whReturnTracking").fill("DEMO-RETURN-01");await admin.getByRole("button",{name:"确认退货出库"}).click();await expect(ar).toContainText("已退仓");await expect(row.locator("td").nth(3)).toHaveText(String(actual-5));await expect(row.locator("td").nth(5)).toHaveText(String(available-5));}finally{await admin.close()}
});

test("supplier management switches independent state cards and external dispatch reserves and ships stock",async({page,context})=>{
 await page.addInitScript(()=>{const key="shuomi:demo-dispatch-rates-v1:SM-ENT-000001:admin";if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({version:"TEST-RATE-1",handlingCents:100,shippingCents:300,packingCents:50,extraCents:0}))});
 const base="/shuomi/#/workbench";await page.goto(base+"/my-supply/preferred");const root=page.locator("[data-my-supply]"),cards=root.locator('[class*="metrics"]').first();
 await expect(cards.getByRole("button",{name:/正常销售/})).toBeVisible();await root.getByRole("button",{name:"订单管理",exact:true}).click();await expect(cards.getByRole("button",{name:/待发货/})).toBeVisible();await root.getByRole("button",{name:"售后管理",exact:true}).click();await expect(cards.getByRole("button",{name:/待我处理/})).toBeVisible();await root.getByRole("button",{name:"结算管理",exact:true}).click();await expect(cards.getByRole("button",{name:/累计已到账/})).toBeVisible();
 await root.getByRole("button",{name:"商品管理",exact:true}).click();await root.getByRole("row").filter({hasText:"SMYX-DEMO-001"}).getByRole("button",{name:"管理",exact:true}).click();
 const d=root.getByRole("dialog",{name:"供应记录详情"});await d.getByRole("group",{name:"选择 SKU"}).getByRole("button",{name:"白色 / L",exact:true}).click();
 const row=d.getByRole("table").filter({hasText:"累计合格入库"}).getByRole("row").filter({hasText:"SMYX-001-WH-L"}),actual=Number(await row.locator("td").nth(3).textContent()),available=Number(await row.locator("td").nth(5).textContent());
 await d.getByRole("button",{name:"调货代发",exact:true}).click();const op=d.getByRole("region",{name:"调货代发申请"});await op.getByLabel("代发数量 SMYX-001-WH-L",{exact:true}).fill("3");await op.getByLabel("外部订单编号").fill("EXTERNAL-DEMO-001");await op.getByLabel("收货人").fill("演示客户");await op.getByLabel("联系电话").fill("DEMO-123");await op.getByLabel("客户收货地址").fill("演示地址");await op.getByRole("button",{name:"提交调货代发申请"}).click();await expect(d.getByRole("heading",{name:"调货代发记录",exact:true})).toBeVisible();await d.getByRole("button",{name:"商品概况",exact:true}).click();await expect(row.locator("td").nth(5)).toHaveText(String(available-3));
 const admin=await context.newPage();try{await admin.goto("/shuomi/admin/#supply/skuOperations");const ar=admin.getByRole("row").filter({hasText:"商家代发"});await ar.getByRole("button",{name:"去审核"}).click();await admin.locator("#skuOpNote").fill("同意");await admin.getByRole("button",{name:"审核通过"}).click();await ar.getByRole("button",{name:"去发货"}).click();await admin.locator("#skuOpCarrier").fill("演示物流");await admin.locator("#skuOpTracking").fill("DEMO-TRACK-01");await admin.getByRole("button",{name:"确认发货"}).click();await expect(row.locator("td").nth(3)).toHaveText(String(actual-3));await d.getByRole("button",{name:"关闭",exact:true}).click();await root.getByRole("button",{name:"订单管理",exact:true}).click();await root.getByLabel("订单来源").selectOption("调货代发订单");await expect(root.getByRole("row").filter({hasText:"EXTERNAL-DEMO-001"})).toContainText("已发货");await expect(root.getByRole("row").filter({hasText:"EXTERNAL-DEMO-001"})).toContainText("¥13.50");await root.getByRole("button",{name:"结算管理",exact:true}).click();await root.getByRole("button",{name:"费用扣减",exact:true}).click();await expect(root.getByRole("row").filter({hasText:"EXTERNAL-DEMO-001"})).toContainText("¥-13.50");await expect(root.getByRole("row").filter({hasText:"EXTERNAL-DEMO-001"})).toContainText("调货代发费用")}finally{await admin.close()}
});

test("supplier top status cards use cockpit-style badge layout and switch with each management tab",async({page})=>{
 await page.goto("/shuomi/#/workbench/my-supply/preferred");
 const root=page.locator("[data-my-supply]"),cards=root.getByLabel("当前板块状态",{exact:true});
 for(const [tab,first] of [["商品管理","正常销售"],["订单管理","待发货"],["售后管理","待我处理"],["结算管理","未满足结算条件"]]){
  await root.getByRole("button",{name:tab,exact:true}).click();await expect(cards.getByRole("button")).toHaveCount(tab==="结算管理"?5:4);
  const firstCard=cards.getByRole("button",{name:new RegExp(first)});await expect(firstCard).toBeVisible();
  const geometry=await firstCard.evaluate(el=>{const strong=el.querySelector("strong")!,label=el.querySelector("span")!;return {height:el.getBoundingClientRect().height,left:strong.getBoundingClientRect().left,right:label.getBoundingClientRect().left,layout:getComputedStyle(el).display}});
  expect(geometry.layout).toBe("flex");expect(geometry.height).toBeGreaterThanOrEqual(88);expect(geometry.left).toBeLessThan(geometry.right);
  await firstCard.click();await expect(firstCard).toHaveAttribute("aria-pressed","true");await firstCard.click();await expect(firstCard).toHaveAttribute("aria-pressed","false");
 }
});

test("supplier management tabs retain their dimensions when switching views and filtering short lists",async({page})=>{
 test.setTimeout(60000);
 await page.goto("/shuomi/#/workbench/store-orders");
 for(const role of ["preferred","ecology"]){
  await page.goto("/shuomi/#/workbench/my-supply/"+role);
  const root=page.locator("[data-my-supply]"),tabs=root.getByLabel("供应业务",{exact:true}),cards=root.getByLabel("当前板块状态",{exact:true});
  await expect(tabs.getByRole("button")).toHaveCount(4);
  for(const theme of ["dark","light"]){
   const toggle=page.getByRole("button",{name:theme==="light"?"切换浅色主题":"切换深色主题"});
   if(await toggle.isVisible())await toggle.click();
   for(const viewport of [{width:1920,height:900},{width:1440,height:900}]){
    await page.setViewportSize(viewport);
    const measure=()=>tabs.getByRole("button").evaluateAll(nodes=>nodes.map(el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return {width:r.width,height:r.height,font:s.fontSize,weight:s.fontWeight,transform:s.transform,scale:s.scale}}));
    const baseline=await measure();
    const assertStable=async()=>{const actual=await measure();expect(actual).toHaveLength(4);for(let i=0;i<4;i++){expect(actual[i].height).toBeCloseTo(38,0);expect(Math.abs(actual[i].width-baseline[i].width)).toBeLessThanOrEqual(1);expect(actual[i].font).toBe(baseline[i].font);expect(actual[i].weight).toBe(baseline[i].weight);expect(["none","matrix(1, 0, 0, 1, 0, 0)"]).toContain(actual[i].transform);expect(["none","1"]).toContain(actual[i].scale)}};
    for(const button of await tabs.getByRole("button").all()){
     await button.click();await expect(button).toHaveAttribute("aria-pressed","true");await assertStable();
     const statusCard=cards.getByRole("button").last();
     await statusCard.click();await expect(statusCard).toHaveAttribute("aria-pressed","true");await assertStable();
     await statusCard.click();await expect(statusCard).toHaveAttribute("aria-pressed","false");await assertStable();
    }
    await tabs.getByRole("button",{name:"售后管理",exact:true}).click();
    const closed=cards.getByRole("button",{name:/已关闭/});await closed.click();await expect(closed).toHaveAttribute("aria-pressed","true");await assertStable();
    await closed.click();await assertStable();
   }
  }
 }
});

test("platform supplier product detail defaults to overview and isolates each operation tab",async({page})=>{
 await page.goto("/shuomi/#/workbench/my-supply/preferred");
 const root=page.locator("[data-my-supply]");await root.getByRole("row").filter({hasText:"SMYX-DEMO-001"}).getByRole("button",{name:"管理",exact:true}).click();
 const d=root.getByRole("dialog",{name:"供应记录详情"});
 const panels=["商品资料与库存概况","硕米仓库补货记录","硕米仓库退货记录","停售申请记录","调货代发记录","商品变更与版本记录"];
 const tabs=["商品概况","申请补货","申请退货","申请停售","调货代发","申请变更价格"];
 await expect(d.getByRole("button",{name:tabs[0],exact:true})).toHaveAttribute("aria-pressed","true");
 for(let i=0;i<tabs.length;i++){
  const button=d.getByRole("button",{name:tabs[i],exact:true});
  await button.click();await expect(button).toHaveAttribute("aria-pressed","true");
  for(let j=0;j<panels.length;j++){
   const h=d.getByRole("heading",{name:panels[j],exact:true});
   if(i===j)await expect(h).toBeVisible();else await expect(h).toHaveCount(0);
  }
  await expect(d.getByRole("group",{name:"选择 SKU"})).toBeVisible();
  await expect(root.getByRole("dialog",{name:"调货代发申请"})).toHaveCount(0);
 }
 await d.getByRole("button",{name:"关闭",exact:true}).click();
 await root.getByRole("row").filter({hasText:"SMYX-DEMO-001"}).getByRole("button",{name:"管理",exact:true}).click();
 await expect(d.getByRole("button",{name:"商品概况",exact:true})).toHaveAttribute("aria-pressed","true");
});

test("supplier order table leads with exact SKU image and opens existing gallery",async({page})=>{
 await page.goto("/shuomi/#/workbench/store-orders");
 await page.goto("/shuomi/#/workbench/my-supply/preferred");
 const root=page.locator("[data-my-supply]");
 await root.getByRole("button",{name:"订单管理",exact:true}).click();
 const table=root.getByRole("table").filter({hasText:"订单编号"});
 await expect(table.getByRole("columnheader").first()).toHaveText("商品 / SKU");
 for(const [sku,color] of [["SMYX-001-BK-L","black"],["SMYX-001-WH-M","white"]]){
  const row=table.getByRole("row").filter({hasText:sku}).first();
  const cell=row.getByRole("cell").first(),thumb=cell.getByRole("button",{name:/放大查看/});
  await expect(cell).toContainText(sku);
  await expect(thumb.locator("img")).toHaveAttribute("src",new RegExp(color+"-01\\.png$"));
  await thumb.click();
  const gallery=root.getByRole("dialog",{name:"商品图片预览"});
  await expect(gallery).toBeVisible();
  await expect(gallery.locator('[class*="photoViewport"] img')).toHaveAttribute("src",new RegExp(color+"-01\\.png$"));
  await gallery.getByRole("button",{name:"放大图片",exact:true}).click();
  await expect(gallery.getByRole("button",{name:"缩小图片",exact:true})).toBeVisible();
  await gallery.getByRole("button",{name:"关闭",exact:true}).click();
 }
});

test("supplier aftercare exposes product SKU and accurate refund and supplier deduction status",async({page})=>{
 await page.goto("/shuomi/#/workbench/store-orders");
 await page.goto("/shuomi/#/workbench/my-supply/preferred");
 const root=page.locator("[data-my-supply]");
 await root.getByRole("button",{name:"售后管理",exact:true}).click();
 const table=root.getByRole("table").filter({hasText:"售后编号"});
 await expect(table.getByRole("columnheader")).toHaveText(["商品 / SKU","售后编号","原交易编号","售后类型","售后数量","退款金额","供货款扣减","履约仓库","申请时间","状态","操作"]);
 const pending=table.getByRole("row").filter({hasText:"AF-DEMO-SCENARIO-SUPPLIER"});
 await expect(pending.getByRole("cell").nth(4)).toHaveText("—");
 await expect(pending.getByRole("cell").nth(5)).toContainText("申请金额");
 await expect(pending.getByRole("cell").nth(6)).toHaveText("待核定");
 await expect(pending.getByRole("cell").first().getByRole("button",{name:/放大查看/})).toBeVisible();
 const refunded=table.getByRole("row").filter({hasText:"AF-DEMO-SCENARIO-REFUNDED"});
 await expect(refunded.getByRole("cell").nth(5)).toContainText("已退款");
 await expect(refunded.getByRole("cell").nth(6)).toContainText("已扣减");
 const rejected=table.getByRole("row").filter({hasText:"AF-DEMO-SCENARIO-REJECTED"});
 await expect(rejected.getByRole("cell").nth(6)).toHaveText("—");
 await pending.getByRole("cell").first().getByRole("button",{name:/放大查看/}).click();
 await expect(root.getByRole("dialog",{name:"商品图片预览"})).toBeVisible();
});

test("supplier settlement actions align right and records switch independently",async({page})=>{
 await page.goto("/shuomi/#/workbench/store-orders");
 await page.goto("/shuomi/#/workbench/my-supply/preferred");
 const root=page.locator("[data-my-supply]");
 await root.getByRole("button",{name:"结算管理",exact:true}).click();
 const tabs=root.getByLabel("结算记录分类",{exact:true});
 await expect(tabs.getByRole("button",{name:"订单收入"})).toHaveAttribute("aria-pressed","true");
 const account=root.locator('[class*="accountBar"]'),actions=account.locator('[class*="accountActions"]');
 await expect(actions.getByRole("button",{name:"配置账户"})).toBeVisible();
 await expect(actions.getByRole("button",{name:"导出结算明细"})).toBeVisible();
 const g=await account.evaluate(el=>{const a=el.querySelector('[class*="accountActions"]')!;return {right:el.getBoundingClientRect().right,actionsRight:a.getBoundingClientRect().right}});
 expect(Math.abs(g.right-g.actionsRight)).toBeLessThan(3);
 const table=root.getByRole("table");
 await expect(table).toHaveCount(1);
 await expect(table.getByRole("columnheader").first()).toHaveText("商品 / SKU");
 await expect(actions.getByRole("button",{name:"导出结算明细"})).toBeEnabled();
 await expect(table.getByRole("columnheader")).toHaveText(["商品 / SKU","采购订单编号","订单收入","售后扣减","净收入","结算状态","预计结算时间","操作"]);
 const row=table.getByRole("row").filter({hasText:"SIM-PURCHASE-SIM-AFTERCARE-DEMO-SHIP"});
 await expect(row.getByRole("button",{name:/放大查看/})).toBeVisible();
 await row.getByRole("button",{name:"查看详情",exact:true}).click();
 await expect(root.getByRole("region",{name:"订单结算详情"})).toContainText("已入账");
 await expect(root.getByRole("dialog",{name:"供应记录详情"})).toContainText("SIM-PURCHASE-SIM-AFTERCARE-DEMO-SHIP");
 await root.getByRole("dialog",{name:"供应记录详情"}).getByRole("button",{name:"关闭",exact:true}).click();
 await tabs.getByRole("button",{name:"结算账单"}).click();
 await expect(table).toHaveCount(1);await expect(table.getByRole("columnheader").first()).toHaveText("结算账单");
 await tabs.getByRole("button",{name:"费用扣减"}).click();
 await expect(table).toHaveCount(1);await expect(table.getByRole("columnheader",{name:"处理状态"})).toBeVisible();
 await root.getByLabel("当前板块状态",{exact:true}).getByRole("button",{name:/未满足结算条件/}).click();
 await expect(tabs.getByRole("button",{name:"订单收入"})).toHaveAttribute("aria-pressed","true");
 await root.getByLabel("当前板块状态",{exact:true}).getByRole("button",{name:/累计已到账/}).click();
 await expect(tabs.getByRole("button",{name:"提现记录"})).toHaveAttribute("aria-pressed","true");
 await expect(table.getByRole("columnheader",{name:"提现编号"})).toBeVisible();
 await expect(tabs.getByRole("button")).toHaveText(["订单收入","费用扣减","结算账单","提现记录"]);
 await root.getByLabel("当前板块状态",{exact:true}).getByRole("button",{name:/可提现/}).click();
 await expect(tabs.getByRole("button",{name:"结算账单"})).toHaveAttribute("aria-pressed","true");
 await root.getByLabel("当前板块状态",{exact:true}).getByRole("button",{name:/提现中/}).click();
 await expect(tabs.getByRole("button",{name:"提现记录"})).toHaveAttribute("aria-pressed","true");
 await expect(root.getByRole("button",{name:"导出提现记录",exact:true})).toBeDisabled();
});

test("supplier confirmed refund before settlement appears once in fees and income without creating a second ledger entry",async({page})=>{
 await page.goto("/shuomi/#/workbench/store-orders");
 await page.goto("/shuomi/#/workbench/my-supply/preferred");
 const root=page.locator("[data-my-supply]");
 await root.getByRole("button",{name:"结算管理",exact:true}).click();
 const fee=await page.evaluate(()=>{
  const cases=JSON.parse(localStorage.getItem("shuomi:provider-aftercare-demo-v1:SM-ENT-000001:admin")||"[]");
  return cases.find((r:{id:string})=>r.id==="AF-DEMO-SCENARIO-REFUNDED") as {id:string;source:{id:string};supplierCents:number};
 });
 expect(fee.supplierCents).toBeGreaterThan(0);
 const search=root.getByLabel("搜索结算记录");
 await search.fill(fee.source.id);
 const table=root.getByRole("table"),order=table.getByRole("row").filter({hasText:fee.source.id});
 await expect(order).toHaveCount(1);
 await expect(order.getByRole("cell").nth(3)).toHaveText("¥"+(fee.supplierCents/100).toFixed(2));
 const before=await page.evaluate(()=>JSON.parse(localStorage.getItem("shuomi:provider-settlement-demo-v1:SM-ENT-000001:admin")||"{}").books?.preferred?.lines??[]);
 await expect(root.getByRole("button",{name:"导出结算明细",exact:true})).toBeEnabled();
 await root.getByRole("button",{name:"费用扣减",exact:true}).click();
 await search.fill(fee.id);
 const refund=table.getByRole("row").filter({hasText:fee.id});
 await expect(refund).toHaveCount(1);
 await expect(refund).toContainText("订单已扣减");
 await expect(refund.getByRole("cell",{name:"¥"+(-fee.supplierCents/100).toFixed(2),exact:true})).toBeVisible();
 await refund.getByRole("button",{name:"查看原订单",exact:true}).click();
 await expect(root.getByRole("region",{name:"订单结算详情"})).toContainText(fee.id);
 await root.getByRole("dialog",{name:"供应记录详情"}).getByRole("button",{name:"关闭",exact:true}).click();
 const after=await page.evaluate(()=>JSON.parse(localStorage.getItem("shuomi:provider-settlement-demo-v1:SM-ENT-000001:admin")||"{}").books?.preferred?.lines??[]);
 expect(after).toEqual(before);
});

test("supplier product table shows real inventory and uses one management entry",async({page})=>{
 await page.goto("/shuomi/#/workbench/my-supply/preferred");
 const root=page.locator("[data-my-supply]"),table=root.getByRole("table");
 await expect(table.getByRole("columnheader")).toHaveText(["供应商品","供货结算价","仓储方式","供货方式","库存情况","状态","操作"]);
 const row=table.getByRole("row").filter({hasText:"SMYX-DEMO-001"});
 await expect(row.getByRole("cell").nth(2)).toContainText("硕米仓库");
 await expect(row.getByRole("cell").nth(4)).toContainText("可售");
 await expect(row.getByRole("cell").nth(4)).toContainText("实际");
 await expect(row.getByRole("cell").nth(4)).toContainText("占用");
 await expect(row.getByRole("cell").nth(4)).toContainText("待入库");
 await expect(row.getByRole("cell").nth(5)).toContainText("正常销售");
 await expect(row.getByRole("cell").last().getByRole("button")).toHaveCount(1);
 await expect(row.getByRole("button",{name:"补货",exact:true})).toHaveCount(0);
 await row.getByRole("button",{name:"管理",exact:true}).click();
 const d=root.getByRole("dialog",{name:"供应记录详情"});
 await expect(d.getByRole("button",{name:"商品概况",exact:true})).toHaveAttribute("aria-pressed","true");
 await d.getByRole("button",{name:"申请补货",exact:true}).click();
 await expect(d.getByRole("button",{name:"提交补货申请"})).toBeVisible();
});

test("platform product overview combines SKU pricing and inventory without duplicate pause action",async({page})=>{
 await page.goto("/shuomi/#/workbench/my-supply/preferred");
 const root=page.locator("[data-my-supply]");
 await root.getByRole("row").filter({hasText:"SMYX-DEMO-001"}).getByRole("button",{name:"管理",exact:true}).click();
 const d=root.getByRole("dialog",{name:"供应记录详情"}),table=d.getByRole("table");
 await expect(d.getByRole("heading",{name:"商品资料与库存概况",exact:true})).toBeVisible();
 await expect(table).toHaveCount(1);
 await expect(table.getByRole("columnheader")).toHaveText(["SKU","审核供货价","起订量","实际库存","订单占用","可售库存","在途/申请补货","累计合格入库","合格退货入库","销售状态"]);
 await expect(table.getByRole("row").filter({hasText:"SMYX-001-BK-M"})).toHaveCount(1);
 await expect(d.getByRole("button",{name:"暂停供货",exact:true})).toHaveCount(0);
 await expect(d.getByRole("button",{name:"申请停售",exact:true})).toBeVisible();
 await table.getByRole("button",{name:"SMYX-001-WH-M",exact:true}).click();
 await expect(d.getByRole("group",{name:"选择 SKU"}).getByRole("button",{name:"白色 / M",exact:true})).toHaveAttribute("aria-pressed","true");
});

test("supplier replenishment batches all SKU quantities with compact actions",async({page})=>{
 await page.setViewportSize({width:1600,height:1000});
 await page.goto("/shuomi/#/workbench/my-supply/preferred");
 const root=page.locator("[data-my-supply]");
 await root.getByRole("row").filter({hasText:"SMYX-DEMO-001"}).getByRole("button",{name:"管理",exact:true}).click();
 const d=root.getByRole("dialog",{name:"供应记录详情"});
 await d.getByRole("button",{name:"申请补货",exact:true}).click();
 const form=d.locator("#supplier-restock-form");
 await expect(form.getByRole("spinbutton")).toHaveCount(4);
 await expect(form.getByRole("columnheader")).toHaveText(["SKU / 规格","实际库存","可售库存","在途/申请补货","补货数量","状态"]);
 await expect(form.getByRole("button",{name:"提交补货申请"})).toBeDisabled();
 await form.getByLabel("补货数量 SMYX-001-BK-M",{exact:true}).fill("10");
 await form.getByLabel("补货数量 SMYX-001-WH-L",{exact:true}).fill("15");
 await d.getByRole("group",{name:"选择 SKU"}).getByRole("button",{name:"白色 / L",exact:true}).click();
 await expect(form.getByLabel("补货数量 SMYX-001-BK-M",{exact:true})).toHaveValue("10");
 await expect(form.getByLabel("补货数量 SMYX-001-WH-L",{exact:true})).toHaveValue("15");
 await expect(form).toContainText("25 件 · 2 个 SKU");
 await form.getByLabel("预计发货日期").fill("2099-01-01");
 const submit=form.getByRole("button",{name:"提交补货申请"});
 await expect(submit).toBeEnabled();
 const geometry=await submit.evaluate(el=>{const row=el.parentElement!.getBoundingClientRect(),button=el.getBoundingClientRect();return {width:button.width,rowWidth:row.width,right:row.right-button.right}});
 expect(geometry.width).toBeLessThan(geometry.rowWidth/2);expect(Math.abs(geometry.right)).toBeLessThan(3);
 await submit.click();
 await expect(d).toContainText("待硕米确认");
 await expect(d).toContainText("申请合计：25 件");
 const lines=await page.evaluate(()=>{const rows=JSON.parse(localStorage.getItem("shuomi:demo-replenishment-v1:SM-ENT-000001:admin")||"[]");return rows[0]?.lines});
 expect(lines).toEqual([{sku:"SMYX-001-BK-M",quantity:10},{sku:"SMYX-001-WH-L",quantity:15}]);
 await expect(d.getByRole("button",{name:"提交补货申请"})).toHaveCount(0);
});

test("supplier batch warehouse return shows all SKUs and atomically reserves requested quantities",async({page})=>{
 await page.goto("/shuomi/#/workbench/my-supply/preferred");
 const root=page.locator("[data-my-supply]");
 await root.getByRole("row").filter({hasText:"SMYX-DEMO-001"}).getByRole("button",{name:"管理",exact:true}).click();
 const d=root.getByRole("dialog",{name:"供应记录详情"});
 await d.getByRole("button",{name:"申请退货",exact:true}).click();
 const form=d.locator("#supplier-return-form");
 await expect(form.getByRole("spinbutton")).toHaveCount(4);
 await expect(form.getByRole("columnheader")).toHaveText(["SKU / 规格","实际库存","占用库存","可退库存","退货数量","状态"]);
 await form.getByLabel("退货数量 SMYX-001-BK-M",{exact:true}).fill("3");
 await form.getByLabel("退货数量 SMYX-001-WH-L",{exact:true}).fill("5");
 await d.getByRole("group",{name:"选择 SKU"}).getByRole("button",{name:"白色 / L",exact:true}).click();
 await expect(form.getByLabel("退货数量 SMYX-001-BK-M",{exact:true})).toHaveValue("3");
 await expect(form).toContainText("8 件 · 2 个 SKU");
 await form.getByLabel("收货人",{exact:true}).fill("演示收货人");
 await form.getByLabel("联系电话",{exact:true}).fill("DEMO-123");
 await form.getByLabel("退回供应商仓库（演示）").fill("演示退货地址");
 await form.getByLabel("退货原因").fill("退回未售库存");
 const submit=form.getByRole("button",{name:"提交退货申请"});
 await form.getByLabel("退货数量 SMYX-001-WH-L",{exact:true}).fill("100000");
 await expect(submit).toBeDisabled();
 await form.getByLabel("退货数量 SMYX-001-WH-L",{exact:true}).fill("5");
 await expect(submit).toBeEnabled();
 const geometry=await submit.evaluate(el=>({width:el.getBoundingClientRect().width,formWidth:el.closest("form")!.getBoundingClientRect().width}));
 expect(geometry.width).toBeLessThan(geometry.formWidth/2);
 await submit.click();
 await expect(d.getByRole("heading",{name:"硕米仓库退货记录"})).toBeVisible();
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem("shuomi:demo-warehouse-return-v1:SM-ENT-000001:admin")||"[]").map((r:{skuId:string;quantity:number;status:string})=>({skuId:r.skuId,quantity:r.quantity,status:r.status})))).toEqual([{skuId:"SMYX-001-BK-M",quantity:3,status:"待审核"},{skuId:"SMYX-001-WH-L",quantity:5,status:"待审核"}]);
 await d.getByRole("button",{name:"新建退货申请"}).click();
 await expect(form.getByLabel("退货数量 SMYX-001-BK-M",{exact:true})).toBeDisabled();
 await expect(form.getByLabel("退货数量 SMYX-001-WH-L",{exact:true})).toBeDisabled();
});

test("supplier stop application selects multiple SKUs and conditionally shows return address",async({page})=>{
 await page.goto("/shuomi/#/workbench/my-supply/preferred");
 const root=page.locator("[data-my-supply]");
 await root.getByRole("row").filter({hasText:"SMYX-DEMO-001"}).getByRole("button",{name:"管理",exact:true}).click();
 const d=root.getByRole("dialog",{name:"供应记录详情"});
 await d.getByRole("button",{name:"申请停售",exact:true}).click();
 const form=d.locator("#supplier-stop-form");
 await expect(form.getByRole("checkbox")).toHaveCount(5);
 const submit=form.getByRole("button",{name:"提交停售申请"});
 await expect(submit).toBeDisabled();
 await form.getByLabel("停售 SKU SMYX-001-BK-M",{exact:true}).check();
 await form.getByLabel("停售 SKU SMYX-001-WH-L",{exact:true}).check();
 await expect(form).toContainText("预计退回");
 await expect(form.getByLabel("供应商退回地址")).toBeVisible();
 await form.getByRole("button",{name:"售完即止",exact:true}).click();
 await expect(form.getByLabel("供应商退回地址")).toHaveCount(0);
 await form.getByLabel("申请原因").fill("演示售完即止");
 await expect(submit).toBeEnabled();
 await submit.click();
 await expect(d.getByRole("heading",{name:"停售申请记录"})).toBeVisible();
 const records=await page.evaluate(()=>JSON.parse(localStorage.getItem("shuomi:demo-sku-operations-v1:SM-ENT-000001:admin")||"[]").map((r:{skuId:string;kind:string;quantity:number;status:string})=>({skuId:r.skuId,kind:r.kind,quantity:r.quantity,status:r.status})));
 expect(records).toEqual([{skuId:"SMYX-001-BK-M",kind:"stop_sell",quantity:0,status:"待审核"},{skuId:"SMYX-001-WH-L",kind:"stop_sell",quantity:0,status:"待审核"}]);
 await d.getByRole("button",{name:"新建停售申请"}).click();
 await expect(form.getByLabel("停售 SKU SMYX-001-BK-M",{exact:true})).toBeDisabled();
 await expect(form.getByLabel("停售 SKU SMYX-001-WH-L",{exact:true})).toBeDisabled();
});

test("supplier external dispatch batches SKUs with shared order and address and prevents duplicate lines",async({page})=>{
 await page.addInitScript(()=>{const key="shuomi:demo-dispatch-rates-v1:SM-ENT-000001:admin";if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({version:"TEST-RATE-1",handlingCents:100,shippingCents:300,packingCents:50,extraCents:0}))});
 await page.goto("/shuomi/#/workbench/my-supply/preferred");
 const root=page.locator("[data-my-supply]");
 await root.getByRole("row").filter({hasText:"SMYX-DEMO-001"}).getByRole("button",{name:"管理",exact:true}).click();
 const d=root.getByRole("dialog",{name:"供应记录详情"});
 await d.getByRole("button",{name:"调货代发",exact:true}).click();
 const form=d.locator("#supplier-dispatch-form");
 await expect(form.getByRole("spinbutton")).toHaveCount(4);
 await expect(form.getByRole("table").first().getByRole("columnheader")).toHaveText(["SKU / 规格","实际库存","占用库存","可调库存","代发数量","状态"]);
 await form.getByLabel("代发数量 SMYX-001-BK-M",{exact:true}).fill("2");
 await form.getByLabel("代发数量 SMYX-001-WH-L",{exact:true}).fill("3");
 await d.getByRole("group",{name:"选择 SKU"}).getByRole("button",{name:"白色 / L",exact:true}).click();
 await expect(form.getByLabel("代发数量 SMYX-001-BK-M",{exact:true})).toHaveValue("2");
 await expect(form).toContainText("5 件 · 2 个 SKU");
 await form.getByLabel("外部订单编号").fill("EXT-BATCH-01");
 await form.getByLabel("收货人",{exact:true}).fill("演示客户");
 await form.getByLabel("联系电话",{exact:true}).fill("DEMO-123");
 await form.getByLabel("客户收货地址").fill("演示收货地址");
 const submit=form.getByRole("button",{name:"提交调货代发申请"});
 await form.getByLabel("代发数量 SMYX-001-WH-L",{exact:true}).fill("100000");
 await expect(submit).toBeDisabled();
 await form.getByLabel("代发数量 SMYX-001-WH-L",{exact:true}).fill("3");
 await expect(submit).toBeEnabled();
 const geometry=await submit.evaluate(el=>({width:el.getBoundingClientRect().width,formWidth:el.closest("form")!.getBoundingClientRect().width}));
 expect(geometry.width).toBeLessThan(geometry.formWidth/2);
 await submit.click();
 await expect(d.getByRole("heading",{name:"调货代发记录",exact:true})).toBeVisible();
 // The history heading is visible before submission; wait for the actual successful form transition.
 await expect(form).toHaveCount(0);
 const records=await page.evaluate(()=>JSON.parse(localStorage.getItem("shuomi:demo-sku-operations-v1:SM-ENT-000001:admin")||"[]").map((r:{skuId:string;kind:string;quantity:number;externalOrder:string;status:string})=>({skuId:r.skuId,kind:r.kind,quantity:r.quantity,externalOrder:r.externalOrder,status:r.status})));
 expect(records).toEqual([{skuId:"SMYX-001-BK-M",kind:"dispatch",quantity:2,externalOrder:"EXT-BATCH-01",status:"待审核"},{skuId:"SMYX-001-WH-L",kind:"dispatch",quantity:3,externalOrder:"EXT-BATCH-01",status:"待审核"}]);
 await d.getByRole("button",{name:"新建调货代发申请"}).click();
 await form.getByLabel("外部订单编号").fill("EXT-BATCH-01");
 await expect(form.getByLabel("代发数量 SMYX-001-BK-M",{exact:true})).toBeDisabled();
 await expect(form.getByLabel("代发数量 SMYX-001-WH-L",{exact:true})).toBeDisabled();
});

test("supplier batch price change preserves unaffected SKUs and publishes one reviewed version",async({page,context})=>{
 const base="/shuomi/#/workbench";await page.goto(base+"/my-supply/preferred");
 const root=page.locator("[data-my-supply]");await root.getByRole("row").filter({hasText:"SMYX-DEMO-001"}).getByRole("button",{name:"管理",exact:true}).click();
 const d=root.getByRole("dialog",{name:"供应记录详情"});
 await d.getByRole("button",{name:"申请变更价格",exact:true}).click();
 const form=d.locator("#supplier-price-form");
 await expect(form.getByRole("spinbutton")).toHaveCount(4);
 const submit=form.getByRole("button",{name:"提交变更审核"});
 await expect(submit).toBeDisabled();
 await form.getByLabel("拟变更供货价 SMYX-001-BK-M",{exact:true}).fill("30");
 await form.getByLabel("拟变更供货价 SMYX-001-WH-L",{exact:true}).fill("35.50");
 await form.getByLabel("变更原因").fill("演示批量调价");
 await expect(form).toContainText("2 个 SKU");
 await expect(submit).toBeEnabled();
 const geometry=await submit.evaluate(el=>({width:el.getBoundingClientRect().width,formWidth:el.closest("form")!.getBoundingClientRect().width}));
 expect(geometry.width).toBeLessThan(geometry.formWidth/2);
 await submit.click();
 await expect(d).toContainText("已有变更申请正在审核");
 const admin=await context.newPage();try{
  await admin.goto("/shuomi/admin/#supply/apparelVersions");
  const row=admin.getByRole("row").filter({hasText:"SMYX-DEMO-001"});
  await expect(row).toContainText("SMYX-001-BK-M");await expect(row).toContainText("SMYX-001-WH-L");
  await row.getByRole("button",{name:"去审核"}).click();await admin.locator("#versionNote").fill("同意批量调价");await admin.getByRole("button",{name:"审核通过",exact:true}).click();
  await row.getByRole("button",{name:"去核价"}).click();await admin.locator("#versionRate").fill("20");await admin.getByRole("button",{name:"确认核价发布"}).click();
  await expect(row).toContainText("已发布");
  await d.getByRole("button",{name:"申请变更价格",exact:true}).click();
  await expect(form.getByRole("row").filter({hasText:"SMYX-001-BK-M"})).toContainText("¥30.00");
  await expect(form.getByRole("row").filter({hasText:"SMYX-001-WH-L"})).toContainText("¥35.50");
  await expect(form.getByRole("row").filter({hasText:"SMYX-001-BK-L"})).toContainText("¥28.00");
  await expect(form.getByRole("row").filter({hasText:"SMYX-001-WH-M"})).toContainText("¥28.00");
 }finally{await admin.close()}
});

test("supplier order source, status cards and fulfillment filters share the same scoped records",async({page})=>{
 await page.addInitScript(()=>{const key="shuomi:demo-dispatch-rates-v1:SM-ENT-000001:admin";if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({version:"TEST-RATE-1",handlingCents:100,shippingCents:300,packingCents:50,extraCents:0}))});
 const base="/shuomi/#/workbench";
 await page.goto(base+"/store-orders");await page.goto(base+"/my-supply/preferred");
 const root=page.locator("[data-my-supply]");
 await root.getByRole("row").filter({hasText:"SMYX-DEMO-001"}).getByRole("button",{name:"管理",exact:true}).click();
 const d=root.getByRole("dialog",{name:"供应记录详情"});
 await d.getByRole("button",{name:"调货代发",exact:true}).click();
 const form=d.locator("#supplier-dispatch-form");
 await form.getByLabel("代发数量 SMYX-001-BK-M",{exact:true}).fill("2");
 await form.getByLabel("代发数量 SMYX-001-WH-L",{exact:true}).fill("3");
 await form.getByLabel("外部订单编号").fill("EXT-SOURCE-FILTER-01");
 await form.getByLabel("收货人",{exact:true}).fill("演示客户");
 await form.getByLabel("联系电话",{exact:true}).fill("DEMO-123");
 await form.getByLabel("客户收货地址").fill("演示地址");
 await form.getByRole("button",{name:"提交调货代发申请"}).click();
 await expect(d.getByRole("heading",{name:"调货代发记录"})).toBeVisible();
 await d.getByRole("button",{name:"关闭",exact:true}).click();
 await root.getByRole("button",{name:"订单管理",exact:true}).click();
 const source=root.getByLabel("订单来源"),warehouse=root.getByLabel("履约仓库"),cards=root.getByLabel("当前板块状态",{exact:true}),table=root.getByRole("table");
 await source.selectOption("调货代发订单");
 await expect(table.locator("tbody tr")).toHaveCount(1);
 await expect(table.locator("tbody")).toContainText("EXT-SOURCE-FILTER-01");
 await expect(cards.getByRole("button",{name:/待审核/}).locator("strong")).toHaveText("1");
 await expect(cards.getByRole("button",{name:/已发货/}).locator("strong")).toHaveText("0");
 await cards.getByRole("button",{name:/待审核/}).click();
 await expect(source).toHaveValue("调货代发订单");
 await expect(table.locator("tbody tr")).toHaveCount(1);
 await warehouse.selectOption("supplier");
 await expect(table.locator("tbody tr")).toHaveCount(0);
 await expect(cards.getByRole("button",{name:/待审核/}).locator("strong")).toHaveText("0");
 await warehouse.selectOption("platform");
 await expect(table.locator("tbody tr")).toHaveCount(1);
 await source.selectOption("硕米优选订单");
 await expect(warehouse).toHaveValue("platform");
 await expect(table.locator("tbody")).not.toContainText("EXT-SOURCE-FILTER-01");
 const waiting=cards.getByRole("button",{name:/待发货/}),n=Number(await waiting.locator("strong").textContent());
 await waiting.click();
 await expect(source).toHaveValue("硕米优选订单");
 await expect(table.locator("tbody tr")).toHaveCount(n);
 await source.selectOption("全部来源");
 await expect(table.locator("tbody")).toContainText("EXT-SOURCE-FILTER-01");
 await root.getByLabel("搜索供应记录").fill("EXT-SOURCE-FILTER-01");
 await expect(cards.getByRole("button",{name:/待审核/}).locator("strong")).toHaveText("1");
 await expect(table.locator("tbody")).toContainText("SMYX-001-BK-M");await expect(table.locator("tbody")).toContainText("SMYX-001-WH-L");
 await expect(table.locator("tbody")).toContainText("¥22.50");
 await table.getByRole("button",{name:"详情",exact:true}).click();
 const detail=root.getByRole("dialog",{name:"调货代发详情"});await expect(detail.getByRole("table").locator("tbody tr")).toHaveCount(2);await detail.getByRole("button",{name:"关闭",exact:true}).click();
 await expect(table.locator("tbody tr")).toHaveCount(1);
 await root.getByRole("button",{name:"重置",exact:true}).click();
 await expect(source).toHaveValue("全部来源");await expect(warehouse).toHaveValue("");
});

test("dispatch fee settlement is idempotent, respects cutoff and carries unpaid fees forward",async()=>{
 const b=await import("../src/lib/workbench/provider-settlement");
 const now="2026-12-06T12:00:00Z",fee={id:"D1",amountCents:1350,at:now};
 let book=b.appendDispatchFees(b.emptySettlementBook("P1","preferred","CNY"),[fee]);
 expect(book.lines).toHaveLength(1);expect(book.lines[0]).toMatchObject({kind:"dispatch_fee",amountCents:-1350,orderId:"D1"});
 expect(b.appendDispatchFees(book,[fee])).toBe(book);
 expect(()=>b.appendDispatchFees(book,[{...fee,amountCents:1200}])).toThrow();
 expect(()=>b.closeSettlement(book,[],{id:"EARLY",cutoff:"2026-12-06T11:00:00Z",now})).toThrow();
 book=b.closeSettlement(book,[],{id:"FEE-1",cutoff:now,now});
 expect(book.statements[0]).toMatchObject({payableCents:0,carryOutCents:1350,adjustmentCents:-1350});
 expect(()=>b.closeSettlement(book,[],{id:"FEE-2",cutoff:now,now})).toThrow();
});
test("dispatch fee config is explicit and pending or rejected orders do not incur fees",async({page,context})=>{
 // Initialize the shared order fixtures before measuring available inventory;
 // the async seed must not reserve another unit between the two measurements.
 await page.goto("/shuomi/#/workbench/store-orders");
 await expect.poll(()=>page.evaluate(()=>{const rows=JSON.parse(localStorage.getItem("shuomi:demo-orders:SM-ENT-000001:SIM-ADMIN-01")||"[]") as {id:string}[];return rows.some(r=>r.id==="SIM-APPAREL-ORDER-01-002")&&rows.filter(r=>r.id.startsWith("SIM-AFTERCARE-DEMO-")).length===13})).toBe(true);
 await page.goto("/shuomi/#/workbench/my-supply/preferred");
 const root=page.locator("[data-my-supply]");
 await root.getByRole("row").filter({hasText:"SMYX-DEMO-001"}).getByRole("button",{name:"管理",exact:true}).click();
 const d=root.getByRole("dialog",{name:"供应记录详情"});
 const sku=d.getByRole("table").getByRole("row").filter({hasText:"SMYX-001-BK-M"});
 const before=Number(await sku.locator("td").nth(5).textContent());
 await d.getByRole("button",{name:"调货代发",exact:true}).click();
 const form=d.locator("#supplier-dispatch-form"),submit=form.getByRole("button",{name:"提交调货代发申请"});
 await expect(form).toContainText("未配置代发收费标准");
 await form.getByLabel("代发数量 SMYX-001-BK-M",{exact:true}).fill("2");
 await form.getByLabel("外部订单编号").fill("DEMO-FEE-REJECT");
 await form.getByLabel("收货人",{exact:true}).fill("演示客户");await form.getByLabel("联系电话",{exact:true}).fill("DEMO-123");await form.getByLabel("客户收货地址").fill("演示地址");
 await expect(submit).toBeDisabled();
 const admin=await context.newPage();try{
  await admin.goto("/shuomi/admin/#supply/skuOperations");
  await admin.getByRole("button",{name:"配置代发费用"}).click();
  for(const [key,value] of [["handlingCents","1"],["shippingCents","3"],["packingCents","0.5"],["extraCents","0"]])await admin.locator("#dispatchRate-"+key).fill(value);
  await admin.getByRole("button",{name:"保存收费标准"}).click();
  await expect(submit).toBeEnabled();await expect(form).toContainText("¥9.00");
  await submit.click();
  await d.getByRole("button",{name:"商品概况",exact:true}).click();await expect(sku.locator("td").nth(5)).toHaveText(String(before-2));
  const ar=admin.getByRole("row").filter({hasText:"SMYX-001-BK-M"});
  await admin.reload();await ar.getByRole("button",{name:"去审核"}).click();await admin.locator("#skuOpNote").fill("演示驳回");await admin.getByRole("button",{name:"驳回",exact:true}).click();
  await expect(sku.locator("td").nth(5)).toHaveText(String(before));
  await d.getByRole("button",{name:"关闭",exact:true}).click();await root.getByRole("button",{name:"结算管理",exact:true}).click();await root.getByRole("button",{name:"费用扣减",exact:true}).click();
  await expect(root.getByRole("table").getByRole("row").filter({hasText:"DEMO-FEE-REJECT"})).toHaveCount(0);
 }finally{await admin.close()}
});

test("supplier product, aftercare and settlement filters expose attributes without duplicating status cards",async({page})=>{
 await page.goto("/shuomi/#/workbench/store-orders");await page.goto("/shuomi/#/workbench/my-supply/preferred");
 const root=page.locator("[data-my-supply]"),table=root.getByRole("table"),cards=root.getByLabel("当前板块状态",{exact:true});
 const warehouse=root.getByLabel("仓储方式"),kind=root.getByLabel("供货类型");
 await expect(warehouse).toBeVisible();await expect(kind).toBeVisible();
 await warehouse.selectOption("platform");await expect(table.locator("tbody tr")).toHaveCount(1);await expect(table.locator("tbody")).toContainText("SMYX-DEMO-001");
 await expect(cards.getByRole("button",{name:/正常销售/}).locator("strong")).toHaveText("1");
 await cards.getByRole("button",{name:/正常销售/}).click();await expect(warehouse).toHaveValue("platform");await expect(table.locator("tbody tr")).toHaveCount(1);
 await warehouse.selectOption("supplier");await expect(table.locator("tbody")).toContainText("SMYX-DEMO-002");await expect(table.locator("tbody")).not.toContainText("SMYX-DEMO-001");
 await root.getByRole("button",{name:"重置",exact:true}).click();await expect(warehouse).toHaveValue("");await expect(kind).toHaveValue("");
 await root.getByRole("button",{name:"订单管理",exact:true}).click();await expect(root.getByLabel("订单履约状态")).toHaveCount(0);await expect(root.getByLabel("履约仓库")).toBeVisible();
 await root.getByRole("button",{name:"售后管理",exact:true}).click();const type=root.getByLabel("售后类型");await expect(type).toBeVisible();await expect(root.getByLabel("履约仓库")).toBeVisible();
 await type.selectOption("refund");for(const row of await table.locator("tbody tr").all())await expect(row).toContainText("仅退款");
 await root.getByLabel("开始日期").fill("2099-01-01");await expect(table.locator("tbody tr")).toHaveCount(0);await expect(cards.getByRole("button",{name:/待我处理/}).locator("strong")).toHaveText("0");
 await root.getByRole("button",{name:"结算管理",exact:true}).click();
 await expect(root.getByLabel("搜索结算记录")).toBeVisible();await expect(root.getByLabel("当前资金汇总")).toBeVisible();await expect(root.getByLabel("履约仓库")).toBeVisible();
 await root.getByLabel("搜索结算记录").fill("NO-SUCH-RECORD-20261206");await expect(table.locator("tbody tr")).toHaveCount(0);await expect(cards.getByRole("button",{name:/待结算/}).locator("strong")).toHaveText("¥0.00");await expect(root.getByRole("button",{name:"导出结算明细",exact:true})).toBeDisabled();
 await root.getByRole("button",{name:"重置",exact:true}).click();await root.getByRole("button",{name:"结算账单",exact:true}).click();await expect(root.getByLabel("开始日期")).toBeVisible();await expect(root.getByLabel("履约仓库")).toHaveCount(0);await expect(root.getByLabel("结算类型")).toHaveCount(0);
 await root.getByRole("button",{name:"费用扣减",exact:true}).click();await expect(root.getByLabel("结算类型")).toBeVisible();await root.getByLabel("结算类型").selectOption("dispatch_fee");for(const row of await table.locator("tbody tr").all())await expect(row).toContainText("调货代发费用");
 await root.getByLabel("开始日期").fill("2099-01-01");await expect(table.locator("tbody tr")).toHaveCount(0);await expect(root.getByLabel("当前资金汇总")).toContainText("¥0.00");await expect(root.getByRole("button",{name:"导出结算明细",exact:true})).toBeDisabled();
 await root.getByRole("button",{name:"订单收入",exact:true}).click();await expect(root.getByLabel("开始日期")).toHaveCount(0);await root.getByRole("button",{name:"费用扣减",exact:true}).click();await expect(root.getByLabel("开始日期")).toHaveValue("");await expect(root.getByLabel("结算类型")).toHaveValue("");
});

test("supplier payout configuration has readable inputs and primary actions in both themes",async({page})=>{
 await page.goto("/shuomi/#/workbench/my-supply/preferred");
 const root=page.locator("[data-my-supply]");
 await root.getByRole("button",{name:"结算管理",exact:true}).click();
 for(const mode of ["dark","light"] as const){
  const toggle=page.getByRole("button",{name:mode==="light"?"切换浅色主题":"切换深色主题"});
  if(await toggle.count())await toggle.click();
  await expect(page.locator("html")).toHaveClass(new RegExp(mode));
  await root.getByRole("button",{name:"配置账户",exact:true}).click();
  const d=root.getByRole("dialog",{name:"配置账户"});
  await expect(d).toBeVisible();
  await d.getByRole("button",{name:"设置微信账户"}).click();
  const name=d.getByRole("textbox",{name:"收款人姓名"}),id=d.getByRole("textbox",{name:"微信号"}),upload=d.getByLabel("收款码图片");
  for(const input of [name,id,upload]){
   await expect(input).toBeVisible();
   const style=await input.evaluate(e=>{const s=getComputedStyle(e);return {background:s.backgroundColor,border:s.borderTopWidth,borderStyle:s.borderTopStyle,height:e.getBoundingClientRect().height}});
   expect(style.background).toBe(mode==="light"?"rgb(247, 250, 253)":"rgb(57, 61, 85)");
   expect(style.border).toBe("1px");expect(style.borderStyle).toBe("solid");expect(style.height).toBeGreaterThanOrEqual(42);
  }
  const primary=d.getByRole("button",{name:"保存并验证"});
  await expect(primary).toHaveCSS("background-color","rgb(115, 103, 240)");
  await expect(primary).toHaveCSS("color","rgb(255, 255, 255)");
  const explanation=d.getByText("配置微信账户 · 填写并确认收款信息",{exact:true});
  await expect(explanation).toHaveCSS("color",mode==="light"?"rgb(89, 107, 128)":"rgb(191, 189, 211)");
  await d.getByRole("button",{name:"支付宝",exact:true}).click();
  await expect(d.getByRole("textbox",{name:"支付宝账号"})).toBeVisible();
  await d.getByRole("button",{name:"银行卡",exact:true}).click();
  await expect(d.getByRole("textbox",{name:"开户银行"})).toBeVisible();
  await expect(d.getByLabel("收款码图片")).toHaveCount(0);
  await d.getByRole("button",{name:"微信",exact:true}).click();
  await name.fill("演示收款人");await id.fill("demo-payee");
  await primary.click();await expect(d.getByRole("heading",{name:"安全验证"})).toBeVisible();
  await d.getByRole("button",{name:"返回修改"}).click();
  await d.getByRole("button",{name:"取消",exact:true}).click();
  await d.getByRole("button",{name:"关闭",exact:true}).click();
 }
});

test("ecology order six status cards remain equal-width on a single row at desktop and narrow widths",async({page})=>{
 const base="/shuomi/#/workbench";
 await page.setViewportSize({width:1920,height:1080});
 await page.goto(base+"/store-orders");
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem("shuomi:demo-orders:SM-ENT-000001:SIM-ADMIN-01")||"[]").some((r:{id:string})=>r.id==="SIM-APPAREL-ORDER-01-002"))).toBe(true);
 await page.goto(base+"/my-supply/ecology");
 const root=page.locator("[data-my-supply]");
 await root.getByRole("button",{name:"订单管理",exact:true}).click();
 const strip=root.getByLabel("当前板块状态",{exact:true});
 const cards=strip.locator("article");
 await expect(cards).toHaveCount(6);
 await expect(cards.locator("b")).toHaveText(["待接单","服务中","待硕米审核","待客户验收","已完成","已关闭"]);
 for(const width of [1920,1440,1024,390]){
  await page.setViewportSize({width,height:1080});
  await expect.poll(()=>strip.evaluate(el=>{
   const bounds=Array.from(el.querySelectorAll("article"),x=>x.getBoundingClientRect());
   return bounds.length===6&&bounds.every(b=>Math.abs(b.top-bounds[0].top)<1&&Math.abs(b.width-bounds[0].width)<1)&&bounds.every((b,i)=>i===0||b.left>bounds[i-1].left);
  })).toBe(true);
 }
 await page.setViewportSize({width:1920,height:1080});
 const card=strip.getByRole("button",{name:/待接单/});
 await card.click();await expect(card).toHaveAttribute("aria-pressed","true");
 await card.click();await expect(card).toHaveAttribute("aria-pressed","false");
});

test("assigned warehouse operator submits original platform dispatch; revoked scope cannot submit",async({page,context})=>{
 const base="/shuomi/#/workbench",configKey="shuomi:admin-subaccount-config-demo-v1",outboundKey="shuomi:demo-platform-outbound-v1:SM-ENT-000001:admin";
 await page.goto(base+"/store-orders");await page.goto(base+"/my-supply/preferred");
 await expect.poll(()=>page.evaluate(k=>{const v=JSON.parse(localStorage.getItem(k)||"null");return (v?.rows||[]).filter((x:{executorMode:string;warehouseId:string;status:string;blocked:boolean})=>x.executorMode==="platform"&&x.warehouseId==="DEMO-SHUOMI-WH-YIWU"&&x.status==="待发货"&&!x.blocked).length},outboundKey)).toBeGreaterThan(0);
 const purchaseId=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!).rows.find((x:{executorMode:string;warehouseId:string;status:string;blocked:boolean})=>x.executorMode==="platform"&&x.warehouseId==="DEMO-SHUOMI-WH-YIWU"&&x.status==="待发货"&&!x.blocked).purchaseId as string,outboundKey);
 const admin=await context.newPage();
 try{
  await admin.goto("/shuomi/admin/#system/admins");
  await admin.evaluate(k=>localStorage.setItem(k,JSON.stringify({schema:2,roles:[{id:"R",name:"仓库操作员",permissions:["warehouse.orders.read","warehouse.ship","warehouse.tracking"]}],accounts:[{id:"A",name:"仓库验收人员",login:"ship-test",role:"R",enabled:true}],warehouseAssignments:[{accountId:"A",warehouseId:"DEMO-SHUOMI-WH-YIWU"}]})),configKey);
  await admin.reload();
  const user=admin.getByRole("row").filter({hasText:"ship-test"}),d=admin.locator("#dialog");
  await user.getByRole("button",{name:"查看工作范围"}).click();
  await d.locator("tr").filter({hasText:purchaseId}).getByRole("button",{name:"模拟发货",exact:true}).click();
  await d.locator("#scopeCarrier").fill("演示仓物流");await d.locator("#scopeTracking").fill("SCOPE-OUT-001");
  await admin.evaluate(k=>{const v=JSON.parse(localStorage.getItem(k)!);v.roles[0].permissions=["warehouse.orders.read"];localStorage.setItem(k,JSON.stringify(v))},configKey);
  await d.locator("#scopeShip").click();
  await expect(admin.locator("#toast")).toContainText("人员权限、履约仓库或订单状态已变化");
  await expect(d.locator("#scopeShip")).toBeVisible();
  expect(await admin.evaluate(k=>JSON.parse(localStorage.getItem(k)!).command??null,outboundKey)).toBeNull();
  await admin.evaluate(k=>{const v=JSON.parse(localStorage.getItem(k)!);v.roles[0].permissions=["warehouse.orders.read","warehouse.ship","warehouse.tracking"];localStorage.setItem(k,JSON.stringify(v))},configKey);
  await d.locator("#scopeShip").click();
  await expect(d.getByRole("heading",{name:/工作范围/})).toBeVisible();
  await expect.poll(()=>admin.evaluate(({k,id})=>JSON.parse(localStorage.getItem(k)!).rows.find((x:{purchaseId:string})=>x.purchaseId===id)?.status,{k:outboundKey,id:purchaseId})).toBe("运输中");
  const actual=await admin.evaluate(({k,id})=>JSON.parse(localStorage.getItem(k)!).rows.find((x:{purchaseId:string})=>x.purchaseId===id),{k:outboundKey,id:purchaseId});
  expect(actual.tracking).toBe("SCOPE-OUT-001");
 }finally{await admin.close()}
});
