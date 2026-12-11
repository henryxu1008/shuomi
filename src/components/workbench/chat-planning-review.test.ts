import {describe,expect,it} from "vitest";
import {reviewChatTaskPlan,reviewChatScheduledPlan} from "./chat-planning-review";

const task={planningText:"优化商品标题并提交人工审核",taskDraftSteps:["生成标题","选择已有商品"],matchedTaskNeeds:[],selectedResources:[],selectedStores:[],taskStepOverrides:{}};
const schedule={schedulePlannedSteps:["检查价格"],scheduleTime:"09:00",scheduleFrequency:"weekly",scheduleWeekday:"1",scheduleMonthday:"1",matchedTaskNeeds:[],planningText:"每周检查商品价格",scheduleReviewFingerprint:"revision"};
describe("Chat advisory plan reviews",()=>{
 it("proposes input before generation and human review without changing the original steps",()=>{
  const result=reviewChatTaskPlan(task);
  expect(result.proposed).toEqual(["选择已有商品","生成标题","核对结果并提交人工审核"]);
  expect(result.issues).toHaveLength(2);
  expect(task.taskDraftSteps).toEqual(["生成标题","选择已有商品"]);
 });
 it("reports empty, duplicate and missing resource steps, binding the result to the current draft",()=>{
  const draft={...task,taskDraftSteps:["","生成标题","生成标题"],matchedTaskNeeds:[{name:"商品批次",matched:null,storeReady:false,creatable:false}],selectedResources:["resource"]};
  const result=reviewChatTaskPlan(draft);
  expect(result.issues).toEqual(expect.arrayContaining([expect.stringContaining("尚未填写"),expect.stringContaining("重复"),expect.stringContaining("缺少商品批次")]));
  expect(JSON.parse(result.fingerprint)).toMatchObject({resources:["resource"],steps:draft.taskDraftSteps});
  expect(reviewChatTaskPlan({...draft,selectedResources:["other"]}).fingerprint).not.toBe(result.fingerprint);
 });
 it("accepts available store and resource references",()=>{
  const result=reviewChatTaskPlan({...task,taskDraftSteps:["选择商品","生成标题","人工审核"],matchedTaskNeeds:[{name:"店铺",matched:null,storeReady:true,creatable:false},{name:"技能",matched:{id:"skill"},storeReady:false,creatable:true}]});
  expect(result.issues).toEqual([]);
 });
 it("checks schedule dates, times and missing resources",()=>{
  const result=reviewChatScheduledPlan({...schedule,scheduleTime:"24:00",scheduleWeekday:"7",matchedTaskNeeds:[{name:"数据",matched:null,storeReady:false,creatable:false}]});
  expect(result.issues).toEqual(expect.arrayContaining(["执行时间无效","每周执行日期无效","1 项必要执行资源尚未匹配"]));
  expect(result.suggestion).toBe("保存检查结果与异常并通知用户");
  expect(result.fingerprint).toBe("revision");
  expect(reviewChatScheduledPlan({...schedule,scheduleFrequency:"monthly",scheduleMonthday:"29"}).issues).toContain("每月执行日期无效");
 });
 it("accepts only valid HH:mm times including day boundaries",()=>{
  for(const scheduleTime of ["00:00","09:00","19:59","23:59"]){
   expect(reviewChatScheduledPlan({...schedule,scheduleTime}).issues).not.toContain("执行时间无效");
  }
  for(const scheduleTime of ["24:00","12:60","9:00","09:0","09:00:00","","12:ab"]){
   expect(reviewChatScheduledPlan({...schedule,scheduleTime}).issues).toContain("执行时间无效");
  }
 });
 it("does not duplicate existing result recording or notification steps",()=>{
  expect(reviewChatScheduledPlan({...schedule,schedulePlannedSteps:["检查价格","保存检查结果并通知用户"]})).toEqual({fingerprint:"revision",issues:[],suggestion:null});
 });
});
