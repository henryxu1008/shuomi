import type {ResourceDefinition} from "./resource-definition-schema";
export type KnowledgeRevision={version:number;name:string;description?:string;definition?:ResourceDefinition;createdAt:number;hidden?:boolean;archivedAt?:number;deletedAt?:number;usedBy?:number;deletedNote?:string};
export type VersionedKnowledge={name:string;description:string;definition?:ResourceDefinition;updated?:number;version?:number;versions?:KnowledgeRevision[]};
export const versionNumber=(k:VersionedKnowledge)=>Math.max(1,k.version??1);
export function updateKnowledgeVersion<T extends VersionedKnowledge>(item:T,next:Pick<VersionedKnowledge,"name"|"description"|"definition">,usedBy=0,now=Date.now()):T & VersionedKnowledge{
 const semanticChanged=item.description!==next.description||JSON.stringify(item.definition??null)!==JSON.stringify(next.definition??null);
 if(!semanticChanged)return {...item,name:next.name,updated:now};
 const current=versionNumber(item);
 const snapshot:KnowledgeRevision={version:current,name:item.name,description:item.description,definition:item.definition,createdAt:item.updated??now,usedBy};
 const revisions=[...(item.versions??[]),snapshot];
 return {...item,...next,version:current+1,versions:revisions,updated:now};
}
export function updateKnowledgeHistory<T extends VersionedKnowledge>(item:T,version:number,action:"delete"|"archive"|"restore",now=Date.now()):T & VersionedKnowledge{
 if(version===versionNumber(item))throw Error("当前版本不可删除");
 const current=item.versions?.find(v=>v.version===version);
 if(!current||current.deletedAt)throw Error("历史版本不存在");
 if(action==="delete"&&!current.archivedAt)throw Error("只能删除已归档的历史版本");
 if(action==="archive")return {...item,versions:(item.versions??[]).map(v=>v.version===version?{...v,archivedAt:now}:v)};
 if(action==="restore")return {...item,versions:(item.versions??[]).map(v=>v.version===version?{...v,archivedAt:undefined}:v)};
 const revised=(item.versions??[]).map(v=>v.version!==version?v:{...v,hidden:false,deletedAt:now,deletedNote:"正文已按用户请求删除",description:undefined,definition:undefined});
 return {...item,versions:revised};
}
export function visibleHistory<T extends VersionedKnowledge>(item:T,includeHidden=false):KnowledgeRevision[]{
 return (item.versions??[]).filter(v=>includeHidden||!v.hidden).sort((a,b)=>b.version-a.version);
}
