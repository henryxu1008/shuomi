import {beforeEach,expect,it} from "vitest";
import {loadAgentCatalog} from "./agent-resource-catalog";
import {savePersonalPreviewSkill} from "./showcase-skill-library";
import {writeKnowledgeState} from "./showcase-knowledge-groups";

beforeEach(()=>sessionStorage.clear());

it("links only the current organization and member's saved My Skills, not canned samples",async()=>{
 savePersonalPreviewSkill({name:"我的图片校验技能",description:"检查图片属性"},"org-a","member-a");
 savePersonalPreviewSkill({name:"其他同事的技能",description:"其他用户私有"},"org-a","member-b");
 savePersonalPreviewSkill({name:"其他企业的技能",description:"其他企业私有"},"org-b","member-a");
 const active=await loadAgentCatalog("skills",{organizationId:"org-a",memberId:"member-a",preview:true},new AbortController().signal);
 expect(active.items.map(item=>item.name)).toEqual(["我的图片校验技能"]);
 expect(active.items[0]?.key).toBe("preview:personal:我的图片校验技能");
 const other=await loadAgentCatalog("skills",{organizationId:"org-a",memberId:"member-b",preview:true},new AbortController().signal);
 expect(other.items.map(item=>item.name)).toEqual(["其他同事的技能"]);
});

it("does not fabricate knowledge bases when the preview cannot reach the real enterprise library",async()=>{
 const result=await loadAgentCatalog("knowledge",{organizationId:"org-a",memberId:"member-a",preview:true},new AbortController().signal);
 expect(result.items).toEqual([]);
 expect(result.notice).toContain("尚未连接正式知识库服务");
});

 it("links only knowledge saved under the active preview member and organization",async()=>{
  const item=(id:string,name:string)=>({id,name,description:"资料",origin:"我的" as const,group:""});
  writeKnowledgeState("org-a","member-a",{groups:[],items:[item("a","我的资料")]});
  writeKnowledgeState("org-a","member-b",{groups:[],items:[item("b","同事资料")]});
  writeKnowledgeState("org-b","member-a",{groups:[],items:[item("c","其他企业资料")]});
  const result=await loadAgentCatalog("knowledge",{organizationId:"org-a",memberId:"member-a",preview:true},new AbortController().signal);
  expect(result.items.map(x=>x.key)).toEqual(["preview:knowledge:a"]);
  expect(result.items.map(x=>x.name)).toEqual(["我的资料"]);
 });
