import {expect,test,type Page,type BrowserContext} from "@playwright/test";
const base="/shuomi/#/workbench";
const prefix="shuomi:admin-review-demo-v1:";
async function decide(page:Page,context:BrowserContext,module:string,section:string,approved:boolean){
 const id=await page.evaluate(({prefix,section})=>sessionStorage.getItem(prefix+"current:"+section),{prefix,section});
 expect(id).toBeTruthy();
 const admin=await context.newPage();
 try{
  await admin.goto("/shuomi/admin/#"+module+"/"+section);
  const row=admin.locator("#tablearea tr").filter({hasText:id!});
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("待审核");
  await row.getByRole("button",{name:"去审核"}).click();
  if(!approved){await admin.locator("#reject").click();await expect(admin.locator("#reason")).toBeVisible();await expect(row).toContainText("待审核")}
  await admin.locator("#reason").fill(approved?"验收通过":"验收：请补充资料");
  await admin.locator(approved?"#approve":"#reject").click();
  await expect(row).toContainText(approved?"审核通过":"已驳回");
  await expect(row.getByRole("button",{name:"去审核"})).toHaveCount(0);
  const data=await admin.evaluate(({prefix,section,id})=>JSON.parse(localStorage.getItem(prefix+section+":"+encodeURIComponent(id!))||"null"),{prefix,section,id});
  expect(data.status).toBe(approved?"已通过":"未通过");
  expect(Object.keys(data).sort()).toEqual(["schema","section","id","organizationId","memberId","status","createdAt","updatedAt","reviewNote"].sort());
 }finally{await admin.close()}
}
test("V5 catalog request: backend rejection and resubmission",async({page,context})=>{
 await page.goto(base+"/supply/catalogs/apply");
 const root=page.locator('[data-catalog-apply]');
 await root.getByRole("textbox",{name:/货盘名称/}).fill("验收货盘");
 await root.getByRole("textbox",{name:/货盘网址/}).fill("https://example.com");
 await root.getByRole("textbox",{name:/对接联系人/}).fill("验收 test@example.com");
 await root.getByRole("textbox",{name:/主要商品类目/}).fill("家居");
 await root.getByRole("button",{name:"提交对接申请"}).click();
 await page.getByRole("button",{name:"关闭操作弹窗"}).click();
 const firstId=await page.evaluate(p=>sessionStorage.getItem(p+"current:catalogReview"),prefix);
 await decide(page,context,"supply","catalogReview",false);
 await expect(root).toContainText("后台初审未通过");
 await expect(root).toContainText("验收：请补充资料");
 await root.getByRole("button",{name:"提交对接申请"}).click();
 await page.getByRole("button",{name:"关闭操作弹窗"}).click();
 await decide(page,context,"supply","catalogReview",true);
 await expect(root).toContainText("后台初审通过");
 const history=await page.evaluate(p=>Object.keys(localStorage).filter(k=>k.startsWith(p+"catalogReview:")).map(k=>JSON.parse(localStorage.getItem(k)!)),prefix);
 expect(history).toHaveLength(2);
 expect(history.find(r=>r.id===firstId)).toMatchObject({status:"未通过",reviewNote:"验收：请补充资料"});
 expect(history.find(r=>r.id!==firstId)).toMatchObject({status:"已通过",reviewNote:"验收通过"});
});
for(const [kind,module,section] of [["tool","tools","toolCustom"],["agent","agents","agentCustom"]] as const){
 test("V5 "+kind+" customization admin review",async({page,context})=>{
  await page.goto(base+"/"+module+"/custom/new");
  const root=page.locator(kind==="tool"?"[data-tool-custom-page]":"[data-agent-customization]");
  await root.getByRole("textbox",{name:kind==="tool"?"工具需求名称":"需求名称",exact:true}).fill("验收需求");
  if(kind==="tool")await root.getByRole("textbox",{name:"使用场景",exact:true}).fill("测试场景");
  else await root.getByRole("combobox",{name:"主要使用场景"}).selectOption("商品与供应链管理");
  await root.getByRole("textbox",{name:kind==="tool"?"工具功能与执行规则":"希望智能体完成什么？"}).fill("验收流程");
  await root.getByRole("textbox",{name:"联系人",exact:true}).fill("验收联系人");
  await root.getByRole("textbox",{name:"手机或微信",exact:true}).fill("test@example.com");
  await root.getByRole("checkbox").check();
  await root.getByRole("button",{name:"提交定制需求"}).click();
  await page.getByRole("button",{name:"确认保存演示记录"}).click();
  await expect(page).toHaveURL(/custom\/progress/);
  await decide(page,context,module,section,true);
  await root.getByRole("button",{name:"本地演示记录"}).click();
  await expect(root).toContainText("后台初审通过");
  await expect(root).toContainText("验收通过");
 });
}
test("V5 provider review: rejection returns to supplement, approval requires agreement",async({page,context})=>{
 await page.goto(base+"/services/join");
 await page.getByRole("button",{name:"提交入驻申请",exact:true}).click();
 const dialog=page.getByRole("dialog");
 await dialog.getByRole("textbox",{name:/机构名称/}).fill("验收机构");
 await dialog.getByRole("textbox",{name:/联系人及联系方式/}).fill("验收 test@example.com");
 await dialog.getByRole("textbox",{name:/覆盖地区/}).fill("美国");
 await dialog.getByRole("textbox",{name:/资质与服务能力说明/}).fill("演示服务能力");
 await dialog.getByRole("button",{name:"提交入驻申请"}).click();
 // The cross-tab write lock is asynchronous: wait for the actual committed request in the UI.
 await expect(dialog.getByText(/后台审核编号：DEMO-/)).toBeVisible();
 const firstId=await page.evaluate(p=>sessionStorage.getItem(p+"current:providerReview"),prefix);
 expect(firstId).toBeTruthy();
 await decide(page,context,"ecosystem","providerReview",false);
 await expect(dialog).toContainText("待补充资料");
 await dialog.getByRole("button",{name:"补充申请资料"}).click();
 await dialog.getByRole("button",{name:"提交入驻申请"}).click();
 await expect(dialog.getByText(/后台审核编号：DEMO-/)).toBeVisible();
 await expect.poll(()=>page.evaluate(p=>sessionStorage.getItem(p+"current:providerReview"),prefix)).not.toBe(firstId);
 await decide(page,context,"ecosystem","providerReview",true);
 await expect(dialog).toContainText("审核通过");
 await expect(dialog.getByRole("button",{name:"确认签署协议"})).toBeDisabled();
 await expect(dialog).not.toContainText("已入驻");
 const history=await page.evaluate(p=>Object.keys(localStorage).filter(k=>k.startsWith(p+"providerReview:")).map(k=>JSON.parse(localStorage.getItem(k)!)),prefix);
 expect(history).toHaveLength(2);
 expect(history.find(r=>r.id===firstId)).toMatchObject({status:"未通过",reviewNote:"验收：请补充资料"});
 expect(history.find(r=>r.id!==firstId)).toMatchObject({status:"已通过",reviewNote:"验收通过"});
});
test("V5 enterprise review: admin decision updates original verification screen",async({page,context})=>{
 await page.goto(base+"/account/profile/verification");
 const root=page.locator('[data-account-profile-page="verification"]');
 await root.getByRole("button",{name:"核对认证资料"}).click();
 await expect(root).toContainText("待后台审核（演示）");
 await expect(root.getByRole("button",{name:"核对认证资料"})).toBeDisabled();
 await decide(page,context,"customers","verify",true);
 await expect(root).toContainText("已认证（后台模拟）");
 await expect(root).toContainText("验收通过");
});


