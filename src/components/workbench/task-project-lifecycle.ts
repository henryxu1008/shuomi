/** Derive lifecycle without mutating task execution history. */
export function inheritedTaskLifecycle(task:{state:string;archivedAt?:number;projectId?:string},project?:{lifecycle?:string;status?:string}):"paused"|"stopped"|undefined {
 if(!task.projectId||task.archivedAt||task.state==="completed"||project?.status==="已归档")return undefined;
 return project?.lifecycle==="paused"||project?.lifecycle==="stopped"?project.lifecycle:undefined;
}
