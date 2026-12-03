/** Browser-local showcase history; isolated by organization and member. */
export type ChatSnapshot={resourceEdit?:import('./resource-edit-handoff').ResourceEditTarget|null;id?:string;messages:unknown[];chatActive:boolean;projectId?:string;stores?:string[];resources?:string[];modeIndex?:number;draft?:string;confirmation?:boolean;projectName?:string;projectSteps?:{title:string;detail:string;period:string}[]|null;taskTitle?:string;taskSteps?:string[];existingProjectId?:string;prepareProjectResources?:boolean;projectResourceExcluded?:string[];scheduleFrequency?:string;scheduleTime?:string;scheduleWeekday?:string;scheduleMonthday?:string};
export type Conversation={id:string;title:string;description:string;time:string;favorite:boolean;deleted?:boolean;snapshot?:ChatSnapshot};
export const activeChatKey=(org:string,member:string)=>"shuomi-chat-outcomes-clean-v1:"+org+":"+member;
export const chatHistoryKey=(org:string,member:string)=>"shuomi-showcase-chat-history-v2:"+encodeURIComponent(org)+":"+encodeURIComponent(member);
export function readChatHistory(org:string,member:string):Conversation[]{
 try{const rows=JSON.parse(localStorage.getItem(chatHistoryKey(org,member))||"[]");return Array.isArray(rows)?rows.filter(r=>r&&typeof r.id==="string"&&typeof r.title==="string"&&typeof r.description==="string"&&typeof r.time==="string"&&typeof r.favorite==="boolean"):[]}catch{return []}
}
export function writeChatHistory(org:string,member:string,rows:Conversation[]){localStorage.setItem(chatHistoryKey(org,member),JSON.stringify(rows.slice(0,100)))}
export function recordChatHistory(org:string,member:string,id:string,snapshot:ChatSnapshot,title:string,description:string){
 const rows=readChatHistory(org,member);const old=rows.find(x=>x.id===id);if(old?.deleted)return;
 const next={id,title:old?.title||title,description,time:new Date().toLocaleString("zh-CN"),favorite:old?.favorite||false,snapshot};
 writeChatHistory(org,member,[next,...rows.filter(x=>x.id!==id)]);
}
export function openChatHistory(org:string,member:string,row:Conversation){if(!row.snapshot||row.deleted)return false;localStorage.setItem(activeChatKey(org,member),JSON.stringify({...row.snapshot,id:row.id}));return true}
export function clearActiveChat(org:string,member:string){localStorage.removeItem(activeChatKey(org,member))}