test("V5 simultaneous tabs cannot create duplicate catalog requests or overwrite a decision",async({page,context})=>{
 const other=await context.newPage(),admin1=await context.newPage(),admin2=await context.newPage();
 try{
  for(const client of [page,other]){
   await client.goto(base+"/supply/catalogs/apply");
   const root=client.locator("[data-catalog-apply]");
   await root.getByRole("textbox",{name:/货盘名称/}).fill("并发验收货盘");
   await root.getByRole("textbox",{name:/货盘网址/}).fill("https://example.com");
   await root.getByRole("textbox",{name:/对接联系人/}).fill("验收 test@example.com");
   await root.getByRole("textbox",{name:/主要商品类目/}).fill("家居");
  }
  await Promise.all([page,other].map(client=>client.locator("[data-catalog-apply]").getByRole("button",{name:"提交对接申请"}).click()));
  await expect.poll(async()=>await page.evaluate(p=>Object.keys(localStorage).filter(k=>k.startsWith(p+"catalogReview:")).length,prefix)).toBe(1);
  const id=await page.evaluate(p=>Object.keys(localStorage).filter(k=>k.startsWith(p+"catalogReview:")).map(k=>JSON.parse(localStorage.getItem(k)!).id)[0],prefix);
  expect(id).toBeTruthy();
  for(const admin of [admin1,admin2]){
   await admin.goto("/shuomi/admin/#supply/catalogReview");
   await admin.locator("#tablearea tr").filter({hasText:id}).getByRole("button",{name:"去审核"}).click();
  }
  await admin1.locator("#reason").fill("并发验收通过");
  await admin2.locator("#reason").fill("并发验收驳回");
  await Promise.all([admin1.locator("#approve").click(),admin2.locator("#reject").click()]);
  const getDecision=()=>page.evaluate(({p,id})=>JSON.parse(localStorage.getItem(p+"catalogReview:"+encodeURIComponent(id))!),{p:prefix,id});
  await expect.poll(async()=>(await getDecision()).status).not.toBe("待审核");
  const winner=await getDecision();
  expect(winner.reviewNote).toBe(winner.status==="已通过"?"并发验收通过":"并发验收驳回");
  for(const admin of [admin1,admin2]){
   const row=admin.locator("#tablearea tr").filter({hasText:id});
   await expect(row).toContainText(winner.status==="已通过"?"审核通过":"已驳回");
   await expect(row.getByRole("button",{name:"去审核"})).toHaveCount(0);
  }
  expect(await getDecision()).toEqual(winner);
 }finally{await Promise.all([other,admin1,admin2].map(p=>p.close()))}
});

