import {expect,test} from "@playwright/test";
async function configureDemoPayout(dialog:import("@playwright/test").Locator,identifier:string){
 await dialog.getByRole("button",{name:"设置微信账户"}).click();
 await dialog.getByRole("textbox",{name:"收款人姓名"}).fill("模拟收款人");
 await dialog.getByRole("textbox",{name:"微信号"}).fill(identifier);
 await dialog.getByRole("button",{name:"保存并验证"}).click();
 await dialog.getByRole("button",{name:"去验证"}).first().click();
 await dialog.getByRole("button",{name:"确认模拟验证并保存"}).click();
}
const base="/shuomi/#/workbench/account";
test("legacy account demo records are cleared once while preserving the new company fixture",async({page})=>{
 await page.goto(base);
 await page.evaluate(()=>{
   localStorage.removeItem("shuomi-account-fixture-reset-20261121-v2");
   localStorage.setItem("shuomi-demo-account-suite-SM-ENT-000001-v1",JSON.stringify({
    members:[{id:"admin",name:"旧管理员",email:"old@example.com",role:"管理员",status:"正常",joined:1},{id:"legacy",name:"张琳",email:"legacy@example.com",role:"运营负责人",status:"正常",joined:1}],
    audit:[],roles:["管理员"],allocations:{},referrals:[{id:"a",at:1,referred:"旧客户",amount:3260,status:"已结算"}],withdrawals:[],payoutAccount:"OLD",referralCode:"OLD"
   }));
   localStorage.setItem("shuomi-demo-security-SM-ENT-000001",JSON.stringify({phone:"13811112222",email:"old@example.com",passwordUpdated:"旧日期"}));
   localStorage.setItem("shuomi-demo-credential-files-SM-ENT-000001",JSON.stringify({"营业执照":{name:"legacy.pdf",size:10,type:"application/pdf",at:1}}));
   sessionStorage.setItem("shuomi-demo-account-settings-SM-ENT-000001",JSON.stringify({name:"old_user",city:"杭州市"}));
   sessionStorage.setItem("shuomi-demo-business-profile-SM-ENT-000001",JSON.stringify({roles:["旧企业"],shops:"已有店铺"}));
 });
 await page.reload();
 await expect(page.locator('[data-commerce-unified="account"]')).toContainText("武汉硕米电子商务有限公司");
 await expect(page.locator('[data-commerce-unified="account"]')).toContainText("¥336.00");
 await expect(page.locator('[data-commerce-unified="account"]')).not.toContainText("张琳");
 await page.goto(base+"/profile");
 await expect(page.locator('[data-account-profile-page="overview"]')).toContainText("linchen_demo");
 await expect(page.locator('[data-account-profile-page="overview"]')).not.toContainText("old_user");
 await page.goto(base+"/profile/settings");
 await expect(page.locator('[data-account-profile-page="settings"]')).toContainText("admin@example.com");
 await page.goto(base+"/profile/verification");
 await expect(page.locator('[data-document-kind="business"]')).not.toContainText("legacy.pdf");
 await page.goto(base+"/organization/members");
 const suite=page.locator("[data-account-suite]");
 await expect(suite.getByRole("row")).toHaveCount(5);
 await expect(suite).not.toContainText("张琳");
 await page.reload();
 await expect(suite.getByRole("row")).toHaveCount(5);
 const marker=await page.evaluate(()=>localStorage.getItem("shuomi-account-fixture-reset-20261121-v2"));
 expect(marker).toBe("done");
});

