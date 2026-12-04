import {describe,it,expect} from "vitest";
import {taskEvaluationIssues,openEvaluationNeed} from "./task-evaluation-gate";
import {bindEvaluationResource} from "./evaluation-resource-repair";
import type {ShowcaseTask,ProjectResourceSnapshot} from "./showcase-task-center";
const snapshot:ProjectResourceSnapshot={id:"old",kind:"skill",name:"旧技能",version:1,description:"历史定义"};
const t:ShowcaseTask={id:"t",name:"任务",scope:"店铺",description:"要求",state:"pending",time:"",resourceIds:["old"],resourceRefs:[{id:"old",kind:"skill"}],resourceSnapshots:[snapshot],executionSteps:[{id:"a",title:"已执行",state:"completed",resourceVersionIds:[{id:"old",kind:"skill",version:1}]},{id:"b",title:"待执行",state:"pending",resourceVersionIds:[{id:"old",kind:"skill",version:1}]}]};
const fresh={id:"new",kind:"skill",name:"新技能",version:"V2",available:true,capability:"invoke" as const};
describe("repair invalid resource references",()=>{
 it("detects unavailable pinned version even when a newer current resource exists",()=>{
  const issues=taskEvaluationIssues(t,[{...fresh,id:"old"}],[],[]);
  expect(issues).toEqual(expect.arrayContaining([expect.objectContaining({key:"version:skill:old"})]));
 });
 it("replaces live reference only and preserves historical completed step",()=>{
  const issue=taskEvaluationIssues(t,[],[],[]).find(i=>i.need?.replaceResourceId==="old");
  expect(issue?.need).toBeDefined();
  const next=bindEvaluationResource(t,issue!.need!,fresh,[{...snapshot,id:"new",version:2,name:"新技能"}]);
  expect(next?.resourceIds).toEqual(["new"]);
  expect(next?.historicalResourceSnapshots).toEqual([snapshot]);
  expect(next?.executionSteps?.[0]).toBe(t.executionSteps?.[0]);
  expect(next?.executionSteps?.[1].resourceVersionIds).toEqual([{id:"new",kind:"skill",version:2}]);
  expect(next?.evaluationRequired).toBe(true);
 });
 it("never changes completed tasks",()=>{
  const need=taskEvaluationIssues(t,[],[],[]).find(i=>i.need)?.need;
  expect(bindEvaluationResource({...t,state:"completed"},need!,fresh,[])).toBeNull();
 });
});

it("resolves a dynamic replacement only while the original issue is open",()=>{
 const key="replace:skill:old";
 expect(openEvaluationNeed(t,key,[],[],[])?.replaceResourceId).toBe("old");
 const need=openEvaluationNeed(t,key,[],[],[])!;
 const next=bindEvaluationResource(t,need,fresh,[{...snapshot,id:"new",version:2,name:"新技能"}])!;
 expect(openEvaluationNeed(next,key,[fresh],[],[])).toBeUndefined();
 expect(openEvaluationNeed({...t,state:"completed"},key,[],[],[])).toBeUndefined();
});

it("adds a newly selected skill version to the relevant unfinished task step",()=>{const need={key:"title",kind:"skill" as const,name:"标题优化",reason:"补齐"};const draft:ShowcaseTask={...t,resourceIds:[],resourceRefs:[],resourceSnapshots:[],evaluationNeeds:[need],executionSteps:[{id:"a",title:"标题优化",state:"pending"},{id:"b",title:"图片制作",state:"pending"}]};const next=bindEvaluationResource(draft,need,{...fresh,name:"标题整理"},[{...snapshot,id:"new",version:2,name:"标题整理"}]);expect(next?.executionSteps?.[0].resourceVersionIds).toEqual([{id:"new",kind:"skill",version:2}]);expect(next?.executionSteps?.[1].resourceVersionIds).toEqual([]);});
