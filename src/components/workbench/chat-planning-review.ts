/** Pure advisory checks for local Chat planning; no persistence or execution. */
type ResourceNeed={name:string;matched:unknown;storeReady:boolean;creatable:boolean};
type TaskReviewInput={taskDraftSteps:readonly string[];planningText:string;matchedTaskNeeds:readonly ResourceNeed[];selectedResources:readonly string[];selectedStores:readonly string[];taskStepOverrides:Record<number,string[]>};
type ScheduleReviewInput={schedulePlannedSteps:readonly string[];scheduleTime:string;scheduleFrequency:string;scheduleWeekday:string|number;scheduleMonthday:string|number;matchedTaskNeeds:readonly ResourceNeed[];planningText:string;scheduleReviewFingerprint:string};
export function reviewChatTaskPlan({taskDraftSteps,planningText,matchedTaskNeeds,selectedResources,selectedStores,taskStepOverrides}:TaskReviewInput){
    const steps=taskDraftSteps.map(x=>x.trim());
    const issues:string[]=[];const proposed=[...steps];
    if(steps.some(x=>!x||x==="新执行步骤"))issues.push("存在尚未填写的步骤，请先修改或删除。");
    if(new Set(steps.filter(Boolean)).size<steps.filter(Boolean).length)issues.push("有重复执行步骤，建议合并后再创建任务。");
    const firstSelection=steps.findIndex(x=>/选择|读取|采集|批次|商品数据/.test(x));
    const firstGeneration=steps.findIndex(x=>/生成|优化|重构|分析/.test(x));
    if(firstGeneration>=0&&firstSelection<0&&/商品|批次|采集|SKU/.test(planningText)){
      issues.push("缺少商品输入步骤，建议先选择已有商品或批次。");
      proposed.unshift("选择已有商品或授权数据");
    }else if(firstGeneration>=0&&firstSelection>firstGeneration){
      issues.push("商品输入步骤晚于内容生成步骤，建议将其提前。");
      const [selection]=proposed.splice(firstSelection,1);proposed.unshift(selection);
    }
    if(/审核|提交审核|人工确认/.test(planningText)&&!steps.some(x=>/审核|确认|复核/.test(x))){
      issues.push("目标要求人工审核，但尚未安排审核步骤。");
      proposed.push("核对结果并提交人工审核");
    }
    matchedTaskNeeds.forEach(item=>{if(!item.matched&&!item.storeReady)issues.push("缺少"+item.name+"："+(item.creatable?"可选择已有资源，或审核 AI 创建草案":"必须选择已有且有权限的业务资源"))});
    const fingerprint=JSON.stringify({steps,planningText,resources:selectedResources,stores:selectedStores,overrides:taskStepOverrides});
    return {fingerprint,issues,proposed};
}

export function reviewChatScheduledPlan({schedulePlannedSteps,scheduleTime,scheduleFrequency,scheduleWeekday,scheduleMonthday,matchedTaskNeeds,planningText,scheduleReviewFingerprint}:ScheduleReviewInput){
    const issues:string[]=[];
    const steps=schedulePlannedSteps.map(step=>step.trim());
    if(steps.some(step=>!step||step==="新执行步骤"))issues.push("有执行步骤尚未填写");
    if(new Set(steps.filter(Boolean)).size<steps.filter(Boolean).length)issues.push("存在重复执行步骤");
    if(!/^(?:[01]\\d|2[0-3]):[0-5]\\d$/.test(scheduleTime))issues.push("执行时间无效");
    if(scheduleFrequency==="weekly"&&(!Number.isInteger(Number(scheduleWeekday))||Number(scheduleWeekday)<0||Number(scheduleWeekday)>6))issues.push("每周执行日期无效");
    if(scheduleFrequency==="monthly"&&(!Number.isInteger(Number(scheduleMonthday))||Number(scheduleMonthday)<1||Number(scheduleMonthday)>28))issues.push("每月执行日期无效");
    const unresolved=matchedTaskNeeds.filter(row=>!row.matched&&!row.storeReady);
    if(unresolved.length)issues.push(unresolved.length+" 项必要执行资源尚未匹配");
    const suggestion=/检查|监控|对比|跟踪/.test(planningText)&&!steps.some(step=>/保存|记录|通知|异常/.test(step))?"保存检查结果与异常并通知用户":null;
    if(suggestion)issues.push("建议增加结果保存和异常通知步骤");
    return {fingerprint:scheduleReviewFingerprint,issues,suggestion};
}
