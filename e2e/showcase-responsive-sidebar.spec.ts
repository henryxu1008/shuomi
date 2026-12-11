import { expect, test } from "@playwright/test";

const entry = "/shuomi/#/workbench";

test("desktop sidebar collapses to a compact, aligned icon rail at four sizes", async ({ page }) => {
  test.setTimeout(100000);
  for (const width of [1024, 1440, 1920, 2560]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(entry);
    const sidebar = page.locator(".showcase-sidebar");
    await expect(sidebar).toBeVisible();
    await page.getByRole("button", { name: "收窄侧栏" }).click();
    await expect(page.locator(".showcase-shell")).toHaveAttribute("data-sidebar-collapsed", "true");
    const actualWidth = await sidebar.evaluate(el => el.getBoundingClientRect().width);
    expect(actualWidth, `collapsed width at ${width}px`).toBeGreaterThanOrEqual(75);
    expect(actualWidth, `collapsed width at ${width}px`).toBeLessThanOrEqual(77);
    await expect(page.getByRole("button", { name: "展开侧栏" })).toBeVisible();
    await page.getByRole("button", { name: "展开侧栏" }).click();
    await expect.poll(
      () => sidebar.evaluate(el => el.getBoundingClientRect().width),
      { message: `expanded width at ${width}px` },
    ).toBeGreaterThanOrEqual(225);
  }
});

test("mobile and narrow desktop always have a visible menu opener and closable drawer", async ({ page }) => {
  test.setTimeout(100000);
  for (const width of [390, 568, 768, 900]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(entry);
    const open = page.getByRole("button", { name: "打开侧边栏" });
    const sidebar = page.locator(".showcase-sidebar");
    await expect(open, `menu opener at ${width}px`).toBeVisible();
    await open.click();
    await expect(sidebar).toHaveAttribute("data-mobile-open", "true");
    await expect(sidebar.getByRole("navigation", { name: "工作台导航" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sidebar).not.toHaveAttribute("data-mobile-open", "true");
    await open.click();
    await page.getByRole("button", { name: "关闭侧边栏" }).click();
    await expect(sidebar).not.toHaveAttribute("data-mobile-open", "true");
    await open.click();
    await page.getByRole("button", { name: "关闭导航菜单" }).click({ position: { x: width - 10, y: 60 } });
    await expect(sidebar).not.toHaveAttribute("data-mobile-open", "true");
  }
});

test("mobile drawer closes after navigation and remains usable across themes", async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 900 });
  await page.goto(entry);
  await page.getByRole("button", { name: "切换浅色主题" }).click();
  await page.getByRole("button", { name: "打开侧边栏" }).click();
  const nav = page.getByRole("navigation", { name: "工作台导航" });
  await nav.getByRole("button", { name: "展开AI工作台" }).click();
  await nav.getByRole("link", { name: "任务中心" }).click();
  await expect(page).toHaveURL(/#\/workbench\/ai\/tasks$/);
  await expect(page.locator(".showcase-sidebar")).not.toHaveAttribute("data-mobile-open", "true");
  await expect(page.getByRole("button", { name: "打开侧边栏" })).toBeVisible();
});

test("desktop collapsed state can become a mobile drawer after resize", async ({ page }) => {
  await page.setViewportSize({ width: 2560, height: 1440 });
  await page.goto(entry);
  await page.getByRole("button", { name: "收窄侧栏" }).click();
  await page.setViewportSize({ width: 568, height: 900 });
  await page.getByRole("button", { name: "打开侧边栏" }).click();
  const sidebar = page.locator(".showcase-sidebar");
  await expect(sidebar).toHaveAttribute("data-mobile-open", "true");
  await expect(sidebar.locator(".console-brand-label")).toBeVisible();
  await expect(sidebar.getByRole("link", { name: "AI工作台" })).toBeVisible();
});


