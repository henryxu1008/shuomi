import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
const stores=vi.hoisted(()=>[
 {id:"SIM-ADMIN-01",name:"管理员演示店铺01",ownerMemberId:"admin",platform:"SHEIN",region:"美国站",platformStoreId:"SIM-1",archived:false},
 {id:"SIM-ADMIN-02",name:"管理员演示店铺02",ownerMemberId:"admin",platform:"SHEIN",region:"加拿大站",platformStoreId:"SIM-2",archived:false},
 {id:"SIM-ADMIN-03",name:"管理员演示店铺03",ownerMemberId:"admin",platform:"SHEIN",region:"英国站",platformStoreId:"SIM-3",archived:false}
]);
vi.mock("./store-binding-demo",()=>({readDemoStoreBindings:()=>stores,demoStoreServiceActive:()=>true}));
vi.mock("./showcase-collection-batches",()=>({readDemoCollectionBatches:()=>[{id:"SIM-SDS-POD-TWO-20261126",name:"POD 服装演示批次",products:[{id:"tee"}]}]}));
import {ensureRebuiltDemoSuite,rebuiltSuiteKey,ensureCleanProjectTaskWorkspace,repairLegacyIndependentArchive,clearLegacyAIShowcaseOnce} from "./showcase-suite-reset-2026";
import {activeChatKey,chatHistoryKey} from "./showcase-chat-history";
import {eightBackupKey,eightResetKey,restoreAdminEightSuiteSnapshot,prepareAdminEmptyWorkspaceOnce,EMPTY_BACKUP_PREFIX,EMPTY_WORKSPACE_PREFIX,WORKBENCH_FIXTURE_OPT_IN} from "./admin-eight-project-workspace";
const org="SM-ENT-000001",member="admin",scope=org+":"+member;
const load=(key:string)=>JSON.parse(sessionStorage.getItem(key)??"null");
beforeEach(()=>{sessionStorage.clear();localStorage.setItem(WORKBENCH_FIXTURE_OPT_IN,"done");localStorage.removeItem(eightBackupKey(org,member));localStorage.removeItem(eightResetKey(org,member));});
describe("eight-project acceptance suite",()=>{
 it("backs up and resets five admin workspace domains then seeds eight source-checked projects",()=>{
  sessionStorage.setItem("shuomi-preview-projects-clean-v1:"+scope,'[{"id":"suite-review-project-old"}]');
  localStorage.setItem(activeChatKey(org,member),'{"messages":[{"text":"old-message"}]}');
  localStorage.setItem(chatHistoryKey("other","member"),'[{"id":"other-history"}]');
  sessionStorage.setItem("shuomi-five-module-approved-clean-v7:"+scope,"done");
  sessionStorage.setItem("shuomi-task-center-clean-v1:"+scope,'[{"id":"suite-review-task-old"}]');
  sessionStorage.setItem("shuomi-showcase-knowledge-groups-clean-v1:"+scope,'{"items":[{"id":"suite-review-knowledge-old"}]}');
  sessionStorage.setItem("shuomi-preview-personal-skills-clean-v1",'[{"id":"suite-review-skill-old"}]');
  sessionStorage.setItem("shuomi-reports-clean-v1:"+scope,'{"reports":[{"id":"suite-review-report-old"}]}');
  sessionStorage.setItem("shuomi:store-product-snapshot-demo:v1:"+org+":SIM-ADMIN-01","untouched");
  sessionStorage.setItem("shuomi-preview-project-groups-clean-v1",'["shared-group-not-tenant-scoped"]');
  expect(ensureRebuiltDemoSuite(org,member)).toBe(true);
  const projects=load("shuomi-preview-projects-clean-v1:"+scope);
  const tasks=load("shuomi-task-center-clean-v1:"+scope);
  const knowledge=load("shuomi-showcase-knowledge-groups-clean-v1:"+scope);
  const skills=load("shuomi-preview-personal-skills-clean-v1");
  const reports=load("shuomi-reports-clean-v1:"+scope).reports;
  expect(projects).toHaveLength(8);
  expect(tasks).toHaveLength(23);
   expect(tasks.every((t:{executionSteps?:Array<{id:string;state:string}>})=>Array.isArray(t.executionSteps)&&t.executionSteps.length>0)).toBe(true);
   expect(tasks.filter((t:{state:string})=>t.state==="completed").every((t:{executionSteps:Array<{state:string;logs?:unknown[];result?:string}>})=>t.executionSteps.every(step=>step.state==="completed"&&(Boolean(step.result)||Boolean(step.logs?.length))))).toBe(true);
   expect(tasks.every((t:{businessPath?:string})=>!t.businessPath)).toBe(true);
   expect(projects.find((p:{id:string})=>p.id==="suite-review-project-paused")?.lifecycle).toBe("paused");
   expect(projects.find((p:{id:string})=>p.id==="suite-review-project-stopped")?.lifecycle).toBe("stopped");
  expect(knowledge.items).toHaveLength(5);
  expect(knowledge.items[0]).toMatchObject({version:1});
  expect(knowledge.items[0].versions??[]).toHaveLength(0);
  expect(tasks.find((t:{id:string})=>t.id==="suite-review-task-pod-1")?.resourceSnapshots).toEqual(expect.arrayContaining([expect.objectContaining({kind:"knowledge",version:1}),expect.objectContaining({kind:"skill",version:1})]));
  expect(tasks.find((t:{id:string})=>t.id==="suite-review-independent-revision")).toMatchObject({state:"revision"});
  expect(tasks.find((t:{id:string})=>t.id==="suite-review-independent-archived")).toMatchObject({state:"completed",archivedAt:expect.any(Number)});
  expect(tasks.find((t:{id:string})=>t.id==="suite-review-independent-scheduled")).toMatchObject({state:"scheduled",paused:true});
  expect(skills).toHaveLength(5);
  expect(reports).toHaveLength(4);
  expect(new Set(projects.map((p:{status:string})=>p.status))).toEqual(new Set(["待确认","进行中","已完成","已归档"]));
  expect(["pending","completed","scheduled","revision"].every(value=>tasks.some((t:{state:string})=>t.state===value))).toBe(true);
  expect(tasks.filter((t:{state:string})=>t.state==="scheduled").every((t:{paused?:boolean})=>t.paused===true)).toBe(true);
  expect(projects.every((p:{id:string;startedAt?:number;started?:boolean})=>p.id==="suite-review-project-evaluating"?!p.started&&p.startedAt===undefined:typeof p.startedAt==="number")).toBe(true);
  const known=new Set([...knowledge.items,...skills,...reports].map((x:{id:string})=>x.id).concat(["SIM-SDS-POD-TWO-20261126"]));
  for(const project of projects){
   const related=tasks.filter((t:{projectId:string})=>t.projectId===project.id);
   expect(related.length).toBeGreaterThanOrEqual(2);
   const store=project.links.find((l:{kind:string})=>l.kind==="store");
   expect(store?.id).toBeTruthy();
   expect(stores.some(s=>s.id===store.id)).toBe(true);
   for(const task of related){
    expect(task.storeIds).toEqual([store.id]);
    expect((task.resourceIds??[]).every((id:string)=>known.has(id))).toBe(true);
    expect((task.resourceIds??[]).every((id:string)=>project.links.some((l:{id:string})=>l.id===id))).toBe(true);
   }
  }
  expect(reports.filter((r:{projectReportRole:string})=>r.projectReportRole==="reference")).toHaveLength(2);
  expect(reports.filter((r:{projectReportRole:string})=>r.projectReportRole==="final")).toHaveLength(2);
  expect(reports.find((r:{projectReportRole:string})=>r.projectReportRole==="reference").projectId).toBeUndefined();
  expect(reports.filter((r:{projectReportRole:string})=>r.projectReportRole==="final").map((r:{projectId:string})=>r.projectId).sort()).toEqual(["suite-review-project-archived","suite-review-project-finished"]);
  expect(projects.find((p:{id:string})=>p.id==="suite-review-project-finished")?.finalAcceptance?.reportIds).toEqual(["suite-review-report-finished"]);
  expect(tasks.filter((t:{projectId:string})=>t.projectId==="suite-review-project-pod").map((t:{state:string})=>t.state)).toEqual(["completed","pending","pending","pending"]);
  expect(tasks.filter((t:{projectId:string})=>t.projectId==="suite-review-project-paused").map((t:{state:string})=>t.state).slice(0,2)).toEqual(["completed","scheduled"]);
  expect(projects.find((p:{id:string;started:boolean;evaluationRequired?:boolean})=>p.id==="suite-review-project-evaluating")).toMatchObject({started:false,evaluationRequired:true});
  const abnormal=projects.find((p:{id:string;evaluationRequired?:boolean})=>p.id==="suite-review-project-errors");
  expect(abnormal).toBeTruthy();
  // The error scenario can be truly "异常" only when a source backs it.
  const anomaly=tasks.find((t:{id:string;state:string;sourceId?:string})=>t.id==="suite-review-task-errors-1");
  expect(anomaly.state==="errors" ? Boolean(anomaly.sourceId) : Boolean(abnormal.evaluationRequired)).toBe(true);
  const backup=JSON.parse(localStorage.getItem(eightBackupKey(org,member))||"null");
  expect(backup).toMatchObject({version:11,org,member});
  expect(backup.entries["shuomi-preview-projects-clean-v1:"+scope]).toContain("suite-review-project-old");
  expect(backup.entries["shuomi-showcase-knowledge-groups-clean-v1:"+scope]).toContain("suite-review-knowledge-old");
  expect(knowledge.items.every((k:{description:string})=>["【适用范围】","【知识正文】","【来源与核验】"].every(x=>k.description.includes(x)))).toBe(true);
  expect(skills.every((k:{description:string})=>["【技能目标】","【执行步骤】","【验收规则】"].every(x=>k.description.includes(x)))).toBe(true);
  expect(reports.every((r:{summary:string})=>["【研究范围与口径】","【数据来源与核验】","【结论与建议】"].every(x=>r.summary.includes(x)))).toBe(true);
  expect(sessionStorage.getItem("shuomi:store-product-snapshot-demo:v1:"+org+":SIM-ADMIN-01")).toBe("untouched");
  expect(sessionStorage.getItem("shuomi-preview-project-groups-clean-v1")).toBe('["shared-group-not-tenant-scoped"]');
  expect(localStorage.getItem(activeChatKey(org,member))).toContain("old-message");
  expect(localStorage.getItem(chatHistoryKey("other","member"))).toBe('[{"id":"other-history"}]');
  expect(JSON.parse(localStorage.getItem(chatHistoryKey(org,member))||"[]")).toHaveLength(2);
 });
 it("captures pre-clean user records in a recoverable backup without keeping them in the clean demo",()=>{
  const userProject={id:"user-project-2026",name:"私人项目",status:"待确认"};
  const userTask={id:"user-task-2026",name:"私人任务",state:"pending"};
  sessionStorage.setItem("shuomi-preview-projects-clean-v1:"+scope,JSON.stringify([userProject,{id:"suite-review-project-old"}]));
  sessionStorage.setItem("shuomi-task-center-clean-v1:"+scope,JSON.stringify([userTask,{id:"suite-review-task-old"}]));
  expect(ensureRebuiltDemoSuite(org,member)).toBe(true);
  expect(load("shuomi-preview-projects-clean-v1:"+scope).some((row:{id:string})=>row.id===userProject.id)).toBe(false);
  expect(load("shuomi-task-center-clean-v1:"+scope).some((row:{id:string})=>row.id===userTask.id)).toBe(false);
  expect(restoreAdminEightSuiteSnapshot("other","member")).toBe(false);
  expect(restoreAdminEightSuiteSnapshot(org,member)).toBe(true);
  expect(load("shuomi-preview-projects-clean-v1:"+scope)).toEqual([userProject,{id:"suite-review-project-old"}]);
  expect(load("shuomi-task-center-clean-v1:"+scope)).toEqual([userTask,{id:"suite-review-task-old"}]);
 });
 it("runs only once and never modifies another tenant or newly created records",()=>{
  expect(ensureRebuiltDemoSuite(org,member)).toBe(true);
  const key="shuomi-preview-projects-clean-v1:"+scope;
  sessionStorage.setItem(key,'[{"id":"user-created-later"}]');
  localStorage.setItem(activeChatKey(org,member),'{"messages":[{"text":"new-chat"}]}');
  expect(ensureRebuiltDemoSuite(org,member)).toBe(false);
  expect(load(key)).toEqual([{id:"user-created-later"}]);
  expect(localStorage.getItem(activeChatKey(org,member))).toContain("new-chat");
  sessionStorage.setItem("shuomi-preview-projects-clean-v1:other:member",'[{"id":"keep"}]');
  expect(ensureRebuiltDemoSuite("other","member")).toBe(false);
  expect(load("shuomi-preview-projects-clean-v1:other:member")).toEqual([{id:"keep"}]);
  expect(sessionStorage.getItem(rebuiltSuiteKey(org,member))).toBe("done");
 });
});
describe("pre-v9 independent archive migration",()=>{
 it("repairs the saved v8 misbinding without resetting the user workspace",()=>{
  const tasksKey="shuomi-task-center-clean-v1:"+scope;
  const legacy={id:"suite-review-independent-archived",name:"英国站绑定身份核验归档",description:"错误来源",
   scope:"通用业务",state:"completed",progress:100,time:"旧演示",archivedAt:125,
   sourceKind:"store",sourceId:"store:SIM-ADMIN-03",sourceStoreId:"SIM-ADMIN-03",
   businessPath:"/workbench/stores?storeId=SIM-ADMIN-03",
   executionSteps:[{id:"legacy-step",state:"completed",sourceId:"store:SIM-ADMIN-03"}]};
  const userTask={id:"user-created-task",name:"用户自建任务",state:"pending"};
  sessionStorage.setItem(eightResetKey(org,member),"done");
  sessionStorage.setItem("shuomi-ai-workbench-verified-reset-v8:"+scope,"done");
  sessionStorage.setItem(rebuiltSuiteKey(org,member),"done");
  sessionStorage.setItem(tasksKey,JSON.stringify([legacy,userTask]));
  sessionStorage.setItem("shuomi-preview-projects-clean-v1:"+scope,JSON.stringify([{id:"user-created-project"}]));
  ensureCleanProjectTaskWorkspace(org,member);
  const tasks=load(tasksKey);
  expect(tasks[0]).toMatchObject({id:legacy.id,name:"历史内容核验记录（已归档任务）",state:"completed",archivedAt:125,
    executionSteps:[{id:legacy.id+":step:1",state:"completed"}]});
  expect(tasks[0].sourceKind).toBeUndefined();
  expect(tasks[0].sourceId).toBeUndefined();
  expect(tasks[0].businessPath).toBeUndefined();
  expect(tasks[0].executionSteps[0].sourceId).toBeUndefined();
  expect(tasks[1]).toEqual(userTask);
  expect(load("shuomi-preview-projects-clean-v1:"+scope)).toEqual([{id:"user-created-project"}]);
  const first=JSON.stringify(tasks);
  ensureCleanProjectTaskWorkspace(org,member);
  expect(sessionStorage.getItem(tasksKey)).toBe(first);
 });
 it("never rewrites a user-modified or non-store archived record",()=>{
  const task={id:"suite-review-independent-archived",name:"我修改过的归档名称",
   scope:"用户项目",state:"completed",time:"历史",sourceKind:"store",sourceId:"store:SIM-ADMIN-03"} as const;
  expect(repairLegacyIndependentArchive(task as import("./showcase-task-center").ShowcaseTask)).toBe(task);
 });
});

