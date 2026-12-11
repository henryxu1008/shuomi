import {
 transitionListingVariantPhoto,transitionListingGallery,transitionListingText,transitionListingSchema,
 transitionListingCompletion,transitionListingApproval,transitionWorkBenchDemoSubmission,
 planAmazonFiveListingWorkflow,planAmazonMultiVariantListingWorkflow,planAmazonFiveDemoPhotoUpdates,planApprovedLodgeSubmission,planApprovedKindleListing,
 type AmazonDemoListingArgs,type AmazonDemoListingResult,type ShowcaseUploadTask,type ListingVariantPhotoRole
} from "./showcase-upload-tasks";
import type {PlatformFieldSchema} from "./showcase-platform-field-schema";
import type {ListingRecord,ListingChange,ListingScope,ListingConflict} from "./listing-transaction-repository";
import type {createListingRepositorySession} from "./listing-repository-session";

export type ListingEditCommand=
 |{kind:"variant-photo";colorGroupId:string;role:ListingVariantPhotoRole;url:string}
 |{kind:"gallery";colorId:string;gallery:"main"|"detail";urls:string[]}
 |{kind:"text";updates:NonNullable<ShowcaseUploadTask["textEdits"]>}
 |{kind:"schema";schema:PlatformFieldSchema}
 |{kind:"complete";fields:Record<string,string>}
 |{kind:"approve"}
 |{kind:"submit-workbench-demo"};

/** Compute the same validated transitions as the legacy UI, from the exact
 * version the editor opened. Never silently rebase a draft onto fresh data. */
export function prepareListingEdit(scope:ListingScope,observed:ListingRecord,commands:readonly ListingEditCommand[]):ListingChange{
 const {task,key,version}=structuredClone(observed);
 if(key[0]!==scope.organizationId||key[1]!==scope.memberId||key[2]!==task.id||
    task.organizationId!==scope.organizationId||task.memberId!==scope.memberId||!Number.isSafeInteger(version)||version<1)
  throw Error("刊登编辑记录身份或版本无效");
 if(!commands.length)throw Error("缺少刊登操作");
 // Project-owned handoffs must use their own original project validation,
 // never these generic text/gallery/schema/approval commands.
 if("projectHandoff" in task&&task.projectHandoff)throw Error("请返回原项目处理该刊登记录");
 let next=task;
 for(const command of commands){
  switch(command.kind){
   case "variant-photo":next=transitionListingVariantPhoto(next,command.colorGroupId,command.role,command.url);break;
   case "gallery":next=transitionListingGallery(next,command.colorId,command.gallery,command.urls);break;
   case "text":next=transitionListingText(next,command.updates);break;
   case "schema":next=transitionListingSchema(next,command.schema);break;
   case "complete":next=transitionListingCompletion(next,command.fields);break;
   case "approve":next=transitionListingApproval(next);break;
   case "submit-workbench-demo":next=transitionWorkBenchDemoSubmission(scope.organizationId,scope.memberId,next);break;
  }
 }
 return {task:next,expectedVersion:version};
}
type CommandSession=Pick<Awaited<ReturnType<typeof createListingRepositorySession>>,"commit">;
export async function executeListingEdit(session:CommandSession,scope:ListingScope,observed:ListingRecord,commands:readonly ListingEditCommand[]):Promise<ListingRecord>{
 const change=prepareListingEdit(scope,observed,commands);
 const [result]=await session.commit([change]);
 return result;
}

type ObservedLedger={records:readonly ListingRecord[];conflicts:readonly ListingConflict[]};
type DemoBatchCommand={kind:"five"|"multi";args:AmazonDemoListingArgs};
type DemoReceiptCommand={kind:"lodge"|"kindle";storeId:string};
/** A fixture may read a whole scoped snapshot, but writes only its exact
 * affected records. Refuse unresolved legacy conflicts rather than treat
 * absent conflicted records as missing fixture tasks. */
function fixtureSnapshot(scope:ListingScope,observed:ObservedLedger){
 const snapshot=structuredClone(observed);
 if(snapshot.conflicts.some(row=>!row.resolution))throw Error("存在未解决的历史刊登冲突，请先核对");
 const rows=new Map<string,ListingRecord>();
 for(const record of snapshot.records){
  const {task,key,version}=record;
  if(key[0]!==scope.organizationId||key[1]!==scope.memberId||key[2]!==task.id||
    task.organizationId!==scope.organizationId||task.memberId!==scope.memberId||
    !Number.isSafeInteger(version)||version<1||rows.has(task.id))throw Error("演示账本身份或版本不一致");
  rows.set(task.id,record);
 }
 return {rows,tasks:[...rows.values()].map(row=>row.task)};
}
export function prepareListingDemoBatch(scope:ListingScope,observed:ObservedLedger,command:DemoBatchCommand):{changes:ListingChange[];result:AmazonDemoListingResult}{
 if(command.args.organizationId!==scope.organizationId||command.args.memberId!==scope.memberId)throw Error("演示任务身份不一致");
 const {rows,tasks}=fixtureSnapshot(scope,observed);
 const plan=command.kind==="five"?planAmazonFiveListingWorkflow(command.args,tasks):planAmazonMultiVariantListingWorkflow(command.args,tasks);
 const changes:ListingChange[]=plan.created.map(task=>{
  if(rows.has(task.id))throw Error("演示任务已存在，不能覆盖");
  return {task,expectedVersion:null};
 });
 for(const task of plan.updated){
  const prior=rows.get(task.id);
  if(!prior)throw Error("原演示任务不存在");
  changes.push({task,expectedVersion:prior.version});
 }
 return {changes,result:plan.result};
}
export async function executeListingDemoBatch(session:CommandSession,scope:ListingScope,observed:ObservedLedger,command:DemoBatchCommand){
 const {changes,result}=prepareListingDemoBatch(scope,observed,command);
 if(changes.length)await session.commit(changes);
 return result;
}
export function prepareListingDemoPhotoRefresh(scope:ListingScope,observed:ObservedLedger):ListingChange[]{
 const {rows,tasks}=fixtureSnapshot(scope,observed);
 return planAmazonFiveDemoPhotoUpdates(tasks).map(task=>({task,expectedVersion:rows.get(task.id)!.version}));
}
export function prepareListingDemoReceipt(scope:ListingScope,observed:ObservedLedger,command:DemoReceiptCommand):ListingChange|undefined{
 const {rows,tasks}=fixtureSnapshot(scope,observed);
 const task=command.kind==="lodge"?planApprovedLodgeSubmission(scope.organizationId,scope.memberId,command.storeId,tasks):planApprovedKindleListing(scope.organizationId,scope.memberId,command.storeId,tasks);
 if(!task)return undefined;
 return {task,expectedVersion:rows.get(task.id)!.version};
}
export async function executeListingDemoReceipt(session:CommandSession,scope:ListingScope,observed:ObservedLedger,command:DemoReceiptCommand){
 const change=prepareListingDemoReceipt(scope,observed,command);
 if(!change)return false;
 await session.commit([change]);
 return true;
}