test("synthetic enterprise uses one tenant across account home, members, roles and audit",async({page})=>{
 await page.goto(base);
 const root=page.locator('[data-commerce-unified="account"]');
 await expect(root).toContainText("武汉硕米电子商务有限公司");
 await expect(root).not.toContainText("¥3,260");
 await expect(root).not.toContainText("张琳");
 await root.getByRole("button",{name:"进入空间"}).click();
 const suite=page.locator("[data-account-suite]");
 await expect(suite).toContainText("武汉硕米电子商务有限公司");
 await expect(suite).toContainText("企业成员");
 await expect(suite.locator('[class*="metrics"]')).toContainText("0");
 await page.goto(base+"/organization/roles");
 await suite.getByRole("button",{name:"新建角色"}).click();
 const newRole=suite.getByRole("dialog",{name:"新建角色"});
 await newRole.getByRole("textbox",{name:"角色名称"}).fill("临时运营角色");
 await newRole.getByRole("button",{name:"确认并模拟通过"}).click();
 await expect(suite.getByRole("row").filter({hasText:"临时运营角色"})).toBeVisible();
 await page.goto(base+"/organization/members");
 await expect(suite.getByRole("row")).toHaveCount(5);
 await suite.getByRole("button",{name:"邀请成员"}).click();
 const invite=suite.getByRole("dialog",{name:"邀请成员"});
 await invite.getByRole("textbox",{name:"成员手机号"}).fill("+8613800138001");
 await invite.getByRole("textbox",{name:"成员邮箱"}).fill("operator@example.com");
 await invite.getByRole("combobox",{name:"业务角色"}).selectOption("子账号");
 await invite.getByRole("button",{name:"确认邀请"}).click();
 await expect(suite.getByRole("row").filter({hasText:"operator@example.com"})).toContainText("邀请中");
 await page.reload();
 await expect(suite.getByRole("row").filter({hasText:"operator@example.com"})).toContainText("邀请中");
 await suite.getByRole("row").filter({hasText:"operator@example.com"}).getByRole("button",{name:"模拟接受"}).click();
 await expect(suite.getByRole("row").filter({hasText:"operator@example.com"})).toContainText("正常");
 await suite.getByRole("row").filter({hasText:"operator@example.com"}).getByRole("button",{name:"查看 / 调整"}).click();
 const manage=suite.getByRole("dialog",{name:"管理成员"});
 await manage.getByRole("combobox",{name:"业务角色"}).selectOption("临时运营角色");
 await manage.getByRole("button",{name:"确认并模拟通过"}).click();
 await expect(suite.getByRole("row").filter({hasText:"operator@example.com"})).toContainText("临时运营角色");
 await page.goto(base+"/organization/roles");
 await expect(suite.getByRole("row").filter({hasText:"临时运营角色"})).toContainText("1 人");
 await page.goto(base+"/organization/audit");
 await expect(suite).toContainText("创建模拟邀请");
 await expect(suite).toContainText("模拟接受成员邀请");
 await expect(suite).toContainText("调整成员");
 await page.goto(base+"/organization/resources");
 await expect(suite).toContainText("总计 10,000,000 · 已分配 0");
 await expect(suite).toContainText("10,000,000");
 await expect(suite).toContainText("50,000");
 await expect(suite).toContainText("0.0 GiB");
});
test("synthetic referral earnings are attributed to store consumption and manual withdrawals remain usable",async({page,context})=>{
 await page.goto(base+"/referrals");
 const suite=page.locator("[data-account-suite]");
 await expect(suite).toContainText("¥336.00");
 await page.goto(base+"/referrals/earnings");
 await suite.getByRole("button",{name:"模拟一笔推广成交并结算"}).click();
 const dialog=suite.getByRole("dialog",{name:"模拟推广收益"});
 await dialog.getByRole("textbox",{name:"模拟客户标识"}).fill("TEST-CUSTOMER-001");
 await dialog.getByRole("spinbutton",{name:"模拟佣金金额"}).fill("120");
 await dialog.getByRole("button",{name:"确认并模拟通过"}).click();
 await page.goto(base+"/referrals/earnings");
 await expect(suite).toContainText("TEST-CUSTOMER-001");
 await expect(suite).toContainText("¥120.00");
 await page.goto(base+"/referrals/withdrawals");
 await suite.getByRole("button",{name:"配置账户"}).click();
 const account=suite.getByRole("dialog",{name:"配置收款账户"});
 await configureDemoPayout(account,"TEST-PAYOUT-001");
 await suite.getByRole("button",{name:"申请提现"}).click();
 const withdrawal=suite.getByRole("dialog",{name:"申请提现"});
 await withdrawal.getByRole("radio",{name:/提现到收款账户/}).check();
 await withdrawal.getByRole("spinbutton",{name:"模拟提现金额"}).fill("120");
 await withdrawal.getByRole("button",{name:"提交提现申请"}).click();
 await expect(withdrawal).not.toBeVisible();
 const pending=suite.getByRole("row").filter({hasText:"¥120.00"}).filter({hasText:"提现中"});
 await expect(pending).toHaveCount(1);
 const admin=await context.newPage();try{
  await admin.goto("/shuomi/admin/#finance/withdrawal");
  const row=admin.getByRole("row").filter({hasText:"¥120.00"}).filter({hasText:"提现中"});
  await row.getByRole("button",{name:"去审核"}).click();
  await admin.locator("#referralReviewNote").fill("确认演示提现");
  await admin.getByRole("button",{name:"确认模拟到账"}).click();
  await expect(pending).toHaveCount(0);
  await expect(suite.getByRole("row").filter({hasText:"¥120.00"})).toContainText("模拟审核通过");
 }finally{await admin.close()}
 await page.goto(base+"/referrals/earnings");
 await expect(suite).toContainText("已提现（模拟）");
 await page.goto(base);
 await expect(page.locator('[data-commerce-unified="account"]')).toContainText("可提现 ¥236.00");
 await expect(page.locator('[data-commerce-unified="account"]')).toContainText("累计收益 ¥456.00");
 await page.goto(base+"/organization/audit");
 await expect(suite).toContainText("演示提现审核：");
});
test("three colleagues and thirty invited users keep twenty paid commissions after Figma alignment",async({page})=>{
 await page.goto(base+"/organization/members");
 const suite=page.locator("[data-account-suite]");
 await expect(suite.getByRole("row")).toHaveCount(5);
 for(let i=1;i<=3;i++)await expect(suite.getByRole("row").filter({hasText:"模拟同事"+String(i).padStart(2,"0")})).toContainText("子账号");
 await page.goto(base+"/organization/roles");
 await expect(suite.getByRole("row").filter({hasText:"子账号"})).toContainText("3 人");
 await page.goto(base+"/referrals/center");
 await expect(suite.getByRole("region",{name:"我的推广"})).toBeVisible();
 await expect(suite.getByRole("region",{name:"近30天推广转化"})).toContainText("付费");
 await expect(suite.getByRole("region",{name:"推广明细"}).getByRole("row")).toHaveCount(11);
 await expect(suite.getByRole("region",{name:"推广明细"})).toContainText("¥16.80");
 await expect(suite.getByRole("region",{name:"推广中心核心指标"})).toContainText("¥336.00");
 await page.goto(base+"/referrals/earnings");
 const rows=suite.locator("table").first().getByRole("row");
 await expect(rows).toHaveCount(11);
 await expect(suite).toContainText("¥336.00");
 await expect(suite).toContainText("10%");
 await suite.getByRole("navigation",{name:"推广收益明细分页"}).getByRole("button",{name:"下一页"}).click();
 await expect(suite).toContainText("SIM-ORDER-STORE-18");
 await suite.getByRole("navigation",{name:"推广收益明细分页"}).getByRole("button",{name:"下一页"}).click();
 await expect(suite).toContainText("SIM-ORDER-STORE-20");
 await page.reload();
 await expect(suite.locator("table").first().getByRole("row")).toHaveCount(11);
});
test("Figma promotion center preserves sharing and funnel while promoting invitation conversion detail",async({page})=>{
 await page.goto(base+"/referrals/center");
 const suite=page.locator("[data-account-suite]");
 const metrics=suite.getByRole("region",{name:"推广中心核心指标"});
 for(const label of ["推广访问用户","有效注册","付费用户","累计收益"])await expect(metrics).toContainText(label);
 const share=suite.getByRole("region",{name:"我的推广"});
 await expect(share).toContainText("推广链接");
 await expect(share).toContainText("推广码");
 await expect(share).toContainText("推广二维码");
 await expect(share.getByRole("button",{name:"复制"})).toHaveCount(2);
 await expect(suite.getByRole("region",{name:"近30天推广转化"})).toContainText("未接入真实流量追踪");
 const ledger=suite.getByRole("region",{name:"推广明细"});
 await expect(ledger.getByRole("row")).toHaveCount(11);
 await expect(ledger).not.toContainText("定向邀请");
 await expect(ledger).toContainText("共 30 条");
 await expect(metrics).toContainText("推广访问用户");
 await expect(metrics).toContainText("30");
 await expect(metrics).toContainText("25");
 await expect(metrics).toContainText("20");
 await expect(suite.getByRole("region",{name:"近30天推广转化"})).toContainText("25");
 await expect(suite.getByRole("region",{name:"近30天推广转化"})).toContainText("20");
 await expect(ledger).toContainText("共 30 条");
 await expect(ledger).toContainText("未消费");
 await expect(ledger).toContainText("未消费");
 await ledger.getByRole("group",{name:"推广访客状态筛选"}).getByRole("button",{name:"访问未注册"}).click();
 await expect(ledger).toContainText("共 5 条");
 await expect(ledger.getByRole("row")).toHaveCount(6);
 await expect(ledger).toContainText("匿名访客");
 await expect(ledger).not.toContainText("模拟受邀用户");
 await ledger.getByRole("button",{name:"查看详情"}).first().click();
 const detail=suite.getByRole("dialog",{name:"推广用户详情"});
 await expect(detail).toContainText("匿名访客");
 await expect(detail).toContainText("尚未注册");
 await expect(detail).toContainText("尚无有效消费记录");
 await detail.getByRole("button",{name:"关闭推广用户详情"}).click();
 await ledger.getByRole("group",{name:"推广访客状态筛选"}).getByRole("button",{name:"已消费"}).click();
 await expect(ledger).toContainText("共 20 条");
 await ledger.getByRole("navigation",{name:"推广明细分页"}).getByRole("button",{name:"下一页"}).click();
 await expect(ledger).toContainText("第 2 / 2 页");
 await ledger.getByRole("button",{name:"查看详情"}).first().click();
 const paid=suite.getByRole("dialog",{name:"推广用户详情"});
 await expect(paid).toContainText("¥168.00");
 await paid.getByRole("button",{name:"查看收益明细"}).click();
 await expect(suite.getByRole("navigation",{name:"推广收益明细分页"})).toContainText("每页 10 条");
});
test("promotion invitation status and search filters stay independent of live earnings records",async({page})=>{
 await page.goto(base+"/referrals/center");
 const suite=page.locator("[data-account-suite]");
 const ledger=suite.getByRole("region",{name:"推广明细"});
 await ledger.getByRole("group",{name:"推广访客状态筛选"}).getByRole("button",{name:"已注册",exact:true}).click();
 await expect(ledger).toContainText("共 25 条");
 await ledger.getByRole("group",{name:"推广访客状态筛选"}).getByRole("button",{name:"已验证"}).click();
 await expect(ledger).toContainText("共 25 条");
 await ledger.getByRole("group",{name:"推广访客状态筛选"}).getByRole("button",{name:"未消费"}).click();
 await expect(ledger).toContainText("共 5 条");
 await ledger.getByRole("group",{name:"推广访客状态筛选"}).getByRole("button",{name:"全部"}).click();
 await ledger.getByRole("textbox",{name:"搜索推广访客"}).fill("SIM-REF-USER-20");
 await expect(ledger).toContainText("共 1 条");
 await expect(ledger.getByRole("row")).toHaveCount(2);
 await ledger.getByRole("textbox",{name:"搜索推广访客"}).fill("NO-SUCH-INVITE");
 await expect(ledger).toContainText("共 0 条");
 await expect(ledger).toContainText("当前筛选下暂无记录");
 await page.reload();
 await expect(suite.getByRole("region",{name:"推广明细"})).toContainText("共 30 条");
 await page.goto(base+"/referrals/earnings");
 await expect(suite).toContainText("¥336.00");
});
test("30 attributed visitors 25 registered 20 paid stay consistent across referral modules",async({page})=>{
 await page.goto(base+"/referrals");
 const suite=page.locator("[data-account-suite]");
 await expect(suite).toContainText("30");
 await expect(suite).toContainText("¥336.00");
 await page.goto(base+"/referrals/center");
 const ledger=suite.getByRole("region",{name:"推广明细"});
 const statistics=suite.getByRole("region",{name:"推广中心核心指标"});
 await expect(statistics).toContainText("30");
 await expect(statistics).toContainText("25");
 await expect(statistics).toContainText("20");
 await expect(statistics).toContainText("¥336.00");
 await expect(ledger.locator('[class*="promotionMetrics"]')).toHaveCount(0);
 await ledger.getByRole("group",{name:"推广访客状态筛选"}).getByRole("button",{name:"未消费"}).click();
 await expect(ledger).toContainText("共 5 条");
 await ledger.getByRole("button",{name:"查看详情"}).first().click();
 const details=suite.getByRole("dialog",{name:"推广用户详情"});
 await expect(details).toContainText("已验证");
 await expect(details).toContainText("尚无有效消费记录");
 await page.keyboard.press("Escape");
 await expect(details).toHaveCount(0);
 await page.goto(base+"/referrals/earnings");
 await expect(suite.getByRole("navigation",{name:"推广收益明细分页"})).toContainText("共 22 条");
 await expect(suite).toContainText("¥336.00");
 await page.goto(base+"/referrals/withdrawals");
 await expect(suite.getByRole("button",{name:"申请提现"})).toBeEnabled();
 await suite.getByRole("button",{name:"配置账户"}).click();
 const payout=suite.getByRole("dialog",{name:"配置收款账户"});
 await configureDemoPayout(payout,"TEST-30-25-20");
 await suite.getByRole("button",{name:"申请提现"}).click();
 const withdrawal=suite.getByRole("dialog",{name:"申请提现"});
 await withdrawal.getByRole("spinbutton",{name:"模拟提现金额"}).fill("9999");
 await withdrawal.getByRole("button",{name:"确认转入钱包"}).click();
 await expect(withdrawal.getByRole("alert")).toBeVisible();
 await withdrawal.getByRole("spinbutton",{name:"模拟提现金额"}).fill("50");
 await withdrawal.getByRole("button",{name:"确认转入钱包"}).click();
 await expect(suite).toContainText("¥50.00");
 await page.goto(base+"/referrals/earnings");
 await expect(suite).toContainText("已提现（模拟）");
 await page.goto(base+"/referrals/rules");
 const rules=suite.getByRole("region",{name:"推广规则条款"});
 await expect(rules.locator("article")).toHaveCount(6);
 await expect(rules).toContainText("提现规则");
 await page.goto(base+"/referrals/center");
 await expect(suite.getByRole("region",{name:"推广明细"})).toContainText("共 30 条");
 await expect(suite.getByRole("region",{name:"推广中心核心指标"})).toContainText("¥336.00");
});
test("promotion rules match six Figma sections without presenting demo commissions as live policy",async({page})=>{
 await page.goto(base+"/referrals/rules");
 const suite=page.locator("[data-account-suite]");
 const intro=suite.getByRole("region",{name:"推广规则生效说明"});
 await expect(intro).toContainText("当前规则以平台实际生效版本为准");
 await expect(intro).toContainText("佣金比例、结算周期及可推广业务由平台统一配置");
 await expect(intro).toContainText("尚未连接正式规则配置");
 const terms=suite.getByRole("region",{name:"推广规则条款"});
 const expected=["推广关系如何建立","哪些订单产生收益","收益如何计算","结算与退款处理","提现规则","违规推广处理"];
 for(const name of expected)await expect(terms.getByRole("heading",{name,exact:true})).toBeVisible();
 await expect(terms.locator("article")).toHaveCount(6);
 await expect(terms).toContainText("token 积分充值");
 await expect(terms).toContainText("退款");
 await expect(terms).not.toContainText("本次演示邀请 20 位新用户");
 await page.setViewportSize({width:390,height:844});
 await expect(terms).toBeVisible();
 const width=await terms.evaluate(element=>element.getBoundingClientRect().width);
 expect(width).toBeLessThan(390);
});
test("enterprise and referral subpages preserve approved dark/light surfaces and do not overflow",async({page})=>{
 for(const route of ["/organization","/organization/members","/organization/roles","/organization/resources","/organization/audit","/referrals","/referrals/center","/referrals/earnings","/referrals/withdrawals","/referrals/rules"]){
  await page.setViewportSize({width:1440,height:900});
  await page.goto(base+route);
  const suite=page.locator("[data-account-suite]");
  await expect(suite).toBeVisible();
  const light=page.getByRole("button",{name:"切换浅色主题"});if(await light.isVisible())await light.click();
  const bg=await suite.locator(":scope > header").evaluate(x=>getComputedStyle(x).backgroundColor);
  expect(bg).toBe("rgb(255, 255, 255)");
  const dark=page.getByRole("button",{name:"切换深色主题"});if(await dark.isVisible())await dark.click();
  const darkBg=await suite.locator(":scope > header").evaluate(x=>getComputedStyle(x).backgroundColor);
  expect(darkBg).toBe("rgb(47, 51, 73)");
  await expect(suite).toContainText("武汉硕米电子商务有限公司");
 }
});

