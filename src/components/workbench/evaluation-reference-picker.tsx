import type {ShowcaseUploadTask} from "./listing/showcase-upload-tasks";
"use client";
import {ChatReferencePicker} from "./chat-reference-picker";
import {readChatResourceCatalog,chatResourceToken,type ChatResource} from "./chat-resource-catalog";
import {readDemoStoreBindings,demoStoreServiceActive,type DemoStoreBinding} from "./store-binding-demo";
import {evaluationNeedAccepts,type EvaluationNeed} from "./task-evaluation-gate";
import {evaluationStepMatches} from "./evaluation-step-reference";
export const evaluationResourceButton=(kind:string)=>kind==="skill"?"选择技能":kind==="knowledge"?"选择知识库":kind==="report"?"选择报告":"选择已有数据";
export function selectableEvaluationStores(org:string,member:string,allowedIds?:string[]):DemoStoreBinding[]{
 return readDemoStoreBindings(org).filter(s=>(member==="admin"||s.ownerMemberId===member)&&!s.archived&&Boolean(s.platformStoreId)&&s.platformIdStatus!=="获取失败"&&!s.connectionIssue&&demoStoreServiceActive(s)&&(!allowedIds||allowedIds.includes(s.id)));
}
const tabFor=(kind:string)=>kind==="skill"?"我的技能":kind==="knowledge"?"我的知识库":kind==="report"?"我的报告":"我的数据";
export function EvaluationReferencePicker({org,member,need,storeIds=[],allowedStoreIds,onClose,onStores,onResource,observedTasks}:{org:string;member:string;need:EvaluationNeed|"store";storeIds?:string[];allowedStoreIds?:string[];observedTasks?:readonly ShowcaseUploadTask[];onClose:()=>void;onStores:(ids:string[])=>void;onResource:(resource:ChatResource)=>void}){
 const resources=need==="store"?[]:readChatResourceCatalog(org,member,[],observedTasks).filter(r=>evaluationNeedAccepts(need,r)).sort((a,b)=>Number(evaluationStepMatches(b.name+" "+b.description,need.name,""))-Number(evaluationStepMatches(a.name+" "+a.description,need.name,"")));
 const stores=need==="store"?selectableEvaluationStores(org,member,allowedStoreIds):[];
 return <ChatReferencePicker mode={need==="store"?"stores":"resources"} resources={resources} stores={stores} nested single={need!=="store"} lockedTab={need==="store"?undefined:tabFor(need.kind)} initial={need==="store"?storeIds.filter(id=>stores.some(s=>s.id===id)):[]} onClose={onClose} onConfirm={ids=>{if(need==="store"){onStores(ids);return;}const item=readChatResourceCatalog(org,member,[],observedTasks).find(r=>chatResourceToken(r)===ids[0]&&evaluationNeedAccepts(need,r));if(item)onResource(item)}}/>;
}
