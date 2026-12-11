import {useEffect,type Dispatch,type SetStateAction} from "react";
import {startChatJobPolling,type ChatJobRef,type ChatJobResponse} from "./chat-job-polling";

export type OutcomeSection={heading:string;content:string};
export type OutcomeJobStatus="waiting"|"running"|"ready"|"blocked"|"failed"|"unknown";

type OutcomeMessage={id:number;text:string;jobId?:string;jobStatus?:OutcomeJobStatus;outcomeSections?:OutcomeSection[]};
const isPending=(message:OutcomeMessage)=>Boolean(message.jobId)&&message.jobStatus!=="ready"&&message.jobStatus!=="failed"&&message.jobStatus!=="blocked";
function validSections(value:unknown):OutcomeSection[]|null{if(!Array.isArray(value)||!value.length)return null;const sections=value.filter((s):s is OutcomeSection=>Boolean(s&&typeof s.heading==="string"&&typeof s.content==="string"&&s.heading.trim()&&s.content.trim()));return sections.length===value.length?sections:null}

export function applyChatJobResult<M extends OutcomeMessage>(messages:M[],job:ChatJobRef,result:ChatJobResponse|null):M[]{
 return messages.map(message=>{
  if(message.id!==job.messageId||message.jobId!==job.jobId||!isPending(message))return message;
  if(result===null)return {...message,text:"暂时无法查询生成任务，仍保留原任务编号，将继续尝试查询。"};
  if(result.status==="completed"){
   const sections=validSections(result.sections);
   return {...message,jobStatus:sections?"ready":"failed",outcomeSections:sections||undefined,text:sections?"完整成果已生成，可以打开预览并审核。":"生成服务未返回完整成果，无法确认保存。"};
  }
  if(result.status==="failed")return {...message,jobStatus:"failed",text:"成果生成失败："+(result.error||"请稍后重试。")};
  if(result.status==="running")return {...message,jobStatus:"running",text:"正在生成具体内容。可关闭弹窗，任务由生成服务继续处理。"};
  return message;
 });
}

/** Only the reader belongs to this component lifecycle; remote jobs are retained. */
export function useChatOutcomePolling<M extends OutcomeMessage>(outcomeApi:string|undefined|null,organizationId:string,memberId:string,conversationId:string,messages:M[],setMessages:Dispatch<SetStateAction<M[]>>){
 const pollingKey=JSON.stringify(messages.filter(isPending).map(m=>({messageId:m.id,jobId:m.jobId!})));
 useEffect(()=>{
  if(!outcomeApi)return;
  const jobs=JSON.parse(pollingKey) as ChatJobRef[];
  if(!jobs.length)return;
  return startChatJobPolling(jobs,{
   read:async(job,signal)=>{
    const response=await fetch(outcomeApi+"/"+encodeURIComponent(job.jobId),{headers:{"Accept":"application/json"},cache:"no-store",signal});
    if(!response.ok)throw Error("HTTP "+response.status);
    return await response.json() as ChatJobResponse;
   },
   onResult:(job,result)=>setMessages(current=>applyChatJobResult(current,job,result)),
   onUnavailable:job=>setMessages(current=>applyChatJobResult(current,job,null)),
  });
 },[outcomeApi,pollingKey,conversationId,organizationId,memberId,setMessages]);
}