test("account submenus navigate without dead ends and preserve navigation state",async({page})=>{
 await page.goto(base+"/organization");
 for(const [name,suffix] of [["成员管理","organization/members"],["角色权限","organization/roles"],["资源与额度","organization/resources"],["操作记录","organization/audit"]] as const){
  const nav=page.getByRole("navigation",{name:"企业空间业务导航"});
  await nav.getByRole("button",{name,exact:true}).click();
  await expect(page).toHaveURL(new RegExp("/account/"+suffix.replaceAll("/","\\/")));
  await expect(page.locator("[data-account-suite]")).toContainText("武汉硕米电子商务有限公司");
  await expect(page.getByRole("navigation",{name:"企业空间业务导航"}).getByRole("button",{name,exact:true})).toHaveAttribute("aria-current","page");
 }
 await page.goto(base+"/referrals");
 for(const [name,suffix] of [["推广中心","referrals/center"],["收益明细","referrals/earnings"],["提现管理","referrals/withdrawals"],["推广规则","referrals/rules"]] as const){
  const nav=page.getByRole("navigation",{name:"推广与收益业务导航"});
  await nav.getByRole("button",{name,exact:true}).click();
  await expect(page).toHaveURL(new RegExp("/account/"+suffix.replaceAll("/","\\/")));
  await expect(page.locator("[data-account-suite]")).toContainText("武汉硕米电子商务有限公司");
  await expect(page.getByRole("navigation",{name:"推广与收益业务导航"}).getByRole("button",{name,exact:true})).toHaveAttribute("aria-current","page");
 }
 await page.goto(base+"/profile");
 const profileNav=page.getByRole("navigation",{name:"账户资料二级导航"});
 for(const [name,suffix] of [["账户设置","/settings"],["经营画像","/business"],["认证信息","/verification"],["账户概览",""]] as const){
  await profileNav.getByRole("button",{name}).click();
  await expect(page.locator("[data-account-profile-page]")).toBeVisible();
  await expect(page.locator("[data-account-profile-page]").getByRole("navigation",{name:"账户资料二级导航"}).getByRole("button",{name})).toHaveAttribute("aria-current","page");
 }
});
test("legacy default business roles disappear while the subaccount preset stays limited and editable",async({page})=>{
 await page.goto(base+"/organization/roles");
 const suite=page.locator("[data-account-suite]");
 await expect(suite.getByRole("row")).toHaveCount(3);
 await expect(suite.getByRole("row").filter({hasText:"管理员"})).toHaveCount(1);
 const role=suite.getByRole("row").filter({hasText:"子账号"});
 await expect(role).toHaveCount(1);
 for(const retired of ["运营负责人","商品运营","订单客服"])await expect(suite.getByRole("row").filter({hasText:retired})).toHaveCount(0);
 await role.getByRole("button",{name:"配置权限"}).click();
 const dialog=suite.getByRole("dialog",{name:"配置角色权限"});
 await expect(dialog.getByRole("checkbox",{name:"硕米Chat 操作"})).toBeChecked();
 await expect(dialog.getByRole("checkbox",{name:"刊登管理 操作"})).toBeChecked();
 await expect(dialog.getByRole("checkbox",{name:"我的店铺 操作"})).toBeChecked();
 await expect(dialog.getByRole("checkbox",{name:"套餐与权益",exact:true})).not.toBeChecked();
 await expect(dialog.getByRole("checkbox",{name:"充值中心 操作"})).not.toBeChecked();
 await expect(dialog.getByRole("checkbox",{name:"系统设置 操作"})).not.toBeChecked();
 await expect(dialog.getByRole("checkbox",{name:"推广与收益 操作"})).not.toBeChecked();
 await dialog.getByRole("button",{name:"取消",exact:true}).click();
 await page.reload();
 await expect(suite.getByRole("row")).toHaveCount(3);
 await expect(role).toContainText("店铺中心");
});
test("role permission editing persists and affects linked role rows",async({page})=>{
 await page.goto(base+"/organization/roles");
 const suite=page.locator("[data-account-suite]");
 const role=suite.getByRole("row").filter({hasText:"子账号"});
 await role.getByRole("button",{name:"配置权限"}).click();
 const dialog=suite.getByRole("dialog",{name:"配置角色权限"});
 await dialog.getByRole("checkbox",{name:"数据服务"}).check();
 await dialog.getByRole("checkbox",{name:"供应市场"}).check();
 await dialog.getByRole("checkbox",{name:"供应市场"}).uncheck();
 await dialog.getByRole("button",{name:"确认并模拟通过"}).click();
 await expect(role).toContainText("数据服务");
 await expect(role).not.toContainText("供应市场");
 await page.reload();
 await expect(suite.getByRole("row").filter({hasText:"子账号"})).toContainText("数据服务");
 await page.goto(base+"/organization/audit");
 await expect(suite).toContainText("更新角色 子账号 权限");
});
test("role permission tree follows actual first, second and third-level sidebar and saves view/action grants",async({page})=>{
 await page.goto(base+"/organization/roles");
 const suite=page.locator("[data-account-suite]");
 const role=suite.getByRole("row").filter({hasText:"子账号"});
 await role.getByRole("button",{name:"配置权限"}).click();
 const dialog=suite.getByRole("dialog",{name:"配置角色权限"});
 for(const label of ["运营驾驶舱","AI工作台","供应市场","智能市场","工具市场","生态服务","数据服务","店铺中心","订单管理","套餐与权益","系统设置","我的账户"])
  await expect(dialog.getByRole("checkbox",{name:label,exact:true})).toHaveCount(1);
 await expect(dialog.getByRole("checkbox",{name:"硕米Chat 查看"})).toBeVisible();
 await expect(dialog.getByRole("checkbox",{name:"新建会话 查看"})).toBeVisible();
 await expect(dialog.getByRole("checkbox",{name:"待确认 操作"})).toBeVisible();
 await dialog.getByRole("checkbox",{name:"新建会话 操作"}).check();
 await expect(dialog.getByRole("checkbox",{name:"新建会话 查看"})).toBeChecked();
 await dialog.getByRole("checkbox",{name:"新建会话 查看"}).uncheck();
 await expect(dialog.getByRole("checkbox",{name:"新建会话 操作"})).not.toBeChecked();
 await dialog.getByRole("checkbox",{name:"工具市场",exact:true}).check();
 await expect(dialog.getByRole("checkbox",{name:"工具定制 操作"})).toBeChecked();
 await dialog.getByRole("button",{name:"确认并模拟通过"}).click();
 await expect(role).toContainText("工具市场");
 await page.reload();
 await suite.getByRole("row").filter({hasText:"子账号"}).getByRole("button",{name:"配置权限"}).click();
 await expect(suite.getByRole("dialog",{name:"配置角色权限"}).getByRole("checkbox",{name:"工具定制 操作"})).toBeChecked();
});
test("per member storage allocation is bounded by enterprise capacity and logged",async({page})=>{
 await page.goto(base+"/organization/members");
 const suite=page.locator("[data-account-suite]");
 await suite.getByRole("button",{name:"邀请成员"}).click();
 let dialog=suite.getByRole("dialog",{name:"邀请成员"});
 await dialog.getByRole("textbox",{name:"成员手机号"}).fill("+8613800138002");
 await dialog.getByRole("textbox",{name:"成员邮箱"}).fill("resource@example.com");
 await dialog.getByRole("button",{name:"确认邀请"}).click();
 await suite.getByRole("row").filter({hasText:"resource@example.com"}).getByRole("button",{name:"模拟接受"}).click();
 await page.goto(base+"/organization/resources");
 await suite.getByRole("row").filter({hasText:"resource@example.com"}).getByRole("button",{name:"分配资源"}).click();
 dialog=suite.getByRole("dialog",{name:"分配成员资源"});
 await dialog.getByRole("spinbutton",{name:"成员存储上限"}).fill("9");
 await dialog.getByRole("button",{name:"确认并模拟通过"}).click();
 await expect(dialog.getByRole("alert")).toContainText("超出企业可分配");
 await dialog.getByRole("spinbutton",{name:"成员存储上限"}).fill("2.5");
 await dialog.getByRole("button",{name:"确认并模拟通过"}).click();
 await expect(suite.getByRole("row").filter({hasText:"resource@example.com"})).toContainText("2.5 GiB");
 await page.reload();
 await expect(suite).toContainText("5.5 GiB");
 await page.goto(base+"/organization/audit");
 await expect(suite).toContainText("存储 2.5 GiB");
});
test("partial withdrawals retain remaining earnings and save independent withdrawal records",async({page})=>{
 await page.goto(base+"/referrals/earnings");
 const suite=page.locator("[data-account-suite]");
 await suite.getByRole("button",{name:"模拟一笔推广成交并结算"}).click();
 let dialog=suite.getByRole("dialog",{name:"模拟推广收益"});
 await dialog.getByRole("textbox",{name:"模拟客户标识"}).fill("TEST-PARTIAL");
 await dialog.getByRole("spinbutton",{name:"模拟佣金金额"}).fill("120");
 await dialog.getByRole("button",{name:"确认并模拟通过"}).click();
 await page.goto(base+"/referrals/withdrawals");
 await suite.getByRole("button",{name:"配置账户"}).click();
 dialog=suite.getByRole("dialog",{name:"配置收款账户"});
 await configureDemoPayout(dialog,"TEST-ACCOUNT");
 await suite.getByRole("button",{name:"申请提现"}).click();
 dialog=suite.getByRole("dialog",{name:"申请提现"});
 await dialog.getByRole("spinbutton",{name:"模拟提现金额"}).fill("45.50");
 const walletKey="shuomi-showcase-plans-direct-purchases-v1";
 const before=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]"),walletKey);
 await dialog.getByRole("button",{name:"确认转入钱包"}).click();
 await expect(dialog).not.toBeVisible();
 await expect(suite.getByRole("row").filter({hasText:"¥45.50"})).toContainText("已转入钱包");
 const after=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]"),walletKey);
 expect(after).toHaveLength(before.length+1);
 expect(after[0]).toMatchObject({type:"收益转入钱包",amountCny:45.5,status:"模拟收益转入",creditSource:{kind:"referral"}});
 await page.reload();await expect(suite.getByRole("row").filter({hasText:"¥45.50"})).toContainText("已转入钱包");
 expect(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]"),walletKey)).toEqual(after);
 await expect(suite).toContainText("¥310.50"); // ¥336 seeded - ¥100 admin demo withdrawals + ¥120 manual - ¥45.50 withdrawn
 await expect(suite).toContainText("¥45.50");
 await page.goto(base+"/referrals/earnings");
 await expect(suite).toContainText("¥74.50");
 await expect(suite).toContainText("¥45.50");
});
test("simulated certification changes are locally saved and reflected in preview after reload",async({page})=>{
 await page.goto(base+"/profile/verification");
 const root=page.locator('[data-account-profile-page="verification"]');
 await root.getByRole("textbox",{name:"法定代表人"}).fill("模拟测试法人");
 await root.getByRole("button",{name:"核对认证资料"}).click();
 await expect(root.getByRole("status")).toContainText("未发起真实认证");
 await page.reload();
 await expect(root.getByRole("textbox",{name:"法定代表人"})).toHaveValue("模拟测试法人");
 await root.getByRole("tab",{name:"个人认证"}).click();
 await root.getByRole("textbox",{name:"真实姓名"}).fill("演示身份");
 await root.getByRole("button",{name:"核对认证资料"}).click();
 await page.reload();
 await root.getByRole("tab",{name:"个人认证"}).click();
 await expect(root.getByRole("textbox",{name:"真实姓名"})).toHaveValue("演示身份");
});

