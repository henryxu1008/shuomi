import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {startChatJobPolling,type ChatJobResponse} from "./chat-job-polling";

const job={messageId:1,jobId:"job-one"};
describe("Chat serial polling",()=>{
 beforeEach(()=>vi.useFakeTimers());
 afterEach(()=>vi.useRealTimers());
 it("does not overlap slow reads and stops polling terminal jobs",async()=>{
  let finish!:(result:ChatJobResponse)=>void;
  const read=vi.fn(()=>new Promise<ChatJobResponse>(resolve=>{finish=resolve}));
  const onResult=vi.fn(),onUnavailable=vi.fn();
  const stop=startChatJobPolling([job],{read,onResult,onUnavailable,intervalMs:1000,requestTimeoutMs:30000});
  try{
   await vi.advanceTimersByTimeAsync(5000);
   expect(read).toHaveBeenCalledTimes(1);
   finish({status:"running"});
   await vi.advanceTimersByTimeAsync(1000);
   expect(read).toHaveBeenCalledTimes(2);
   finish({status:"completed",sections:[{heading:"A",content:"B"}]});
   await vi.advanceTimersByTimeAsync(10000);
   expect(read).toHaveBeenCalledTimes(2);
   expect(onResult).toHaveBeenCalledTimes(2);
   expect(onUnavailable).not.toHaveBeenCalled();
  }finally{stop()}
 });
 it("aborts obsolete reads and ignores late responses after conversation cleanup",async()=>{
  let finish!:(result:ChatJobResponse)=>void;
  let signal!:AbortSignal;
  const read=vi.fn((_job:typeof job,s:AbortSignal)=>{signal=s;return new Promise<ChatJobResponse>(resolve=>{finish=resolve})});
  const onResult=vi.fn(),onUnavailable=vi.fn();
  const stop=startChatJobPolling([job],{read,onResult,onUnavailable});
  stop();
  expect(signal.aborted).toBe(true);
  finish({status:"completed"});
  await vi.advanceTimersByTimeAsync(60000);
  expect(onResult).not.toHaveBeenCalled();
  expect(onUnavailable).not.toHaveBeenCalled();
  expect(read).toHaveBeenCalledTimes(1);
 });
 it("times out a slow request without losing its identity and retries",async()=>{
  const read=vi.fn((_job:typeof job,signal:AbortSignal)=>new Promise<ChatJobResponse>((_resolve,reject)=>signal.addEventListener("abort",()=>reject(Error("aborted")),{once:true})));
  const onResult=vi.fn(),onUnavailable=vi.fn();
  const stop=startChatJobPolling([job],{read,onResult,onUnavailable,intervalMs:1000,requestTimeoutMs:2000});
  try{
   await vi.advanceTimersByTimeAsync(2000);
   expect(onUnavailable).toHaveBeenCalledWith(job);
   expect(onResult).not.toHaveBeenCalled();
   await vi.advanceTimersByTimeAsync(1000);
   expect(read).toHaveBeenCalledTimes(2);
   expect(read.mock.calls[1][0]).toEqual(job);
  }finally{stop()}
 });
});

it("releases the request deadline immediately on conversation cleanup even if the transport ignores abort",async()=>{
 vi.useFakeTimers();
 let finish!:(result:ChatJobResponse)=>void;
 const read=vi.fn(()=>new Promise<ChatJobResponse>(resolve=>{finish=resolve}));
 const onResult=vi.fn(),onUnavailable=vi.fn();
 try{
  const stop=startChatJobPolling([job],{read,onResult,onUnavailable,requestTimeoutMs:30000});
  expect(vi.getTimerCount()).toBe(1);
  stop();
  expect(vi.getTimerCount()).toBe(0);
  finish({status:"completed"});
  await vi.advanceTimersByTimeAsync(60000);
  expect(onResult).not.toHaveBeenCalled();
  expect(onUnavailable).not.toHaveBeenCalled();
  expect(read).toHaveBeenCalledTimes(1);
 }finally{vi.useRealTimers()}
});

it("continues to other jobs and ignores stale transport results after a deadline",async()=>{
 vi.useFakeTimers();
 const second={messageId:2,jobId:"job-two"};
 let finishOld!:(result:ChatJobResponse)=>void;
 let oldSignal!:AbortSignal;
 let firstReads=0;
 const read=vi.fn((ref:typeof job,signal:AbortSignal)=>{
  if(ref.jobId===job.jobId&&++firstReads===1){
   oldSignal=signal;
   return new Promise<ChatJobResponse>(resolve=>{finishOld=resolve});
  }
  return Promise.resolve({status:"completed",sections:[ref.jobId]});
 });
 const onResult=vi.fn(),onUnavailable=vi.fn();
 const stop=startChatJobPolling([job,second],{read,onResult,onUnavailable,requestTimeoutMs:2000,intervalMs:1000});
 try{
  await vi.advanceTimersByTimeAsync(2000);
  expect(oldSignal.aborted).toBe(true);
  expect(onUnavailable.mock.calls).toEqual([[job]]);
  expect(onResult.mock.calls).toEqual([[second,{status:"completed",sections:[second.jobId]}]]);
  await vi.advanceTimersByTimeAsync(1000);
  expect(read.mock.calls.map(([ref])=>ref.jobId)).toEqual([job.jobId,second.jobId,job.jobId]);
  expect(onResult.mock.calls).toEqual([[second,{status:"completed",sections:[second.jobId]}],[job,{status:"completed",sections:[job.jobId]}]]);
  finishOld({status:"failed",error:"stale response"});
  await vi.advanceTimersByTimeAsync(10000);
  expect(onResult).toHaveBeenCalledTimes(2);
  expect(onUnavailable).toHaveBeenCalledTimes(1);
  expect(read).toHaveBeenCalledTimes(3);
  expect(vi.getTimerCount()).toBe(0);
 }finally{stop();vi.useRealTimers()}
});
