import {beforeEach,describe,expect,it,vi} from "vitest";
const stores=vi.hoisted(()=>[
 {id:"SIM-ADMIN-01",name:"管理员演示店铺01",ownerMemberId:"admin",platform:"SHEIN",region:"美国站",platformStoreId:"SIM-SHEIN-ADMIN-01",status:"已绑定",archived:false},
 {id:"SIM-ADMIN-02",name:"管理员演示店铺02",ownerMemberId:"admin",platform:"SHEIN",region:"加拿大站",platformStoreId:"SIM-SHEIN-ADMIN-02",status:"已绑定",archived:false},
 {id:"SIM-ADMIN-03",name:"管理员演示店铺03",ownerMemberId:"admin",platform:"SHEIN",region:"英国站",platformStoreId:"SIM-SHEIN-ADMIN-03",status:"已绑定",archived:false}
]);
vi.mock("./store-binding-demo",()=>({
 readDemoStoreBindings:()=>stores,
 demoStoreServiceActive:()=>true
}));
vi.mock("./showcase-collection-batches",()=>({
 readDemoCollectionBatches:()=>[{id:"SIM-SDS-POD-TWO-20261126",name:"POD 服装演示批次",products:[{id:"tee-1"}]}]
}));
import {ensureRebuiltDemoSuite,rebuiltSuiteKey} from "./showcase-suite-reset-2026";
const org="SM-ENT-000001",member="admin";
beforeEach(()=>sessionStorage.clear());
describe("requested five-domain rebuild",()=>{
 it("clears legacy five data sets, seeds six connected projects and distinct task execution states",()=>{
  sessionStorage.setItem("shuomi-preview-projects-clean-v1:"+org+":"+member,JSON.stringify([{id:"old-project"}]));
  sessionStorage.setItem("shuomi-task-center-clean-v1:"+org+":"+member,JSON.stringify([{id:"old-task"}]));
  sessionStorage.setItem("shuomi-preview-personal-skills-clean-v1",JSON.stringify([{id:"old-skill"}]));
  sessionStorage.setItem("shuomi-reports-clean-v1:"+org+":"+member,JSON.stringify({reports:[{id:"old-report"}]}));
  sessionStorage.setItem("shuomi-showcase-knowledge-groups-clean-v1:"+org+":"+member,JSON.stringify({items:[{id:"old-knowledge"}]}));
  sessionStorage.setItem("shuomi:store-product-snapshot-demo:v1:"+org+":SIM-ADMIN-01","unaltered");
  expect(ensureRebuiltDemoSuite(org,member)).toBe(true);
  const projects=JSON.parse(sessionStorage.getItem("shuomi-preview-projects-clean-v1:"+org+":"+member)??"[]");
  const tasks=JSON.parse(sessionStorage.getItem("shuomi-task-center-clean-v1:"+org+":"+member)??"[]");
  const skills=JSON.parse(sessionStorage.getItem("shuomi-preview-personal-skills-clean-v1")??"[]");
  const reports=JSON.parse(sessionStorage.getItem("shuomi-reports-clean-v1:"+org+":"+member)??"{}");
  const knowledge=JSON.parse(sessionStorage.getItem("shuomi-showcase-knowledge-groups-clean-v1:"+org+":"+member)??"{}");
  expect(projects).toHaveLength(6);
  expect(new Set(projects.map((p:{status:string})=>p.status))).toEqual(new Set(["进行中","待确认","已完成","已归档"]));
  expect(tasks).toHaveLength(13);
  expect(new Set(tasks.map((task:{state:string})=>task.state))).toEqual(new Set(["pending","running","completed","errors","revision"]));
  expect(skills).toHaveLength(4);
  expect(reports.reports).toHaveLength(5);
  expect(reports.reports.filter((r:{projectReportRole?:string})=>r.projectReportRole==="reference")).toHaveLength(3);
  expect(reports.reports.filter((r:{projectReportRole?:string;projectId?:string})=>r.projectReportRole==="reference").every((r:{projectId?:string})=>!r.projectId)).toBe(true);
  expect(knowledge.items).toHaveLength(4);
  expect(reports.reports.filter((r:{projectReportRole?:string})=>r.projectReportRole==="final").map((r:{projectId:string})=>r.projectId).sort()).toEqual(["suite26-project-archived","suite26-project-finished"]);
  const resourceIds=new Set([...skills,...knowledge.items,...reports.reports].map((x:{id:string})=>x.id));
  for(const project of projects){
   const resources=project.links.filter((link:{kind:string})=>["knowledge","skill","report"].includes(link.kind));
   expect(resources).toHaveLength(3);
   expect(resources.every((link:{id:string})=>resourceIds.has(link.id))).toBe(true);
   expect(project.stages.length).toBeGreaterThan(0);
   const store=project.links.find((link:{kind:string})=>link.kind==="store");
   expect(store?.id).toBeTruthy();
   for(const task of tasks.filter((t:{projectId:string})=>t.projectId===project.id)){
    expect(task.storeIds).toEqual([store.id]);
    const batchIds=project.links.filter((link:{kind:string;id:string})=>link.kind==="batch"&&link.id==="SIM-SDS-POD-TWO-20261126").map((link:{id:string})=>link.id);
    for(const id of task.resourceIds??[]){
     expect(resourceIds.has(id)||batchIds.includes(id)).toBe(true);
     expect(project.links.some((link:{id:string})=>link.id===id)).toBe(true);
    }
    if(project.id==="suite26-project-pod")expect(task.resourceIds).toContain("SIM-SDS-POD-TWO-20261126");
   }
  }
  expect(skills.every((skill:{description:string})=>["【技能目标】","【输入参数与资源】","【执行步骤】","【输出结构】","【验收规则】","【执行边界与异常】"].every(section=>skill.description.includes(section)))).toBe(true);
  expect(reports.reports.every((report:{summary:string})=>["【研究范围与口径】","【数据来源与核验】","【分析结果与证据】","【结论与建议】","【局限与待确认】"].every(section=>report.summary.includes(section)))).toBe(true);

  expect(projects.flatMap((p:{links:Array<{kind:string;id:string}>})=>p.links.filter(l=>l.kind==="store").map(l=>l.id)).every((id:string)=>stores.some(s=>s.id===id))).toBe(true);
  expect(projects.flatMap((p:{links:Array<{kind:string;id:string}>})=>p.links.filter(l=>l.kind==="batch").map(l=>l.id))).toContain("SIM-SDS-POD-TWO-20261126");
  expect(sessionStorage.getItem("shuomi:store-product-snapshot-demo:v1:"+org+":SIM-ADMIN-01")).toBe("unaltered");
  expect(tasks.filter((t:{projectId:string})=>t.projectId==="suite26-project-listing").some((t:{state:string})=>t.state==="errors")).toBe(true);
  expect(projects.find((p:{id:string})=>p.id==="suite26-project-finished")?.finalAcceptance?.conclusion).toContain("不代表");
  expect(tasks.find((t:{id:string})=>t.id==="suite26-task-execution-check")?.state).toBe("running");
  expect(tasks.filter((t:{projectId:string})=>t.projectId==="suite26-project-execution").map((t:{state:string})=>t.state)).toEqual(["running","pending"]);
  expect(projects.find((p:{id:string})=>p.id==="suite26-project-execution")?.status).toBe("进行中");
 });
 it("does not reset the rebuilt user state again, or touch another organization",()=>{
  expect(ensureRebuiltDemoSuite(org,member)).toBe(true);
  const key="shuomi-preview-projects-clean-v1:"+org+":"+member;
  sessionStorage.setItem(key,JSON.stringify([{id:"user-new-project"}]));
  expect(ensureRebuiltDemoSuite(org,member)).toBe(false);
  expect(JSON.parse(sessionStorage.getItem(key)??"[]")[0].id).toBe("user-new-project");
  expect(ensureRebuiltDemoSuite("another-tenant",member)).toBe(false);
  expect(sessionStorage.getItem(rebuiltSuiteKey(org,member))).toBe("done");
 });
});
