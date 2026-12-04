import {describe,it,expect} from "vitest";
import {projectEvaluationIssues,isProjectEvaluating,attachProjectEvaluationResource,attachProjectEvaluationStores} from "./project-evaluation-gate";
import type {PreviewProject} from "./showcase-project-data";
const p:PreviewProject={id:"p",name:"店铺经营",goal:"优化经营",scope:"",category:"经营",milestone:"准备",progress:0,status:"待确认",updated:0,visited:0,reports:[],resources:[],evaluationRequired:true,stages:[{title:"分析",detail:"诊断",state:"待开始"}]};
describe("project evaluation gate",()=>{
 it("blocks a project without an existing store",()=>{
  const issues=projectEvaluationIssues(p,[],[],[],[]);
  expect(issues).toEqual(expect.arrayContaining([expect.objectContaining({key:"store:required"})]));
  expect(isProjectEvaluating(p,issues)).toBe(true);
  expect(issues.some(issue=>issue.kind==="executor")).toBe(false);
 });
 it("keeps completed history and stopped lifecycle unchanged",()=>{
  for(const project of [{...p,status:"已完成" as const},{...p,lifecycle:"stopped" as const}]){
   const issues=projectEvaluationIssues(project,[],[],[],[]);
   expect(issues).toEqual([]);
   expect(isProjectEvaluating(project,issues)).toBe(false);
  }
 });
});

it("attaches selected skill only to matching explicit stages",()=>{const draft={...p,evaluationNeeds:[{key:"title",kind:"skill" as const,name:"亚马逊高质量标题技能",reason:"需要标题技能"}],stages:[{title:"优化标题",detail:"关键词",state:"待开始" as const,resourceIds:[]},{title:"轮播图片",detail:"制作主图",state:"待开始" as const,resourceIds:[]}]};const next=attachProjectEvaluationResource(draft,"title",{id:"skill-title",kind:"skill",name:"标题优化",available:true,capability:"invoke",version:"V1"});expect(next?.stages?.map(s=>s.resourceIds)).toEqual([["skill-title"],[]]);});
it("rejects unavailable stores and changes to started project store scope",()=>{expect(attachProjectEvaluationStores(p,["missing"],[])).toBeNull();expect(attachProjectEvaluationStores({...p,started:true},["missing"],[])).toBeNull();});