test("account suite keeps Figma submenu groups separate and Escape closes dialogs",async({page})=>{
 await page.goto(base+"/organization/members");
 const enterprise=page.getByRole("navigation",{name:"企业空间业务导航"});
 await expect(enterprise.getByRole("button",{name:"成员管理"})).toHaveAttribute("aria-current","page");
 await expect(enterprise.getByRole("button",{name:"角色权限"})).toBeVisible();
 await expect(enterprise.getByRole("button",{name:"推广中心"})).toHaveCount(0);
 await page.getByRole("button",{name:"邀请成员"}).click();
 await expect(page.getByRole("dialog",{name:"邀请成员"})).toBeVisible();
 await page.keyboard.press("Escape");
 await expect(page.getByRole("dialog",{name:"邀请成员"})).toHaveCount(0);
 await page.goto(base+"/referrals/earnings");
 const referrals=page.getByRole("navigation",{name:"推广与收益业务导航"});
 await expect(referrals.getByRole("button",{name:"收益明细"})).toHaveAttribute("aria-current","page");
 await expect(referrals.getByRole("button",{name:"提现管理"})).toBeVisible();
 await expect(referrals.getByRole("button",{name:"成员管理"})).toHaveCount(0);
});

test("enterprise overview matches Figma business sections without changing customized tertiary tabs",async({page})=>{
 await page.goto(base+"/organization");
 const root=page.locator('[data-account-suite="/organization"]');
 await expect(root).toBeVisible();
 for(const heading of ["企业空间","企业资源"])
  await expect(root.getByRole("heading",{name:heading,exact:true})).toBeVisible();
 const summary=root.getByRole("region",{name:"企业空间概览"});
 await expect(summary.getByText("企业成员",{exact:true})).toBeVisible();
 await expect(summary.getByText("已绑定店铺")).toBeVisible();
 await expect(summary.getByText("邀请中")).toBeVisible();
 const tabs=root.getByRole("navigation",{name:"企业空间业务导航"});
 const labels=["企业空间","成员管理","角色权限","资源与额度","操作记录"];
 await expect(tabs.getByRole("button")).toHaveCount(labels.length);
 for(const [index,label] of labels.entries())
  await expect(tabs.getByRole("button").nth(index)).toHaveText(label);
 const resource=root.getByRole("region",{name:"企业资源"});
 await expect(root.getByRole("region",{name:"企业管理"})).toHaveCount(0);
 for(const label of ["店铺","AI 积分","数据额度","企业存储"])
  await expect(resource.getByText(label,{exact:true})).toBeVisible();
 await expect(resource.locator('[class*="resourceSummary"] article')).toHaveCount(4);
 await expect(resource.getByRole("progressbar",{name:"已分配企业存储"})).toBeVisible();
 await expect(root.getByRole("region",{name:"成员资源分配"})).toHaveCount(0);
 await tabs.getByRole("button",{name:"成员管理",exact:true}).click();
 await expect(page).toHaveURL(/account\/organization\/members/);
 const memberList=page.getByRole("region",{name:"成员列表"});
 await expect(memberList.getByRole("searchbox",{name:"搜索成员"})).toBeVisible();
 await expect(memberList.getByRole("combobox",{name:"筛选成员状态"})).toBeVisible();
 await page.getByRole("navigation",{name:"企业空间业务导航"}).getByRole("button",{name:"角色权限",exact:true}).click();
 await expect(page).toHaveURL(/account\/organization\/roles/);
});

