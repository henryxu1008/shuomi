/** Versioned evaluation results: immutable snapshots of findings, not execution evidence. */
export type EvaluationJournalEntry={version:number;checkedAt:string;trigger:"condition-change"|"manual";outcome:"blocked"|"passed";issues:{key:string;title:string;detail:string;kind:string}[]};
export type EvaluationJournalOwner={evaluationRequired?:boolean;evaluationCheckedAt?:string;evaluationHistory?:EvaluationJournalEntry[]};
export function evaluationRevision(owner:EvaluationJournalOwner,issues:readonly {key:string;title:string;detail:string;kind:string}[],trigger:EvaluationJournalEntry["trigger"],checkedAt=new Date().toISOString()):EvaluationJournalOwner{
 const prior=owner.evaluationHistory??[];
 const version=prior.reduce((max,row)=>Math.max(max,row.version),0)+1;
 return {evaluationRequired:issues.length>0,evaluationCheckedAt:checkedAt,evaluationHistory:[...prior,{version,checkedAt,trigger,outcome:issues.length?"blocked":"passed",issues:issues.map(({key,title,detail,kind})=>({key,title,detail,kind}))}]};
}
export const evaluationVersion=(owner:EvaluationJournalOwner)=>owner.evaluationHistory?.at(-1)?.version??0;
