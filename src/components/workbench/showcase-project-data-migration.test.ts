import {beforeEach,describe,expect,it} from "vitest";
import {demoProjectScenarios,completedProjectScenario,readPreviewProjects,upgradeLegacyDemoProjects,projectTaskFingerprint,demoProjectTasks,summarizeProjectWorkflow,type PreviewProject} from "./showcase-project-data";

const org="SM-ENT-000001",member="admin";
const key="shuomi-preview-projects-clean-v1:"+encodeURIComponent(org)+":"+encodeURIComponent(member);
beforeEach(()=>sessionStorage.clear());

describe("saved demo project upgrades",()=>{
 it("preserves a user's real resource references, name and milestone while replacing stale fixture placeholders",()=>{
  const fixture=demoProjectScenarios.find(p=>p.id==="demo-project-pod-images")!;
  const original:PreviewProject={...fixture,name:"我自己改过的POD名称",milestone:"手动制定的检查阶段",links:[...(fixture.links??[]),
   {kind:"batch",id:"real-batch",label:"我的实际商品批次",status:"演示可引用",path:"/workbench/data/mine"},
   {kind:"store",id:"real-store",label:"实际店铺",status:"演示可引用",path:"/workbench/stores"}]};
  sessionStorage.setItem(key,JSON.stringify([original]));
  expect(upgradeLegacyDemoProjects(org,member)).toBe(1);
  const updated=readPreviewProjects(org,member)[0];
  expect(updated.name).toBe(original.name);
  expect(updated.milestone).toBe(original.milestone);
  expect(updated.links?.some(l=>l.id==="real-batch")).toBe(true);
  expect(updated.links?.some(l=>l.id==="real-store")).toBe(true);
  expect(updated.links?.some(l=>l.id==="pod-apparel-demo")).toBe(false);
  expect(updated.links?.some(l=>l.id==="pod-target")).toBe(false);
  expect(upgradeLegacyDemoProjects(org,member)).toBe(0);
 });
 it("backfills only the explicitly completed demonstration with simulated acceptance",()=>{
  sessionStorage.setItem(key,JSON.stringify([completedProjectScenario]));
  upgradeLegacyDemoProjects(org,member);
  const project=readPreviewProjects(org,member)[0];
  expect(project.finalAcceptance?.conclusion).toContain("模拟验收");
  expect(project.finalAcceptance?.taskFingerprint).toBe(projectTaskFingerprint(demoProjectTasks.filter(t=>t.projectId===project.id)));
  expect(summarizeProjectWorkflow(project,demoProjectTasks.filter(t=>t.projectId===project.id)).status).toBe("已完成");
 });
 it("leaves custom user projects and archived histories intact",()=>{
  const custom:PreviewProject={...completedProjectScenario,id:"custom-user-project",name:"实际用户项目",finalAcceptance:undefined};
  const archived=demoProjectScenarios.find(p=>p.status==="已归档")!;
  sessionStorage.setItem(key,JSON.stringify([custom,archived]));
  upgradeLegacyDemoProjects(org,member);
  const [saved,history]=readPreviewProjects(org,member);
  expect(saved).toEqual(custom);
  expect(history.status).toBe("已归档");
 });
});
