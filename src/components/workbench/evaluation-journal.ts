/** Versioned evaluation results: immutable snapshots of findings, not execution evidence. */
export type EvaluationJournalEntry={version:number;checkedAt:string;trigger:"condition-change"|"manual"|"automatic";outcome:"blocked"|"passed";issues:{key:string;title:string;detail:string;kind:string}[]};
export type EvaluationJournalOwner={evaluationAwaitingConfirmation?:boolean;evaluationConfirmedAt?:string;evaluationRequired?:boolean;evaluationCheckedAt?:string;evaluationHistory?:EvaluationJournalEntry[]};
export function evaluationRevision(owner:EvaluationJournalOwner,issues:readonly {key:string;title:string;detail:string;kind:string}[],trigger:EvaluationJournalEntry["trigger"],checkedAt=new Date().toISOString()):EvaluationJournalOwner{
 const prior=owner.evaluationHistory??[];
 const version=prior.reduce((max,row)=>Math.max(max,row.version),0)+1;
 return {evaluationRequired:issues.length>0,evaluationAwaitingConfirmation:issues.length===0,evaluationConfirmedAt:undefined,evaluationCheckedAt:checkedAt,evaluationHistory:[...prior,{version,checkedAt,trigger,outcome:issues.length?"blocked":"passed",issues:issues.map(({key,title,detail,kind})=>({key,title,detail,kind}))}]};
}
/** Fresh checks persist the outcome without authorizing execution. Repeated focus or reload is idempotent. */
export function settleAutomaticEvaluation<T extends EvaluationJournalOwner>(owner:T,issues:readonly {key:string;title:string;detail:string;kind:string}[]):T{
 if(!owner.evaluationRequired)return owner;
 if(issues.length&&owner.evaluationHistory?.at(-1)?.outcome==="blocked")return owner;
 return {...owner,...evaluationRevision(owner,issues,"automatic")};
}
export const evaluationVersion=(owner:EvaluationJournalOwner)=>owner.evaluationHistory?.at(-1)?.version??0;

/** Confirmation only unlocks a checked plan; it does not execute or fabricate a result. */
export function confirmEvaluation(owner:EvaluationJournalOwner,issues:readonly {key:string;title:string;detail:string;kind:string}[],at=new Date().toISOString()):EvaluationJournalOwner|null{
 if(!owner.evaluationAwaitingConfirmation||owner.evaluationRequired||issues.length||owner.evaluationHistory?.at(-1)?.outcome!=="passed")return null;
 return {evaluationRequired:false,evaluationAwaitingConfirmation:false,evaluationConfirmedAt:at};
}
/** Hold the workflow state until the evaluation is confirmed. The source remains
 * authoritative and is read again on confirmation; no original business mutation. */
export function preserveEvaluationGate<T extends EvaluationJournalOwner&{state:string;progress?:number;result?:string;executionSteps?:unknown}>(previous:T,projected:T):T{
 if(!previous.evaluationRequired&&!previous.evaluationAwaitingConfirmation)return projected;
 return {...projected,state:previous.state,progress:previous.progress,result:previous.result,executionSteps:previous.executionSteps};
}
