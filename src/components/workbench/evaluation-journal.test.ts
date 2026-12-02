import {describe,it,expect} from "vitest";
import {evaluationRevision,evaluationVersion} from "./evaluation-journal";
import {markProjectEvaluationRequired} from "./project-evaluation-gate";
import type {PreviewProject} from "./showcase-project-data";
const issue={key:"store:a",kind:"store" as const,title:"授权失效",detail:"重新授权"};
const project:PreviewProject={id:"p",name:"经营项目",goal:"优化",scope:"店铺",category:"经营",milestone:"任务二",progress:25,status:"进行中",updated:1,visited:1,reports:[],resources:[],started:true};
describe("evaluation journal and project recheck",()=>{
 it("retains immutable findings in each version",()=>{
  const a=evaluationRevision({},[issue],"condition-change","2026-12-02T01:00:00Z");
  const b=evaluationRevision(a,[],"manual","2026-12-02T02:00:00Z");
  expect(evaluationVersion(b)).toBe(2);
  expect(a.evaluationHistory?.[0]?.issues).toEqual([issue]);
  expect(b.evaluationHistory?.map(x=>x.outcome)).toEqual(["blocked","passed"]);
  expect(b.evaluationRequired).toBe(false);
 });
 it("persists project gate once without rewriting task history or progress",()=>{
  const first=markProjectEvaluationRequired(project,[issue],1000);
  expect(first).toMatchObject({id:"p",evaluationRequired:true,progress:25});
  expect(evaluationVersion(first)).toBe(1);
  expect(markProjectEvaluationRequired(first,[issue],2000)).toBe(first);
  expect(markProjectEvaluationRequired(first,[],3000)).toBe(first);
 });
 it("does not reopen a completed or stopped project",()=>{
  for(const p of [{...project,status:"已完成" as const},{...project,lifecycle:"stopped" as const}])expect(markProjectEvaluationRequired(p,[issue])).toBe(p);
 });
});