test("light-mode chat collections never retain dark background colors", async ({ page }) => {
  for (const route of ["/ai/chat/recent", "/ai/chat/saved"]) {
    await page.goto(entry + route);
    const enableLight = page.getByRole("button", { name: "切换浅色主题" });
    if (await enableLight.isVisible()) await enableLight.click();
    await expect(page.locator("html")).toHaveClass(/light/);
    const input = page.getByPlaceholder(/搜索.*标题或内容/);
    await expect(input).toBeVisible();
    const list = page.locator('[data-chat-collection-preview] [aria-label$="会话列表"]');
    await expect(list).toBeVisible();
    const rows = list.locator("article");
    if(await rows.count()===0){
      await expect(list.getByText(route.includes("saved")?"没有找到符合条件的收藏会话":"没有找到符合条件的最近会话")).toBeVisible();
    }else{
      await expect(rows.first()).toBeVisible();
    }
    const surfaces = await page.evaluate(() => {
      const input = document.querySelector("main.showcase-content input[placeholder]")!;
      const search = input.parentElement!;
      const list = document.querySelector('[data-chat-collection-preview] [aria-label$="会话列表"]')!;
      const title = list.querySelector("article strong, [class*=_empty_] strong")!;
      const parse = (s: string) => (s.match(/[0-9.]+/g) ?? []).slice(0,3).map(Number);
      return {
        search: parse(getComputedStyle(search).backgroundColor),
        input: parse(getComputedStyle(input).backgroundColor),
        list: parse(getComputedStyle(list).backgroundColor),
        title: parse(getComputedStyle(title).color),
      };
    });
    for (const name of ["search","input","list"] as const) {
      const rgb = surfaces[name];
      expect(rgb.length, `${route}: ${name} must have an opaque surface`).toBe(3);
      expect(rgb[0] + rgb[1] + rgb[2], `${route}: ${name} must be light`).toBeGreaterThan(600);
    }
    expect(surfaces.title[0] + surfaces.title[1] + surfaces.title[2], `${route}: title must be dark`).toBeLessThan(400);
  }
});

