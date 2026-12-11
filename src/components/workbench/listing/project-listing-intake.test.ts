import {describe,expect,it} from "vitest";
import type {DemoCollectionBatch} from "../showcase-collection-batches";
import type {PreviewProject} from "../showcase-project-data";
import type {ShowcaseTask} from "../showcase-task-center";
import {adoptLocalTitle,buildLocalTaskArtifact} from "../task-local-outcome";
import {prepareProjectListingIntake} from "./project-listing-intake";

const scope={organizationId:"org",memberId:"member"};
const batch:DemoCollectionBatch={
 id:"batch",organizationId:"org",ownerMemberId:"member",source:"Amazon",method:"fixture",name:"Selected products",
 createdAt:"2026-12-11T00:00:00Z",status:"已采集 · 待上传",demo:true,
 products:["A","B","C"].map(id=>({id,name:id+", container",originalTitle:"Old "+id,sku:"SKU-"+id,source:"Amazon",status:"演示数据" as const,
  price:"$12",supplyVersion:"v2",variantCount:1,images:["https://example.test/"+id+".png"]})),
};
const fixture=()=>{
 const refs=["B","C"].map(productId=>({batchId:batch.id,productId}));
 const common={projectId:"project",projectRole:"planned" as const,name:"step",description:"local",scope:"通用",state:"completed" as const,time:"完成",selectedProducts:refs};
 const facts:ShowcaseTask={...common,id:"facts",sequence:1,projectOutput:"product-facts"};
 facts.localArtifact=buildLocalTaskArtifact(facts,[batch])!;
 const title:ShowcaseTask={...common,id:"title",sequence:2,projectOutput:"title-drafts",previousOutputTaskId:facts.id};
 title.localArtifact=buildLocalTaskArtifact(title,[batch],facts.localArtifact)!;
 for(const item of title.localArtifact.items)title.localArtifact=adoptLocalTitle(title,item,[batch],"2026-12-11T01:00:00Z",facts.localArtifact)!;
 const image:ShowcaseTask={...common,id:"image",sequence:3,projectOutput:"image-plan",previousOutputTaskId:title.id};
 image.localArtifact=buildLocalTaskArtifact(image,[batch],title.localArtifact)!;
 const tasks=[facts,title,image];
 const project:PreviewProject={id:"project",name:"商品资料交接",goal:"核对原商品",scope:"通用",category:"商品",milestone:"图片",progress:100,status:"已完成",updated:0,visited:0,reports:[],resources:[],started:true,storeScope:"none",
  stages:tasks.map(task=>({taskId:task.id,title:task.id,detail:"local",state:"已完成" as const,output:task.projectOutput}))};
 return {project,tasks};
};
describe("read-only project to listing intake",()=>{
 it("takes only the exact chosen products, approved titles and original SKU references",()=>{
  const {project,tasks}=fixture();
  const before=JSON.stringify({project,tasks,batch});
  const result=prepareProjectListingIntake(scope,project,"image",tasks,[batch]);
  expect(result).toMatchObject({ok:true,intake:{projectId:project.id,batchId:"batch",imageTaskId:"image",products:["B","C"].map(id=>({
   productId:id,sourceVersion:"v2",sku:"SKU-"+id,adoptedTitle:{taskId:"title",value:id+" - container"},referenceImages:["https://example.test/"+id+".png"],skuImages:[{sku:"SKU-"+id,url:"https://example.test/"+id+".png"}],
  }))}});
  expect(JSON.stringify({project,tasks,batch})).toBe(before);
 });
 it("rejects missing, foreign, duplicate, paused and unfinished source tasks",()=>{
  const {project,tasks}=fixture();
  expect(prepareProjectListingIntake(scope,project,"image",tasks.slice(1),[batch]).ok).toBe(false);
  expect(prepareProjectListingIntake(scope,project,"image",[...tasks,tasks[2]],[batch]).ok).toBe(false);
  expect(prepareProjectListingIntake(scope,project,"image",tasks.map(t=>t.id==="title"?{...t,projectId:"foreign"}:t),[batch]).ok).toBe(false);
  expect(prepareProjectListingIntake(scope,{...project,lifecycle:"paused"},"image",tasks,[batch]).ok).toBe(false);
  expect(prepareProjectListingIntake(scope,project,"image",tasks.map(t=>t.id==="title"?{...t,state:"pending"}:t),[batch]).ok).toBe(false);
  expect(prepareProjectListingIntake({...scope,memberId:"other"},project,"image",tasks,[batch]).ok).toBe(false);
 });
 it("requires the original prerequisite task before the product chain",()=>{
  const {project,tasks}=fixture();
  const preflight={...tasks[0],id:"preflight",sequence:0,projectOutput:undefined,localArtifact:undefined,selectedProducts:undefined};
  const stages=[{taskId:"preflight",title:"前置核对",detail:"检查执行条件",state:"已完成" as const},...project.stages!];
  expect(prepareProjectListingIntake(scope,{...project,stages},"image",tasks,[batch]).ok).toBe(false);
  expect(prepareProjectListingIntake(scope,{...project,stages},"image",[{...preflight,state:"pending"},...tasks],[batch]).ok).toBe(false);
  expect(prepareProjectListingIntake(scope,{...project,stages},"image",[preflight,...tasks],[batch]).ok).toBe(true);
 });
 it("rejects changed source versions, same-version title edits and SKU image drift",()=>{
  const {project,tasks}=fixture();
  for(const patch of [{supplyVersion:"v3"},{name:"New title"},{images:["https://example.test/changed.png"]},{sku:"different"}]){
   const changed={...batch,products:batch.products.map(p=>p.id==="B"?{...p,...patch}:p)};
   expect(prepareProjectListingIntake(scope,project,"image",tasks,[changed]).ok).toBe(false);
  }
 });
 it("does not accept an unadopted title or an unrelated product",()=>{
  const {project,tasks}=fixture();
  const title=tasks[1];
  const withoutApproval={...title,localArtifact:buildLocalTaskArtifact({...title,localArtifact:undefined},[batch],tasks[0].localArtifact)};
  expect(prepareProjectListingIntake(scope,project,"image",[tasks[0],withoutApproval,tasks[2]],[batch]).ok).toBe(false);
  const unrelated={...tasks[2],selectedProducts:[{batchId:batch.id,productId:"A"}]};
  expect(prepareProjectListingIntake(scope,project,"image",[tasks[0],title,unrelated],[batch]).ok).toBe(false);
 });
});
