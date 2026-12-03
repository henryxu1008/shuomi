import {describe,it,expect} from "vitest";
import {evaluationRevision,confirmEvaluation,preserveEvaluationGate,settleAutomaticEvaluation} from "./evaluation-journal";
import {projectSequentialProgress} from "./project-step-order";
const issue={key:"store",title:"授权异常",detail:"重新授权",kind:"store"};
describe("assessment confirmation barrier",()=>{
 it("automatically records a passed check once without changing execution state",()=>{
  const original:{id:string;state:string;progress:number;result:string}&import("./evaluation-journal").EvaluationJournalOwner={id:"a",evaluationRequired:true,state:"running",progress:30,result:"原结果"};
  const passed=settleAutomaticEvaluation(original,[]);
  expect(passed).toMatchObject({evaluationRequired:false,evaluationAwaitingConfirmation:true,state:"running",progress:30,result:"原结果"});
  expect(passed.evaluationHistory?.at(-1)).toMatchObject({outcome:"passed",trigger:"automatic",version:1});
  expect(settleAutomaticEvaluation(passed,[])).toBe(passed);
  const blocked={...original,...evaluationRevision(original,[issue],"condition-change")};
  expect(settleAutomaticEvaluation(blocked,[issue])).toBe(blocked);
  const recovered=settleAutomaticEvaluation(blocked,[]);
  expect(recovered.evaluationHistory?.map(e=>e.outcome)).toEqual(["blocked","passed"]);
  expect(recovered.evaluationAwaitingConfirmation).toBe(true);
 });
 it("requires explicit confirmation and retains original version history",()=>{
  const checked=evaluationRevision({},[],"manual");
  expect(checked.evaluationAwaitingConfirmation).toBe(true);
  expect(confirmEvaluation(checked,[issue])).toBeNull();
  expect(confirmEvaluation(checked,[])).toMatchObject({evaluationRequired:false,evaluationAwaitingConfirmation:false});
  expect(checked.evaluationHistory?.length).toBe(1);
 });
 it("cannot overwrite the workflow before the user confirms",()=>{
  const previous={id:"t",state:"pending",progress:20,result:"已保留",evaluationAwaitingConfirmation:true};
  const projection={...previous,state:"completed",progress:100,result:"外部结果"};
  expect(preserveEvaluationGate(previous,projection)).toMatchObject({state:"pending",progress:20,result:"已保留"});
  expect(preserveEvaluationGate({...previous,evaluationAwaitingConfirmation:false},projection)).toBe(projection);
 });
 it("does not count unconfirmed completion in sequential project progress",()=>{
  const progress=projectSequentialProgress([{id:"a",state:"completed",evaluationAwaitingConfirmation:true},{id:"b",state:"completed"}]);
  expect(progress.completed).toBe(0);
  expect(progress.blockedIds.has("b")).toBe(true);
 });
});