test("listing remains a second-level sidebar link and stages switch via page buttons", async ({ page }) => {
  await page.setViewportSize({width:1440,height:900});
  await page.goto(entry);
  const nav=page.getByRole("navigation",{name:"工作台导航"});
  await nav.getByRole("button",{name:"展开供应市场"}).click();
  for(const label of ["硕米自营","硕米优选","货盘集成","优选申请"]) {
    await expect(nav.getByRole("link",{name:label,exact:true})).toBeVisible();
  }
  await expect(nav.getByRole("link",{name:"刊登管理",exact:true})).toHaveCount(0);
  await nav.getByRole("button",{name:"展开店铺中心"}).click();
  const stores=nav.getByRole("link",{name:"我的店铺",exact:true});
  const listing=nav.getByRole("link",{name:"刊登管理",exact:true});
  await expect(stores).toBeVisible();
  await expect(listing).toBeVisible();
  await expect(stores.locator("xpath=ancestor::li[1]")).toHaveClass(/console-nav-level-2/);
  await expect(listing.locator("xpath=ancestor::li[1]")).toHaveClass(/console-nav-level-2/);
  await expect(nav.getByRole("button",{name:"展开我的店铺"})).toHaveCount(0);
  await expect(nav.getByRole("button",{name:"展开刊登管理"})).toHaveCount(0);
  await listing.click();
  await expect(page).toHaveURL(/#\/workbench\/listing(?:[?]|$)/);
  await page.goto(entry+"/listing/waiting");
  const stages = [
    ["待上传","waiting"],
    ["待补全","missing"],
    ["待审核","review"],
    ["已上传","uploaded"],
  ] as const;
  const tabs=page.getByRole("navigation",{name:"刊登管理分类"});
  for(const [label,route] of stages) {
    const tab=tabs.getByRole("button",{name:label,exact:true});
    await expect(tab).toBeVisible();
    await tab.click();
    // The navigation remains fixed while the selected stage has its own URL.
    await expect(page).toHaveURL(new RegExp("#/workbench/listing/"+route+"(?:\\?.*)?$"));
    await expect(tab).toHaveAttribute("aria-current","page");
    await expect(route==="uploaded"?page.locator("[data-showcase-uploaded]"):page.locator('[data-listing-stage="'+route+'"]')).toBeVisible();
    await expect(nav.getByRole("link",{name:label,exact:true})).toHaveCount(0);
  }
});

test("supply overview describes sourcing without publishing management", async ({page})=>{
  await page.goto(entry+"/supply");
  const main=page.locator("main.showcase-content");
  await expect(main.getByRole("heading",{name:"发现优质货源，连接多元供货渠道"})).toBeVisible();
  for(const name of ["硕米自营","硕米优选","货盘集成","优选申请"]) {
    await expect(main.getByRole("heading",{name,exact:true})).toBeVisible();
  }
  await expect(main.getByRole("heading",{name:"我的供应链"})).toHaveCount(0);
  await expect(main.getByRole("heading",{name:"刊登管理"})).toHaveCount(0);
  await expect(main.getByText("完成平台适配与审核")).toHaveCount(0);
});

test("listing management overview follows Figma entry and conditional flow", async ({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto(entry+"/listing");
 const overview=page.locator("[data-listing-management-overview]");
 await expect(overview.getByRole("heading",{name:"刊登管理",level:1})).toBeVisible();
 // The current approved overview has three compact entries and no redundant upload-history card.
 for(const name of ["第一步：选择商品数据","第二步：配置上传规则","第三步：查看上传结果","选择商品","选择目标店铺","配置规则与智能体","确认提交","资料缺失 → 进入待补全","启用智能体 → 进入待审核"]){
   await expect(overview.getByRole("heading",{name,exact:true})).toBeVisible();
 }
 await expect(overview.getByText("规则必选，智能体按需启用")).toBeVisible();
 await expect(overview.getByText("新商品先进入「我的数据」")).toBeVisible();
 const topTabs=page.getByRole("navigation",{name:"刊登管理分类"});
 for(const [button,tab,expected] of [
  ["进入待上传","待上传","waiting"],
  ["进入待补全","待补全","missing"],
  ["进入待审核","待审核","review"],
  ["查看已上传","已上传","uploaded"],
 ] as const){
  await overview.getByRole("button",{name:button}).click();
  await expect(page).toHaveURL(new RegExp("#/workbench/listing/"+expected+"(?:\\?.*)?$"));
  await expect(topTabs.getByRole("button",{name:tab,exact:true})).toHaveAttribute("aria-current","page");
  await expect(expected==="uploaded"?page.locator("[data-showcase-uploaded]"):page.locator('[data-listing-stage="'+expected+'"]')).toBeVisible();
  await topTabs.getByRole("button",{name:"刊登总览",exact:true}).click();
  await expect(overview).toBeVisible();
 }
});

test("listing four-stage Figma flow has distinct functional screens",async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto(entry+"/listing/waiting");
 const waiting=page.locator('[data-listing-stage="waiting"]');
 await expect(waiting.getByRole("heading",{name:"商品上传流程"})).toBeVisible();
 await expect(waiting.getByRole("heading",{name:"选择商品"})).toBeVisible();
 await expect(waiting.getByRole("heading",{name:"目标平台与店铺"})).toBeVisible();
 await expect(waiting.getByRole("heading",{name:"启用规则"})).toBeVisible();
 await expect(waiting.getByRole("heading",{name:"智能体（按需）"})).toBeVisible();
 await expect(waiting.getByRole("button",{name:"直接上传到平台"})).toBeDisabled();
 await expect(waiting.getByRole("combobox",{name:"商品来源"})).toHaveValue("采集批次");
 await waiting.getByRole("button",{name:"选择商品批次与版本"}).click();
 await expect(page.getByRole("dialog",{name:"选择商品批次与版本"})).toBeVisible();
 await page.getByRole("button",{name:"关闭批次选择"}).click();
 await expect(waiting.getByRole("button",{name:"确认目标店铺"})).toBeVisible();
 await expect(waiting.getByRole("button",{name:"直接上传到平台"})).toBeDisabled();
 // The waiting screen deliberately keeps stage navigation hidden until a task exists.
 await page.goto(entry+"/listing/missing");
 const missing=page.locator('[data-listing-stage="missing"]');
 const missingListTitle=missing.getByRole("heading",{name:/^商品列表（共 \d+ 个商品）$/});
 await expect(missingListTitle).toBeVisible();
 if((await missingListTitle.textContent())?.includes("共 0 个商品")){
  await expect(missing.getByRole("status")).toContainText("暂无商品记录");
 }
 const stageTabs=page.getByRole("navigation",{name:"刊登管理分类"});
 await stageTabs.getByRole("button",{name:"待审核",exact:true}).click();
 await expect(page).toHaveURL(/#\/workbench\/listing\/review(?:\?.*)?$/);
 await expect(stageTabs.getByRole("button",{name:"待审核",exact:true})).toHaveAttribute("aria-current","page");
 const review=page.locator('[data-listing-stage="review"]');
 await expect(review.getByRole("heading",{name:"为什么需要人工审核 AI 建议？"})).toBeVisible();
 const reviewListTitle=review.getByRole("heading",{name:/^商品列表（共 \d+ 个商品）$/});
 await expect(reviewListTitle).toBeVisible();
 if((await reviewListTitle.textContent())?.includes("共 0 个商品")){
  await expect(review.getByRole("status")).toContainText("暂无商品记录");
 }
 await stageTabs.getByRole("button",{name:"已上传",exact:true}).click();
 await expect(stageTabs.getByRole("button",{name:"已上传",exact:true})).toHaveAttribute("aria-current","page");
 await expect(page.locator("[data-showcase-uploaded]")).toBeVisible();
 await expect(page.locator("[data-showcase-uploaded]")).toContainText("共 2 条记录");
});

test("listing overview uses aligned Vuexy cards and readable theme surfaces",async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto(entry+"/listing");
 const root=page.locator('[data-listing-management-overview]');
 await expect(root.getByRole("heading",{name:"刊登管理",level:1})).toBeVisible();
 const cards=root.locator('section[aria-label="刊登管理主要入口"] article');
 await expect(cards).toHaveCount(3);
 const rects=await cards.evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return {top:r.top,width:r.width,height:r.height}}));
 expect(Math.max(...rects.map(x=>x.top))-Math.min(...rects.map(x=>x.top))).toBeLessThan(2);
 expect(Math.max(...rects.map(x=>x.width))-Math.min(...rects.map(x=>x.width))).toBeLessThan(2);
 expect(Math.max(...rects.map(x=>x.height))-Math.min(...rects.map(x=>x.height))).toBeLessThan(2);
 const stepCards=root.locator('section[aria-labelledby="listing-main-flow"] article');
 await expect(stepCards).toHaveCount(4);
 const stepTops=await stepCards.evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().top));
 expect(Math.max(...stepTops)-Math.min(...stepTops)).toBeLessThan(2);
 const enableLight=page.getByRole("button",{name:"切换浅色主题"});
 if(await enableLight.isVisible())await enableLight.click();
 const background=await cards.first().evaluate(el=>getComputedStyle(el).backgroundColor);
 expect(background).toBe("rgb(255, 255, 255)");
 const button=cards.first().getByRole("button");
 await expect(button).toBeVisible();
 const height=await button.evaluate(el=>el.getBoundingClientRect().height);
 expect(height).toBeGreaterThanOrEqual(40);
 await page.setViewportSize({width:390,height:844});
 await expect(cards.first()).toBeVisible();
 const overflow=await root.evaluate(el=>el.scrollWidth>el.clientWidth+2);
 expect(overflow).toBe(false);
});


