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
vi.mock("./showcase-knowledge-groups",()=>({readKnowledgeState:()=>({items:[{id:"known-1",name:"平台规则",description:"测试知识",version:1},{id:"known-history",name:"最新规则",description:"新正文V3",version:3,versions:[{version:2,name:"旧规则V2",description:"锁定的旧正文V2"}]}]})}));
vi.mock("./showcase-skill-library",()=>({readPersonalPreviewSkills:()=>[{id:"skill-1",name:"测试技能",description:"测试步骤",version:1}],readEnabledPreviewSkills:()=>["商品标题整理"],officialSkills:[["商品标题整理","标题整理流程"]]}));
vi.mock("./showcase-report-center",()=>({readPreviewReports:()=>({reports:[{id:"report-1",title:"测试报告",summary:"测试结论",version:1}]})}));
vi.mock("./store-binding-demo",async importOriginal=>({...await importOriginal<typeof import("./store-binding-demo")>(),readDemoStoreBindings:()=>["SIM-ADMIN-01","SIM-ADMIN-02"].map(id=>({id,name:id,ownerMemberId:"admin",platformStoreId:id,serviceExpiresAt:"2099-01-01"}))}));
vi.mock("./chat-resource-catalog",async importOriginal=>({...await importOriginal<typeof import("./chat-resource-catalog")>(),readChatResourceCatalog:()=>[
 {id:"known-1",kind:"knowledge",name:"平台规则",available:true,capability:"read"},
 {id:"known-history@V2",kind:"knowledge",name:"旧规则",available:true,capability:"read"},
 {id:"skill-1",kind:"skill",name:"自建技能",available:true,capability:"read"},
 {id:"report-1",kind:"report",name:"测试报告",available:true,capability:"read"}
]}));
vi.mock("./project-business-source",()=>({readBusinessSourceRecords:()=>[]}));
import {confirmPlannedProject,suggestStageResourceIds,freezeLinkedResourceSnapshots} from "./project-execution-plan";
beforeEach(()=>{
 store.projects=[{id:"p1",name:"测试项目",status:"待确认",started:false,scope:"SHEIN美国站",
  links:[{kind:"store",id:"SIM-ADMIN-01",status:"演示可引用"},{kind:"knowledge",id:"known-1",status:"演示可引用"}],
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
  expect(store.tasks[0].resourceSnapshots).toEqual([expect.objectContaining({id:"known-1",version:1,description:"测试知识"})]);
  expect(store.projects[0].started).toBe(true);
  expect(store.projects[0].startedAt).toEqual(expect.any(Number));
  const again=confirmPlannedProject("org","admin","p1");
  expect(again.ok).toBe(false);
  expect(store.tasks).toHaveLength(3);
 });
 it("preserves individually selected shop and knowledge on each planned task without running it",()=>{
  const project=store.projects[0] as {stages:Array<Record<string,unknown>>;links:Array<Record<string,unknown>>};
  project.links.push({kind:"store",id:"SIM-ADMIN-02",status:"演示可引用"},{kind:"skill",id:"skill-1",status:"演示可引用"},{kind:"report",id:"report-1",status:"演示可引用"});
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
 it("refuses a missing pinned resource without creating tasks",()=>{
  (store.projects[0].links as Array<Record<string,unknown>>)[1].version="V99";
  expect(confirmPlannedProject("org","admin","p1").ok).toBe(false);
  expect(store.tasks).toHaveLength(0);
 });
 it("freezes exactly the historical version chosen in Chat, not the current document",()=>{
  const project=store.projects[0] as {links:Array<Record<string,unknown>>;stages:Array<Record<string,unknown>>};
  store.projects[0].storeScope="none";
  project.links=[{kind:"knowledge",id:"known-history@V2",resourceType:"knowledge-history",version:"V2",status:"演示可引用"}];
  project.stages[0].resourceIds=["known-history@V2"];
  expect(confirmPlannedProject("org","admin","p1").ok).toBe(true);
  expect(store.tasks[0].resourceSnapshots).toEqual([{kind:"knowledge",id:"known-history@V2",name:"旧规则V2",version:2,description:"锁定的旧正文V2",definition:undefined}]);
 });
 it("fails closed when a historical resource ID references a nonexistent version",()=>{
  const project=store.projects[0] as {links:Array<Record<string,unknown>>};
  project.links=[{kind:"knowledge",id:"known-history@V99",resourceType:"knowledge-history",version:"V99"}];
  expect(confirmPlannedProject("org","admin","p1").ok).toBe(false);
  expect(store.tasks).toHaveLength(0);
 });
 it("freezes independent Chat task and schedule references to the exact selected version",()=>{
  const links=[{kind:"knowledge" as const,id:"known-history@V2",label:"旧规则V2",version:"V2",status:"演示可引用" as const}];
  const result=freezeLinkedResourceSnapshots("org","admin",links);
  expect(result.missing).toEqual([]);
  expect(result.snapshots).toEqual([expect.objectContaining({id:"known-history@V2",version:2,description:"锁定的旧正文V2"})]);
 });
 it("refuses archived or missing historical versions instead of silently using current content",()=>{
  const result=freezeLinkedResourceSnapshots("org","admin",[{kind:"knowledge",id:"known-history@V99",label:"未知版本",version:"V99",status:"演示可引用"}]);
  expect(result.snapshots).toEqual([]);
  expect(result.missing).toEqual(["未知版本 · V99"]);
 });
 it("preflights direct confirmation even without journal flags",()=>{
  const draft=store.projects[0];
  draft.links=[];draft.storeScope="required";
  expect(confirmPlannedProject("org","admin","p1").ok).toBe(false);
  draft.storeScope="none";
  for(const lifecycle of ["paused","stopped"]){
   draft.lifecycle=lifecycle;
   expect(confirmPlannedProject("org","admin","p1").ok).toBe(false);
  }
  expect(store.tasks).toEqual([]);
 });
 it("freezes exact predecessor task ID for typed outputs",()=>{
  const draft=store.projects[0],stages=draft.stages as Array<Record<string,unknown>>;
  draft.links=[];draft.storeScope="none";
  stages[0].output="product-facts";stages[0].expectedOutcome="商品资料";
  stages[1].output="title-drafts";
  expect(confirmPlannedProject("org","admin","p1").ok).toBe(true);
  expect(store.tasks[0]).toMatchObject({id:"project-step:p1:1",projectOutput:"product-facts",expectedOutcome:"商品资料"});
  expect(store.tasks[1]).toMatchObject({previousOutputTaskId:"project-step:p1:1",projectOutput:"title-drafts"});
  expect(store.tasks[2]).toMatchObject({previousOutputTaskId:"project-step:p1:2"});
 });
 it("does not restart a completed historical project without a started flag",()=>{
  store.projects[0].status="已完成";
  delete store.projects[0].started;
  const original=structuredClone(store.projects[0]);
  expect(confirmPlannedProject("org","admin","p1").ok).toBe(false);
  expect(store.tasks).toEqual([]);
  expect(store.projects[0]).toEqual(original);
 });
 it("requires an AI plan with explicit steps and refuses archived projects",()=>{
  store.projects[0].stages=[];
  expect(confirmPlannedProject("org","admin","p1").ok).toBe(false);
  store.projects[0].status="已归档";
  expect(confirmPlannedProject("org","admin","p1").ok).toBe(false);
  expect(store.tasks).toHaveLength(0);
 });
});

describe("project stage input resource suggestions",()=>{
 const resources=[
  {id:"k1",kind:"knowledge",label:"平台刊登规则"},
  {id:"s-title",kind:"skill",label:"亚马逊高质量标题技能"},
  {id:"s-image",kind:"skill",label:"亚马逊高转化轮播图技能"},
  {id:"r1",kind:"report",label:"美国市场报告"},
  {id:"store1",kind:"store",label:"管理员店铺01"},
  {id:"data1",kind:"data",label:"采集批次"}
 ];
 it("uses only title resources for a title step",()=>{
  expect(suggestStageResourceIds({title:"优化商品标题",detail:"引用标题技能与商品数据"},resources)).toEqual(["s-title","data1"]);
 });
 it("does not treat all project-wide references as each stage input",()=>{
  expect(suggestStageResourceIds({title:"编排轮播主图",detail:"规划图片展示"},resources)).toEqual(["s-image"]);
 });
 it("selects source records for submission and distinguishes reference from output reports",()=>{
  expect(suggestStageResourceIds({title:"店铺刊登审核",detail:"核对规则后提交"},resources)).toEqual(["k1","store1"]);
  expect(suggestStageResourceIds({title:"生成最终报告",detail:"产出项目总结"},resources)).toEqual([]);
  expect(suggestStageResourceIds({title:"分析已有报告",detail:"引用报告形成结论"},resources)).toEqual(["r1"]);
  expect(suggestStageResourceIds({title:"分析已有报告",detail:"引用报告并核对商品数据"},resources)).toEqual(["r1","data1"]);
  expect(suggestStageResourceIds({title:"分析趋势",detail:"形成结论"},resources)).toEqual(["data1"]);
 });
});

it("freezes enabled official skills at their supported version",()=>{expect(freezeLinkedResourceSnapshots("org","admin",[{kind:"skill",id:"official:商品标题整理",label:"商品标题整理",version:"V1",status:"演示可引用"}])).toMatchObject({missing:[],snapshots:[{kind:"skill",id:"official:商品标题整理",version:1}]});});
