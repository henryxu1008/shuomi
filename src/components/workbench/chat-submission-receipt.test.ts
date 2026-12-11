// @vitest-environment jsdom
import {beforeEach,describe,expect,it,vi} from "vitest";
import {prepareChatSubmission,settleChatSubmission,recoverChatSubmissionMessages,readChatSubmission,type ChatSubmissionRef} from "./chat-submission-receipt";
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