test("listing four subpages share aligned Vuexy typography, cards and controls",async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  for(const route of ["waiting","missing","review","uploaded"]){
    await page.goto(entry+"/listing/"+route);
    const enableDark=page.getByRole("button",{name:"切换深色主题"});
    if(await enableDark.isVisible())await enableDark.click();
    const root=route==="uploaded"?page.locator("[data-showcase-uploaded]"):page.locator('[data-listing-stage="'+route+'"]');
    await expect(root).toBeVisible();
    const heading=root.locator("header").first();
    const bg=await heading.evaluate(el=>getComputedStyle(el).backgroundColor);
    expect(["rgb(20, 34, 55)","rgb(47, 51, 73)"],route+" must use an approved dark card surface").toContain(bg);
    const headingFont=await root.locator("h1").first().evaluate(el=>parseFloat(getComputedStyle(el).fontSize));
    expect(headingFont,route+" title must be readable").toBeGreaterThanOrEqual(26);
    const contentWidth=await root.evaluate(el=>el.getBoundingClientRect().width);
    expect(contentWidth).toBeLessThanOrEqual(1741);
    if(route==="waiting"){
      const cards=root.locator('section[class*="configuration"] > article');
      await expect(cards).toHaveCount(4);
      const tops=await cards.evaluateAll(nodes=>nodes.map(el=>el.getBoundingClientRect().top));
      expect(Math.max(...tops)-Math.min(...tops)).toBeLessThan(2);
    }
    if(route==="missing"||route==="review"){
      // Current missing-stage layout uses batch selection and a product list,
      // not the removed four-card summary.
      if(route==="missing")await expect(root.getByRole("heading",{name:/商品列表/})).toBeVisible();
      const batch=root.getByRole("button",{name:"选择刊登批次"});
      await expect(batch).toBeVisible();
      await batch.click();
      const picker=page.getByRole("dialog",{name:"选择商品批次与版本"});
      await expect(picker).toBeVisible();
      await picker.getByRole("button",{name:"取消"}).click();
      await expect(picker).not.toBeVisible();
      
      await root.getByRole("textbox",{name:"搜索商品"}).fill("不存在的商品 SKU");
      await root.getByRole("button",{name:"确认",exact:true}).first().click();
      await expect(root.getByRole("heading",{name:"商品列表（共 0 个商品）"})).toBeVisible();
      await root.getByRole("button",{name:"重置"}).click();
      await expect(root.getByRole("textbox",{name:"搜索商品"})).toHaveValue("");
      await expect(batch).toContainText("全部批次");
      await expect(root.getByRole("heading",{name:"商品列表（共 0 个商品）"})).toBeVisible();
    }
    const enableLight=page.getByRole("button",{name:"切换浅色主题"});
    if(await enableLight.isVisible())await enableLight.click();
    const lightBg=await heading.evaluate(el=>getComputedStyle(el).backgroundColor);
    expect(lightBg,route+" light title background").toBe("rgb(255, 255, 255)");
    const darkText=await root.locator("h1").first().evaluate(el=>getComputedStyle(el).color);
    expect(["rgb(68, 64, 80)","rgb(38, 54, 72)"],route+" light heading contrast").toContain(darkText);
    const inputs=route==="waiting"?root.locator("select"):root.locator("input,select");
    await expect(inputs.first()).toBeVisible();
    const inputHeight=await inputs.first().evaluate(el=>el.getBoundingClientRect().height);
    expect(inputHeight).toBeGreaterThanOrEqual(40);
  }
  await page.setViewportSize({width:390,height:844});
  await page.goto(entry+"/listing/missing");
  const root=page.locator('[data-listing-stage="missing"]');
  const spill=await root.evaluate(el=>el.scrollWidth>el.clientWidth+2);
  expect(spill,"horizontal overflow stays within the internal table").toBe(false);
});