test("enterprise Vuexy landing layout respects stats, spacing and preserved tabs in both themes",async({page})=>{
 test.setTimeout(120000);
 await page.setViewportSize({width:1440,height:900});
 await page.goto(base+"/organization");
 const root=page.locator('[data-account-suite="/organization"]');
 const tabs=root.getByRole("navigation",{name:"企业空间业务导航"});
 const labels=["企业空间","成员管理","角色权限","资源与额度","操作记录"];
 for(const [i,label] of labels.entries())
  await expect(tabs.getByRole("button").nth(i)).toHaveText(label);
 for(const mode of ["dark","light"] as const){
  const themeButton=page.getByRole("button",{name:mode==="light"?"切换浅色主题":"切换深色主题"});
  if(await themeButton.count())await themeButton.click();
  await expect(page.locator("html")).toHaveClass(new RegExp(mode));
  const panels=root.locator("section[aria-label='企业资源']");
  await expect(panels).toHaveCount(1);
  await expect(root.getByRole("region",{name:"成员资源分配"})).toHaveCount(0);
  await expect(root.locator('section[aria-label="企业管理"]')).toHaveCount(0);
  const surface=mode==="light"?"rgb(255, 255, 255)":"rgb(47, 51, 73)";
  for(const p of await panels.all())expect(await p.evaluate(el=>getComputedStyle(el).backgroundColor)).toBe(surface);
  const stats=root.locator('[aria-label="企业空间概览"] article');
  await expect(stats).toHaveCount(3);
  for(const stat of await stats.all()){
   const n=stat.locator('[class*="enterpriseMetricNumber"]');
   await expect(n).toBeVisible();
   const box=await n.boundingBox();
   expect(box?.width).toBeGreaterThanOrEqual(56);
  }
  const cards=root.locator('section[aria-label="企业资源"] [class*="resourceSummary"] article');
  await expect(cards).toHaveCount(4);
  for(const card of await cards.all()){
   await expect(card.locator('[class*="resourceIcon"] svg')).toBeVisible();
   const font=await card.locator("strong").evaluate(e=>Number.parseFloat(getComputedStyle(e).fontSize));
   expect(font,"Resource figures use consistent Vuexy emphasis").toBeGreaterThanOrEqual(30);
  }
  const heights=await cards.evaluateAll(nodes=>nodes.map(e=>Math.round(e.getBoundingClientRect().height)));
  expect(Math.max(...heights)-Math.min(...heights),"Enterprise resource cards align").toBeLessThanOrEqual(2);
  await expect(root.getByRole("progressbar",{name:"已分配企业存储"})).toBeVisible();
  const gap=await root.evaluate(e=>getComputedStyle(e).rowGap);
  expect(Number.parseFloat(gap),"Vuexy desktop vertical rhythm").toBeGreaterThanOrEqual(20);
  await expect(tabs.getByRole("button")).toHaveCount(5);
 }
});

