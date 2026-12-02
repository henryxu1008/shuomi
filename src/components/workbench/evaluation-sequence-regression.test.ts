import {describe,it,expect} from "vitest";
import {projectSequentialProgress} from "./project-step-order";
import {markEvaluationRequired,taskEvaluationIssues} from "./task-evaluation-gate";

describe("evaluation and sequential execution guards",()=>{
 it("counts only the completed prefix and preserves the later source result",()=>{
  const later={id:"3",sequence:3,state:"completed",result:"原业务回执"};
  const rows=[later,{id:"2",sequence:2,state:"errors"},{id:"1",sequence:1,state:"completed"}];
  const result=projectSequentialProgress(rows);
  expect(result.completed).toBe(1);
  expect(result.current?.id).toBe("2");
  expect(result.blockedIds.has("3")).toBe(true);
  expect(later.state).toBe("completed");
  expect(later.result).toBe("原业务回执");
 });
 it("persists a blocked evaluation until an explicit recheck",()=>{
  const task={id:"t",name:"商品核对",state:"pending" as const,resourceIds:["deleted"]};
  const blocked=markEvaluationRequired(task,taskEvaluationIssues(task,[],[],[]));
  expect(blocked).toMatchObject({evaluationRequired:true});
  expect(markEvaluationRequired(blocked,[])).toBe(blocked);
 });
 it("never modifies completed history",()=>{
  const task={id:"t",name:"历史任务",state:"completed" as const};
  expect(markEvaluationRequired(task,[{key:"resource",title:"资源失效",detail:"历史记录",kind:"resource"}])).toBe(task);
 });
});