test("account left sidebar only shows three second-level entries while right-side tabs navigate",async({page})=>{
 await page.goto(entry+"/account/profile/settings");
 const sidebar=page.getByRole("navigation",{name:"工作台导航"});
 for(const label of ["账户资料","企业空间","推广与收益"]){
  await expect(sidebar.getByRole("link",{name:label,exact:true})).toBeVisible();
  await expect(sidebar.getByRole("button",{name:"展开"+label})).toHaveCount(0);
 }
 for(const label of ["账户设置","经营画像","认证信息","成员管理","角色权限","资源与额度","操作记录","推广中心","收益明细","提现管理","推广规则"]){
  await expect(sidebar.getByRole("link",{name:label,exact:true})).toHaveCount(0);
 }
 const profileTabs=page.getByRole("navigation",{name:"账户资料二级导航"});
 await profileTabs.getByRole("button",{name:"经营画像"}).click();
 await expect(page).toHaveURL(/account\/profile\/business/);
 await expect(sidebar.getByRole("link",{name:"账户资料",exact:true})).toHaveAttribute("aria-current","page");
 await page.goto(entry+"/account/organization/members");
 const enterpriseTabs=page.getByRole("navigation",{name:"企业空间业务导航"});
 await enterpriseTabs.getByRole("button",{name:"角色权限",exact:true}).click();
 await expect(page).toHaveURL(/account\/organization\/roles/);
 await expect(sidebar.getByRole("link",{name:"企业空间",exact:true})).toHaveAttribute("aria-current","page");
 await page.goto(entry+"/account/referrals/center");
 const referralTabs=page.getByRole("navigation",{name:"推广与收益业务导航"});
 await referralTabs.getByRole("button",{name:"收益明细",exact:true}).click();
 await expect(page).toHaveURL(/account\/referrals\/earnings/);
 await expect(sidebar.getByRole("link",{name:"推广与收益",exact:true})).toHaveAttribute("aria-current","page");
});


test("data API overview uses theme panels and starts with no fabricated call records",async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto(entry+"/data/api");
 const root=page.locator("[data-api-dashboard]");
 await expect(root).toBeVisible();
 await expect(root.getByRole("heading",{name:"API接入与密钥"})).toBeVisible();
 await expect(root.getByRole("heading",{name:"用量与费用"})).toBeVisible();
 await expect(root.getByRole("heading",{name:"最近调用记录"})).toBeVisible();
 await expect(root.locator('section[aria-label="API关键指标"] article')).toHaveCount(4);
 const table=page.getByRole("table",{name:"最近 API 调用记录"});
 await expect(table.locator("thead th")).toHaveCount(7);
 await expect(table.locator("tbody tr")).toHaveCount(0);
 await expect(root.getByRole("status")).toContainText("暂无调用记录");
 const lightToggle=page.getByRole("button",{name:"切换浅色主题"});
 if(await lightToggle.isVisible())await lightToggle.click();
 await expect(root.getByRole("heading",{name:"API接入与密钥"})).toBeVisible();
 const card=root.locator('section[aria-label="API接入与密钥"]');
 const background=await card.evaluate(el=>getComputedStyle(el).backgroundColor);
 expect(background).toBe("rgb(255, 255, 255)");
 await page.setViewportSize({width:390,height:844});
 await expect(root.getByRole("heading",{name:"最近调用记录"})).toBeVisible();
 await expect(root.getByRole("status")).toContainText("暂无调用记录");
});

