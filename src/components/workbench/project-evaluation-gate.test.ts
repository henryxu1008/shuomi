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

it("does not require a store for an explicitly store-independent research project",()=>{
 const research:PreviewProject={...p,name:"市场调研",goal:"核对候选产品及价格",storeScope:"none",stages:[{title:"核对市场数据",detail:"保留实际来源",state:"待开始",storeScope:"none"}]};
 expect(projectEvaluationIssues(research,[],[],[],[]).filter(issue=>issue.kind==="store")).toEqual([]);
});
it("typed store-dependent stage overrides a project-wide no-store choice",()=>{
 const listing:PreviewProject={...p,storeScope:"none",stages:[{title:"核对商品资料",detail:"核对来源",state:"待开始",storeScope:"none"},{title:"刊登",detail:"核验授权店铺",state:"待开始",storeScope:"required"}]};
 expect(projectEvaluationIssues(listing,[],[],[],[])).toEqual(expect.arrayContaining([expect.objectContaining({key:"store:required"})]));
});
it("requires the store on the exact dependent stage before execution",()=>{
 const listing:PreviewProject={...p,storeScope:"required",links:[{kind:"store",id:"store-a",label:"目标店铺",status:"演示可引用",path:"/workbench/stores"}],stages:[{title:"核对商品资料",detail:"核对来源",state:"待开始",storeScope:"none",resourceIds:["store-a"]},{title:"刊登",detail:"核验授权店铺",state:"待开始",storeScope:"required",resourceIds:[]}]};
 expect(projectEvaluationIssues(listing,[],[],[],[])).toEqual(expect.arrayContaining([expect.objectContaining({key:"store:stage:1"})]));
 const assigned={...listing,stages:listing.stages!.map((stage,index)=>index===1?{...stage,resourceIds:["store-a"]}:stage)};
 expect(projectEvaluationIssues(assigned,[],[],[],[]).some(issue=>issue.key==="store:stage:1")).toBe(false);
});
