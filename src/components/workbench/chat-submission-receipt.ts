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

export type ChatSubmissionIntent={
 kind:"knowledge"|"skill"|"report";
 request:string;
 resource?:{id:string;version:number};
 evaluation?:{owner:"task"|"project";id:string;needKey:string};
};
type SubmissionMessage={
 request?:string;approval?:string;submissionId?:string;submissionIntent?:ChatSubmissionIntent;
 jobStatus?:string;jobId?:string;
 resourceEdit?:{kind:string;id:string;version:number}|null;
 evaluationTarget?:ChatSubmissionIntent["evaluation"];
};
/** Approval belongs to the UI; it may disappear when a newer draft is created.
 * The original immutable request is the duplicate-check authority. */
export function hasUnresolvedChatSubmission(rows:readonly SubmissionMessage[],intent:ChatSubmissionIntent):boolean{
 return rows.some(row=>{
  if(row.jobId||(row.jobStatus!=="waiting"&&row.jobStatus!=="unknown"))return false;
  const stored=row.submissionIntent;
  if(stored)return stored.kind===intent.kind&&stored.request===intent.request&&
   stored.resource?.id===intent.resource?.id&&stored.resource?.version===intent.resource?.version&&
   stored.evaluation?.owner===intent.evaluation?.owner&&stored.evaluation?.id===intent.evaluation?.id&&stored.evaluation?.needKey===intent.evaluation?.needKey;
  if(row.request!==intent.request)return false;
  const kind=row.resourceEdit?.kind??row.approval;
  if(kind&&kind!==intent.kind)return false;
  if(row.resourceEdit&&(row.resourceEdit.id!==intent.resource?.id||row.resourceEdit.version!==intent.resource?.version))return false;
  if(row.evaluationTarget&&(row.evaluationTarget.owner!==intent.evaluation?.owner||row.evaluationTarget.id!==intent.evaluation?.id||row.evaluationTarget.needKey!==intent.evaluation?.needKey))return false;
  // Older persisted submissions may lack an immutable kind after approval was removed.
  return Boolean(row.submissionId||kind);
 });
}
export type ChatSubmissionResult={state:"accepted";jobId:string}|{state:"unknown"};
/** Bound the whole POST acknowledgement, including JSON decoding. Never retry.
 * Abort only the client request; the remote operation may already exist. */
export async function awaitChatSubmission(
 send:(signal:AbortSignal)=>Promise<Response>,timeoutMs=30000
):Promise<ChatSubmissionResult>{
 const controller=new AbortController();
 let timer:ReturnType<typeof setTimeout>|undefined;
 const deadline=new Promise<ChatSubmissionResult>(resolve=>{
  timer=setTimeout(()=>{controller.abort();resolve({state:"unknown"})},timeoutMs);
 });
 const request=(async():Promise<ChatSubmissionResult>=>{
  try{
   const response=await send(controller.signal);
   if(!response.ok)return {state:"unknown"};
   const value=await response.json() as {jobId?:unknown}|null;
   return !controller.signal.aborted&&typeof value?.jobId==="string"&&value.jobId.trim()
    ?{state:"accepted",jobId:value.jobId}:{state:"unknown"};
  }catch{return {state:"unknown"};}
 })();
 try{return await Promise.race([request,deadline]);}
 finally{if(timer!==undefined)clearTimeout(timer);}
}