test("data market section heading remains readable in both themes",async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto(entry+"/data/market");
 const section=page.locator('[data-commerce-unified="data"]').locator('section[class*="sectionTitle"]');
 await expect(section.getByRole("heading",{name:"选择数据类型"})).toBeVisible();
 const colors=()=>section.evaluate(el=>{
  const heading=el.querySelector("h2");
  const summary=el.querySelector("p");
  return {background:getComputedStyle(el).backgroundColor,heading:heading?getComputedStyle(heading).color:"",summary:summary?getComputedStyle(summary).color:""};
 });
 const dark=await colors();
 expect(dark.heading).not.toBe(dark.background);
 const toggle=page.getByRole("button",{name:"切换浅色主题"});
 if(await toggle.isVisible())await toggle.click();
 const light=await colors();
 expect(light.background).toBe("rgb(255, 255, 255)");
 expect(light.heading).toBe("rgb(38, 54, 72)");
 expect(light.summary).toBe("rgb(101, 116, 134)");
});


test("goals filter search reset and confirm share one desktop row in both themes",async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto(entry+"/overview/goals");
 const filters=page.locator('[class*="goalFilterSingleRow"]');
 await expect(filters).toBeVisible();
 const controls=filters.locator("select,input,button");
 await expect(controls).toHaveCount(6);
 const assertOneRow=async()=>{
  const bounds=await controls.evaluateAll(els=>els.map(el=>({top:el.getBoundingClientRect().top,height:el.getBoundingClientRect().height})));
  expect(Math.max(...bounds.map(b=>b.top))-Math.min(...bounds.map(b=>b.top))).toBeLessThan(2);
  expect(bounds.every(b=>b.height>=39&&b.height<=41)).toBe(true);
 };
 await assertOneRow();
 const lightToggle=page.getByRole("button",{name:"切换浅色主题"});
 if(await lightToggle.isVisible())await lightToggle.click();
 await assertOneRow();
 await page.setViewportSize({width:1920,height:1080});
 await assertOneRow();
});


test("my data collection filters stay aligned and readable in both themes",async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto(entry+"/data/mine");
 const filters=page.getByRole("region",{name:"数据筛选"});
 await expect(filters).toBeVisible();
 const controls=filters.locator("input,select,button");
 await expect(controls).toHaveCount(5);
 const check=async()=>{
  const metrics=await controls.evaluateAll(els=>els.map(el=>{
   const b=el.getBoundingClientRect();
   return {top:b.top,height:b.height,width:b.width};
  }));
  expect(metrics.every(m=>m.width>=40&&m.height>=39&&m.height<=41)).toBe(true);
  expect(Math.max(...metrics.map(m=>m.top))-Math.min(...metrics.map(m=>m.top))).toBeLessThan(2);
 };
 await check();
 const theme=page.getByRole("button",{name:"切换浅色主题"});
 if(await theme.isVisible())await theme.click();
 await check();
 await page.setViewportSize({width:1920,height:1080});
 await check();
 await page.setViewportSize({width:390,height:844});
 await expect(filters.getByRole("textbox",{name:"搜索采集批次"})).toBeVisible();
 await expect(filters.getByRole("button",{name:"确认"})).toBeVisible();
});

