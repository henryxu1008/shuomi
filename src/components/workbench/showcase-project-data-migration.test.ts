import {afterEach,beforeEach,describe,expect,it} from "vitest";
import {readPreviewProjects,ensureProjectDemoWorkspace,upgradeLegacyDemoProjects,createPreviewProject} from "./showcase-project-data";
import {ensureRebuiltDemoSuite,rebuiltSuiteKey} from "./showcase-suite-reset-2026";
const org="SM-ENT-000001",member="admin",key="shuomi-preview-projects-clean-v1:"+org+":"+member;
beforeEach(()=>{sessionStorage.clear();localStorage.setItem("shuomi:workbench-test-fixtures-v12","done");});
afterEach(()=>localStorage.removeItem("shuomi:workbench-test-fixtures-v12"));
describe("legacy showcase migration after explicitly requested clean rebuild",()=>{
 it("clears old projects once and never re-injects the prior fixtures",()=>{
  sessionStorage.setItem(key,JSON.stringify([{id:"demo-project-pod-images",name:"旧POD"}]));
  expect(ensureRebuiltDemoSuite(org,member)).toBe(true);
  expect(upgradeLegacyDemoProjects(org,member)).toBe(0);
  expect(ensureProjectDemoWorkspace(org,member)).toBe(false);
  const projects=readPreviewProjects(org,member);
  expect(projects.map(p=>p.id).sort()).toEqual(["evaluating","errors","pod","growth","paused","stopped","finished","archived"].map(x=>"suite-review-project-"+x).sort());
  expect(sessionStorage.getItem(rebuiltSuiteKey(org,member))).toBe("done");
 });
 it("does not delete new user-created projects on subsequent visits",()=>{
  ensureRebuiltDemoSuite(org,member);
  const added=createPreviewProject({name:"我的新项目",goal:"用户真实的新工作",scope:"美国站",resources:[]},org,member);
  expect(ensureRebuiltDemoSuite(org,member)).toBe(false);
  expect(readPreviewProjects(org,member).some(p=>p.id===added.id)).toBe(true);
 });
});
