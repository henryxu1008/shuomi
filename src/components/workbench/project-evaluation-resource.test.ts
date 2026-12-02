import {describe,it,expect} from "vitest";
import {projectEvaluationNeeds,attachProjectEvaluationResource,projectEvaluationResourcePath,projectEvaluationIssues} from "./project-evaluation-gate";
import type {PreviewProject} from "./showcase-project-data";
const p:PreviewProject={id:"p",name:"商品优化",goal:"优化商品",scope:"店铺",category:"经营",milestone:"规划",progress:0,status:"待确认",updated:0,visited:0,reports:[],resources:[],evaluationRequired:true,evaluationNeeds:projectEvaluationNeeds([{kind:"skill",name:"标题优化"}],[])};
const resource={id:"skill-1",name:"标题优化",kind:"skill",available:true,capability:"invoke" as const,version:"V2"};
describe("project evaluation resource linkage",()=>{
 it("retains missing requirements and routes to the original project",()=>{
  const need=p.evaluationNeeds![0];
  expect(projectEvaluationIssues(p,[],[],[],[])).toEqual(expect.arrayContaining([expect.objectContaining({key:"need:"+need.key})]));
  expect(projectEvaluationResourcePath(p.id,need)).toContain("evaluationProjectId=p");
 });
 it("attaches the explicit resource revision without replacing the original project",()=>{
  const next=attachProjectEvaluationResource(p,p.evaluationNeeds![0].key,resource);
  expect(next).toMatchObject({id:"p",evaluationRequired:true,links:[{id:"skill-1",kind:"skill",version:"V2"}]});
  expect(next?.evaluationNeeds?.[0].resourceId).toBe(resource.id);
  expect(p.links).toBeUndefined();
 });
 it("rejects unavailable or mismatched resources and frozen project plans",()=>{
  const key=p.evaluationNeeds![0].key;
  expect(attachProjectEvaluationResource(p,key,{...resource,available:false})).toBeNull();
  expect(attachProjectEvaluationResource(p,key,{...resource,kind:"knowledge"})).toBeNull();
  expect(attachProjectEvaluationResource({...p,started:true},key,resource)).toBeNull();
 });
});