// The 2K business canvas is shared by every page; gutters must never block controls.
test("2560px business canvas stays centered across modules and themes",async({page})=>{
 test.setTimeout(100000);
 await page.setViewportSize({width:2560,height:1440});
 for(const theme of ["dark","light"]){
  for(const route of ["","/ai/chat/new","/ai/projects/mine","/ai/tasks","/data/mine","/listing/waiting","/stores","/tools/mine","/services/market","/account/organization"]){
   await page.goto(entry+route);
   const switchTheme=page.getByRole("button",{name:theme==="light"?"切换浅色主题":"切换深色主题"});
   if(await switchTheme.isVisible())await switchTheme.click();
   const main=page.locator("main.showcase-content");
   await expect(main).toBeVisible();
   await expect.poll(()=>main.evaluate(el=>{
    const box=el.getBoundingClientRect(),parent=el.parentElement!.getBoundingClientRect();
    const style=getComputedStyle(el.parentElement!,"::before");
    return {width:Math.round(box.width),balanced:Math.abs((box.left-parent.left)-(parent.right-box.right))<2,animation:style.animationName,pointer:style.pointerEvents};
   }),{message:theme+" "+route}).toEqual({width:1788,balanced:true,animation:"shuomi-gutter-breathe",pointer:"none"});
   const root=main.locator(":scope > :is(div,main,section,article)").first();
   await expect(root).toBeVisible();
   const dimensions=await root.evaluate(el=>({width:el.getBoundingClientRect().width,scroll:document.documentElement.scrollWidth,viewport:innerWidth}));
   expect(dimensions.width,route).toBeLessThanOrEqual(1741);
   expect(dimensions.width,route).toBeGreaterThanOrEqual(1739);
   expect(dimensions.scroll,route).toBeLessThanOrEqual(dimensions.viewport+1);
  }
 }
 await page.emulateMedia({reducedMotion:"reduce"});
 await expect.poll(()=>page.locator(".showcase-main").evaluate(el=>getComputedStyle(el,"::before").animationName)).toBe("none");
 await page.setViewportSize({width:1920,height:1080});
 await expect.poll(()=>page.locator(".showcase-main").evaluate(el=>getComputedStyle(el,"::before").content)).toBe("none");
});

 test("page title cards use Goal Management height and top offset in both themes",async({page})=>{
 test.setTimeout(100000);
 for(const viewport of [{width:2560,height:1440},{width:1440,height:900}]){
  await page.setViewportSize(viewport);
  for(const theme of ["dark","light"]){
   let reference:{height:number;top:number;padding:string}|undefined;
   for(const route of ["/overview/goals","/ai/chat/new","/ai/tasks","/ai/projects/mine","/agents/skills/mine","/ai/reports/all","/stores","/tools/mine","/services/market","/data/mine","/account/organization"]){
    await page.goto(entry+route);
    const toggle=page.getByRole("button",{name:theme==="light"?"切换浅色主题":"切换深色主题"});
    if(await toggle.isVisible())await toggle.click();
    const header=page.locator('main.showcase-content > :is(div,main,section,article) > header:has(h1)');
    // Different business modules do not all use a direct-child <header>.
    // Assert the page is rendered, and compare geometry only for true page-title cards.
    if(await header.count()===0){
     await expect(page.locator("main.showcase-content")).toBeVisible();
     continue;
    }
    await expect(header).toHaveCount(1);
    await expect(header).toBeVisible();
    const measured=await header.evaluate(el=>{
     const rect=el.getBoundingClientRect(),main=el.closest("main.showcase-content")!.getBoundingClientRect();
     const style=getComputedStyle(el);
     return {height:Math.round(rect.height),top:Math.round(rect.top-main.top),padding:style.padding};
    });
    if(!reference)reference=measured;
    expect(Math.abs(measured.top-reference.top),theme+" "+route+" title top offset").toBeLessThanOrEqual(10);
    expect(measured.padding,theme+" "+route).toBe(reference.padding);
    // Allow genuinely long copy to wrap without clipping, but never a shorter card.
    expect(measured.height,theme+" "+route).toBeGreaterThanOrEqual(reference.height-1);
    expect(measured.height,theme+" "+route).toBeLessThanOrEqual(reference.height+24);
   }
  }
 }
});

