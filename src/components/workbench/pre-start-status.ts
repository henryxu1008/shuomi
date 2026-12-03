/** Display-only classification. Keep persisted task/project lifecycle and
 * execution source records intact; confirmation is a separate user action. */
export type PreStartProject={
 started?:boolean;status:string;lifecycle?:"active"|"paused"|"stopped";
};
export type PreStartTask={
 state:string;startedAt?:string;archivedAt?:number;
 evaluationRequired?:boolean;evaluationAwaitingConfirmation?:boolean;
};
export type EvaluationPhaseOwner={
 evaluationRequired?:boolean;evaluationAwaitingConfirmation?:boolean;
 evaluationHistory?:{outcome:"passed"|"blocked"}[];
};
export function isPreStartProject(project:PreStartProject){
 return project.started===false&&project.status!=="已归档"&&project.status!=="已完成"&&project.lifecycle!=="paused"&&project.lifecycle!=="stopped";
}
export function isPreStartTask(task:PreStartTask,projectStarted=false){
 if(task.archivedAt||task.startedAt||projectStarted||task.state==="completed")return false;
 if(task.state==="scheduled")return Boolean(task.evaluationRequired||task.evaluationAwaitingConfirmation);
 if(task.state==="errors")return Boolean(task.evaluationRequired||task.evaluationAwaitingConfirmation);
 return task.state==="pending"||task.state==="revision"||Boolean(task.evaluationRequired||task.evaluationAwaitingConfirmation);
}
export function evaluationPhase(owner:EvaluationPhaseOwner):"评估中"|"评估通过"|"需要处理"{
 if(owner.evaluationAwaitingConfirmation&&!owner.evaluationRequired&&owner.evaluationHistory?.at(-1)?.outcome==="passed")return "评估通过";
 if(owner.evaluationRequired&&owner.evaluationHistory?.at(-1)?.outcome==="blocked")return "需要处理";
 return "评估中";
}
