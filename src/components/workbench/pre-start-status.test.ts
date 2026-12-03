import {describe,expect,it} from "vitest";
import {evaluationPhase,isPreStartProject,isPreStartTask} from "./pre-start-status";
describe("startup vs execution status",()=>{
 it("keeps evaluation in the same pre-start bucket even after passing",()=>{
  const planned={status:"待确认",started:false,lifecycle:"active" as const};
  expect(isPreStartProject(planned)).toBe(true);
  expect(evaluationPhase({evaluationRequired:true})).toBe("评估中");
  expect(evaluationPhase({evaluationRequired:true,evaluationHistory:[{outcome:"blocked"}]})).toBe("需要处理");
  expect(evaluationPhase({evaluationRequired:false,evaluationAwaitingConfirmation:true,evaluationHistory:[{outcome:"passed"}]})).toBe("评估通过");
  expect(isPreStartProject({...planned,started:true})).toBe(false);
 });
 it("keeps stopped, paused, archived and completed project states intact",()=>{
  const project={started:false,status:"待确认"};
  for(const lifecycle of ["paused","stopped"] as const)expect(isPreStartProject({...project,lifecycle})).toBe(false);
  expect(isPreStartProject({...project,status:"已归档"})).toBe(false);
  expect(isPreStartProject({...project,status:"已完成"})).toBe(false);
 });
 it("keeps execution-time approvals in pending, not pre-start",()=>{
  expect(isPreStartTask({state:"pending"})).toBe(true);
  expect(isPreStartTask({state:"pending",evaluationAwaitingConfirmation:true})).toBe(true);
  expect(isPreStartTask({state:"pending"},true)).toBe(false);
  expect(isPreStartTask({state:"pending",startedAt:"2026-12-02T22:00:00Z"})).toBe(false);
  expect(isPreStartTask({state:"running",evaluationRequired:true,startedAt:"2026-12-02T22:00:00Z"})).toBe(false);
  expect(isPreStartTask({state:"completed"})).toBe(false);
  expect(isPreStartTask({state:"scheduled",evaluationRequired:true})).toBe(true);
  expect(isPreStartTask({state:"scheduled"})).toBe(false);
  expect(isPreStartTask({state:"scheduled",evaluationAwaitingConfirmation:true})).toBe(true);
  expect(isPreStartTask({state:"errors"})).toBe(false);
  expect(isPreStartTask({state:"errors",evaluationRequired:true})).toBe(true);
 });
});