test("account second-level pages use Vuexy rhythm without duplicate referral entry buttons",async({page})=>{
 test.setTimeout(90000);
 await page.setViewportSize({width:1440,height:900});
 for(const route of ["/organization","/organization/members","/organization/roles","/organization/resources","/organization/audit","/referrals","/referrals/center","/referrals/earnings","/referrals/withdrawals","/referrals/rules"]){
  await page.goto(base+route);
  const suite=page.locator("[data-account-suite]");
  await expect(suite).toBeVisible();
  await expect(suite.getByRole("button",{name:"我的账户",exact:true})).toHaveCount(0);
  const gap=await suite.evaluate(e=>Number.parseFloat(getComputedStyle(e).rowGap));
  expect(gap,route+" Vuexy vertical spacing").toBeGreaterThanOrEqual(20);
  const header=suite.locator(":scope > header").first();
  const font=await header.locator("h1").evaluate(e=>Number.parseFloat(getComputedStyle(e).fontSize));
  expect(font,route+" title scale").toBeGreaterThanOrEqual(28);
 }
 await page.goto(base+"/referrals");
 const suite=page.locator('[data-account-suite="/referrals"]');
 await expect(suite.getByRole("heading",{name:"推广业务管理"})).toHaveCount(0);
 await expect(suite.getByRole("button",{name:"进入管理"})).toHaveCount(0);
 const tabs=suite.getByRole("navigation",{name:"推广与收益业务导航"});
 for(const label of ["推广与收益","推广中心","收益明细","提现管理","推广规则"])
  await expect(tabs.getByRole("button",{name:label,exact:true})).toBeVisible();
 await tabs.getByRole("button",{name:"收益明细",exact:true}).click();
 await expect(page).toHaveURL(/account\/referrals\/earnings/);
 await page.goto(base+"/organization");
 const enterpriseTabs=page.getByRole("navigation",{name:"企业空间业务导航"});
 for(const label of ["企业空间","成员管理","角色权限","资源与额度","操作记录"])
  await expect(enterpriseTabs.getByRole("button",{name:label,exact:true})).toBeVisible();
});