describe("approved empty AI showcase migration",()=>{
 it("clears only admin preview records once and suppresses old fixture rebuilding",()=>{
  const marker="shuomi-ai-showcase-empty-v10:"+scope;
  localStorage.removeItem(marker);
  const projectKey="shuomi-preview-projects-clean-v1:"+scope;
  const taskKey="shuomi-task-center-clean-v1:"+scope;
  const storeKey="shuomi:store-product-snapshot-demo:v1:"+org+":SIM-ADMIN-01";
  const otherKey="shuomi-task-center-clean-v1:other:member";
  sessionStorage.setItem(projectKey,'[{"id":"old"}]');
  sessionStorage.setItem(taskKey,'[{"id":"old"}]');
  sessionStorage.setItem(storeKey,"untouched");
  sessionStorage.setItem(otherKey,"untouched");
  localStorage.setItem(chatHistoryKey(org,member),'[{"id":"old-chat"}]');
  localStorage.setItem(activeChatKey(org,member),'{"id":"old"}');
  expect(clearLegacyAIShowcaseOnce("other","member")).toBe(false);
  expect(clearLegacyAIShowcaseOnce(org,member)).toBe(true);
  expect(load(projectKey)).toEqual([]);
  expect(load(taskKey)).toEqual([]);
  expect(load("shuomi-showcase-knowledge-groups-clean-v1:"+scope)).toEqual({groups:[],items:[]});
  expect(load("shuomi-preview-personal-skills-clean-v1")).toEqual([]);
  expect(load("shuomi-reports-clean-v1:"+scope)).toEqual({groups:[],reports:[]});
  expect(localStorage.getItem(chatHistoryKey(org,member))).toBe("[]");
  expect(localStorage.getItem(activeChatKey(org,member))).toBeNull();
  expect(sessionStorage.getItem(storeKey)).toBe("untouched");
  expect(sessionStorage.getItem(otherKey)).toBe("untouched");
  expect(ensureRebuiltDemoSuite(org,member)).toBe(false);
  sessionStorage.setItem(projectKey,'[{"id":"new"}]');
  localStorage.setItem(chatHistoryKey(org,member),'[{"id":"new-chat"}]');
  clearLegacyAIShowcaseOnce(org,member);
  expect(load(projectKey)).toEqual([{id:"new"}]);
  expect(localStorage.getItem(chatHistoryKey(org,member))).toBe('[{"id":"new-chat"}]');
  localStorage.removeItem(marker);
 });
});

