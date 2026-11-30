import {beforeEach,describe,expect,it,vi} from "vitest";
const store=vi.hoisted(()=>({
 projects:[] as Array<Record<string,unknown>>,
 tasks:[] as Array<Record<string,unknown>>
}));
vi.mock("./showcase-project-data",()=>({
 readPreviewProjects:()=>store.projects,
 savePreviewProject:(p:Record<string,unknown>)=>{store.projects=store.projects.map(x=>x.id===p.id?p:x);return p}
}));
vi.mock("./showcase-task-center",()=>({
 readShowcaseTaskCenterTasks:()=>store.tasks,
 saveShowcaseTaskCenterTasks:(_org:string,_member:string,tasks:Array<Record<string,unknown>>)=>{store.tasks=tasks}
}));
import {confirmPlannedProject} from "./project-execution-plan";
beforeEach(()=>{
 store.projects=[{id:"p1",name:"测试项目",status:"待确认",started:false,scope:"SHEIN美国站",
  links:[{kind:"store",id:"SIM-ADMIN-01"},{kind:"knowledge",id:"known-1"}],
  stages:[
   {title:"核对店铺",detail:"查看授权",state:"待开始"},
   {title:"商品优化",detail:"调用原业务记录",state:"待开始"},
   {title:"效果复盘",detail:"形成报告",state:"待开始"}
  ]}];
 store.tasks=[];
});
describe("AI project plan confirmation",()=>{
 it("creates every planned task in order and freezes store and resource references",()=>{
  const result=confirmPlannedProject("org","admin","p1");
  expect(result.ok).toBe(true);
  expect(store.tasks).toHaveLength(3);
  expect(store.tasks.map(t=>t.sequence)).toEqual([1,2,3]);
  expect(store.tasks.map(t=>t.name)).toEqual(["核对店铺","商品优化","效果复盘"]);
  expect(store.tasks.every(t=>t.state==="pending")).toBe(true);
  expect(store.tasks[0].storeIds).toEqual(["SIM-ADMIN-01"]);
  expect(store.tasks[0].resourceIds).toEqual(["known-1"]);
  expect(store.projects[0].started).toBe(true);
  const again=confirmPlannedProject("org","admin","p1");
  expect(again.ok).toBe(false);
  expect(store.tasks).toHaveLength(3);
 });
 it("preserves individually selected shop and knowledge on each planned task without running it",()=>{
  const project=store.projects[0] as {stages:Array<Record<string,unknown>>;links:Array<Record<string,unknown>>};
  project.links.push({kind:"store",id:"SIM-ADMIN-02"},{kind:"skill",id:"skill-1"},{kind:"report",id:"report-1"});
  project.stages[0].resourceIds=["SIM-ADMIN-02","known-1"];
  project.stages[1].resourceIds=["SIM-ADMIN-01","skill-1"];
  project.stages[2].resourceIds=["report-1"];
  expect(store.tasks).toHaveLength(0);
  const result=confirmPlannedProject("org","admin","p1");
  expect(result.ok).toBe(true);
  expect(store.tasks.map(t=>t.storeIds)).toEqual([["SIM-ADMIN-02"],["SIM-ADMIN-01"],[]]);
  expect(store.tasks.map(t=>t.resourceIds)).toEqual([["known-1"],["skill-1"],["report-1"]]);
  expect(store.tasks.every(t=>t.state==="pending")).toBe(true);
 });
 it.each([["美国站杯子选品研究","cups-project"],["杯子品牌调研","cups-project"],["亚马逊美国站T恤商品优化","amazon-project"],["普通店铺复盘",undefined]] as const)("preserves the typed demo scenario for %s", (goal,scenario)=>{
  store.projects[0].goal=goal;
  expect(confirmPlannedProject("org","admin","p1").ok).toBe(true);
  expect(store.tasks).toHaveLength(3);
  expect(store.tasks.map(t=>t.demoScenario)).toEqual([scenario,scenario,scenario]);
  expect(store.tasks.every(t=>t.state==="pending")).toBe(true);
 });
 it("requires an AI plan with explicit steps and refuses archived projects",()=>{
  store.projects[0].stages=[];
  expect(confirmPlannedProject("org","admin","p1").ok).toBe(false);
  store.projects[0].status="已归档";
  expect(confirmPlannedProject("org","admin","p1").ok).toBe(false);
  expect(store.tasks).toHaveLength(0);
 });
});
