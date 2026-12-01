import {describe,it,expect} from "vitest";
import {updateKnowledgeVersion,updateKnowledgeHistory,versionNumber,visibleHistory} from "./knowledge-version-history";
const base={name:"POD 审核规范",description:"【知识正文】\\n原审核规则",updated:1000};
describe("knowledge revision lifecycle",()=>{
 it("does not create revisions for title-only edits",()=>{
  const next=updateKnowledgeVersion(base,{name:"改名",description:base.description},0,2000);
  expect(versionNumber(next)).toBe(1);expect(next.versions).toBeUndefined();
 });
 it("records previous body as a historical version on substantive edit",()=>{
  const next=updateKnowledgeVersion(base,{name:"POD",description:"新的审核规则"},2,3000);
  expect(versionNumber(next)).toBe(2);
  expect(next.versions?.[0]).toMatchObject({version:1,name:base.name,description:base.description,usedBy:2});
 });
 it("retains historical content until explicit deletion",()=>{
  const next=updateKnowledgeVersion(base,{name:"POD",description:"第二版"},3,3000);
  expect(visibleHistory(next)).toHaveLength(1);
  expect(visibleHistory(next)[0]).toMatchObject({description:base.description,usedBy:3});
 });
 it("archives and restores historical versions without dropping their bodies",()=>{
  const next=updateKnowledgeVersion(base,{name:"POD",description:"第二版"},0,3000);
  const archived=updateKnowledgeHistory(next,1,"archive",4000);
  expect(archived.versions?.[0]).toMatchObject({version:1,archivedAt:4000,description:base.description});
  const restored=updateKnowledgeHistory(archived,1,"restore",5000);
  expect(restored.versions?.[0]).toMatchObject({version:1,description:base.description});
  expect(restored.versions?.[0].archivedAt).toBeUndefined();
 });
 it("deletes a used version body but retains an auditable tombstone",()=>{
  const next=updateKnowledgeVersion(base,{name:"POD",description:"第二版"},3,3000);
  expect(()=>updateKnowledgeHistory(next,1,"delete",4000)).toThrow("只能删除已归档");
  const archived=updateKnowledgeHistory(next,1,"archive",3500);
  const removed=updateKnowledgeHistory(archived,1,"delete",4000);
  expect(removed.versions?.[0].description).toBeUndefined();
  expect(removed.versions?.[0]).toMatchObject({version:1,usedBy:3,deletedAt:4000});
  expect(()=>updateKnowledgeHistory(removed,2,"delete")).toThrow("当前版本不可删除");
 });
});