test("purchased store-renewal periods only allow remaining allocation after bound-store usage",async({page})=>{
 await page.goto("/shuomi/#/workbench/plans/top-up");
 await page.getByRole("spinbutton",{name:"购买期数 · 店铺服务"}).fill("10");
 await page.getByRole("button",{name:"购买续费期数"}).click();
 const purchase=page.getByRole("dialog",{name:"确认模拟购买"});
 await expect(purchase).toContainText("¥1680.00");
 await purchase.getByRole("button",{name:"确认购买并扣除演示余额"}).click();
 await page.goto("/shuomi/#/workbench/plans/entitlements");
 await expect(page.locator('[class*="planEntitlementStoreSplit"]')).toContainText("11");
 await page.goto(base+"/organization/resources");
 const suite=page.locator("[data-account-suite]");
 await expect(suite).toContainText("剩余可分配续费期数");
 await expect(suite).toContainText("总计 12 期 · 已分配 0 期");
 await suite.getByRole("row").filter({hasText:"模拟同事01"}).getByRole("button",{name:"分配资源"}).click();
 const dialog=suite.getByRole("dialog",{name:"分配成员资源"});
 await dialog.getByRole("spinbutton",{name:"分配店铺续费期数"}).fill("6");
 await dialog.getByRole("button",{name:"确认并模拟通过"}).click();
 await expect(suite).toContainText("总计 12 期 · 已分配 6 期");
 await expect(suite.getByRole("row").filter({hasText:"模拟同事01"})).toContainText("6");
 await page.reload();
 await expect(page.locator("[data-account-suite]")).toContainText("总计 12 期 · 已分配 6 期");
 await page.goto("/shuomi/#/workbench/plans/entitlements");
 await expect(page.locator('[class*="planEntitlementStoreSplit"]')).toContainText("4");
 await expect(page.locator('[class*="planEntitlementNotes"]').first()).toContainText("企业总期数：12 期 · 已分配：6 期");
});