test("organization IDs and demo certification are scoped, review decision updates the same client organization",async({page,context})=>{
 await page.goto("/shuomi/admin/#customers/companies");
 const table=page.locator(".customer-table"),main=table.getByRole("row").filter({hasText:"SM-ENT-000001"}),a=table.getByRole("row").filter({hasText:"SIM-ORG-COLLEAGUE-ADMIN"}),b=table.getByRole("row").filter({hasText:"SIM-ORG-COLLEAGUE-MEMBER"});
 await expect(table.getByRole("columnheader",{name:"组织编号",exact:true})).toBeVisible();
 await expect(main.locator("td").nth(1)).toHaveText("SM-ENT-000001");
 await expect(table.locator("tbody tr")).toHaveCount(6);
 await expect(main.locator("td").nth(2)).toHaveText("企业");
 await expect(table.getByRole("row").filter({hasText:"SIM-ORG-PERSONAL-01"}).locator("td").nth(2)).toHaveText("个人");
 await page.getByRole("button",{name:/个人主体/}).click();
 await expect(table.locator("tbody tr")).toHaveCount(3);
 await page.locator("#customerCertFilter").selectOption("pending");
 await page.locator("#customerFind").click();
 await expect(table.locator("tbody tr")).toHaveCount(1);
 await expect(table.locator("tbody")).toContainText("模拟个人运营团队");
 await page.getByRole("button",{name:/全部组织/}).click();
 await page.locator("#customerCertFilter").selectOption("all");
 await page.locator("#customerFind").click();
 await expect(a.locator("td").nth(3)).toHaveText("待审核");
 await expect(b.locator("td").nth(3)).toHaveText("审核未通过");
 await expect(main.locator("td").nth(3)).toHaveText("已认证");
 await page.locator("#customerCertFilter").selectOption("pending");
 await page.locator("#customerFind").click();
 await expect(table.locator("tbody tr")).toHaveCount(2);
 await expect(a).toBeVisible();
 await page.locator("#customerCertFilter").selectOption("all");
 await page.locator("#customerFind").click();
 await a.getByRole("button",{name:"模拟企业A（运营公司）",exact:true}).click();
 await expect(page.locator("#dialog")).toContainText("待审核（演示）");
 await page.locator("#customerClose").click();
 const client=await context.newPage();
 try{
  await client.goto(base);
  await client.evaluate(()=>sessionStorage.setItem("shuomi-showcase-active-identity-v1",JSON.stringify({organizationId:"SIM-ORG-COLLEAGUE-ADMIN",memberId:"SIM-COLLEAGUE-01"})));
  await client.reload();
  await expect(client.locator("[data-external-certification]")).toHaveText("主体认证：待审核（演示）");
  await page.goto("/shuomi/admin/#customers/verify");
  const request=page.locator("#tablearea tr").filter({hasText:"DEMO-VERIFY-ORG-A-01"});
  await expect(request).toHaveCount(1);
  await request.getByRole("button",{name:"去审核"}).click();
  await page.locator("#reason").fill("模拟认证通过");
  await page.locator("#approve").click();
  await expect(request).toContainText("审核通过");
  await expect(client.locator("[data-external-certification]")).toHaveText("主体认证：已认证（演示）");
  await page.goto("/shuomi/admin/#customers/companies");
  await expect(a.locator("td").nth(3)).toHaveText("已认证");
  await expect(b.locator("td").nth(3)).toHaveText("审核未通过");
  await expect(main.locator("td").nth(3)).toHaveText("已认证");
 }finally{await client.close()}
});
test("customer directory unifies navigation and preserves multi-organization roles without cross-tenant resources",async({page})=>{
 await page.goto("/shuomi/admin/#customers");
 await expect(page.getByRole("heading",{name:"客户列表"})).toBeVisible();
 await expect(page.getByRole("tab",{name:"组织列表"})).toHaveAttribute("aria-selected","true");
 await expect(page.locator("#nav [data-sub]")).toHaveCount(3);
 await page.getByRole("tab",{name:"用户列表"}).click();
 const colleague=page.getByRole("row").filter({hasText:"SIM-COLLEAGUE-01"});
 await expect(colleague).toContainText("共 3 个组织");
 await colleague.getByRole("button",{name:"模拟同事01",exact:true}).click();
 const dialog=page.locator("#dialog");
 await expect(dialog).toContainText("模拟企业A（运营公司）");
 await expect(dialog).toContainText("模拟企业B（供应链公司）");
 await expect(dialog.getByRole("row").filter({hasText:"模拟企业A（运营公司）"})).toContainText("管理员");
 await expect(dialog.getByRole("row").filter({hasText:"模拟企业B（供应链公司）"})).toContainText("子账号");
 await dialog.getByRole("button",{name:"关闭",exact:true}).click();
 await page.getByRole("tab",{name:"组织列表"}).click();
 await page.locator("[data-customer-org=SIM-ORG-COLLEAGUE-ADMIN]").click();
 await expect(dialog).toContainText("该组织尚未接入独立业务快照");
 await expect(dialog.locator("#customerResources")).toHaveCount(0);
 await dialog.getByRole("button",{name:"关闭",exact:true}).click();
 await page.evaluate(()=>localStorage.setItem("shuomi-demo-account-suite-SM-ENT-000001-v1",JSON.stringify({members:[{id:"admin",name:"林晨",email:"admin@example.com",role:"管理员",status:"正常"},{id:"custom-test",name:"客户端新增人员",email:"custom@example.test",role:"运营",status:"已停用"}]})));
 await page.reload();
 await page.getByRole("tab",{name:"用户列表"}).click();
 await page.locator("#customerSearch").fill("客户端新增人员");
 await page.locator("#customerFind").click();
 await expect(page.getByRole("row").filter({hasText:"custom-test"})).toBeVisible();
 await page.locator("[data-customer-user=custom-test]").click();
 await expect(dialog).toContainText("已停用");
});
test("customer relation dialogs expose account, role, membership status and actual join dates without horizontal overflow",async({page})=>{
 await page.goto("/shuomi/admin/#customers/companies");
 const main=page.getByRole("row").filter({hasText:"SM-ENT-000001"}),dialog=page.locator("#dialog");
 await main.getByRole("button",{name:"4 人"}).click();
 await expect(dialog.getByRole("heading",{name:"组织详情",exact:true})).toBeVisible();
 await expect(dialog.getByRole("tab",{name:"组织成员",exact:true})).toHaveAttribute("aria-selected","true");
 await expect(dialog.locator(".customer-relation-summary")).toContainText("成员 4 人");
 await expect(dialog.locator(".customer-relation-summary")).toContainText("管理员 1 人");
 await expect(dialog.getByRole("columnheader",{name:"加入时间"})).toBeVisible();
 const member=dialog.getByRole("row").filter({hasText:"模拟同事01"});
 await expect(member).toContainText("c***@example.test");
 await expect(member).toContainText("2026-11-22");
 const noOverflow=()=>dialog.locator(".customer-relation-table").evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.querySelector("table")!.scrollWidth<=el.clientWidth+1);
 expect(await noOverflow()).toBeTruthy();
 await member.getByRole("button",{name:"模拟同事01",exact:true}).click();
 await expect(dialog.getByRole("heading",{name:"用户详情 · 模拟同事01"})).toBeVisible();
 const org=dialog.getByRole("row").filter({hasText:"SIM-ORG-COLLEAGUE-ADMIN"});
 await expect(org).toContainText("管理员");
 await expect(org.locator("td").last()).toHaveText("—");
 await org.getByRole("button",{name:"模拟企业A（运营公司）",exact:true}).click();
 await expect(dialog.getByRole("heading",{name:"组织详情",exact:true})).toBeVisible();
 await expect(dialog.locator(".customer-overview-header")).toContainText("模拟企业A（运营公司）");
 await expect(dialog.locator("#customerResources")).toHaveCount(0);
 await dialog.getByRole("button",{name:"返回",exact:true}).click();
 await expect(dialog.getByRole("heading",{name:"组织详情",exact:true})).toBeVisible();
 await expect(dialog.getByRole("tab",{name:"组织成员",exact:true})).toHaveAttribute("aria-selected","true");
 await expect(dialog.locator("#customerBack")).toHaveCount(0);
 await page.setViewportSize({width:390,height:844});
 expect(await noOverflow()).toBeTruthy();
 await dialog.getByRole("button",{name:"关闭",exact:true}).click();
 await page.getByRole("tab",{name:"用户列表"}).click();
 await page.locator("[data-customer-user=SIM-COLLEAGUE-01]").click();
 await expect(dialog.getByRole("heading",{name:"用户详情 · 模拟同事01",exact:true})).toBeVisible();
 await expect(dialog.locator(".customer-relation-summary")).toContainText("所属组织 3 个");
 expect(await noOverflow()).toBeTruthy();
});
test("customer directory uses one name entry per row, organization names and independent certification filter",async({page})=>{
 await page.goto("/shuomi/admin/#customers/companies");
 await expect(page.locator(".customer-table").getByRole("columnheader",{name:"操作",exact:true})).toHaveCount(0);
 await page.locator("[data-customer-org=SM-ENT-000001]").click();
 await expect(page.locator("#dialog").getByRole("heading",{name:"组织详情",exact:true})).toBeVisible();
 await page.locator("#customerClose").click();
 await page.getByRole("tab",{name:"用户列表"}).click();
 await expect(page.locator(".customer-table").getByRole("columnheader",{name:"操作",exact:true})).toHaveCount(0);
 const row=page.getByRole("row").filter({hasText:"SIM-COLLEAGUE-01"});
 await expect(row).toContainText("武汉硕米电子商务有限公司");
 await expect(row).toContainText("共 3 个组织");
 await expect(row.getByRole("button")).toHaveCount(1);
 await expect(page.locator("#customerNext")).toHaveCount(0);
 await page.locator("#customerCertFilter").selectOption("verified");
 await page.locator("#customerFind").click();
 await expect(page.locator(".customer-table tbody tr")).toHaveCount(1);
 await expect(page.locator(".customer-table tbody tr")).toContainText("林晨");
 await page.locator("#customerCertFilter").selectOption("unknown");
 await page.locator("#customerFind").click();
 await expect(page.locator(".customer-table tbody tr")).toHaveCount(3);
 await row.getByRole("button",{name:"模拟同事01",exact:true}).click();
 await expect(page.locator("#dialog")).toContainText("所属组织 3 个");
});
test("customer contacts use source phone, mask lists, and audit explicit reveal",async({page})=>{
 await page.goto("/shuomi/admin/#customers/companies");
 await page.evaluate(()=>localStorage.setItem("shuomi-demo-account-suite-SM-ENT-000001-v1",JSON.stringify({members:[{id:"admin",name:"林晨",email:"admin@example.com",phone:"2025550142",role:"管理员",status:"正常"}]})));
 await page.reload();
 const dialog=page.locator("#dialog");
 await page.getByRole("row").filter({hasText:"SM-ENT-000001"}).getByRole("button",{name:"4 人"}).click();
 await expect(dialog).toContainText("202****0142");
 await expect(dialog).not.toContainText("2025550142");
 await dialog.getByRole("button",{name:"林晨",exact:true}).click();
 await expect(dialog).toContainText("202****0142");
 await dialog.locator("[data-customer-reveal=phone]").click();
 await expect(dialog).toContainText("2025550142");
 const logs=await page.evaluate(()=>JSON.parse(localStorage.getItem("shuomi:admin-customer-sensitive-audit-v1")||"[]"));
 expect(logs).toHaveLength(1);
 expect(logs[0].action).toContain("查看完整手机号码");
 expect(logs[0].name).toContain("platform-admin");
 expect(JSON.stringify(logs)).not.toContain("2025550142");
 await dialog.locator("#customerClose").click();
 await page.getByRole("tab",{name:"用户列表"}).click();
 const user=page.getByRole("row").filter({hasText:"SM-USER-000001"});
 await expect(user.locator("td").nth(1)).toHaveText("SM-USER-000001");
 await expect(user.locator("td").nth(2)).toHaveText("a***@example.com");
 await expect(user.locator("td").nth(3)).toHaveText("202****0142");
 await page.locator("#customerSearch").fill("2025550142");
 await page.locator("#customerFind").click();
 await expect(page.locator(".customer-table tbody tr")).toHaveCount(1);
});
test("customer permission preview respects assigned organization, field levels, revoked role and disabled accounts",async({page})=>{
 await page.goto("/shuomi/admin/#system/admins");
 await page.evaluate(()=>{
  localStorage.setItem("shuomi-demo-account-suite-SM-ENT-000001-v1",JSON.stringify({members:[{id:"admin",name:"林晨",email:"admin@example.com",phone:"2025550142",role:"管理员",status:"正常"}]}));
  localStorage.setItem("shuomi:admin-subaccount-config-demo-v1",JSON.stringify({schema:2,roles:[{id:"R",name:"验收客服",permissions:["menu:companies","menu:users"],customerAccess:{scope:"assigned",orgs:[],fields:{phone:"full",email:"masked",wallet:"none",spent:"none"}}}],accounts:[{id:"A",name:"验收客服",login:"test-support",role:"R",enabled:true}],warehouseAssignments:[],customerAssignments:[{accountId:"A",orgId:"SM-ENT-000001"}]}));
 });
 await page.reload();
 const dialog=page.locator("#dialog");
 await page.locator("[data-customer-scope=A]").click();
 await dialog.locator("#customerScopePreview").click();
 await expect(dialog).toContainText("武汉硕米电子商务有限公司");
 await expect(dialog).not.toContainText("模拟企业A");
 await expect(dialog).toContainText("202****0142");
 await expect(dialog).not.toContainText("2025550142");
 await expect(dialog.locator("[data-preview-field=email]")).toHaveCount(0);
 await dialog.locator("[data-preview-field=phone]").click();
 await expect(dialog).toContainText("2025550142");
 await dialog.locator("#customerPreviewClose").click();
 await page.evaluate(()=>{const k="shuomi:admin-subaccount-config-demo-v1",v=JSON.parse(localStorage.getItem(k)!);v.accounts[0].enabled=false;localStorage.setItem(k,JSON.stringify(v))});
 await page.reload();
 await page.locator("[data-customer-scope=A]").click();
 await dialog.locator("#customerScopePreview").click();
 await expect(dialog).toContainText("无授权客户记录");
 await expect(dialog).not.toContainText("2025550142");
});
test("customer summaries refresh from the actual cockpit ledger and keep other organizations independent",async({page,context})=>{
 await page.goto(base);
 const summaryKey="shuomi:admin-customer-summary-v1:SM-ENT-000001";
 await expect.poll(()=>page.evaluate(key=>{const e=JSON.parse(localStorage.getItem(key)||"null");return e?JSON.parse(e.payload).wallet:null},summaryKey)).toBe(8161);
 const admin=await context.newPage();
 try{
  await admin.goto("/shuomi/admin/#customers");
  const main=admin.getByRole("row").filter({hasText:"SM-ENT-000001"}),a=admin.getByRole("row").filter({hasText:"SIM-ORG-COLLEAGUE-ADMIN"}),b=admin.getByRole("row").filter({hasText:"SIM-ORG-COLLEAGUE-MEMBER"});
  await expect(main.locator("td").nth(7)).toHaveText("¥8161.00");
  await expect(main.locator("td").nth(8)).toHaveText("¥1839.00");
  await expect(a.locator("td").nth(4)).toHaveText("模拟同事01");
  await expect(a.locator("td").nth(7)).toHaveText("—");
  await expect(b.locator("td").nth(7)).toHaveText("—");
  await page.evaluate(()=>{
   localStorage.setItem("shuomi-showcase-plans-direct-purchases-v1",JSON.stringify([{id:"TEST-TOPUP",at:new Date().toISOString(),type:"账户充值",quantity:100,amountCny:100,detail:"test",balanceAfter:8261,status:"模拟充值成功"}]));
   window.dispatchEvent(new CustomEvent("shuomi-demo-purchases-changed",{detail:"SM-ENT-000001"}));
  });
  await expect(main.locator("td").nth(7)).toHaveText("¥8261.00");
  await page.evaluate(()=>{
   const key="shuomi-showcase-plans-direct-purchases-v1",rows=JSON.parse(localStorage.getItem(key)||"[]");rows[0].balanceAfter=1;localStorage.setItem(key,JSON.stringify(rows));window.dispatchEvent(new CustomEvent("shuomi-demo-purchases-changed",{detail:"SM-ENT-000001"}));
  });
  await expect(main.locator("td").nth(7)).toHaveText("待核对");
  await expect(main.locator("td").nth(8)).toHaveText("¥1839.00");
  await page.evaluate(()=>sessionStorage.setItem("shuomi-showcase-active-identity-v1",JSON.stringify({organizationId:"SIM-ORG-COLLEAGUE-ADMIN",memberId:"SIM-COLLEAGUE-01"})));
  await page.reload();
  await expect(a.locator("td").nth(7)).toHaveText("¥0.00");
  await expect(a.locator("td").nth(6)).toHaveText("0 家");
  await expect(b.locator("td").nth(7)).toHaveText("—");
  await page.evaluate(()=>{localStorage.setItem("shuomi-showcase-plans-direct-purchases-v1-SIM-ORG-COLLEAGUE-ADMIN",JSON.stringify([{id:"ORG-A-TOPUP",at:new Date().toISOString(),type:"账户充值",quantity:200,amountCny:200,detail:"test",balanceAfter:200,status:"模拟充值成功"}]));window.dispatchEvent(new CustomEvent("shuomi-demo-purchases-changed",{detail:"SIM-ORG-COLLEAGUE-ADMIN"}))});
  await expect(a.locator("td").nth(7)).toHaveText("¥200.00");
  await a.getByRole("button",{name:"模拟企业A（运营公司）",exact:true}).click();
  const dialog=admin.locator("#dialog");
  await dialog.getByRole("tab",{name:"钱包与账单",exact:true}).click();
  await expect(dialog).toContainText("ORG-A-TOPUP");
  await expect(dialog).not.toContainText("TEST-TOPUP");
  await dialog.locator("#customerClose").click();
  await expect(b.locator("td").nth(7)).toHaveText("—");

 }finally{await admin.close()}
});
test("customer directory paginates and counts accepted memberships without mistaking invitations for users",async({page})=>{
 await page.goto("/shuomi/admin/#customers/companies");
 await page.evaluate(()=>localStorage.setItem("shuomi-demo-account-suite-SM-ENT-000001-v1",JSON.stringify({members:[{id:"admin",name:"林晨",email:"admin@example.com",role:"管理员",status:"正常"},...Array.from({length:12},(_,i)=>({id:"TEST-"+i,name:"分页用户"+i,email:"u"+i+"@example.test",role:"子账号",status:"正常"})),{id:"INVITE",name:"待接受邀请",email:"invite@example.test",role:"子账号",status:"邀请中"}]})));
 await page.reload();
 const main=page.getByRole("row").filter({hasText:"SM-ENT-000001"});
 await expect(main.locator("td").nth(5)).toHaveText("16 人");
 await main.getByRole("button",{name:"16 人"}).click();
 await expect(page.locator("#dialog")).toContainText("邀请中");
 await page.locator("#customerClose").click();
 await page.getByRole("tab",{name:"用户列表"}).click();
 await expect(page.locator(".customer-table tbody tr")).toHaveCount(10);
 await page.getByRole("button",{name:"下一页"}).click();
 await expect(page.locator(".customer-table tbody tr")).toHaveCount(6);
 await page.getByRole("button",{name:/多组织用户/}).click();
 await expect(page.locator(".customer-table tbody tr")).toHaveCount(3);
 await expect(page.locator(".customer-table tbody")).toContainText("SIM-COLLEAGUE-01");
});
test("organization shop dialog separates connection and service states, filters, paginates and traces original records",async({page,context})=>{
 await page.goto(base);
 const key="shuomi:admin-customer-summary-v1:SM-ENT-000001";
 await expect.poll(()=>page.evaluate(key=>{const e=JSON.parse(localStorage.getItem(key)||"null");return e?JSON.parse(e.payload).shops?.length:0},key)).toBe(11);
 const admin=await context.newPage();
 try{
  await admin.goto("/shuomi/admin/#customers/companies");
  const row=admin.getByRole("row").filter({hasText:"SM-ENT-000001"}),dialog=admin.locator("#dialog");
  await row.getByRole("button",{name:"11 家",exact:true}).click();
  await expect(dialog.getByRole("heading",{name:"组织详情",exact:true})).toBeVisible();
  await expect(dialog.getByRole("tab",{name:"绑定店铺",exact:true})).toHaveAttribute("aria-selected","true");
  for(const name of ["店铺信息","站点","类型","负责人","连接状态","服务状态","到期时间"])await expect(dialog.getByRole("columnheader",{name,exact:true})).toBeVisible();
  await expect(dialog.locator(".customer-shop-table tbody tr")).toHaveCount(10);
  await dialog.getByRole("button",{name:"下一页"}).click();
  await expect(dialog.locator(".customer-shop-table tbody tr")).toHaveCount(1);
  await dialog.getByRole("button",{name:/连接异常/}).click();
  const errors=dialog.locator(".customer-shop-table tbody tr");
  await expect(errors).toHaveCount(2);
  await expect(errors.filter({hasText:"SIM-ADMIN-04"}).locator("td").nth(5)).toHaveText("连接异常");
  await expect(errors.filter({hasText:"SIM-ADMIN-04"}).locator("td").nth(4)).toHaveText("林晨");
  await dialog.getByRole("button",{name:/全部店铺/}).click();
  await dialog.getByRole("searchbox",{name:"搜索店铺"}).fill("SIM-ADMIN-EXPIRED-01");
  await dialog.getByRole("button",{name:"确定",exact:true}).click();
  await expect(errors).toHaveCount(1);
  await expect(errors.first().locator("td").nth(6)).toHaveText("已到期");
  await expect(errors.first().locator("td").nth(7)).toHaveText("2026-10-31");
  await expect(errors.first().getByRole("button",{name:"查看",exact:true})).toHaveCount(0);
  await expect(dialog).toContainText("SIM-ADMIN-EXPIRED-01");
  await expect(dialog).not.toContainText("DEMO_ONLY_");
  await dialog.getByRole("tab",{name:"组织概况",exact:true}).click();
  await dialog.getByRole("tab",{name:"绑定店铺",exact:true}).click();
  await expect(dialog.locator("#customerBack")).toHaveCount(0);
  await expect(dialog.getByRole("searchbox",{name:"搜索店铺"})).toHaveValue("SIM-ADMIN-EXPIRED-01");
  expect(await dialog.locator(".customer-shop-table").evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBeTruthy();
  await dialog.getByRole("button",{name:"关闭",exact:true}).click();
 }finally{await admin.close()}
});
test("organization overview avoids duplicated member tables and reuses scoped finance, resource and shop details",async({page})=>{
 await page.goto("/shuomi/admin/#customers/companies");
 await page.evaluate(()=>{
  const at=new Date().toISOString(),wrap=(rows:unknown[])=>JSON.stringify({updatedAt:at,payload:JSON.stringify({schema:1,organizationId:"SM-ENT-000001",memberId:"admin",rows})});
  localStorage.setItem("shuomi:admin-commercial-demo-v1:SM-ENT-000001",wrap([
   {id:"cost:wallet-reconcile",section:"cost",name:"演示钱包对账",fields:["模拟钱包","累计至当前快照","¥336.00"],status:"对账一致",at,description:"演示"},
   {id:"cost:gross-purchases",section:"cost",name:"模拟购买支出",fields:["资源购买","累计至当前快照","¥168.00"],status:"仅模拟",at,description:"演示"},
   {id:"topup:TEST-TOPUP",section:"topup",name:"充值 TEST-TOPUP",fields:["模拟钱包","¥100.00","模拟已到账"],status:"模拟已到账",at,description:"演示"},
   {id:"consumption:TEST-SPENT",section:"consumption",name:"购买 TEST-SPENT",fields:["店铺服务","一次购买","¥168.00"],status:"模拟扣款",at,description:"演示"},
   {id:"enterpriseResources:ai",section:"enterpriseResources",name:"AI积分",fields:["企业资源 · 积分","总量 100 / 分配 20","可分配 79"],status:"当前额度",at,description:"已消耗 1 积分"},
   {id:"metering:TEST-AI",section:"metering",name:"AI积分 TEST-AI",fields:["AI积分","积分","-1"],status:"已计量",at,description:"演示"}
  ]));
  localStorage.setItem("shuomi:admin-operations-demo-v1:SM-ENT-000001",wrap([{id:"shops:TEST-STORE",section:"shops",name:"店铺 TEST-STORE",fields:["SHEIN","已绑定","服务有效"],status:"服务有效",description:"演示"}]));
 });
 await page.reload();
 const dialog=page.locator("#dialog");
 await page.locator("[data-customer-org=SM-ENT-000001]").click();
 await expect(dialog.locator(".customer-org-overview")).toBeVisible();
 await expect(dialog.locator(".customer-overview-grid>*")).toHaveCount(4);
 await expect(dialog.locator(".customer-relation-table")).toHaveCount(0);
 await expect(dialog.locator("#customerResources")).toHaveCount(0);
 await expect(dialog.locator("[data-overview-action=wallet]")).toContainText("¥336.00");
 await expect(dialog.getByRole("tab")).toHaveCount(5);
 await expect(dialog.getByRole("button",{name:"查看详情",exact:true})).toHaveCount(0);
 await dialog.locator("[data-overview-action=wallet]").click();
 await expect(dialog.getByRole("tab",{name:"钱包与账单",exact:true})).toHaveAttribute("aria-selected","true");
 await expect(dialog.getByRole("columnheader",{name:"交易金额",exact:true})).toBeVisible();
 await expect(dialog.getByRole("columnheader",{name:"交易时间",exact:true})).toBeVisible();
 await expect(dialog.getByRole("row").filter({hasText:"TEST-TOPUP"}).locator("td").nth(2)).toHaveText("¥100.00");
 await expect(dialog.getByRole("row").filter({hasText:"TEST-SPENT"}).locator("td").nth(2)).toHaveText("¥168.00");
 await expect(dialog).toContainText("TEST-TOPUP");
 await expect(dialog).toContainText("TEST-SPENT");
 await dialog.getByRole("button",{name:"充值记录",exact:true}).click();
 await expect(dialog).not.toContainText("TEST-SPENT");
 await dialog.getByRole("tab",{name:"组织概况",exact:true}).click();
 await dialog.locator("[data-overview-action=spent]").click();
 await expect(dialog).toContainText("TEST-SPENT");
 await expect(dialog).not.toContainText("TEST-TOPUP");
 await expect(dialog.locator("[data-overview-record]")).toHaveCount(0);
 await dialog.getByRole("tab",{name:"组织概况",exact:true}).click();
 await dialog.locator("[data-overview-resource=ai]").click();
 await expect(dialog.getByRole("tab",{name:"资源与权益",exact:true})).toHaveAttribute("aria-selected","true");
 await expect(dialog).toContainText("79 积分");
 await expect(dialog.getByRole("columnheader",{name:"已使用",exact:true})).toBeVisible();
 await expect(dialog.locator(".customer-resource-table tbody tr")).toHaveCount(1);
 await expect(dialog.locator(".customer-resource-table tbody tr").first().locator("td").nth(3)).toHaveText("1 积分");
 await expect(dialog).toContainText("TEST-AI");
 await dialog.getByRole("tab",{name:"组织概况",exact:true}).click();
 await dialog.locator("[data-overview-action=members]").click();
 await expect(dialog.getByRole("tab",{name:"组织成员",exact:true})).toHaveAttribute("aria-selected","true");
 await dialog.getByRole("tab",{name:"组织概况",exact:true}).click();
 await dialog.locator("[data-overview-action=shops]").click();
 await expect(dialog.getByRole("tab",{name:"绑定店铺",exact:true})).toHaveAttribute("aria-selected","true");
 await expect(dialog).toContainText("TEST-STORE");
 await expect(dialog.locator("#customerBack")).toHaveCount(0);
 await expect(dialog.getByRole("heading",{name:"组织详情",exact:true})).toBeVisible();
 await dialog.getByRole("tab",{name:"组织概况",exact:true}).click();
 await expect(dialog.locator(".customer-org-overview")).toBeVisible();
 await dialog.locator("#customerClose").click();
 await page.locator("[data-customer-org=SIM-ORG-COLLEAGUE-ADMIN]").click();
 await expect(dialog.locator("[data-overview-action=wallet]")).toHaveCount(0);
 await expect(dialog.locator("[data-overview-resource]")).toHaveCount(0);
 await expect(dialog).not.toContainText("¥336.00");
 await expect(dialog).not.toContainText("79 积分");
});
test("customer tables use only organization-scoped wallet and shop snapshots",async({page})=>{
 await page.goto("/shuomi/admin/#customers/companies");
 await expect(page.getByRole("columnheader",{name:"钱包余额"})).toBeVisible();
 await expect(page.getByRole("columnheader",{name:"累计消费"})).toBeVisible();
 await expect(page.getByRole("columnheader",{name:"当前套餐"})).toHaveCount(0);
 const main=page.getByRole("row").filter({hasText:"SM-ENT-000001"});
 const other=page.getByRole("row").filter({hasText:"SIM-ORG-COLLEAGUE-ADMIN"});
 await expect(main.locator("td").nth(7)).toHaveText("—");
 await expect(page.getByRole("columnheader",{name:"组织状态",exact:true})).toHaveCount(0);
 await expect(page.getByRole("columnheader",{name:"创建时间",exact:true})).toHaveCount(0);
 await page.evaluate(()=>{
  const at=new Date().toISOString(),wrap=(rows:unknown[])=>JSON.stringify({updatedAt:at,payload:JSON.stringify({schema:1,organizationId:"SM-ENT-000001",memberId:"admin",rows})});
  localStorage.setItem("shuomi:admin-commercial-demo-v1:SM-ENT-000001",wrap([
   {id:"cost:wallet-reconcile",section:"cost",name:"演示钱包对账",fields:["模拟钱包","累计至当前快照","¥336.00"],status:"对账一致",at,description:"演示"},
   {id:"cost:gross-purchases",section:"cost",name:"模拟购买支出",fields:["资源购买","累计至当前快照","¥168.00"],status:"仅模拟",at,description:"演示"}
  ]));
  localStorage.setItem("shuomi:admin-operations-demo-v1:SM-ENT-000001",wrap([{id:"shops:TEST-STORE",section:"shops",name:"店铺 TEST-STORE",fields:["SHEIN","已绑定","服务有效"],status:"服务有效",description:"演示"}]));
 });
 await page.reload();
 await expect(main.locator("td").nth(7)).toHaveText("¥336.00");
 await expect(main.locator("td").nth(8)).toHaveText("¥168.00");
 await expect(other.locator("td").nth(6)).toHaveText("—");
 await expect(other.locator("td").nth(7)).toHaveText("—");
 await expect(other.locator("td").nth(8)).toHaveText("—");
 await main.getByRole("button",{name:"1 家"}).click();
 await expect(page.locator("#dialog")).toContainText("TEST-STORE");
 await page.locator("#customerClose").click();
 await page.locator("#customerCertFilter").selectOption("verified");
 await page.locator("#customerFind").click();
 await expect(other).toHaveCount(0);
 await expect(main).toBeVisible();
 await page.getByRole("tab",{name:"用户列表"}).click();
 await expect(page.getByRole("columnheader",{name:"实名认证"})).toBeVisible();
 await expect(page.getByRole("columnheader",{name:"钱包余额"})).toHaveCount(0);
 await expect(page.getByRole("row").filter({hasText:"SM-USER-000001"})).toContainText("2026-11-21");
 await expect(page.locator(".customer-metrics")).toContainText("全部用户");
 await expect(page.locator(".customer-metrics")).not.toContainText("全部组织");
});
test("subaccounts inherit roles; warehouse assignment is maintained from warehouse management",async({page})=>{
 const key="shuomi:admin-subaccount-config-demo-v1";
 await page.goto("/shuomi/admin/#supply/warehouseRegistry");
 await page.getByRole("row").filter({hasText:"DEMO-SHUOMI-WH-YIWU"}).getByRole("button",{name:"分配人员",exact:true}).click();
 await expect(page.locator("#dialog")).toContainText("暂无可分配人员");
 await expect(page.locator("#whStaffSave")).toHaveCount(0);
 await page.locator("#whStaffGoAccounts").click();
 await expect(page).toHaveURL(/#system\/admins$/);
 await expect(page.locator("#dialog")).not.toBeVisible();
 await expect(page.locator("#subAdd")).toBeVisible();
 await page.locator("#subAdd").click();
 const dialog=page.locator("#dialog");
 await expect(dialog.getByRole("heading",{name:"创建子账号"})).toBeVisible();
 await expect(dialog.locator("#subTree")).toHaveCount(0);
 await expect(dialog.locator("#subScope")).toHaveCount(0);
 await expect(dialog.locator("#subExecutor")).toHaveCount(0);
 await dialog.locator("#subName").fill("验收仓库人员");
 await dialog.locator("#subLogin").fill("warehouse-test");
 await dialog.locator("#subRole").selectOption("warehouse");
 await dialog.locator("#subSave").click();
 await expect(dialog).not.toBeVisible();
 const first=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key);
 expect(first.schema).toBe(2);
 expect(first.accounts[0]).not.toHaveProperty("permissions");
 expect(first.accounts[0]).not.toHaveProperty("warehouses");
 expect(first.warehouseAssignments).toEqual([]);
 await page.goto("/shuomi/admin/#supply/warehouseRegistry");
 const warehouse=page.getByRole("row").filter({hasText:"DEMO-SHUOMI-WH-YIWU"});
 await warehouse.getByRole("button",{name:"分配人员",exact:true}).click();
 await dialog.getByRole("checkbox",{name:"验收仓库人员"}).check();
 await dialog.locator("#whStaffSave").click();
 await expect(warehouse).toContainText("验收仓库人员");
 const saved=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key);
 expect(saved.warehouseAssignments).toEqual([{accountId:first.accounts[0].id,warehouseId:"DEMO-SHUOMI-WH-YIWU"}]);
 await page.goto("/shuomi/admin/#system/admins");
 const account=page.getByRole("row").filter({hasText:"warehouse-test"});
 await account.getByRole("button",{name:"编辑",exact:true}).click();
 await dialog.locator("#subName").fill("验收仓库人员更新");
 await dialog.locator("#subSave").click();
 await expect(account).toContainText("验收仓库人员更新");
 expect(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!).warehouseAssignments,key)).toEqual(saved.warehouseAssignments);
});
test("demo staff generation preserves existing configuration and is idempotent",async({page})=>{
 const key="shuomi:admin-subaccount-config-demo-v1";
 await page.goto("/shuomi/admin/#system/admins");
 await page.locator("#subAdd").click();
 await page.locator("#subName").fill("保留原有人员");
 await page.locator("#subLogin").fill("existing-user");
 await page.locator("#subRole").selectOption("warehouse");
 await page.locator("#subSave").click();
 await expect(page.locator("#dialog")).not.toBeVisible();
 const before=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key);
 for(let i=0;i<2;i++){
  await page.locator("#subSeed").click();
  await page.locator("#seedSubConfirm").click();
  await expect(page.locator("#dialog")).not.toBeVisible();
 }
 const after=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key);
 expect(after.roles).toEqual(before.roles);
 expect(after.accounts).toHaveLength(8);
 expect(after.accounts[0]).toEqual(before.accounts[0]);
 expect(after.warehouseAssignments).toHaveLength(4);
 expect(after.accounts.find((a:{id:string})=>a.id==="demo-staff-v1:disabled").enabled).toBe(false);
 expect(after.warehouseAssignments.some((a:{accountId:string})=>a.accountId==="demo-staff-v1:unassigned")).toBe(false);
 await page.goto("/shuomi/admin/#supply/warehouseRegistry");
 const warehouse=page.getByRole("row").filter({hasText:"DEMO-SHUOMI-WH-YIWU"});
 await expect(warehouse).toContainText("演示·义乌操作员");
 await expect(warehouse).not.toContainText("演示·自有仓操作员");
 await warehouse.getByRole("button",{name:"分配人员",exact:true}).click();
 await expect(page.locator("#dialog").getByRole("checkbox",{name:"演示·义乌操作员",exact:true})).toBeChecked();
 await expect(page.locator("#dialog").getByRole("checkbox",{name:"演示·自有仓操作员",exact:true})).not.toBeChecked();
});
test("legacy account override migrates without privilege expansion or losing warehouse assignment",async({page})=>{
 const key="shuomi:admin-subaccount-config-demo-v1";
 await page.addInitScript(k=>{if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify({roles:[{id:"warehouse",name:"仓库操作员",permissions:["warehouse.orders.read","warehouse.ship","warehouse.tracking"]}],accounts:[{id:"old",name:"旧账号",login:"old-user",role:"warehouse",enabled:true,permissions:["warehouse.orders.read"],warehouses:["DEMO-SHUOMI-WH-YIWU"]}]}))},key);
 await page.goto("/shuomi/admin/#system/admins");
 await page.getByRole("row").filter({hasText:"old-user"}).getByRole("button",{name:"编辑",exact:true}).click();
 await page.locator("#subSave").click();
 await expect(page.locator("#dialog")).not.toBeVisible();
 const v=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key);
 expect(v.schema).toBe(2);
 expect(v.roles.find((r:{id:string})=>r.id===v.accounts[0].role).permissions).toEqual(["warehouse.orders.read"]);
 expect(v.warehouseAssignments).toEqual([{accountId:"old",warehouseId:"DEMO-SHUOMI-WH-YIWU"}]);
 expect(v.accounts[0]).not.toHaveProperty("permissions");
});

