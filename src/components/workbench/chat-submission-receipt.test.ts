// @vitest-environment jsdom
import {beforeEach,describe,expect,it,vi} from "vitest";
import {prepareChatSubmission,settleChatSubmission,recoverChatSubmissionMessages,readChatSubmission,hasUnresolvedChatSubmission,awaitChatSubmission,type ChatSubmissionIntent,type ChatSubmissionRef} from "./chat-submission-receipt";
import {recordChatHistory,readChatHistorySnapshot} from "./showcase-chat-history";

const ref:ChatSubmissionRef={organizationId:"org",memberId:"member",conversationId:"original",messageId:2,submissionId:"request-1"};
const pending={id:2,role:"assistant",submissionId:"request-1",jobStatus:"waiting",text:"waiting"};
const messages=[{id:1,role:"user",text:"Generate"},pending];

describe("original Chat submission recovery",()=>{
 beforeEach(()=>localStorage.clear());
 it("recovers a late acknowledgement in the original conversation after switching and reopening",()=>{
  prepareChatSubmission(ref);
  recordChatHistory("org","member","original",{id:"original",chatActive:true,messages},"Original","Generate");
  recordChatHistory("org","member","another",{id:"another",chatActive:true,messages},"Another","Other");
  settleChatSubmission(ref,{state:"accepted",jobId:"remote-job"});
  expect(readChatHistorySnapshot("org","member","original")?.messages[1]).toMatchObject({jobStatus:"running",jobId:"remote-job"});
  expect(readChatHistorySnapshot("org","member","another")?.messages[1]).toMatchObject({jobStatus:"unknown"});
  expect(recoverChatSubmissionMessages("org","other-member","original",messages,true)[1]).not.toHaveProperty("jobId");
  expect(recoverChatSubmissionMessages("another-org","member","original",messages,true)[1]).not.toHaveProperty("jobId");
 });
 it("never treats an interrupted POST as a confirmed failure or retries its identity",()=>{
  prepareChatSubmission(ref);
  expect(()=>prepareChatSubmission(ref)).toThrow();
  expect(recoverChatSubmissionMessages("org","member","original",messages,true)[1]).toMatchObject({jobStatus:"unknown"});
  settleChatSubmission(ref,{state:"unknown"});
  expect(readChatSubmission(ref)).toMatchObject({state:"unknown"});
  expect(()=>settleChatSubmission(ref,{state:"accepted",jobId:"other"})).toThrow();
 });
 it("does not overwrite an already reviewed or completed message",()=>{
  prepareChatSubmission(ref);
  settleChatSubmission(ref,{state:"accepted",jobId:"remote-job"});
  const ready={...pending,jobStatus:"ready",jobId:"remote-job",text:"result"};
  expect(recoverChatSubmissionMessages("org","member","original",[ready],true)).toEqual([ready]);
 });
 it("fails before submission if the local request receipt cannot be saved",()=>{
  const spy=vi.spyOn(Storage.prototype,"setItem").mockImplementation(()=>{throw Error("quota");});
  try{expect(()=>prepareChatSubmission(ref)).toThrow();expect(readChatSubmission(ref)).toBeUndefined();}
  finally{spy.mockRestore()}
 });
});

describe("immutable request protection and acknowledgement deadline",()=>{
 const intent:ChatSubmissionIntent={kind:"knowledge",request:"A",resource:{id:"resource-a",version:2}};
 it("blocks original UNKNOWN A after another draft removes its approval",()=>{
  const row={...pending,request:"A",submissionIntent:intent,jobStatus:"unknown",approval:undefined};
  expect(hasUnresolvedChatSubmission([row],intent)).toBe(true);
  expect(hasUnresolvedChatSubmission([row],{...intent,request:"B"})).toBe(false);
  expect(hasUnresolvedChatSubmission([row],{...intent,resource:{id:"resource-b",version:2}})).toBe(false);
  expect(hasUnresolvedChatSubmission([{...row,jobId:"known-job"}],intent)).toBe(false);
 });
 it("preserves protection for legacy resource requests whose approval was removed",()=>{
  const row={...pending,request:"A",jobStatus:"unknown",resourceEdit:{kind:"knowledge",id:"resource-a",version:2}};
  expect(hasUnresolvedChatSubmission([row],intent)).toBe(true);
  expect(hasUnresolvedChatSubmission([row],{...intent,kind:"report"})).toBe(false);
 });
 it("bounds a request that never receives response headers without retrying",async()=>{
  vi.useFakeTimers();
  try{
   const send=vi.fn((_signal:AbortSignal)=>new Promise<Response>(()=>{}));
   const result=awaitChatSubmission(send,1000);
   await vi.advanceTimersByTimeAsync(1000);
   await expect(result).resolves.toEqual({state:"unknown"});
   expect(send).toHaveBeenCalledTimes(1);
   expect(send.mock.calls[0][0].aborted).toBe(true);
  }finally{vi.useRealTimers()}
 });
 it("bounds JSON response decoding and ignores a late receipt after timeout",async()=>{
  vi.useFakeTimers();
  try{
   let finish!:(value:{jobId:string})=>void;
   const json=vi.fn(()=>new Promise<{jobId:string}>(resolve=>{finish=resolve}));
   const send=vi.fn(async(_signal:AbortSignal)=>({ok:true,json} as unknown as Response));
   const result=awaitChatSubmission(send,1000);
   await vi.advanceTimersByTimeAsync(1000);
   await expect(result).resolves.toEqual({state:"unknown"});
   finish({jobId:"late"});
   await Promise.resolve();
   expect(send).toHaveBeenCalledTimes(1);
   expect(send.mock.calls[0][0].aborted).toBe(true);
  }finally{vi.useRealTimers()}
 });
 it("returns a valid acknowledged task ID before timeout",async()=>{
  const send=vi.fn(async(_signal:AbortSignal)=>({ok:true,json:async()=>({jobId:"accepted-job"})} as unknown as Response));
  await expect(awaitChatSubmission(send)).resolves.toEqual({state:"accepted",jobId:"accepted-job"});
  expect(send).toHaveBeenCalledTimes(1);
 });
});
