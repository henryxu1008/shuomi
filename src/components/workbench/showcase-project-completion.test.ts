import {describe,it,expect} from "vitest";
import {summarizeProjectWorkflow,syncProjectCompletionFromTasks,writePreviewProjects,readPreviewProjects,type PreviewProject} from "./showcase-project-data";
import type {ShowcaseTask} from "./showcase-task-center";
const project=(extra:Partial<PreviewProject>={}):PreviewProject=>({
 id:"p1",name:"项目",goal:"核查业务",scope:"美国站",category:"运营",milestone:"业务检查",progress:0,
 status:"待确认",updated:1,visited:1,reports:[],resources:[],started:true,...extra
});
const task=(id:string,state:ShowcaseTask["state"]):ShowcaseTask=>({
 id,projectId:"p1",name:id,description:"已关联业务任务",scope:"演示",state,time:"模拟"
});
describe("project completion without final acceptance",()=>{
 it("marks a project completed once all one-off tasks are complete, without acceptance metadata or a report",()=>{
  const result=summarizeProjectWorkflow(project(),[task("one","completed"),task("two","completed")]);
  expect(result).toMatchObject({status:"已完成",completed:2,total:2,progress:100,acceptanceValid:true});
 });
 it("does not mark an incomplete project complete even if a stale approval exists",()=>{
  const result=summarizeProjectWorkflow(project({status:"已完成",finalAcceptance:{
   confirmedAt:1,confirmedBy:"old",conclusion:"旧版手动验收",taskFingerprint:"older",reportIds:[]
  }}),[task("one","completed"),task("two","pending")]);
  expect(result).toMatchObject({status:"待确认",completed:1,total:2,acceptanceValid:false});
 });
 it("keeps paused, stopped and archived lifecycle states despite completed tasks",()=>{
  for(const lifecycle of ["paused","stopped"] as const){
   expect(summarizeProjectWorkflow(project({lifecycle,status:"待确认"}),[task("one","completed")]).status).toBe("待确认");
  }
  expect(summarizeProjectWorkflow(project({status:"已归档"}),[task("one","completed")]).status).toBe("已归档");
 });
 it("excludes recurring scheduled checks from the one-off project completion denominator",()=>{
  expect(summarizeProjectWorkflow(project(),[task("one","completed"),task("cron","scheduled")])).toMatchObject({
   status:"已完成",total:1,completed:1
  });
 });
 it("excludes manual runs of a scheduled plan from project completion counts",()=>{
  const rows=[task("one","completed"),{...task("run","completed"),planId:"cron-1"},task("two","pending")];
  expect(summarizeProjectWorkflow(project(),rows)).toMatchObject({status:"待确认",total:2,completed:1,progress:50});
 });
 it("persists automatic completion for all project consumers without requiring a report",()=>{
  const org="completion-test-org",member="member";
  writePreviewProjects([project()],org,member);
  expect(syncProjectCompletionFromTasks(org,member,[task("one","completed"),task("two","completed")])).toBe(1);
  expect(readPreviewProjects(org,member)[0]).toMatchObject({status:"已完成",progress:100});
  expect(syncProjectCompletionFromTasks(org,member,[task("one","completed"),task("two","completed")])).toBe(0);
  expect(syncProjectCompletionFromTasks(org,member,[task("one","completed"),task("two","pending")])).toBe(1);
  expect(readPreviewProjects(org,member)[0]).toMatchObject({status:"待确认",progress:50});
 });
 it("does not auto-complete a project that has no execution tasks",()=>{
  expect(summarizeProjectWorkflow(project(),[]).status).not.toBe("已完成");
 });
});
