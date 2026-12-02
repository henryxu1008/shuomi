import type {DemoProjectTask,PreviewProject} from "./showcase-project-data";
import type {BusinessSourceRecord} from "./project-business-source";
import {projectSequentialProgress} from "./project-step-order";

const actions:Record<string,string>={order:"跟踪订单履约进度",listing:"跟踪商品刊登进度",podPrint:"核对印花审核状态",inventory:"核对商品库存",analysis:"核对店铺经营数据",goal:"核对经营目标",store:"核对店铺绑定信息"};
export function projectTaskOverview(task:DemoProjectTask,sources:readonly BusinessSourceRecord[]){
 const matches=sources.filter(row=>row.kind===task.sourceKind&&row.id===task.sourceId&&row.storeId===task.sourceStoreId);
 const source=matches.length===1?matches[0]:undefined;
 const generic=/^(核验并跟踪原业务记录|核验已完成业务记录|核对店铺绑定身份|核对平台店铺ID及站点字段)$/;
 const title=generic.test(task.name)&&task.sourceKind?actions[task.sourceKind]??task.name:task.name;
 const recorded=task.state==="completed"?task.result?.trim():source?.summary||task.description;
 let detail=recorded||"暂无已记录的结果";
 if(task.sourceKind==="store"&&task.state==="completed"&&recorded)detail="已读取店铺绑定记录。";
 else if(task.sourceKind==="order"&&recorded){
  const match=recorded.match(/订单履约阶段：([^；。]+)[；。]([^。]+)/);
  if(match)detail=match[1]+"；"+match[2]+"。";
 }else if(task.sourceKind==="listing"&&recorded){
  const match=recorded.match(/商品刊登记录状态：([^。]+)/);if(match)detail="当前刊登状态："+match[1]+"。";
 }
 // Completed results never change when the underlying record changes.
 return {title,detail,subject:source&&task.sourceKind!=="store"?source.name:undefined,source};
}
export function projectUserOverview(project:PreviewProject,tasks:readonly DemoProjectTask[],sources:readonly BusinessSourceRecord[]){
 const progress=projectSequentialProgress(tasks);
 const completed=progress.ordered.slice(0,progress.completed);
 const current=progress.current;
 const currentInfo=current?projectTaskOverview(current,sources):undefined;
 const achieved=completed.map(task=>{const item=projectTaskOverview(task,sources);return {id:task.id,title:item.title,detail:task.result?.trim()?item.detail:"已完成，暂无结果明细"};});
 const position=current?"任务 "+(progress.completed+1)+" · "+currentInfo?.title:"";
 let situation="",next="";
 if(project.status==="已归档"){situation="项目已归档，原有结果保留。";next="如需继续管理，请先恢复项目。";}
 else if(project.lifecycle==="stopped"){situation="项目已停止，保留停止前的任务进度。";next="如需继续，使用项目管理中的再次执行或复制项目。";}
 else if(project.lifecycle==="paused"){situation="项目已暂停，原有任务进度保留。";next="在项目管理中恢复执行。";}
 else if(project.started&&progress.ordered.length>0&&!current){situation="全部顺序任务已完成。";next="可查看任务成果及生成或查看最终报告。";}
 else if(!project.started){situation="项目方案尚未开始执行。";next="请先确认任务安排及关联资源。";}
 else if(current?.evaluationRequired){situation="当前任务需要重新评估。";next="进入任务详情检查执行条件。";}
 else if(current?.evaluationAwaitingConfirmation){situation="当前任务评估后等待确认。";next="确认执行方案后继续。";}
 else if(current?.state==="errors"){situation="当前任务存在异常。";next="点击去处理，核对原业务记录。";}
 else if(current?.state==="pending"||current?.state==="revision"){situation="当前任务等待确认。";next="点击去确认，进入相应业务记录。";}
 else if(current?.state==="running"){situation="正在跟踪"+(currentInfo?.subject||currentInfo?.title||"当前任务")+"。";next=currentInfo?.source?"查看进度，核对原业务模块中的最新状态。":"查看任务进度及实际执行记录。";}
 else {situation="当前尚无可确认的执行进度。";next="请核对任务安排。";}
 return {achieved,current,currentInfo,position,situation,next};
}
