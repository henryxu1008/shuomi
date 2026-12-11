/** A browser-local request receipt, not a server idempotency guarantee.
 * Scoped to the original identity, conversation, message and request token.
 * The pending receipt is written before POST; a missing response is UNKNOWN,
 * not evidence that the service did not start the job.
 */
export type ChatSubmissionRef={organizationId:string;memberId:string;conversationId:string;messageId:number;submissionId:string};
export type ChatSubmissionReceipt=ChatSubmissionRef&({state:"pending"}|{state:"accepted";jobId:string}|{state:"unknown"});
export const chatSubmissionChanged="shuomi:chat-submission-receipt-changed";
const key=(ref:ChatSubmissionRef)=>"shuomi:chat-submission-v1:"+JSON.stringify([ref.organizationId,ref.memberId,ref.conversationId,ref.messageId,ref.submissionId]);
export const unknownSubmissionText="生成请求的服务端接收状态未知，未自动重试。请先核对服务端任务，避免重复生成。";
export const acceptedSubmissionText="服务端已接收生成任务。可切换页面，返回原会话查看具体内容。";
export function readChatSubmission(ref:ChatSubmissionRef):ChatSubmissionReceipt|undefined{
 try{
  const value=JSON.parse(localStorage.getItem(key(ref))||"null") as ChatSubmissionReceipt|null;
  if(!value||value.organizationId!==ref.organizationId||value.memberId!==ref.memberId||value.conversationId!==ref.conversationId||
     value.messageId!==ref.messageId||value.submissionId!==ref.submissionId)return;
  if(value.state==="pending"||value.state==="unknown"||(value.state==="accepted"&&typeof value.jobId==="string"&&value.jobId.trim()))return value;
 }catch{/* Unknown, never automatically retry. */}
}
export function prepareChatSubmission(ref:ChatSubmissionRef){
 if(localStorage.getItem(key(ref))!==null)throw Error("生成请求已存在，不能重复提交。");
 localStorage.setItem(key(ref),JSON.stringify({...ref,state:"pending"}));
}
export function settleChatSubmission(ref:ChatSubmissionRef,result:{state:"accepted";jobId:string}|{state:"unknown"}){
 const prior=readChatSubmission(ref);
 if(!prior||prior.state!=="pending")throw Error("原生成请求记录不可核对。");
 const receipt:ChatSubmissionReceipt={...ref,...result};
 localStorage.setItem(key(ref),JSON.stringify(receipt));
 if(typeof window!=="undefined")window.dispatchEvent(new CustomEvent(chatSubmissionChanged,{detail:ref}));
 return receipt;
}
export function recoverChatSubmissionMessages<T>(organizationId:string,memberId:string,conversationId:string,messages:T[],reopened=false):T[]{
 return messages.map(message=>{
  if(!message||typeof message!=="object")return message;
  const row=message as {id?:number;role?:string;submissionId?:string;jobId?:string;jobStatus?:string;text?:string};
  if(row.role!=="assistant"||!Number.isSafeInteger(row.id)||typeof row.submissionId!=="string"||row.jobId||
     (row.jobStatus!=="waiting"&&row.jobStatus!=="unknown"))return message;
  const receipt=readChatSubmission({organizationId,memberId,conversationId,messageId:row.id!,submissionId:row.submissionId});
  if(receipt?.state==="accepted")return {...message,jobId:receipt.jobId,jobStatus:"running",text:acceptedSubmissionText};
  if(receipt?.state==="unknown"||reopened)return {...message,jobStatus:"unknown",text:unknownSubmissionText};
  return message;
 });
}