test("role deletion is guarded and linked accounts can be inspected",async({page})=>{
 const key="shuomi:admin-subaccount-config-demo-v1";
 await page.addInitScript(k=>{if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify({schema:2,roles:[{id:"warehouse",name:"仓库操作员",permissions:["warehouse.stock.read"]},{id:"unused",name:"待删除角色",permissions:[]}],accounts:[{id:"A",name:"验收人员",login:"scope-user",role:"warehouse",enabled:false}],warehouseAssignments:[]}))},key);
 await page.goto("/shuomi/admin/#system/roles");
 const role=page.getByRole("row").filter({hasText:"仓库操作员"});
 await expect(page.getByRole("columnheader",{name:"功能权限",exact:true})).toHaveCount(0);
 await expect(role.getByRole("button",{name:"删除",exact:true})).toBeDisabled();
 await expect(page.getByRole("columnheader",{name:"使用人数",exact:true})).toBeVisible();
 await expect(role.getByRole("button",{name:"查看 仓库操作员 使用人员",exact:true})).toHaveText("1 人");
 await role.getByRole("button",{name:"查看 仓库操作员 使用人员",exact:true}).click();
 await expect(page.locator("#dialog")).toContainText("验收人员");
 await expect(page.locator("#dialog")).toContainText("已停用");
 await page.locator("#roleAccountsClose").click();
 const unused=page.getByRole("row").filter({hasText:"待删除角色"});
 await expect(unused.getByText("0 人",{exact:true})).toBeVisible();
 await expect(unused.locator("[data-role-accounts]")).toHaveCount(0);
 await unused.getByRole("button",{name:"删除",exact:true}).click();
 await page.locator("#roleDeleteCancel").click();
 await expect(unused).toHaveCount(1);
 await unused.getByRole("button",{name:"删除",exact:true}).click();
 await page.locator("#roleDeleteConfirm").click();
 await expect(unused).toHaveCount(0);
 expect(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!).roles.map((r:{id:string})=>r.id),key)).toEqual(["warehouse"]);
});
test("warehouse scope preview excludes other warehouses and revoked or disabled roles",async({page})=>{
 const key="shuomi:admin-subaccount-config-demo-v1";
 await page.addInitScript(k=>{
  if(localStorage.getItem(k))return;
  localStorage.setItem(k,JSON.stringify({schema:2,roles:[{id:"R",name:"仓库操作员",permissions:["warehouse.stock.read","warehouse.orders.read"]}],accounts:[{id:"A",name:"甲仓人员",login:"scope-a",role:"R",enabled:true},{id:"B",name:"未分配人员",login:"scope-b",role:"R",enabled:true}],warehouseAssignments:[{accountId:"A",warehouseId:"DEMO-SHUOMI-WH-YIWU"}]}));
  const make=(warehouseId:string,skuId:string,productName:string)=>({warehouseId,skuId,productId:"P",productName,supplierId:"S",supplierName:"供应商",skuLabel:skuId,position:{valid:true,opening:10,accepted:0,returned:0,outbound:0,adjustments:0,onHand:10,reserved:1,available:9,incoming:0}});
  localStorage.setItem("shuomi:admin-inventory-projection-v1:SM-ENT-000001:admin",JSON.stringify({schema:1,organizationId:"SM-ENT-000001",memberId:"admin",updatedAt:new Date().toISOString(),payload:JSON.stringify([make("DEMO-SHUOMI-WH-YIWU","SCOPE-A","本仓商品"),make("DEMO-SUP-A-WH","SCOPE-B","他仓商品")])}));
 },key);
 await page.goto("/shuomi/admin/#system/admins");
 const dialog=page.locator("#dialog");
 const row=page.getByRole("row").filter({hasText:"scope-a"});
 await row.getByRole("button",{name:"查看工作范围"}).click();
 await expect(dialog).toContainText("本仓商品");
 await expect(dialog).not.toContainText("他仓商品");
 await expect(dialog.locator("#scopeWarehouse option")).toHaveCount(2);
 await dialog.locator("#scopeClose").click();
 await page.getByRole("row").filter({hasText:"scope-b"}).getByRole("button",{name:"查看工作范围"}).click();
 await expect(dialog).toContainText("当前账号未获授权仓库数据");
 await dialog.locator("#scopeClose").click();
 await page.evaluate(k=>{const d=JSON.parse(localStorage.getItem(k)!);d.roles[0].permissions=[];localStorage.setItem(k,JSON.stringify(d))},key);
 await row.getByRole("button",{name:"查看工作范围"}).click();
 await expect(dialog).not.toContainText("本仓商品");
 await expect(dialog).toContainText("当前账号未获授权仓库数据");
});
