import {beforeEach,describe,it,expect,vi} from "vitest";
const revisionStore=vi.hoisted(()=>({projects:[] as Array<Record<string,unknown>>,tasks:[] as Array<Record<string,unknown>>}));
vi.mock("./showcase-project-data",()=>({
 readPreviewProjects:()=>revisionStore.projects,
 savePreviewProject:(project:Record<string,unknown>)=>{revisionStore.projects=revisionStore.projects.map(p=>p.id===project.id?project:p)}
}));
vi.mock("./showcase-task-center",()=>({
 readShowcaseTaskCenterTasks:()=>revisionStore.tasks,
 saveShowcaseTaskCenterTasks:(_org:string,_member:string,tasks:Array<Record<string,unknown>>)=>{revisionStore.tasks=tasks}
}));
vi.mock("./showcase-knowledge-groups",()=>({readKnowledgeState:()=>({items:[]})}));
vi.mock("./showcase-skill-library",()=>({readPersonalPreviewSkills:()=>[{id:"skill-1",name:"亚马逊商品标题技能",description:"已核准的V2步骤",version:2}]}));
vi.mock("./showcase-report-center",()=>({readPreviewReports:()=>({reports:[{id:"report-1",title:"美国站调研报告",summary:"冻结的调研结论",version:1}]})}));
import {lockedProjectTask,validateProjectRevision,confirmStartedProjectRevision,type EditableProjectStep} from "./project-plan-revision";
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

describe("started project revision freezes stage-level resource versions",()=>{
 beforeEach(()=>{
  revisionStore.projects=[{id:"project-1",name:"商品优化",status:"进行中",started:true,scope:"SHEIN美国站",links:[
   {kind:"skill",id:"skill-1",label:"亚马逊商品标题技能",status:"演示可引用"},
   {kind:"report",id:"report-1",label:"美国站调研报告",status:"演示可引用"}
  ],resources:[]}];
  revisionStore.tasks=[
   {...base("completed","已完成的批次核对","第一步结果"),sequence:1,resourceSnapshots:[{kind:"skill",id:"previous",name:"旧技能",version:1,description:"不允许覆盖"}]},
   {...base("pending","待处理商品","待补全"),sequence:2,resourceSnapshots:[{kind:"skill",id:"stale",name:"旧版本",version:1,description:"不应沿用"}]}
  ];
 });
 it("replaces stale snapshots on changed pending steps and pins new steps, preserving completed history",()=>{
  const before=revisionStore.tasks[0].resourceSnapshots;
  const result=confirmStartedProjectRevision("org","admin","project-1",[
   {title:"已完成的批次核对",detail:"第一步结果",period:"按顺序"},
   {title:"优化商品标题",detail:"引用标题技能处理商品",period:"按顺序"},
   {title:"分析已有报告",detail:"引用报告形成结论",period:"按顺序"}
  ]);
  expect(result.ok).toBe(true);
  expect(revisionStore.tasks).toHaveLength(3);
  expect(revisionStore.tasks[0].resourceSnapshots).toEqual(before);
  expect(revisionStore.tasks[1].resourceSnapshots).toEqual([expect.objectContaining({id:"skill-1",version:2,description:"已核准的V2步骤"})]);
  expect(revisionStore.tasks[2].resourceSnapshots).toEqual([expect.objectContaining({id:"report-1",version:1,description:"冻结的调研结论"})]);
 });
 it("rejects invalid pinned versions atomically, without changing project or tasks",()=>{
  const project=revisionStore.projects[0];
  project.links=[{kind:"skill",id:"skill-1",label:"亚马逊商品标题技能",version:"V99",status:"演示可引用"}];
  const originalTasks=JSON.stringify(revisionStore.tasks),originalProject=JSON.stringify(revisionStore.projects);
  const result=confirmStartedProjectRevision("org","admin","project-1",[
   {title:"已完成的批次核对",detail:"第一步结果",period:"按顺序"},
   {title:"优化商品标题",detail:"引用标题技能处理商品",period:"按顺序"}
  ]);
  expect(result.ok).toBe(false);
  expect(result.message).toContain("资源版本");
  expect(JSON.stringify(revisionStore.tasks)).toBe(originalTasks);
  expect(JSON.stringify(revisionStore.projects)).toBe(originalProject);
 });
});
