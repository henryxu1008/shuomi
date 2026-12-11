import {describe,expect,it} from "vitest";
import {orderedProjectTasks,firstIncompleteTaskIndex,isFiniteExecutionTask,projectTaskPositionLabel} from "./project-step-order";
import {summarizeProjectWorkflow,type PreviewProject} from "./showcase-project-data";

describe("project tasks follow a single confirmed sequence",()=>{
 it("sorts by fixed sequence rather than errors, pending and running priority",()=>{
  const rows=[{id:"third",sequence:3,state:"errors"},{id:"first",sequence:1,state:"completed"},{id:"second",sequence:2,state:"running"}];
  const ordered=orderedProjectTasks(rows);
  expect(ordered.map(x=>x.id)).toEqual(["first","second","third"]);
  expect(firstIncompleteTaskIndex(ordered)).toBe(1);
 });
 it("only exposes the earliest incomplete execution step",()=>{
  const rows=orderedProjectTasks([{id:"a",state:"completed"},{id:"b",state:"pending"},{id:"c",state:"errors"}]);
  expect(firstIncompleteTaskIndex(rows)).toBe(1);
  expect(rows.filter(isFiniteExecutionTask)).toHaveLength(3);
  expect(firstIncompleteTaskIndex(rows.map(x=>({...x,state:"completed"})))).toBe(-1);
 });
 it("does not treat a periodic execution result as a sequential project step",()=>{
  const rows=orderedProjectTasks([{id:"plan-run",state:"completed",planId:"schedule-1",sequence:0},{id:"step-one",state:"completed",sequence:1},{id:"step-two",state:"pending",sequence:2}]);
  expect(rows.filter(isFiniteExecutionTask).map(row=>row.id)).toEqual(["step-one","step-two"]);
  expect(firstIncompleteTaskIndex(rows.filter(isFiniteExecutionTask))).toBe(1);
 });
 it("counts explicitly sequenced analysis tasks but excludes continuous monitoring",()=>{
  const rows=orderedProjectTasks([
   {id:"store-check",sequence:1,state:"completed" as const},
   {id:"analysis-stage",sequence:2,state:"pending" as const,sourceKind:"analysis" as const},
   {id:"background-analytics",state:"running" as const,sourceKind:"analysis" as const}
  ]);
  const finite=rows.filter(isFiniteExecutionTask);
  expect(finite.map(row=>row.id)).toEqual(["store-check","analysis-stage"]);
  expect(firstIncompleteTaskIndex(finite)).toBe(1);
  const summary=summarizeProjectWorkflow({status:"进行中"} as PreviewProject,rows.map(row=>({...row,description:row.id})));
  expect(summary).toMatchObject({total:2,completed:1,status:"待确认",progress:50});
 });
 it("does not make a project wait for a future task while current step runs",()=>{
  const project={status:"进行中"} as PreviewProject;
  const tasks=[
   {id:"first",description:"First completed step",state:"completed" as const},
   {id:"second",description:"Current running step",state:"running" as const},
   {id:"third",description:"Future pending step",state:"pending" as const},
   {id:"monitor",description:"Background analysis",state:"running" as const,sourceKind:"analysis" as const}
  ];
  const result=summarizeProjectWorkflow(project,tasks);
  expect(result.status).toBe("进行中");
  expect(result.total).toBe(3);
  expect(result.completed).toBe(1);
  expect(result.progress).toBe(33);
 });
});

describe("uniform current-task label",()=>{
 it("uses the earliest unfinished sequential task instead of arbitrary milestone text",()=>{
  expect(projectTaskPositionLabel([{sequence:3,state:"pending"},{sequence:1,state:"completed"},{sequence:2,state:"pending"}],true,3)).toBe("正在执行任务二");
  expect(projectTaskPositionLabel([{state:"completed"},{state:"completed"}],true,2)).toBe("全部任务已完成");
  expect(projectTaskPositionLabel([],false,3)).toBe("待启动任务一");
  expect(projectTaskPositionLabel([],false,0)).toBe("尚未规划任务");
 });
 it("does not use scheduled monitoring tasks as execution steps",()=>{
  expect(projectTaskPositionLabel([{state:"scheduled"},{state:"completed",sequence:1},{state:"running",sequence:2}],true,2)).toBe("正在执行任务二");
 });
});

it("keeps the current milestone aligned with an unconfirmed evaluation",()=>{
 const tasks=[{sequence:1,state:"completed"},{sequence:2,state:"completed",evaluationAwaitingConfirmation:true},{sequence:3,state:"completed"}];
 expect(firstIncompleteTaskIndex(tasks)).toBe(1);
 expect(projectTaskPositionLabel(tasks,true,3)).toBe("正在执行任务二");
});

describe("project outcome verification is separate from execution completion",()=>{
 it("keeps descriptive Chat outcomes unverified after every task completes",()=>{
  const project={id:"research",status:"进行中",started:true,expectedOutcomes:["竞品调研报告"]} as PreviewProject;
  const tasks=[{id:"research-step",projectId:project.id,state:"completed" as const,description:"调研步骤结束",result:"步骤完成"}];
  expect(summarizeProjectWorkflow(project,tasks)).toMatchObject({
   status:"待确认",completed:1,total:1,progress:99,executionEnded:true,
   readyForAcceptance:false,acceptanceValid:false,unverifiedExpectedOutcomes:["竞品调研报告"]
  });
 });
 it("retains completed execution for plans without declared outcomes",()=>{
  const project={id:"legacy",status:"进行中",started:true} as PreviewProject;
  const tasks=[{id:"step",projectId:project.id,state:"completed" as const,description:"步骤结束"}];
  expect(summarizeProjectWorkflow(project,tasks)).toMatchObject({status:"已完成",progress:100,acceptanceValid:true});
 });
 it("does not change paused or stopped project status",()=>{
  const tasks=[{id:"step",state:"completed" as const,description:"步骤结束"}];
  for(const lifecycle of ["paused","stopped"] as const){
   const project={status:"进行中",lifecycle,expectedOutcomes:["报告"]} as PreviewProject;
   expect(summarizeProjectWorkflow(project,tasks)).toMatchObject({status:"进行中",acceptanceValid:false});
  }
 });
});
