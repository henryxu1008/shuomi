import {beforeEach,describe,expect,it} from "vitest";
import {ensureRebuiltDemoSuite,rebuiltSuiteKey} from "./showcase-suite-reset-2026";
const org="SM-ENT-000001",member="admin";
beforeEach(()=>sessionStorage.clear());
const scoped=org+":"+member;
describe("requested empty five-module showcase reset",()=>{
 it("clears project, task, knowledge, skill, report records and associated demo group selections",()=>{
  const before:Record<string,string>={
   ["shuomi-preview-projects-clean-v1:"+scoped]:JSON.stringify([{id:"old-project"}]),
   ["shuomi-task-center-clean-v1:"+scoped]:JSON.stringify([{id:"old-task"}]),
   ["shuomi-task-center-clean-v1"]:JSON.stringify([{id:"unscoped-task"}]),
   ["shuomi-showcase-knowledge-groups-clean-v1:"+scoped]:JSON.stringify({groups:["old"],items:[{id:"old-knowledge"}]}),
   ["shuomi-preview-personal-skills-clean-v1"]:JSON.stringify([{id:"old-skill"}]),
   ["shuomi-preview-enabled-skills-clean-v1"]:JSON.stringify(["old"]),
   ["shuomi-preview-skill-groups-clean-v1:"+scoped]:JSON.stringify({groups:["old"],assignments:{old:"old"}}),
   ["shuomi-reports-clean-v1:"+scoped]:JSON.stringify({groups:["old"],reports:[{id:"old-report"}]}),
   ["shuomi-preview-project-groups-clean-v1"]:JSON.stringify(["old"])
  };
  for(const [key,value] of Object.entries(before))sessionStorage.setItem(key,value);
  const untouched="shuomi:store-product-snapshot-demo:v1:"+org+":SIM-ADMIN-01";
  sessionStorage.setItem(untouched,"keep");
  expect(ensureRebuiltDemoSuite(org,member)).toBe(true);
  expect(JSON.parse(sessionStorage.getItem("shuomi-preview-projects-clean-v1:"+scoped)??"null")).toEqual([]);
  expect(JSON.parse(sessionStorage.getItem("shuomi-task-center-clean-v1:"+scoped)??"null")).toEqual([]);
  expect(sessionStorage.getItem("shuomi-task-center-clean-v1")).toBeNull();
  expect(JSON.parse(sessionStorage.getItem("shuomi-showcase-knowledge-groups-clean-v1:"+scoped)??"null")).toEqual({groups:[],items:[]});
  expect(JSON.parse(sessionStorage.getItem("shuomi-preview-personal-skills-clean-v1")??"null")).toEqual([]);
  expect(JSON.parse(sessionStorage.getItem("shuomi-preview-enabled-skills-clean-v1")??"null")).toEqual([]);
  expect(JSON.parse(sessionStorage.getItem("shuomi-preview-skill-groups-clean-v1:"+scoped)??"null")).toEqual({groups:[],assignments:{}});
  expect(JSON.parse(sessionStorage.getItem("shuomi-reports-clean-v1:"+scoped)??"null")).toEqual({groups:[],reports:[]});
  expect(JSON.parse(sessionStorage.getItem("shuomi-preview-project-groups-clean-v1")??"null")).toEqual([]);
  expect(sessionStorage.getItem(untouched)).toBe("keep");
 });
 it("runs once, preserves subsequent user-created records, and leaves other organizations untouched",()=>{
  expect(ensureRebuiltDemoSuite(org,member)).toBe(true);
  const key="shuomi-preview-projects-clean-v1:"+scoped;
  sessionStorage.setItem(key,JSON.stringify([{id:"user-created-after-reset"}]));
  expect(ensureRebuiltDemoSuite(org,member)).toBe(false);
  expect(JSON.parse(sessionStorage.getItem(key)??"[]")).toEqual([{id:"user-created-after-reset"}]);
  const another="shuomi-preview-projects-clean-v1:other-org:colleague";
  sessionStorage.setItem(another,'[{"id":"keep"}]');
  expect(ensureRebuiltDemoSuite("other-org","colleague")).toBe(false);
  expect(sessionStorage.getItem(another)).toBe('[{"id":"keep"}]');
  expect(sessionStorage.getItem(rebuiltSuiteKey(org,member))).toBe("done");
 });
});
