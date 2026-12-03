import type {ResourceDefinition,ResourceKind} from "./resource-definition-schema";
export type ResourceEditTarget={kind:ResourceKind;id:string;version:number;original:ResourceDefinition;draft:ResourceDefinition;group?:string};
const handoffKey=(org:string,member:string,token:string)=>"shuomi-resource-edit:"+encodeURIComponent(org)+":"+encodeURIComponent(member)+":"+token;
export const resourceEditLabel=(kind:ResourceKind)=>kind==="knowledge"?"知识库":kind==="skill"?"技能":"报告";
export function resourceEditPath(org:string,member:string,target:ResourceEditTarget){
 const token=crypto.randomUUID();
 sessionStorage.setItem(handoffKey(org,member,token),JSON.stringify(target));
 const q=new URLSearchParams({preview:"1",[target.kind+"Mode"]:"revise",resourceEditToken:token});
 return "/workbench/ai/chat/new?"+q.toString();
}
export function readResourceEdit(org:string,member:string,q:URLSearchParams):ResourceEditTarget|null{
 const token=q.get("resourceEditToken");
 if(!token||!/^[-a-f0-9]{36}$/i.test(token))return null;
 try{const target=JSON.parse(sessionStorage.getItem(handoffKey(org,member,token))||"null") as ResourceEditTarget|null;
 return target&&["knowledge","skill","report"].includes(target.kind)&&q.get(target.kind+"Mode")==="revise"&&typeof target.id==="string"&&Number.isInteger(target.version)&&target.original?.kind===target.kind&&target.draft?.kind===target.kind&&Array.isArray(target.original.fields)&&Array.isArray(target.draft.fields)?target:null;}catch{return null;}
}