afterEach(()=>{localStorage.removeItem(WORKBENCH_FIXTURE_OPT_IN);localStorage.removeItem(EMPTY_BACKUP_PREFIX+scope);localStorage.removeItem(EMPTY_WORKSPACE_PREFIX+scope);});
it("v12 clears only admin data, retains backup and new work, and does not reseed",()=>{
 localStorage.removeItem(WORKBENCH_FIXTURE_OPT_IN);
 const projectKey="shuomi-preview-projects-clean-v1:"+scope;
 const businessKey="shuomi:store-product-snapshot-demo:v1:"+org+":SIM-ADMIN-01";
 const otherKey="shuomi-preview-projects-clean-v1:other:member";
 sessionStorage.setItem(projectKey,'[{"id":"old"}]');sessionStorage.setItem(businessKey,"untouched");sessionStorage.setItem(otherKey,"untouched");
 localStorage.setItem(chatHistoryKey(org,member),'[{"id":"old-chat"}]');localStorage.setItem(activeChatKey(org,member),'{"messages":[]}');
 expect(prepareAdminEmptyWorkspaceOnce("other","member")).toBe(false);
 expect(prepareAdminEmptyWorkspaceOnce(org,member)).toBe(true);
 expect(load(projectKey)).toEqual([]);expect(sessionStorage.getItem(businessKey)).toBe("untouched");expect(sessionStorage.getItem(otherKey)).toBe("untouched");
 expect(localStorage.getItem(chatHistoryKey(org,member))).toBe("[]");expect(localStorage.getItem(activeChatKey(org,member))).toBeNull();
 expect(JSON.parse(localStorage.getItem(EMPTY_BACKUP_PREFIX+scope)!).session[projectKey]).toBe('[{"id":"old"}]');
 sessionStorage.setItem(projectKey,'[{"id":"new"}]');expect(ensureRebuiltDemoSuite(org,member)).toBe(false);expect(load(projectKey)).toEqual([{id:"new"}]);
});
