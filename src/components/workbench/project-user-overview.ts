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
 const decision=current?.sourceKind==="listing"?"商品刊登或审核":current?.sourceKind==="order"?"订单履约":current?.sourceKind==="podPrint"?"印花审核":current?.sourceKind==="inventory"?"库存处理":current?.sourceKind==="analysis"?"经营数据核对":current?.sourceKind==="goal"?"经营目标核对":"任务安排";
 let situation="",next="";
 if(project.status==="已归档"){situation="项目已归档，原有结果保留。";next="如需继续管理，请先恢复项目。";}
 else if(project.lifecycle==="stopped"){situation="项目已停止，保留停止前的任务进度。";next="如需继续，使用项目管理中的再次执行或复制项目。";}
 else if(project.lifecycle==="paused"){situation="项目已暂停，原有任务进度保留。";next="在项目管理中恢复执行。";}
 else if(project.started&&progress.ordered.length>0&&!current){situation="全部顺序任务已完成。";next="可查看任务成果及生成或查看最终报告。";}
 else if(!project.started){situation=project.evaluationAwaitingConfirmation?"评估已通过，等待确认项目方案。":"项目方案尚未开始执行。";next="请确认任务安排及关联资源后再启动。";}
 else if(project.evaluationAwaitingConfirmation){situation="项目重新评估已通过，等待确认继续执行。";next="确认后从当前未完成任务继续。";}
 else if(current?.evaluationRequired){situation="当前任务需要重新评估。";next="进入任务详情检查执行条件。";}
 else if(current?.evaluationAwaitingConfirmation){situation="当前任务评估后等待确认。";next="确认执行方案后继续。";}
 else if(current?.state==="errors"){situation="当前任务存在异常。";next="点击去处理，核对原业务记录。";}
 else if(current?.state==="pending"||current?.state==="revision"){situation="等待确认："+decision+"。";next=currentInfo?.source?"点击去确认，查看对应业务记录并处理。":"打开任务详情，核对具体执行要求。";}
 else if(current?.state==="running"){situation="正在跟踪"+(currentInfo?.subject||currentInfo?.title||"当前任务")+"。";next=currentInfo?.source?"查看进度，核对原业务模块中的最新状态。":"查看任务进度及实际执行记录。";}
 else {situation="当前尚无可确认的执行进度。";next="请核对任务安排。";}
 return {achieved,current,currentInfo,position,situation,next};
}

/** List summaries use the same ordered tasks as the project detail. */
export function projectListTaskLabel(project:PreviewProject,tasks:readonly DemoProjectTask[],sources:readonly BusinessSourceRecord[],status:string){
 if(status==="已完成"||status==="已归档")return "全部任务已结束";
 if(status==="评估中")return "评估项目方案";
 if(!project.started)return "等待确认项目方案";
 const progress=projectSequentialProgress(tasks);
 if(!progress.current)return "暂无待执行任务";
 const name=projectTaskOverview(progress.current,sources).title;
 const prefix=status==="已暂停"?"暂停于":status==="已停止"?"停止于":project.evaluationAwaitingConfirmation?"待确认恢复：":"";
 return prefix+"任务"+(progress.completed+1)+" · "+name;
}
export const templateOutcome:Record<string,string>={"店铺经营增长":"经营诊断、商品优化计划与效果复盘记录","新品开发与选品":"市场机会分析、选品核验与上新准备清单","商品内容优化":"商品资料检查、优化方案及审核记录","跨境 OPC 创业":"创业规划、启动准备及阶段验证记录"};
