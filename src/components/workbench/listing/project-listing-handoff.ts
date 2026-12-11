import {readDemoCollectionBatches} from "../showcase-collection-batches";
import {readPreviewProjects,summarizeProjectWorkflow} from "../showcase-project-data";
import {isLocalProductHandoffPlan} from "../showcase-chat-product-handoff";
import {readShowcaseTaskCenterTasks} from "../showcase-task-center";
import {prepareProjectListingIntake} from "./project-listing-intake";
import {demoStoreServiceActive,readDemoStoreBindings} from "../store-binding-demo";
import {persistShowcaseUploadTaskRecords,readShowcaseUploadTasks,showcaseUploadTasksEvent,type ShowcaseUploadTask} from "./showcase-upload-tasks";

export const projectListingId=(projectId:string,batchId:string,productId:string)=>"PROJECT-LOCAL-LIST:"+[projectId,batchId,productId].map(encodeURIComponent).join(":");

export function projectListingRecords(org:string,member:string,projectId:string){
 return readShowcaseUploadTasks(org,member).filter(task=>task.projectHandoff?.projectId===projectId);
}

export function projectListingStores(org:string,member:string){
 return readDemoStoreBindings(org).filter(store=>
  (member==="admin"||store.ownerMemberId===member)&&store.platform==="SHEIN"&&!store.archived&&!store.connectionIssue&&store.platformIdStatus!=="获取失败"&&Boolean(store.platformStoreId?.startsWith("SIM-"))&&demoStoreServiceActive(store)
 );
}

/** An optional, manual follow-up to the three-stage local demo. The original
 * listing ledger owns the draft, review and receipt; this never calls SHEIN. */
export type ProjectListingAction="create"|"review"|"submit";

/** Validate the original project evidence against the caller's observed record.
 * This prepares a change but never writes to either ledger. The repository
 * caller must commit with the observed record version (or create-only null).
 */
