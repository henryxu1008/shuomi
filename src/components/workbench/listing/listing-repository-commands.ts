import {
 transitionListingVariantPhoto,transitionListingGallery,transitionListingText,transitionListingSchema,
 transitionListingCompletion,transitionListingApproval,transitionWorkBenchDemoSubmission,type ShowcaseUploadTask,type ListingVariantPhotoRole
} from "./showcase-upload-tasks";
import type {PlatformFieldSchema} from "./showcase-platform-field-schema";
import type {ListingRecord,ListingChange,ListingScope} from "./listing-transaction-repository";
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
