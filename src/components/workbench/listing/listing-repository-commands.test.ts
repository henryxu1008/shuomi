// @vitest-environment jsdom
import {describe,expect,it,vi} from "vitest";
import {prepareListingEdit,executeListingEdit} from "./listing-repository-commands";
import type {ListingRecord} from "./listing-transaction-repository";
import type {ShowcaseUploadTask} from "./showcase-upload-tasks";

const scope={organizationId:"org",memberId:"member"};
const task:ShowcaseUploadTask={
 id:"task",...scope,source:"采集批次",batchId:"batch",batchName:"batch",productIds:["SKU-1"],productCount:1,missingCount:0,
 storeId:"store",storeName:"store",platform:"SHEIN",region:"US",storeType:"全托管",rule:"demo",
 agentId:null,agentName:null,templateId:null,mode:"平台草稿",status:"待审核",createdAt:"2026-12-11T00:00:00Z",demo:true,
 demoProduct:{sourceName:"Original",sourceDescription:"Original description",sourceImages:["/assets/original.png"],optimizedName:"Draft",optimizedDescription:"Draft description",optimizedImages:[],missingFields:[],agentRun:"模拟已优化"}
};
const observed:ListingRecord={key:["org","member","task"],version:7,task};

describe("versioned listing commands",()=>{
 it("combines text and approval in a single change without mutating original evidence",()=>{
  const change=prepareListingEdit(scope,observed,[{kind:"text",updates:{title:"Reviewed title"}},{kind:"approve"}]);
  expect(change.expectedVersion).toBe(7);
  expect(change.task).toMatchObject({status:"待平台提交",textEdits:{title:"Reviewed title"},demoProduct:{sourceName:"Original",sourceImages:["/assets/original.png"]}});
  expect(observed.task.status).toBe("待审核");
  expect(observed.task.textEdits).toBeUndefined();
 });
 it("does not commit any edit if a later business validation fails",async()=>{
  const commit=vi.fn(async()=>[] as ListingRecord[]);
  const invalid={...observed,task:{...task,missingCount:1,demoProduct:{...task.demoProduct!,missingFields:["title"]}}};
  await expect(executeListingEdit({commit},scope,invalid,[{kind:"text",updates:{title:"Edited"}},{kind:"approve"}])).rejects.toThrow();
  expect(commit).not.toHaveBeenCalled();
 });
 it("uses the captured version and propagates an explicit repository conflict",async()=>{
  const commit=vi.fn(async()=>{throw Error("版本冲突")});
  await expect(executeListingEdit({commit},scope,observed,[{kind:"text",updates:{title:"Edited"}}])).rejects.toThrow("版本冲突");
  expect(commit).toHaveBeenCalledWith([expect.objectContaining({expectedVersion:7})]);
 });
 it("refuses other scopes and project-owned handoffs",()=>{
  expect(()=>prepareListingEdit({...scope,memberId:"other"},observed,[{kind:"approve"}])).toThrow();
  const projectTask={...task,projectHandoff:{projectId:"project"}};
  expect(()=>prepareListingEdit(scope,{...observed,task:projectTask},[{kind:"approve"}])).toThrow("原项目");
 });
});
