// @vitest-environment jsdom
import {act,cleanup,renderHook} from "@testing-library/react";
import {afterEach,describe,expect,it,vi} from "vitest";
import {useListingEditorTransaction} from "./use-listing-editor-transaction";
import {executeListingEdit} from "./listing-repository-commands";
import type {ListingRecord} from "./listing-transaction-repository";
import type {ListingPageRepository} from "./listing-repository-boundary";
import type {ListingSessionState} from "./listing-repository-session";
import type {ShowcaseUploadTask} from "./showcase-upload-tasks";

vi.mock("./listing-repository-commands",()=>({executeListingEdit:vi.fn()}));
const execute=vi.mocked(executeListingEdit);
const scope={organizationId:"org",memberId:"member"};
const record=(id:string,version:number):ListingRecord=>({
 key:["org","member",id],version,task:{
 id,...scope,source:"采集批次",batchId:"batch",batchName:"Batch",productIds:[id],productCount:1,missingCount:0,storeId:"store",storeName:"Store",platform:"SHEIN",region:"US",storeType:"全托管",rule:"demo",agentId:null,agentName:null,templateId:null,mode:"平台草稿",status:"待审核",createdAt:"2026-12-11T00:00:00Z",demo:true
 } satisfies ShowcaseUploadTask
});
const ready=(records:ListingRecord[],writing=false):Extract<ListingSessionState,{status:"ready"}>=>({status:"ready",writing,data:{records,conflicts:[],migrated:true}});
const repository=(records:ListingRecord[],writing=false)=>{
 const state=ready(records,writing);
 const session:ListingPageRepository={getScope:()=>scope,getSnapshot:()=>state,subscribe:()=>()=>{},refresh:async()=>{},commit:vi.fn(async()=>[]),resolve:vi.fn(async()=>{throw Error("not used")})};
 return {session,state};
};
describe("listing editor transaction",()=>{
 afterEach(()=>{cleanup();vi.resetAllMocks()});
 it("retains the captured version across repository refreshes and updates it after a successful edit",async()=>{
  const old=record("a",1),newer=record("a",2);
  const {result,rerender}=renderHook(({repo})=>useListingEditorTransaction(scope,repo),{initialProps:{repo:repository([old])}});
  act(()=>result.current.captureEdit("a"));
  expect(result.current.ownEdit).not.toBe(old);
  rerender({repo:repository([newer])});
  expect(result.current.ownEdit?.version).toBe(1);
  execute.mockResolvedValueOnce(record("a",3));
  await act(async()=>{await result.current.edit([{kind:"text",updates:{title:"Edited"}}])});
  expect(execute.mock.calls[0][2]).toMatchObject({version:1});
  expect(result.current.ownEdit?.version).toBe(3);
 });
 it("does not replace a newly opened editor when an older edit finishes",async()=>{
  const {result}=renderHook(()=>useListingEditorTransaction(scope,repository([record("a",1),record("b",4)])));
  act(()=>result.current.captureEdit("a"));
  let finish!:(value:ListingRecord)=>void;
  execute.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve}));
  let work!:Promise<ShowcaseUploadTask>;
  act(()=>{work=result.current.edit([{kind:"text",updates:{title:"Edited"}}])});
  expect(result.current.writing).toBe(true);
  await expect(result.current.runCommand(async()=>1)).rejects.toThrow("已有刊登操作正在保存");
  act(()=>result.current.captureEdit("b"));
  await act(async()=>{finish(record("a",2));await work});
  expect(result.current.ownEdit).toMatchObject({version:4,task:{id:"b"}});
  expect(result.current.writing).toBe(false);
 });
 it("releases the write guard after a rejected command and preserves the observed version",async()=>{
  const {result}=renderHook(()=>useListingEditorTransaction(scope,repository([record("a",7)])));
  act(()=>result.current.captureEdit("a"));
  execute.mockRejectedValueOnce(Error("版本冲突"));
  await act(async()=>{await expect(result.current.edit([{kind:"approve"}])).rejects.toThrow("版本冲突")});
  expect(result.current.ownEdit?.version).toBe(7);
  expect(result.current.writing).toBe(false);
  expect(result.current.commandBusy.current).toBe(false);
 });
});