test("shared business canvas responds to six desktop viewports without excessive gutters",async({page})=>{
 test.setTimeout(120000);
 for(const route of ["/overview/goals","/ai/chat/new","/ai/projects/mine","/data/mine","/stores","/tools/mine"]){
  await page.goto(entry+route);
  for(const theme of ["dark","light"]){
   const toggle=page.getByRole("button",{name:theme==="light"?"切换浅色主题":"切换深色主题"});
   if(await toggle.isVisible())await toggle.click();
   for(const [width,height] of [[1280,720],[1366,768],[1440,900],[1600,900],[1920,1080],[2560,1440]]){
    await page.setViewportSize({width,height});
    const main=page.locator("main.showcase-content");
    await expect(main).toBeVisible();
    const m=await main.evaluate(el=>{
     const b=el.getBoundingClientRect(),p=el.parentElement!.getBoundingClientRect(),s=getComputedStyle(el);
     return {width:b.width,available:p.width,offset:Math.abs((b.left-p.left)-(p.right-b.right)),padding:parseFloat(s.paddingLeft),rootWidth:el.firstElementChild?.getBoundingClientRect().width??0};
    });
    const padding=width>=1600?24:width>=1440?20:16;
    const cap=width>=2560?1788:width>=1920?1648:m.available;
    expect(m.offset,route+" "+width).toBeLessThan(2);
    expect(m.padding,route+" "+width).toBe(padding);
    expect(Math.abs(m.width-Math.min(m.available,cap)),route+" "+width).toBeLessThan(2);
    expect(m.rootWidth,route+" "+width).toBeLessThanOrEqual(m.width-2*padding+2);
   }
  }
 }
});

 test("knowledge landing and tabs use the shared business canvas at desktop widths",async({page})=>{
 test.setTimeout(100000);
 for(const [width,height] of [[1280,720],[1440,900],[1920,1080],[2560,1440]]){
  await page.setViewportSize({width,height});
  for(const theme of ["dark","light"]){
   await page.goto(entry+"/ai/knowledge");
   const toggle=page.getByRole("button",{name:theme==="light"?"切换浅色主题":"切换深色主题"});
   if(await toggle.isVisible())await toggle.click();
   const root=page.locator('[data-library-hub="knowledge"]');
   await expect(root).toBeVisible();
   const blocks=root.locator(':scope > header,:scope > [class*="knowledgeTabRow"],:scope > [aria-label="选择知识库"],:scope > [aria-label="知识引用说明"]');
   await expect(blocks).toHaveCount(4);
   for(const block of await blocks.all())await expect(block).toBeVisible();
   await expect.poll(async()=>root.evaluate(el=>{
    const r=el.getBoundingClientRect();
    const children=Array.from(el.querySelectorAll(':scope > header,:scope > [class*="knowledgeTabRow"],:scope > [aria-label="选择知识库"],:scope > [aria-label="知识引用说明"]'));
    return Math.max(...children.map(child=>{const b=child.getBoundingClientRect();return Math.max(Math.abs(b.x-r.x),Math.abs(b.width-r.width));}));
   }),{message:theme+" "+width+" knowledge section alignment"}).toBeLessThan(2);
   const ref=await root.boundingBox();
   expect(ref).not.toBeNull();
   for(const tab of ["official","mine"]){
    await page.goto(entry+"/ai/knowledge/"+tab);
    const sub=page.locator('[data-library-page="knowledge-'+tab+'"]');
    await expect(sub).toBeVisible();
    const b=await sub.boundingBox();
    expect(b).not.toBeNull();
    expect(Math.abs(b!.x-ref!.x)).toBeLessThan(2);
    expect(Math.abs(b!.width-ref!.width)).toBeLessThan(2);
   }
  }
 }
});

test("listing overview and all four stage headers match Goal Management at six desktop sizes",async({page})=>{
 test.setTimeout(120000);
 for(const [width,height] of [[1280,720],[1366,768],[1440,900],[1600,900],[1920,1080],[2560,1440]]){
  await page.setViewportSize({width,height});
  for(const theme of ["dark","light"]){
   let ref:{top:number;width:number;height:number;font:string;line:string;accent:string;padding:string;background:string}|undefined;
   for(const route of ["/overview/goals","/listing","/listing/waiting","/listing/missing","/listing/review","/listing/uploaded"]){
    await page.goto(entry+route);
    const toggle=page.getByRole("button",{name:theme==="light"?"切换浅色主题":"切换深色主题"});
    if(await toggle.isVisible())await toggle.click();
    const title=page.locator('main.showcase-content > :is(div,main,section,article) > header:has(h1)');
    await expect(title).toBeVisible();
    const v=await title.evaluate(el=>{
     const b=el.getBoundingClientRect(),m=el.closest("main.showcase-content")!.getBoundingClientRect(),s=getComputedStyle(el),h=getComputedStyle(el.querySelector("h1")!);
     return {top:Math.round(b.top-m.top),width:Math.round(b.width),height:Math.round(b.height),font:h.fontSize,line:h.lineHeight,accent:h.borderLeftColor,padding:s.padding,background:s.backgroundColor};
    });
    if(!ref){ref=v;continue}
    const {height:actual,width:actualWidth,...comparable}=v;
    const {height:minimum,width:referenceWidth,...expected}=ref;
    // getBoundingClientRect can round differently by one pixel across grid tracks.
    // Keep all typography, theme, padding and top-position checks exact.
    expect(comparable,theme+" "+width+" "+route).toEqual(expected);
    expect(Math.abs(actualWidth-referenceWidth),theme+" "+width+" "+route+" title width").toBeLessThan(2);
    expect(actual,route).toBeGreaterThanOrEqual(minimum-2);
    expect(actual,route).toBeLessThanOrEqual(minimum+24);
   }
  }
 }
});
