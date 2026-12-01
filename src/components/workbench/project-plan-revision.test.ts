import {describe,it,expect} from "vitest";
import {lockedProjectTask,validateProjectRevision,type EditableProjectStep} from "./project-plan-revision";
import type {ShowcaseTask} from "./showcase-task-center";
const base=(state:ShowcaseTask["state"],name:string,description:string):ShowcaseTask=>({id:name,name,description,state,scope:"演示店铺",time:"演示",projectId:"project-1"});
const tasks=[base("completed","已完成的批次核对","第一步结果"),base("pending","印花审核","第二步待确认"),base("pending","商品上架","第三步待处理")];
const steps:EditableProjectStep[]=tasks.map(t=>({title:t.name,detail:t.description,period:"按顺序"}));
describe("running-project plan revision protections",()=>{
 it("allows modifying later pending steps and appending steps",()=>{
  expect(validateProjectRevision(tasks,[steps[0],{...steps[1],title:"新的印花审核流程"},steps[2],{title:"复盘",detail:"核对结果",period:"按顺序"}])).toBeNull();
 });
 it("refuses to overwrite completed task or remove previous tasks",()=>{
  expect(validateProjectRevision(tasks,[{...steps[0],detail:"重写历史"},...steps.slice(1)])).toContain("已有执行记录");
  expect(validateProjectRevision(tasks,steps.slice(0,2))).toContain("不能删除");
 });
 it("locks active, error, and result-bearing tasks",()=>{
  expect(lockedProjectTask(base("running","执行中","过程"))).toBe(true);
  expect(lockedProjectTask(base("errors","异常","保留证据"))).toBe(true);
  expect(lockedProjectTask({...base("pending","待确认","旧结果"),result:"已有业务回执"})).toBe(true);
  expect(lockedProjectTask(base("pending","待确认","待处理"))).toBe(false);
  expect(lockedProjectTask(base("scheduled","未开始","后续计划"))).toBe(false);
  expect(lockedProjectTask({...base("pending","待执行","已有资源关联"),sourceKind:"listing",sourceId:"test-listing"})).toBe(false);
 });
});
