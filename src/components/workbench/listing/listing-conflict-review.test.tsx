// @vitest-environment jsdom
import {afterEach,describe,expect,it,vi} from "vitest";
import {act,cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import {ListingConflictReviewGate} from "./listing-conflict-review";
import type {ListingPageRepository} from "./listing-repository-boundary";
import type {ListingSessionState} from "./listing-repository-session";
import type {ListingConflict,ListingRecord} from "./listing-transaction-repository";
import type {ShowcaseUploadTask} from "./showcase-upload-tasks";

const scope={organizationId:"org",memberId:"member"};
const task:ShowcaseUploadTask={id:"task-a",...scope,source:"采集批次",batchId:"batch",batchName:"Batch",productIds:["SKU"],productCount:1,missingCount:0,storeId:"store",storeName:"Store",platform:"SHEIN",region:"US",storeType:"全托管",rule:"original",agentId:null,agentName:null,templateId:null,mode:"平台草稿",status:"待审核",createdAt:"2026-12-11T00:00:00Z",demo:true};
const conflict:ListingConflict={key:[scope.organizationId,scope.memberId,task.id],candidates:[task,{...task,status:"待平台提交",rule:"reviewed"}]};
const ready=(conflicts:ListingConflict[],records:ListingRecord[]=[]):ListingSessionState=>({status:"ready",writing:false,data:{migrated:true,records,conflicts}});
function setup(initial=ready([conflict])){
 let state=initial;
 const listeners=new Set<()=>void>();
 const publish=(next:ListingSessionState)=>{state=next;for(const listener of listeners)listener()};
 const commit=vi.fn(async()=>[] as ListingRecord[]);
 const resolve=vi.fn(async(observed:ListingConflict,selectedIndex:number)=>{
  const row:ListingRecord={key:observed.key,version:1,task:observed.candidates[selectedIndex]};
  publish(ready([{...observed,resolution:{selectedIndex,recordVersion:1,resolvedAt:task.createdAt}}],[row]));
  return row;
 });
 const refresh=vi.fn(async()=>{});
 const session:ListingPageRepository={getScope:()=>scope,getSnapshot:()=>state,subscribe(listener){listeners.add(listener);return ()=>{listeners.delete(listener)}},commit,resolve,refresh};
 render(<ListingConflictReviewGate session={session}><p>Business content</p></ListingConflictReviewGate>);
 return {publish,resolve,refresh,commit};
}
const confirm=()=>screen.getByRole("button",{name:"确认采用所选版本"}) as HTMLButtonElement;
const checkbox=()=>screen.getByRole("checkbox") as HTMLInputElement;
const choose=(version:number)=>fireEvent.click(screen.getByRole("radio",{name:"候选版本 "+version}));
afterEach(cleanup);
describe("initial listing conflict review",()=>{
 it("requires an explicit candidate and acknowledgment, and keeps all original candidates",async()=>{
  const {resolve,commit}=setup();
  expect(screen.queryByText("Business content")).toBeNull();
  expect(screen.getAllByRole("radio").every(node=>!(node as HTMLInputElement).checked)).toBe(true);
  expect(confirm().disabled).toBe(true);
  expect(checkbox().disabled).toBe(true);
  choose(2);
  expect(confirm().disabled).toBe(true);
  fireEvent.click(checkbox());
  fireEvent.click(confirm());
  await waitFor(()=>expect(screen.getByText("Business content")).toBeTruthy());
  expect(resolve).toHaveBeenCalledTimes(1);
  expect(resolve).toHaveBeenCalledWith(conflict,1);
  expect(commit).not.toHaveBeenCalled();
  expect(conflict.candidates).toHaveLength(2);
 });
 it("invalidates an old selection when a different candidate set is received",()=>{
  const {publish,resolve}=setup();
  choose(1);fireEvent.click(checkbox());
  act(()=>publish(ready([{...conflict,candidates:[task,{...task,rule:"concurrent edit"}]}])));
  expect(confirm().disabled).toBe(true);
  expect(checkbox().checked).toBe(false);
  expect(screen.getAllByRole("radio").every(node=>!(node as HTMLInputElement).checked)).toBe(true);
  expect(resolve).not.toHaveBeenCalled();
 });
 it("requires rereading and fresh confirmation after a rejected transaction",async()=>{
  const {resolve,refresh}=setup();
  resolve.mockRejectedValueOnce(Error("历史冲突已变化，请重新读取"));
  choose(2);fireEvent.click(checkbox());fireEvent.click(confirm());
  await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("历史冲突已变化"));
  expect(screen.queryByText("Business content")).toBeNull();
  expect(confirm().disabled).toBe(true);
  expect(resolve).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button",{name:"重新读取冲突"}));
  await waitFor(()=>expect(screen.queryByRole("alert")).toBeNull());
  expect(refresh).toHaveBeenCalled();
  expect(confirm().disabled).toBe(true);
  choose(1);fireEvent.click(checkbox());fireEvent.click(confirm());
  await waitFor(()=>expect(screen.getByText("Business content")).toBeTruthy());
  expect(resolve).toHaveBeenLastCalledWith(conflict,0);
 });
 it("does not expose or resolve another member's candidate",()=>{
  const foreign={...conflict,candidates:[task,{...task,memberId:"other",rule:"private foreign record"}]};
  const {resolve}=setup(ready([foreign]));
  expect(screen.getByRole("alert").textContent).toContain("身份");
  expect(screen.queryByText("private foreign record")).toBeNull();
  expect(screen.queryByRole("radio")).toBeNull();
  expect(screen.queryByText("Business content")).toBeNull();
  expect(resolve).not.toHaveBeenCalled();
 });
 it("blocks confirmation while a repository transaction is running",()=>{
  const {publish,resolve}=setup();
  choose(1);fireEvent.click(checkbox());
  act(()=>publish({...ready([conflict]),writing:true} as ListingSessionState));
  expect(confirm().disabled).toBe(true);
  expect(resolve).not.toHaveBeenCalled();
 });
});
