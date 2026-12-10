import {readDemoCollectionBatches} from "../showcase-collection-batches";
import {readPreviewProjects,summarizeProjectWorkflow} from "../showcase-project-data";
import {isLocalProductHandoffPlan} from "../showcase-chat-product-handoff";
import {readShowcaseTaskCenterTasks} from "../showcase-task-center";
import {projectStepArtifact} from "../project-step-order";
import {buildLocalTaskArtifact} from "../task-local-outcome";
import {demoStoreServiceActive,readDemoStoreBindings} from "../store-binding-demo";
import {persistShowcaseUploadTaskRecords,readShowcaseUploadTasks,showcaseUploadTasksEvent,type ShowcaseUploadTask} from "./showcase-upload-tasks";

const listingId=(projectId:string)=>"PROJECT-LOCAL-LIST:"+projectId;

export function projectListingRecord(org:string,member:string,projectId:string){
 return readShowcaseUploadTasks(org,member).find(task=>task.id===listingId(projectId)&&task.projectHandoff?.projectId===projectId);
}

export function projectListingStores(org:string,member:string){
 return readDemoStoreBindings(org).filter(store=>
  (member==="admin"||store.ownerMemberId===member)&&store.platform==="SHEIN"&&!store.archived&&!store.connectionIssue&&store.platformIdStatus!=="获取失败"&&Boolean(store.platformStoreId?.startsWith("SIM-"))&&demoStoreServiceActive(store)
 );
}

/** An optional, manual follow-up to the three-stage local demo. The original
 * listing ledger owns the draft, review and receipt; this never calls SHEIN. */
