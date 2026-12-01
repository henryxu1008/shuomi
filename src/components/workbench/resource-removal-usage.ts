import {readPreviewProjects} from "./showcase-project-data";

export type ResourceKind="skill"|"knowledge"|"report";
export type ActiveResourceUsage={projects:number;tasks:number;total:number;completedProjects:number;completedTasks:number};

/** Only unfinished work blocks removal. Completed work retains its historical reference metadata. */
export function activeResourceUsage(org:string,member:string,kind:ResourceKind,id:string,name?:string):ActiveResourceUsage{
 const matches=(ref:{kind?:string;id?:string;label?:string})=>ref.kind===kind&&(ref.id===id||(!!name&&ref.label===name));
 const projects=readPreviewProjects(org,member).filter(project=>project.links?.some(matches));
 const doneProject=(project:(typeof projects)[number])=>project.status==="已完成"||(project.status==="已归档"&&project.previousStatus==="已完成");
 const activeProjects=projects.filter(project=>!doneProject(project));
 const taskKey="shuomi-task-center-clean-v1:"+org+":"+member;
 let activeTasks=0,completedTasks=0;
 try{
  const tasks:unknown=JSON.parse(sessionStorage.getItem(taskKey)||"[]");
  if(Array.isArray(tasks))for(const task of tasks){
   if(!task||typeof task!=="object")continue;
   const row=task as {state?:string;archivedAt?:number;resourceIds?:string[];resourceRefs?:Array<{id:string;kind:string}>};
   if(!(row.resourceIds?.includes(id)||row.resourceRefs?.some(ref=>ref.id===id&&ref.kind===kind)))continue;
   if(row.state==="completed"||row.archivedAt)completedTasks++;else activeTasks++;
  }
 }catch{}
 return {projects:activeProjects.length,tasks:activeTasks,total:activeProjects.length+activeTasks,completedProjects:projects.length-activeProjects.length,completedTasks};
}
