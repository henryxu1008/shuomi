import type {DemoCollectionBatch} from "../showcase-collection-batches";
import type {PreviewProject} from "../showcase-project-data";
import type {ShowcaseTask} from "../showcase-task-center";
import {isProjectStepComplete,projectSequentialProgress,projectStepArtifact} from "../project-step-order";
import {buildLocalTaskArtifact,localProductKey,type LocalTitleApproval} from "../task-local-outcome";

export type ProjectListingIntakeProduct={
 productId:string;sourceVersion:string;sku:string;
 adoptedTitle:LocalTitleApproval;
 referenceImages:string[];
 skuImages:{sku:string;url:string}[];
};
export type ProjectListingIntake={
 projectId:string;factsTaskId:string;titleTaskId:string;imageTaskId:string;
 batchId:string;batchName:string;products:ProjectListingIntakeProduct[];
};
type IntakeResult={ok:true;intake:ProjectListingIntake}|{ok:false;reason:string};
const denied=(reason:string):IntakeResult=>({ok:false,reason});
/** Read-only projection of the exact, current local project evidence.
 * The caller must load project and tasks via the existing scoped repositories.
 * It does not publish, create an optimized dataset, approve platform fields,
 * create a listing task, or imply that source references are generated images.
 * One source batch per intake matches the existing listing form contract.
 */
export function prepareProjectListingIntake(
 scope:{organizationId:string;memberId:string},project:PreviewProject,imageTaskId:string,
 tasks:readonly ShowcaseTask[],batches:readonly DemoCollectionBatch[]
):IntakeResult{
 if(!project.started||project.status==="已归档"||project.lifecycle==="paused"||project.lifecycle==="stopped")
  return denied("项目未启动、已归档、暂停或停止。");
 if(project.evaluationRequired||project.evaluationAwaitingConfirmation)
  return denied("项目执行条件尚未确认。");
 const rows=tasks.filter(task=>task.projectId===project.id);
 const stages=project.stages??[];
 const exact=(id:string|undefined,output:NonNullable<ShowcaseTask["projectOutput"]>)=>{
  if(!id||stages.filter(stage=>stage.taskId===id&&stage.output===output).length!==1)return;
  const matches=rows.filter(task=>task.id===id);
  return matches.length===1&&matches[0].projectRole==="planned"&&!matches[0].archivedAt&&matches[0].projectOutput===output?matches[0]:undefined;
 };
 const image=exact(imageTaskId,"image-plan");
 const title=exact(image?.previousOutputTaskId,"title-drafts");
 const facts=exact(title?.previousOutputTaskId,"product-facts");
 if(!image||!title||!facts)return denied("无法核对原计划中的商品资料、标题采用与图片策划任务。");
 // Progress only counts existing rows. Verify each planned prerequisite against
 // its original task before treating the completed prefix as sufficient.
 const imageIndex=stages.findIndex(stage=>stage.taskId===image.id);
 const prerequisites=stages.slice(0,imageIndex+1);
 const ids=new Set<string>();
 for(const stage of prerequisites){
  const id=stage.taskId;
  if(!id||ids.has(id))return denied("原计划前置任务缺失或重复。");
  ids.add(id);
  const matches=rows.filter(task=>task.id===id);
  if(matches.length!==1||matches[0].projectRole==="reference"||matches[0].archivedAt||
     !isProjectStepComplete(matches[0],rows))
   return denied("原计划前置任务尚未完成或无法核对。");
 }
 const progress=projectSequentialProgress(rows);
 if(!progress.ordered.slice(0,progress.completed).some(task=>task.id===image.id)||
    ![facts,title,image].every(task=>isProjectStepComplete(task,rows)))
  return denied("前序任务或成果尚未通过核验，不能跳步。");
 const imageArtifact=projectStepArtifact(image),titleArtifact=projectStepArtifact(title),factsArtifact=projectStepArtifact(facts);
 if(!imageArtifact||!("items" in imageArtifact)||!titleArtifact||!("items" in titleArtifact)||!factsArtifact||!("items" in factsArtifact))
  return denied("原成果不存在或无法核验。");
 const batchIds=new Set(imageArtifact.items.map(item=>item.batchId));
 if(batchIds.size!==1)return denied("当前刊登入口一次只支持一个采集批次，请按批次分别准备。");
 const batchId=imageArtifact.items[0].batchId;
 const matches=batches.filter(batch=>batch.id===batchId&&batch.organizationId===scope.organizationId&&batch.ownerMemberId===scope.memberId&&batch.demo===true);
 if(matches.length!==1)return denied("原采集批次不可读取、重复或不属于当前身份。");
 const batch=matches[0];
 // Rebuild only for read-only validation, never replace the saved outputs.
 const freshFacts=buildLocalTaskArtifact({...facts,localArtifact:undefined},[batch]);
 const freshTitle=buildLocalTaskArtifact({...title,localArtifact:undefined},[batch],factsArtifact);
 const freshImage=buildLocalTaskArtifact({...image,localArtifact:undefined},[batch],titleArtifact);
 const products:ProjectListingIntakeProduct[]=[];
 for(const item of imageArtifact.items){
  if(item.status!=="ready"||!item.imagePlan||!item.input?.adoptedTitle)return denied("缺少原商品的图片策划或标题人工采用记录。");
  const key=localProductKey(item);
  const find=(artifact:typeof freshImage)=>artifact?.items.find(row=>localProductKey(row)===key);
  const newFacts=find(freshFacts),newTitle=find(freshTitle),newImage=find(freshImage);
  const oldFacts=find(factsArtifact),oldTitle=find(titleArtifact);
  if(newFacts?.status!=="ready"||newTitle?.status!=="ready"||newImage?.status!=="ready"||oldFacts?.status!=="ready"||oldTitle?.status!=="ready")
   return denied("原商品资料已不可用，必须重新核对。");
  if([newFacts,newTitle,newImage,oldFacts,oldTitle].some(row=>row.sourceVersion!==item.sourceVersion||row.sku!==item.sku)||
     newFacts.price!==oldFacts.price||newImage.price!==item.price||newImage.name!==item.name||newFacts.name!==oldFacts.name||
     newTitle.titleDraft?.original!==oldTitle.titleDraft?.original||newTitle.titleDraft?.suggested!==item.input.adoptedTitle.value||
     JSON.stringify(newImage.imagePlan)!==JSON.stringify(item.imagePlan))
   return denied("原商品、标题或 SKU 图片关系已变化，不能将旧成果当作当前刊登资料。");
  products.push({productId:item.productId,sourceVersion:item.sourceVersion,sku:item.sku,
   adoptedTitle:{...item.input.adoptedTitle},referenceImages:[...item.imagePlan.references],
   skuImages:item.imagePlan.skuImages.map(row=>({...row}))});
 }
 return {ok:true,intake:{projectId:project.id,factsTaskId:facts.id,titleTaskId:title.id,imageTaskId:image.id,batchId,batchName:batch.name,products}};
}
