import {describe,it,expect} from "vitest";
import {projectEvaluationIssues,isProjectEvaluating} from "./project-evaluation-gate";
import type {PreviewProject} from "./showcase-project-data";
const p:PreviewProject={id:"p",name:"店铺经营",goal:"优化经营",scope:"",category:"经营",milestone:"准备",progress:0,status:"待确认",updated:0,visited:0,reports:[],resources:[],evaluationRequired:true,stages:[{title:"分析",detail:"诊断",state:"待开始"}]};
describe("project evaluation gate",()=>{
 it("blocks a project without an existing store and authenticated executor",()=>{
  const issues=projectEvaluationIssues(p,[],[],[],[]);
  expect(issues).toEqual(expect.arrayContaining([expect.objectContaining({key:"store:required"}),expect.objectContaining({key:"executor"})]));
  expect(isProjectEvaluating(p,issues)).toBe(true);
 });
 it("keeps completed history and stopped lifecycle unchanged",()=>{
  for(const project of [{...p,status:"已完成" as const},{...p,lifecycle:"stopped" as const}]){
   const issues=projectEvaluationIssues(project,[],[],[],[]);
   expect(issues).toEqual([]);
   expect(isProjectEvaluating(project,issues)).toBe(false);
  }
 });
});
