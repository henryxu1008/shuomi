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

test("ecology service access requires approval independently of preferred supplier history",async({page,context})=>{
 const base="/shuomi/#/workbench";
 await page.goto(base+"/my-supply");
 const nav=page.getByRole("navigation",{name:"工作台导航"});
 await expect(nav.getByRole("link",{name:"我的供应",exact:true})).toHaveCount(0);
 await expect(page.getByText("当前子账号没有该页面的访问权限")).toBeVisible();
 await page.goto(base+"/services/join");
 await page.getByRole("button",{name:"提交入驻申请",exact:true}).click();
 const dialog=page.getByRole("dialog");
 await dialog.getByRole("textbox",{name:/机构名称/}).fill("供应验收机构");
 await dialog.getByRole("textbox",{name:/联系人及联系方式/}).fill("验收 test@example.com");
 await dialog.getByRole("textbox",{name:/覆盖地区/}).fill("美国");
 await dialog.getByRole("textbox",{name:/资质与服务能力说明/}).fill("供应验收服务");
 await dialog.getByRole("button",{name:"提交入驻申请",exact:true}).click();
 await expect(dialog.getByText(/后台审核编号：DEMO-/)).toBeVisible();
 await dialog.getByRole("button",{name:"模拟审核通过",exact:true}).click();
 await expect(dialog.getByRole("button",{name:"确认签署协议"})).toBeVisible();
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem("shuomi:eco-demo-provider-v1:SM-ENT-000001:admin")||"null")?.status)).not.toBe("已入驻");
 await dialog.getByRole("checkbox",{name:/我已阅读并同意合作规则/}).check();
 await dialog.getByRole("button",{name:"确认签署协议"}).click();
 await dialog.getByRole("textbox",{name:/服务名称/}).fill("供应验收海外仓");
 await dialog.getByRole("textbox",{name:/服务价格/}).fill("¥ 980 / 次");
 await dialog.getByRole("textbox",{name:/交付周期/}).fill("3 天");
 await dialog.getByRole("textbox",{name:/服务介绍/}).fill("验收服务范围");
 await dialog.getByRole("button",{name:"提交服务审核"}).click();
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem("shuomi:eco-demo-provider-v1:SM-ENT-000001:admin")||"null")?.status)).not.toBe("已入驻");
 await dialog.getByRole("button",{name:"模拟服务审核通过并上线"}).click();
 await expect(nav.getByRole("link",{name:"我的供应",exact:true})).toBeVisible();
 await dialog.getByRole("button",{name:"关闭",exact:true}).click();
 await nav.getByRole("link",{name:"我的供应",exact:true}).click();
 const root=page.locator("[data-my-supply]");
 await expect(root.getByRole("heading",{name:"我的供应"})).toBeVisible();
 if(await root.getByRole("button",{name:"硕米生态服务商",exact:true}).count())await root.getByRole("button",{name:"硕米生态服务商",exact:true}).click();
 await root.getByRole("button",{name:"上线服务",exact:true}).click();
 await expect(root.getByText("供应验收海外仓",{exact:true})).toBeVisible();
 await expect(root.getByText("¥ 980 / 次",{exact:true})).toBeVisible();
 await expect(root.getByText("待平台核价",{exact:true})).toBeVisible();
 const reviewId=await page.evaluate(()=>sessionStorage.getItem("shuomi:admin-review-demo-v1:current:providerReview"));
 expect(reviewId).toBeTruthy();
 await page.goto(base+"/services/market");
 await expect(page.getByText("服务价待平台核定",{exact:true})).toBeVisible();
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
  await expect(page.getByText("服务价：¥1181.00 / 次",{exact:true})).toBeVisible();
  await expect(page.getByText("服务价格：¥ 980 / 次",{exact:true})).toHaveCount(0);
 }finally{await admin.close()}
 // The market, buyer's original service record and supplier workbench use one order.
 await page.locator("article").filter({has:page.getByRole("heading",{name:"供应验收海外仓",exact:true})}).getByRole("button",{name:"查看详情",exact:true}).click();
 await dialog.getByRole("button",{name:"提交需求",exact:true}).click();
 await expect(dialog).toContainText("本次服务应付：¥1181.00");
 await dialog.getByRole("textbox",{name:/服务地区/}).fill("美国");
 await dialog.getByRole("textbox",{name:/需求说明/}).fill("验收订单：仓储服务");
 await dialog.getByRole("textbox",{name:/^联系人/}).fill("验收买家");
 await dialog.getByRole("textbox",{name:/^联系方式/}).fill("test@example.com");
 await dialog.getByRole("button",{name:"确认提交需求",exact:true}).click();
 await expect(dialog).toContainText("待支付");
 const orderId=await page.evaluate(()=>{
  const rows=JSON.parse(localStorage.getItem("shuomi:eco-demo-requests-v2:SM-ENT-000001:admin")||"[]");
  return rows.find((r:{service:string})=>r.service==="供应验收海外仓")?.id as string;
 });
 expect(orderId).toBeTruthy();
 const supplier=await context.newPage();
 try{
  await supplier.goto(base+"/my-supply");
  const workspace=supplier.locator("[data-my-supply]");
  await expect(workspace).toBeVisible();
  if(await workspace.getByRole("button",{name:"硕米生态服务商",exact:true}).count())await workspace.getByRole("button",{name:"硕米生态服务商",exact:true}).click();
  await expect(workspace.getByText(orderId,{exact:true})).toHaveCount(0);
  await dialog.getByRole("button",{name:"模拟支付成功",exact:true}).click();
  await expect(dialog).toContainText("模拟支付成功");
  await expect(dialog).toContainText("成交价：¥1181.00");
  await expect(dialog.getByRole("button",{name:"模拟推进至下一阶段"})).toHaveCount(0);
  const row=workspace.getByRole("row").filter({hasText:orderId});
  await expect(row).toContainText("¥980.00");
  await expect(row).toContainText("待确认");
  await row.getByRole("button",{name:"去处理"}).click();
  await supplier.getByRole("dialog").getByRole("button",{name:"确认需求（演示）"}).click();
  await expect(row).toContainText("服务中");
  await expect(dialog).toContainText("服务中");
  await row.getByRole("button",{name:"去处理"}).click();
  await supplier.getByRole("dialog").getByRole("button",{name:"提交交付（演示）"}).click();
  await expect(row).toContainText("待验收");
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
  }finally{await settlementAdmin.close()}
  const after=dialog.getByRole("region",{name:"订单售后"});
  await after.getByRole("button",{name:"申请售后",exact:true}).click();
  await expect(after.getByRole("option",{name:"退货退款"})).toHaveCount(0);
  await after.getByLabel("申请退款金额（元）").fill("100");
  await after.getByLabel("售后原因").fill("服务未满足约定");
  await after.getByRole("button",{name:"提交售后申请"}).click();
  await expect(after).toContainText("待供货商处理");
  await workspace.getByRole("button",{name:"售后订单",exact:true}).click();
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
 if(await root.getByRole("button",{name:"硕米生态服务商",exact:true}).count())await root.getByRole("button",{name:"硕米生态服务商",exact:true}).click();
 await root.getByRole("button",{name:"上线服务",exact:true}).click();
 await expect(root.getByText("¥ 980 / 次",{exact:true})).toBeVisible();
 await expect(root.getByText("已上线",{exact:true})).toBeVisible();
 await page.reload();
 await expect(nav.getByRole("link",{name:"我的供应",exact:true})).toBeVisible();
 if(await root.getByRole("button",{name:"硕米生态服务商",exact:true}).count())await root.getByRole("button",{name:"硕米生态服务商",exact:true}).click();
 await root.getByRole("button",{name:"结算记录",exact:true}).click();
 await expect(root.getByText("负向退款调整",{exact:true})).toBeVisible();
 await expect(root.getByText("¥-60.00",{exact:true})).toBeVisible();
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
   rows.push({...original,id:"SIM-E2E-SALE-"+i,purchaseId:ids[i],stage:i===0?2:4,purchaseStatus:i===0?"待发货":"已完成",purchaseCreatedAt:now,purchaseCompletedAt:i===0?undefined:now,shippedAt:i===0?undefined:now,carrier:i===0?undefined:"演示物流",trackingNumber:i===0?undefined:"SIM-OUTBOUND-01",platformSync:i===0?undefined:"模拟同步成功",purchaseAmountCny:totalCents/100,purchaseCost:cost,purchasePayment:{id:ids[i],method:"支付宝",paidAt:now,amountCny:totalCents/100,status:"模拟支付成功",demo:true},providerPurchase:{schema:1,applicationId:"E2E-FIXTURE",productId:original.supplyProductId,skuId:original.supplySkuId,price,delivery,deliveryCents,totalCents,ownerMemberId:"admin"}});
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
 let buyer=buyerDialog.getByRole("region",{name:"订单售后"});
 await buyer.getByLabel("申请退款金额（元）").fill("48");
 await buyer.getByLabel("售后原因").fill("未发货取消采购");
 await buyer.getByRole("button",{name:"提交售后申请"}).click();
 await expect(buyer).toContainText("待供货商处理");
 await expect(buyerDialog).toContainText("售后中");
 const supplier=await context.newPage(),admin=await context.newPage();
 try{
  await supplier.goto(base+"/store-purchases"); // initialize this tab's store scope
  await supplier.goto(base+"/my-supply");
  const supply=supplier.locator("[data-my-supply]");
  await expect(supply.getByRole("heading",{name:"我的供应"})).toBeVisible();
  const hold=supply.getByRole("row").filter({hasText:ids[0]});
  await expect(hold).toContainText("售后暂停");
  await expect(hold.getByRole("button",{name:"去发货"})).toHaveCount(0);
  await supply.getByRole("button",{name:"售后订单",exact:true}).click();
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
  await supply.getByRole("button",{name:"供货订单",exact:true}).click();
  await expect(supply.getByRole("row").filter({hasText:ids[0]}).getByRole("button",{name:"去发货"})).toBeVisible();
  await buyerDialog.getByRole("button",{name:"关闭",exact:true}).last().click();
  row=await find(ids[1]);await expect(row).toContainText("已完成");
  await row.getByRole("button",{name:"查看详情"}).click();
  await buyerDialog.getByRole("button",{name:"申请退款",exact:true}).click();
  buyer=buyerDialog.getByRole("region",{name:"订单售后"});
  await buyer.getByLabel("售后类型").selectOption("return_refund");
  await buyer.getByLabel(/退货数量/).fill("2");
  await buyer.getByLabel("申请退款金额（元）").fill("48");
  for(const [label,value] of [["质检费","2"],["打包费","2"],["贴标费","1"],["国际运费","12"]])await buyer.getByLabel(new RegExp(label+"（元")).fill(value);
  await buyer.getByLabel("售后原因").fill("演示全部退货");
  await buyer.getByRole("button",{name:"提交售后申请"}).click();
  await expect(buyer).toContainText("待供货商处理");
  await supply.getByRole("button",{name:"售后订单",exact:true}).click();
  await supply.getByRole("row").filter({hasText:ids[1]}).getByRole("button",{name:"去处理"}).click();
  seller=supply.getByRole("region",{name:"供货售后处理"});
  await seller.getByLabel("处理说明").fill("同意退货");
  await expect(seller.getByRole("button",{name:"同意退货"})).toBeDisabled();
  await seller.getByLabel("收件人").fill("测试收货仓");
  await seller.getByLabel("联系电话").fill("DEMO-RETURN");
  await seller.getByLabel("退货地址",{exact:true}).fill("演示退货地址");
  await seller.getByRole("checkbox",{name:"保存为常用退货地址"}).check();
  await seller.getByRole("button",{name:"同意退货"}).click();
  await expect(buyer).toContainText("测试收货仓");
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
  await expect(buyerDialog).toContainText("¥0.00");
  await expect(seller).toContainText("已扣减供货款：¥40.00");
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
 await expect(linked).toContainText("待退货");
 await linked.getByRole("button",{name:"关闭",exact:true}).last().click();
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
 await page.reload();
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
  await dialog.getByRole("button",{name:"关闭",exact:true}).last().click();
 }
 expect(await read()).toEqual(before);
 const admin=await context.newPage();try{await admin.goto("/shuomi/admin/#finance/aftercare");await expect(admin.getByRole("row").filter({hasText:"AF-DEMO-SCENARIO-REVIEW"})).toContainText("待平台审核")}finally{await admin.close()}
});
