import {recoverChatSubmissionMessages} from "./chat-submission-receipt";
/** Browser-local showcase history; isolated by organization and member. */
export type PreviewChatSource={conversationId:string;messageId:number};
export type ChatSnapshot={planningGoal?:string;productHandoffPlan?:boolean;naturalIntentPlan?:boolean;planningSourceMessageId?:number;projectStoreScope?:"none"|"required";resourceEdit?:import('./resource-edit-handoff').ResourceEditTarget|null;id?:string;messages:unknown[];chatActive:boolean;projectId?:string;stores?:string[];resources?:string[];modeIndex?:number;draft?:string;confirmation?:boolean;projectName?:string;projectSteps?:import("./showcase-chat-product-handoff").PreviewChatProjectStep[]|null;taskTitle?:string;taskSteps?:string[];existingProjectId?:string;prepareProjectResources?:boolean;projectResourceExcluded?:string[];scheduleFrequency?:string;scheduleTime?:string;scheduleWeekday?:string;scheduleMonthday?:string};
export type Conversation={id:string;title:string;description:string;time:string;favorite:boolean;deleted?:boolean;snapshot?:ChatSnapshot};
export const activeChatKey=(org:string,member:string)=>"shuomi-chat-outcomes-clean-v1:"+org+":"+member;
export const chatHistoryKey=(org:string,member:string)=>"shuomi-showcase-chat-history-v2:"+encodeURIComponent(org)+":"+encodeURIComponent(member);
export function readChatHistory(org:string,member:string):Conversation[]{
 try{const rows=JSON.parse(localStorage.getItem(chatHistoryKey(org,member))||"[]");return Array.isArray(rows)?rows.filter(r=>r&&typeof r.id==="string"&&typeof r.title==="string"&&typeof r.description==="string"&&typeof r.time==="string"&&typeof r.favorite==="boolean"):[]}catch{return []}
}
export function writeChatHistory(org:string,member:string,rows:Conversation[]){localStorage.setItem(chatHistoryKey(org,member),JSON.stringify(rows.slice(0,100)))}
export function recordChatHistory(org:string,member:string,id:string,snapshot:ChatSnapshot,title:string,description:string){
 const rows=readChatHistory(org,member);const old=rows.find(x=>x.id===id);if(old?.deleted)return;
 const next={id,title:old?.title||title,description,time:new Date().toLocaleString("zh-CN"),favorite:old?.favorite||false,snapshot:{...snapshot,messages:recoverChatSubmissionMessages(org,member,id,snapshot.messages)}};
 writeChatHistory(org,member,[next,...rows.filter(x=>x.id!==id)]);
}
/** A historical link must resolve exactly once within the current organization and member. */
export function readChatHistorySnapshot(org:string,member:string,id:string,messageId?:number):ChatSnapshot|undefined{
 const records=readChatHistory(org,member).filter(row=>row.id===id);
 const row=records.length===1?records[0]:undefined;
 const snapshot=row?.snapshot;
 if(!row||row.deleted||!snapshot||!Array.isArray(snapshot.messages)||(snapshot.id!==undefined&&snapshot.id!==id))return undefined;
 if(messageId!==undefined){
  if(!Number.isSafeInteger(messageId)||messageId<1)return undefined;
  const matches=snapshot.messages.filter((m):m is {id:number;role:unknown;text:unknown}=>Boolean(m&&typeof m==="object"&&"id" in m&&m.id===messageId));
  if(matches.length!==1||matches[0].role!=="user"||typeof matches[0].text!=="string")return undefined;
 }
 return {...snapshot,id,messages:recoverChatSubmissionMessages(org,member,id,snapshot.messages,true)};
}
export function showcaseChatSourcePath(source:PreviewChatSource|undefined,org:string,member:string):string|undefined{
 if(!source||!Number.isSafeInteger(source.messageId)||source.messageId<1||!readChatHistorySnapshot(org,member,source.conversationId,source.messageId))return undefined;
 const query=new URLSearchParams({preview:"1",conversationId:source.conversationId,messageId:String(source.messageId)});
 return "#/workbench/ai/chat/new?"+query.toString();
}
export function openChatHistory(org:string,member:string,row:Conversation){const snapshot=readChatHistorySnapshot(org,member,row.id);if(!snapshot)return false;localStorage.setItem(activeChatKey(org,member),JSON.stringify(snapshot));return true}
export function clearActiveChat(org:string,member:string){localStorage.removeItem(activeChatKey(org,member))}
