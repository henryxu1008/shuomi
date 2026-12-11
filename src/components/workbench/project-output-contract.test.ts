import {describe,expect,it} from "vitest";
import {projectEvaluationIssues} from "./project-evaluation-gate";
import {projectSequentialProgress,projectStepInput} from "./project-step-order";
import {summarizeProjectWorkflow,type DemoProjectTask,type PreviewProject} from "./showcase-project-data";
const base:PreviewProject={id:"p",name:"商品研究",goal:"核对已有商品",scope:"通用",category:"商品",milestone:"资料核对",progress:0,status:"进行中",updated:0,visited:0,reports:[],resources:[],storeScope:"none",stages:[{title:"资料核对",detail:"核对选中的商品和版本",state:"待开始"}]};
const task=(id:string,sequence:number,overrides:Partial<DemoProjectTask>={}):DemoProjectTask=>({
 id,sequence,projectId:"p",projectRole:"planned",name:id,description:"demo",scope:"通用",state:"completed",time:"已结束",...overrides
});
const source={batchId:"batch-2",productId:"product-B",sourceVersion:"V7",name:"实际选择的 B",sku:"B-Red",price:"$12",status:"ready" as const};
describe("project completion reads exact prior outputs",()=>{
 it("allows explicit no-store plans but never bypasses a required scope or blocked existing store",()=>{
  expect(projectEvaluationIssues(base,[],[],[],[])).toEqual([]);
  expect(projectEvaluationIssues({...base,stages:[{...base.stages![0],storeScope:"required"}]},[],[],[],[])).toEqual([expect.objectContaining({key:"store:required"})]);
  expect(projectEvaluationIssues({...base,links:[{kind:"module",id:"listing",label:"刊登",status:"演示可引用"}]},[],[{id:"listing",name:"刊登",kind:"module",available:true,capability:"read"}],[],[])).toEqual([expect.objectContaining({key:"store:required"})]);
  expect(projectEvaluationIssues({...base,links:[{kind:"store",id:"retired",label:"店铺",status:"演示可引用"}]},[],[],[],[])).toEqual([expect.objectContaining({key:"store:retired"})]);
 });
 it("takes exact adopted title forward and rejects a replaced source version",()=>{
  const ref={batchId:source.batchId,productId:source.productId};
  const title=task("title",1,{projectOutput:"title-drafts",expectedOutcome:"已采用英文标题",selectedProducts:[ref],localArtifact:{taskId:"title",kind:"title-drafts",demo:true,items:[{...source,titleDraft:{original:"旧标题",suggested:"B red container"},titleApproval:{...ref,taskId:"title",sourceVersion:source.sourceVersion,value:"B red container",acceptedAt:"2026-12-10T00:00:00Z"}}]}});
  const inherited={taskId:"title",sourceVersion:source.sourceVersion,adoptedTitle:{...ref,taskId:"title",sourceVersion:source.sourceVersion,value:"B red container",acceptedAt:"2026-12-10T00:00:00Z"}};
  const images=task("image",2,{previousOutputTaskId:"title",projectOutput:"image-plan",selectedProducts:[ref],localArtifact:{taskId:"image",kind:"image-plan",demo:true,items:[{...source,input:inherited,imagePlan:{references:["hero.png"],skus:[source.sku],skuImages:[{sku:source.sku,url:"hero.png"}]}}]}});
  const same=[title,images];
  expect(projectStepInput(images,same)).toMatchObject({taskId:"title",items:[expect.objectContaining({titleApproval:expect.objectContaining({value:"B red container",sourceVersion:"V7"})})]});
  expect(projectSequentialProgress(same).completed).toBe(2);
  const imageItem=images.localArtifact!.items[0];
  if(imageItem.status!=="ready")throw Error("expected ready fixture");
  expect(projectSequentialProgress([title,{...images,localArtifact:{...images.localArtifact!,items:[{...imageItem,input:{...inherited,adoptedTitle:{...inherited.adoptedTitle,value:"changed title"}}}]}}]).completed).toBe(1);
  const second={...source,productId:"product-C",sku:"C-Blue"},secondRef={batchId:second.batchId,productId:second.productId};
  const multi=task("multi",1,{projectOutput:"product-facts",selectedProducts:[ref,secondRef],localArtifact:{taskId:"multi",kind:"product-facts",demo:true,items:[source,second]}});
  const subset=task("subset",2,{previousOutputTaskId:"multi",projectOutput:"product-facts",selectedProducts:[ref],localArtifact:{taskId:"subset",kind:"product-facts",demo:true,items:[{...source,input:{taskId:"multi",sourceVersion:source.sourceVersion}}]}});
  expect(projectSequentialProgress([multi,subset]).completed).toBe(1);
  expect(projectSequentialProgress([title,{...images,localArtifact:{...images.localArtifact!,items:[{...source,sourceVersion:"V8",input:inherited,imagePlan:{references:["hero.png"],skus:[source.sku],skuImages:[{sku:source.sku,url:"hero.png"}]}}]}}]).completed).toBe(1);
  expect(projectSequentialProgress([{...title,localArtifact:{...title.localArtifact!,items:[{...source,titleDraft:{original:"旧标题",suggested:"B red container"}}]}},images]).completed).toBe(0);
 });
 it("keeps descriptive ordinary and historical goals unverified until evidence exists",()=>{
  const project={...base,started:true,expectedOutcomes:["经营分析","阶段总结"]};
  const completed=[task("ordinary-1",1),task("ordinary-2",2)];
  expect(summarizeProjectWorkflow(project,completed)).toMatchObject({status:"待确认",progress:99,executionEnded:true,readyForAcceptance:false,acceptanceValid:false,missingOutcomes:[],unverifiedExpectedOutcomes:project.expectedOutcomes});
  expect(summarizeProjectWorkflow(project,[completed[0],{...completed[1],state:"pending"}])).toMatchObject({status:"待确认",acceptanceValid:false});
  expect(summarizeProjectWorkflow({...project,stages:[{...base.stages![0],output:"product-facts",expectedOutcome:"经营分析"}]},completed)).toMatchObject({status:"待确认",missingOutcomes:project.expectedOutcomes,unverifiedExpectedOutcomes:[],acceptanceValid:false});
 });
 it("distinguishes execution ended, partial and delivered; references do not count",()=>{
  const project:PreviewProject={...base,started:true,expectedOutcomes:["商品资料","提交结果"],stages:[{...base.stages![0],output:"product-facts",expectedOutcome:"商品资料"}]};
  const facts=task("facts",1,{projectOutput:"product-facts",expectedOutcome:"商品资料",selectedProducts:[{batchId:source.batchId,productId:source.productId}],localArtifact:{taskId:"facts",kind:"product-facts",demo:true,items:[source]}});
  const receipt=task("result",2,{projectOutput:"business-source",expectedOutcome:"提交结果",sourceKind:"listing",sourceId:"original-listing",sourceStoreId:"store",sourceMilestone:"listing-submitted",previousOutputTaskId:"facts"});
  const reference=task("note",3,{projectRole:"reference",state:"pending"});
  expect(summarizeProjectWorkflow(project,[facts,receipt,reference])).toMatchObject({total:2,completed:1,status:"待确认",executionEnded:true,partialSuccess:true,missingOutcomes:["提交结果"]});
  expect(summarizeProjectWorkflow(project,[facts,{...receipt,sourceEvidence:{kind:"listing",id:"wrong",storeId:"store",version:"receipt-3",milestone:"listing-submitted",demo:true}}])).toMatchObject({completed:1,acceptanceValid:false});
  expect(summarizeProjectWorkflow(project,[facts,{...receipt,sourceEvidence:{kind:"listing",id:"original-listing",storeId:"store",version:42 as never,milestone:"listing-submitted",demo:true}}])).toMatchObject({completed:1,acceptanceValid:false});
  expect(summarizeProjectWorkflow(project,[facts,{...receipt,sourceEvidence:{kind:"listing",id:"original-listing",storeId:"store",version:"receipt-3",milestone:"listing-submitted",demo:true}}])).toMatchObject({completed:2,acceptanceValid:true,missingOutcomes:[]});
  expect(summarizeProjectWorkflow(project,[task("done",1)])).toMatchObject({completed:1,executionEnded:true,acceptanceValid:false,missingOutcomes:["商品资料","提交结果"]});
  expect(summarizeProjectWorkflow({...project,expectedOutcomes:[],stages:[{title:"不可替代的原任务",detail:"读取原结果",state:"待开始",taskId:"missing"}]},[task("lookalike",1)]))
   .toMatchObject({status:"待确认",acceptanceValid:false,missingPlannedSteps:["不可替代的原任务"]});
 });
});
