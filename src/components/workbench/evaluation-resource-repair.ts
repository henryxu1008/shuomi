import type {ShowcaseTask,ProjectResourceSnapshot} from "./showcase-task-center";
import type {EvaluationNeed} from "./task-evaluation-gate";
import {evaluationNeedAccepts} from "./task-evaluation-gate";
import type {ExecutionResource} from "./task-execution-preflight";
import {evaluationStepMatches} from "./evaluation-step-reference";

/** Explicitly repair a live reference without overwriting executed step evidence. */
export function bindEvaluationResource(task:ShowcaseTask,need:EvaluationNeed,resource:ExecutionResource,snapshots:ProjectResourceSnapshot[]):ShowcaseTask|null{
 if(task.archivedAt||task.state==="completed"||!evaluationNeedAccepts(need,resource))return null;
 const oldId=need.replaceResourceId,oldKind=need.replaceResourceKind;
 const matches=(r:{id:string;kind:string})=>Boolean(oldId&&r.id===oldId&&(!oldKind||r.kind===oldKind));
 const refs=task.resourceRefs?.length?task.resourceRefs:(task.resourceIds??[]).map(id=>({id,kind:task.resourceSnapshots?.find(s=>s.id===id)?.kind??""}));
 if(oldId&&!refs.some(matches))return null;
 if(!oldId&&!task.evaluationNeeds?.some(n=>n.key===need.key))return null;
 const prior=task.resourceSnapshots??[];
 const historical=prior.filter(s=>matches(s));
 const active=[...prior.filter(s=>!matches(s)&&!snapshots.some(n=>n.id===s.id&&n.kind===s.kind)),...snapshots];
 const nextRefs=[...refs.filter(r=>!matches(r)&&(r.id!==resource.id||r.kind!==resource.kind)),{id:resource.id,kind:resource.kind}];
 const now=new Date().toISOString();
 const stepMatch=(step:NonNullable<ShowcaseTask["executionSteps"]>[number])=>evaluationStepMatches(step.title+" "+(step.detail??""),need.name,resource.name);
 const hasMatched=task.executionSteps?.some(step=>step.state!=="completed"&&stepMatch(step));
 return {...task,evaluationRequired:true,evaluationAwaitingConfirmation:false,evaluationConfirmedAt:undefined,
  evaluationNeeds:(task.evaluationNeeds??[]).map(n=>n.key===need.key||Boolean(oldId&&n.resourceId===oldId&&n.resourceKind===oldKind)?{...n,resourceId:resource.id,resourceKind:resource.kind}:n),
  resourceRefs:nextRefs,resourceIds:[...new Set(nextRefs.map(r=>r.id))],resourceSnapshots:active,
  historicalResourceSnapshots:[...(task.historicalResourceSnapshots??[]),...historical],
  executionSteps:task.executionSteps?.map(step=>{if(step.state==="completed")return step;const prior=step.resourceVersionIds??[];const shouldAttach=prior.some(matches)||(!oldId&&(!hasMatched||stepMatch(step)));const next=prior.filter(r=>!matches(r)&&!(shouldAttach&&snapshots.some(s=>s.id===r.id&&s.kind===r.kind)));return {...step,resourceVersionIds:[...next,...(shouldAttach?snapshots.map(s=>({id:s.id,kind:s.kind,version:s.version})):[])]}}),
  history:[...(task.history??[]),{time:now,event:(oldId?"评估替换失效引用："+oldId+" → ":"评估补齐资源：")+resource.id+(resource.version?" · "+resource.version:"")+"；待重新评估"}]};
}
