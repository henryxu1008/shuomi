import {describe,expect,it} from "vitest";
import {applyChatJobResult,type OutcomeJobStatus} from "./chat-outcome-state";

const job={messageId:2,jobId:"job-2"};
const message={id:2,text:"waiting",jobId:"job-2",jobStatus:"waiting" as OutcomeJobStatus,approval:"report",projectId:"p-1"};
describe("Chat outcome state",()=>{
 it("updates only the exact message and job, retaining its business references",()=>{
  const differentJob={...message,jobId:"job-other"};
  const differentMessage={...message,id:3};
  const sections=[{heading:"Title",content:"Result"}];
  const result=applyChatJobResult([differentJob,message,differentMessage],job,{status:"completed",sections});
  expect(result[0]).toBe(differentJob);
  expect(result[2]).toBe(differentMessage);
  expect(result[1]).toMatchObject({...message,jobStatus:"ready",outcomeSections:sections,text:"完整成果已生成，可以打开预览并审核。"});
  expect(message.jobStatus).toBe("waiting");
 });
 it("rejects incomplete results rather than marking them ready",()=>{
  for(const sections of [undefined,[],[{heading:"Title",content:" "}],[{heading:"Title",content:"Result"},null]]){
   expect(applyChatJobResult([message],job,{status:"completed",sections})[0]).toMatchObject({jobStatus:"failed",outcomeSections:undefined});
  }
 });
 it("preserves the original job on temporary failure and accepts a later result",()=>{
  const unavailable=applyChatJobResult([message],job,null)[0];
  expect(unavailable).toMatchObject({id:2,jobId:"job-2",jobStatus:"waiting"});
  expect(unavailable.text).toContain("继续尝试查询");
  expect(applyChatJobResult([unavailable],job,{status:"running"})[0].jobStatus).toBe("running");
  const failed=applyChatJobResult([unavailable],job,{status:"failed",error:"network"} )[0];
  expect(failed).toMatchObject({jobStatus:"failed",text:"成果生成失败：network"});
 });
 it("does not overwrite terminal messages with stale responses",()=>{
  for(const status of ["ready","failed","blocked"] as const){
   const terminal={...message,jobStatus:status};
   for(const result of [null,{status:"running"},{status:"completed",sections:[{heading:"A",content:"B"}]}]){
    expect(applyChatJobResult([terminal],job,result)[0]).toBe(terminal);
   }
  }
 });
});
