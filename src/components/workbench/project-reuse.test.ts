import {describe,it,expect} from "vitest";
import {prepareProjectReuse} from "./project-reuse";
import type {PreviewProject} from "./showcase-project-data";
import type {ShowcaseTask} from "./showcase-task-center";
const source:PreviewProject={id:"original",name:"店铺诊断项目",goal:"核实经营数据",scope:"美国站",category:"店铺经营",milestone:"全部完成",progress:100,status:"已完成",started:true,updated:1,visited:1,reports:["old-report"],resources:["知识库"],links:[{kind:"knowledge",id:"k1",label:"规范",status:"演示可引用"}]};
const tasks:ShowcaseTask[]=[{id:"task1",projectId:"original",name:"第一步",description:"核对数据",state:"completed",scope:"美国站",time:"完成",result:"历史执行结果",resourceIds:["k1"]}];
describe("reuse completed project",()=>{
 it("rerun creates a linked new execution round, without reusing old task IDs or results",()=>{
  const rerun=prepareProjectReuse(source,tasks,[source],"rerun","new-round",42);
  expect(rerun).toMatchObject({id:"new-round",sourceProjectId:"original",reuseMode:"rerun",executionRound:2,started:false,progress:0});
  expect(rerun.stages).toEqual([{title:"第一步",detail:"核对数据",state:"待开始",resourceIds:["k1"]}]);
  expect(rerun.reports).toEqual([]);
  expect(tasks[0].state).toBe("completed");
  expect(tasks[0].result).toBe("历史执行结果");
 });
 it("copy creates independently editable draft without an execution-round number",()=>{
  const copy=prepareProjectReuse(source,tasks,[source],"copy","copy-id",50);
  expect(copy).toMatchObject({id:"copy-id",sourceProjectId:"original",reuseMode:"copy",started:false,progress:0});
  expect(copy.executionRound).toBeUndefined();
  expect(copy.name).toContain("副本");
  expect(copy.stages?.[0]?.state).toBe("待开始");
 });
});
