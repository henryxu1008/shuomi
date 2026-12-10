import {expect, test} from "@playwright/test";

const chat="/shuomi/#/workbench/ai/chat/new";
const activeKey="shuomi-chat-outcomes-clean-v1:SM-ENT-000001:admin";

test("natural Chat answer, corrected single task, and exact original message after reload",async({page})=>{
 await page.goto(chat);
 const input=page.getByLabel("描述你的业务目标");
 await input.fill("你好");
 await page.getByRole("button",{name:"发送消息",exact:true}).click();
 await expect(page.getByLabel("聊天记录")).toContainText("我是硕米智能引擎");
 await expect(page.getByLabel("会话内确认任务")).toHaveCount(0);

 const goal="核对待审核商品属性，整理一份缺失资料清单";
 await input.fill(goal);
 await page.getByRole("button",{name:"发送消息",exact:true}).click();
 await page.getByRole("button",{name:"规划多任务项目"}).click();
 await expect(page.getByLabel("项目规划摘要")).toBeVisible();
 await page.getByRole("button",{name:"改为单项任务"}).click();
 await expect(page.getByLabel("任务规划摘要")).toContainText(goal);
 await page.getByRole("button",{name:"确认创建任务",exact:true}).click();
 const link=page.getByRole("link",{name:"查看刚创建的任务"});
 await expect(link).toHaveAttribute("href",/taskId=.+/);
 await expect(page.getByLabel("聊天记录").getByText(goal,{exact:true})).toHaveCount(1);
 const source=await page.evaluate(({activeKey,goal})=>{
   const state=JSON.parse(localStorage.getItem(activeKey)!);
   const message=state.messages.find((row:{role:string;text:string})=>row.role==="user"&&row.text===goal);
   const result=state.messages.find((row:{createdTaskId?:string})=>row.createdTaskId);
   return {conversationId:state.id,messageId:message.id,replySource:result.sourceMessageId,taskId:result.createdTaskId};
 },{activeKey,goal});
 expect(source.replySource).toBe(source.messageId);
 await expect(link).toHaveAttribute("href",new RegExp("taskId="+source.taskId+"$"));
 await page.reload();
 await expect(link).toHaveAttribute("href",new RegExp("taskId="+source.taskId+"$"));
 await link.click();
 await expect(page).toHaveURL(new RegExp("taskId="+source.taskId+"$"));
 const deepLink=chat+"?preview=1&conversationId="+source.conversationId+"&messageId="+source.messageId;
 await page.goto(deepLink);
 await expect(page.locator("#preview-chat-message-"+source.messageId)).toHaveText(new RegExp(goal));
 await expect(link).toHaveAttribute("href",new RegExp("taskId="+source.taskId+"$"));

 await page.goto(chat+"?preview=1&conversationId=missing&messageId="+source.messageId);
 await expect(page.getByText("没有找到当前企业和成员的原会话或消息。不会打开其他会话。")).toBeVisible();
 await expect(link).toHaveCount(0);
});

test("project draft exposes a user-correctable store requirement without claiming execution",async({page})=>{
 await page.goto(chat);
 await page.getByLabel("描述你的业务目标").fill("调研美国站保温杯市场，整理竞品后比较候选并交付清单");
 await page.getByRole("button",{name:"发送消息",exact:true}).click();
 await page.getByRole("button",{name:"规划多任务项目"}).click();
 const scope=page.getByRole("combobox",{name:"项目店铺依赖"});
 await expect(scope).toHaveValue("");
 await scope.selectOption("required");
 await expect(page.getByText("后续执行前需关联有权限的店铺；目前可保存草案。")).toBeVisible();
 await scope.selectOption("none");
 await expect(page.getByText("后续执行前需关联有权限的店铺；目前可保存草案。")).toHaveCount(0);
 await page.getByRole("button",{name:"确认创建项目",exact:true}).click();
 await expect(page.getByLabel("聊天记录")).toContainText("项目尚未启动");
 const projectLink=page.getByRole("link",{name:"查看项目",exact:true});
 await expect(projectLink).toHaveAttribute("href",/projectId=.+/);
 const href=await projectLink.getAttribute("href");
 await page.reload();
 await expect(projectLink).toHaveAttribute("href",href!);
});