export function changeProjectListing(org:string,member:string,projectId:string,storeId:string,action:"create"|"review"|"submit"){
 const records=readShowcaseUploadTasks(org,member);
 const prior=records.find(task=>task.id===listingId(projectId));
 const project=readPreviewProjects(org,member).find(row=>row.id===projectId);
 const stages=project?.stages??[];
 if(!project?.started||project.status==="已归档"||project.lifecycle==="paused"||project.lifecycle==="stopped"||
    !isLocalProductHandoffPlan(stages.map(stage=>({...stage,period:"按顺序"}))))throw Error("尚无可继续的原商品资料项目。");
 const tasks=readShowcaseTaskCenterTasks(org,member).filter(task=>task.projectId===projectId&&!task.archivedAt);
 if(!summarizeProjectWorkflow(project,tasks).acceptanceValid)throw Error("先完成原项目的商品资料、标题采用和图片策划。");
 const imageTask=tasks.find(task=>task.id===stages[2]?.taskId&&task.projectOutput==="image-plan");
 const artifact=imageTask&&projectStepArtifact(imageTask);
 if(!artifact||!("items" in artifact)||artifact.items.length!==1)throw Error("本地刊登每次只接收一个已核对的原商品。");
 const item=artifact.items[0];
 if(item.status!=="ready"||!item.imagePlan||!item.input?.adoptedTitle)throw Error("没有可核对的原商品标题或 SKU 图片。");
 const {adoptedTitle}=item.input;
 const batches=readDemoCollectionBatches(org,member);
 const batch=batches.find(row=>row.id===item.batchId&&row.demo===true);
 const product=batch?.products.find(row=>row.id===item.productId&&row.status==="演示数据");
 // Rebuild a fresh local comparison in memory only. Never regenerate an asset,
 // modify the task, or silently upgrade the version used by the original plan.
 const current=buildLocalTaskArtifact({id:artifact.taskId,projectOutput:"image-plan",selectedProducts:[item]},batches)?.items[0];
 if(!batch||!product||current?.status!=="ready"||current.sourceVersion!==item.sourceVersion||
    current.name!==item.name||current.sku!==item.sku||current.price!==item.price||!item.price.trim()||item.price.includes("待")||
    JSON.stringify(current.imagePlan)!==JSON.stringify(item.imagePlan)||adoptedTitle.productId!==product.id||
    adoptedTitle.batchId!==batch.id||adoptedTitle.sourceVersion!==item.sourceVersion||!adoptedTitle.value.trim())
  throw Error("原商品版本、报价或 SKU 图片已变化，不能继续模拟刊登。");
 const store=projectListingStores(org,member).find(row=>row.id===storeId);
 if(!store)throw Error("请选择可用的 SHEIN 演示店铺。");
 const handoff={projectId,imageTaskId:artifact.taskId,sourceVersion:item.sourceVersion,titleApproval:adoptedTitle,
  skuImages:item.imagePlan.skuImages,sourcePrice:item.price};
 const demoProduct:NonNullable<ShowcaseUploadTask["demoProduct"]>={
  sourceName:product.name,sourceDescription:product.description??"",sourceImages:item.imagePlan.references,optimizedName:adoptedTitle.value,
  optimizedDescription:product.description??"",optimizedImages:[],missingFields:[],agentRun:"沿用项目已采用成果",
  variantDetails:item.imagePlan.skuImages.map(image=>{
   const v=product.variantDetails?.find(row=>row.sku===image.sku);
   return {sku:image.sku,label:v?.label??"默认",color:v?.color??"",size:v?.size??"",image:image.url};
  }),
 };
 if(prior&&(!prior.demoProduct||!prior.demo||prior.storeId!==store.id||prior.region!==store.region||prior.storeType!==store.type||prior.platform!==store.platform||
    prior.batchId!==batch.id||prior.productIds.length!==1||prior.productIds[0]!==product.id||
    JSON.stringify(prior.projectHandoff)!==JSON.stringify(handoff)||
    JSON.stringify({...prior.demoProduct,reviewedAt:undefined})!==JSON.stringify(demoProduct)||
    prior.missingCount||prior.textEdits||prior.platformFieldSchema||prior.imageEdits))
  throw Error("原刊登记录与当前资料不一致；已保留原记录，未覆盖。");
 if(prior?.status==="模拟已提交"){
  if(prior.demoSubmission?.externalReceiptId===null&&prior.demoSubmission.simulatedReceiptId)return prior;
  throw Error("原模拟回执不可核验。");
 }
 if(action==="create"){
  if(prior)return prior;
  return save({
   id:listingId(projectId),organizationId:org,memberId:member,projectHandoff:handoff,createdAt:new Date().toISOString(),
   source:"采集批次",batchId:batch.id,batchName:batch.name,productIds:[product.id],productCount:1,missingCount:0,
   storeId:store.id,storeName:store.name,platform:"SHEIN",region:store.region,storeType:store.type,mode:"平台草稿",
   status:"待审核",rule:"本地资料核对 · 原报价 "+item.price,agentId:null,agentName:null,templateId:null,demo:true,demoProduct,
  });
 }
 if(!prior?.demoProduct)throw Error("请先建立本地刊登草稿。");
 if(action==="review"){
  if(prior.status==="待平台提交"&&prior.demoProduct.reviewedAt)return prior;
  if(prior.status!=="待审核")throw Error("没有待审核的本地刊登。");
  return save({...prior,status:"待平台提交",demoProduct:{...prior.demoProduct,reviewedAt:new Date().toISOString()}});
 }
 if(!prior.demoProduct.reviewedAt||prior.status!=="待平台提交")throw Error("请先审核同一原商品的刊登资料。");
 return save({...prior,status:"模拟已提交",demoSubmission:{
  reviewedAt:prior.demoProduct.reviewedAt,submittedAt:new Date().toISOString(),platform:prior.platform,site:prior.region,storeId:prior.storeId,
  storeName:prior.storeName,result:"模拟提交成功",externalReceiptId:null,listingStatus:"未上架",simulatedReceiptId:"SIM-RECEIPT-"+prior.id,
 }});
 function save(task:ShowcaseUploadTask){
  persistShowcaseUploadTaskRecords(org,member,prior?records.map(row=>row.id===task.id?task:row):[task,...records]);
  window.dispatchEvent(new CustomEvent(showcaseUploadTasksEvent,{detail:{organizationId:org,memberId:member}}));
  return task;
 }
}