export function prepareProjectListingChange(org:string,member:string,projectId:string,storeId:string,action:ProjectListingAction,prior:ShowcaseUploadTask|undefined,observedTasks:readonly ShowcaseUploadTask[]|undefined,productId:string):ShowcaseUploadTask{
 if(prior&&(prior.productIds.length!==1||prior.id!==projectListingId(projectId,prior.batchId,prior.productIds[0])||prior.organizationId!==org||prior.memberId!==member||prior.projectHandoff?.projectId!==projectId))
  throw Error("原刊登记录身份或项目不一致。");
 const project=readPreviewProjects(org,member).find(row=>row.id===projectId);
 const stages=project?.stages??[];
 if(!project?.started||project.status==="已归档"||project.lifecycle==="paused"||project.lifecycle==="stopped"||
    !isLocalProductHandoffPlan(stages.map(stage=>({...stage,period:"按顺序"}))))throw Error("尚无可继续的原商品资料项目。");
 const tasks=readShowcaseTaskCenterTasks(org,member,observedTasks).filter(task=>task.projectId===projectId&&!task.archivedAt);
 if(!summarizeProjectWorkflow(project,tasks).acceptanceValid)throw Error("先完成原项目的商品资料、标题采用和图片策划。");
 const batches=readDemoCollectionBatches(org,member);
 const intake=prepareProjectListingIntake({organizationId:org,memberId:member},project,stages[2]?.taskId??"",tasks,batches);
 if(!intake.ok)throw Error("原商品版本或交接条件无法核对："+intake.reason);
 const selectedId=productId;
 const matches=intake.intake.products.filter(row=>row.productId===selectedId);
 if(matches.length!==1)throw Error("请选择唯一的原商品刊登记录。");
 const item=matches[0];
 const batch=batches.find(row=>row.id===intake.intake.batchId&&row.organizationId===org&&row.ownerMemberId===member&&row.demo===true);
 const product=batch?.products.find(row=>row.id===item.productId&&row.status==="演示数据");
 if(!batch||!product||!product.price.trim()||product.price.includes("待"))throw Error("原商品报价缺失或待核实。");
 const adoptedTitle=item.adoptedTitle;
 const store=projectListingStores(org,member).find(row=>row.id===storeId);
 if(!store)throw Error("请选择可用的 SHEIN 演示店铺。");
 const handoff={projectId,imageTaskId:intake.intake.imageTaskId,sourceVersion:item.sourceVersion,titleApproval:adoptedTitle,
  skuImages:item.skuImages,sourcePrice:product.price};
 const demoProduct:NonNullable<ShowcaseUploadTask["demoProduct"]>={
  sourceName:product.name,sourceDescription:product.description??"",sourceImages:item.referenceImages,optimizedName:adoptedTitle.value,
  optimizedDescription:product.description??"",optimizedImages:[],missingFields:[],agentRun:"沿用项目已采用成果",
  variantDetails:item.skuImages.map(image=>{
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
  return {
   id:projectListingId(projectId,batch.id,product.id),organizationId:org,memberId:member,projectHandoff:handoff,createdAt:new Date().toISOString(),
   source:"采集批次",batchId:batch.id,batchName:batch.name,productIds:[product.id],productCount:1,missingCount:0,
   storeId:store.id,storeName:store.name,platform:"SHEIN",region:store.region,storeType:store.type,mode:"平台草稿",
   status:"待审核",rule:"本地资料核对 · 原报价 "+product.price,agentId:null,agentName:null,templateId:null,demo:true,demoProduct,
  };
 }
 if(!prior?.demoProduct)throw Error("请先建立本地刊登草稿。");
 if(action==="review"){
  if(prior.status==="待平台提交"&&prior.demoProduct.reviewedAt)return prior;
  if(prior.status!=="待审核")throw Error("没有待审核的本地刊登。");
  return {...prior,status:"待平台提交",demoProduct:{...prior.demoProduct,reviewedAt:new Date().toISOString()}};
 }
 if(!prior.demoProduct.reviewedAt||prior.status!=="待平台提交")throw Error("请先审核同一原商品的刊登资料。");
 return {...prior,status:"模拟已提交",demoSubmission:{
  reviewedAt:prior.demoProduct.reviewedAt,submittedAt:new Date().toISOString(),platform:prior.platform,site:prior.region,storeId:prior.storeId,
  storeName:prior.storeName,result:"模拟提交成功",externalReceiptId:null,listingStatus:"未上架",simulatedReceiptId:"SIM-RECEIPT-"+prior.id,
 }};
}

/** Read-only list of exact eligible products for the project controls. */
export function projectListingProducts(org:string,member:string,projectId:string,observedTasks?:readonly ShowcaseUploadTask[]){
 const project=readPreviewProjects(org,member).find(row=>row.id===projectId);
 if(!project)return [];
 const tasks=readShowcaseTaskCenterTasks(org,member,observedTasks).filter(task=>task.projectId===projectId&&!task.archivedAt);
 const intake=prepareProjectListingIntake({organizationId:org,memberId:member},project,project.stages?.[2]?.taskId??"",tasks,readDemoCollectionBatches(org,member));
 if(!intake.ok)return [];
 return intake.intake.products.map(item=>({id:projectListingId(projectId,intake.intake.batchId,item.productId),productId:item.productId,title:item.adoptedTitle.value}));
}

export function changeProjectListing(org:string,member:string,projectId:string,storeId:string,action:ProjectListingAction,productId:string){
 const records=readShowcaseUploadTasks(org,member);
 const prior=records.find(task=>task.projectHandoff?.projectId===projectId&&task.productIds.length===1&&task.productIds[0]===productId);
 const next=prepareProjectListingChange(org,member,projectId,storeId,action,prior,records,productId);
 if(next===prior)return prior;
 persistShowcaseUploadTaskRecords(org,member,prior?records.map(row=>row.id===next.id?next:row):[next,...records]);
 window.dispatchEvent(new CustomEvent(showcaseUploadTasksEvent,{detail:{organizationId:org,memberId:member}}));
 return next;
}

/** Prepare every missing selected product before any ledger write. */
export function prepareProjectListingDrafts(org:string,member:string,projectId:string,storeId:string,productIds:readonly string[],observedTasks:readonly ShowcaseUploadTask[]){
 const products=projectListingProducts(org,member,projectId,observedTasks);
 if(!productIds.length||new Set(productIds).size!==productIds.length)throw Error("请选择不重复的原商品");
 return productIds.flatMap(productId=>{
  const product=products.find(row=>row.productId===productId);
  if(!product)throw Error("原商品成果无法核验");
  if(observedTasks.some(row=>row.id===product.id))throw Error("原商品已有刊登记录，请刷新后选择未创建商品");
  return [prepareProjectListingChange(org,member,projectId,storeId,"create",undefined,observedTasks,productId)];
 });
}
export function createProjectListingDrafts(org:string,member:string,projectId:string,storeId:string,productIds:readonly string[]){
 const records=readShowcaseUploadTasks(org,member);
 const drafts=prepareProjectListingDrafts(org,member,projectId,storeId,productIds,records);
 persistShowcaseUploadTaskRecords(org,member,[...drafts,...records]);
 window.dispatchEvent(new CustomEvent(showcaseUploadTasksEvent,{detail:{organizationId:org,memberId:member}}));
 return drafts;
}
