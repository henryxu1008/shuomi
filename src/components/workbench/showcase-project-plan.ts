/** Local product-design rehearsal. Plans are proposals, not executed business results. */
export function buildProjectPlan(request:string){
 const pod=/POD|印花|定制商品/i.test(request),store=!/不关联店铺|无需店铺|不绑定店铺/.test(request)&&/店铺|经营提升|经营复盘|经营诊断/.test(request);
 const duration=request.match(/(\d{1,3})\s*天/)?.[1];
 const cups=/杯子选品|杯子品牌/.test(request),amazon=/亚马逊.*(?:T恤商品优化|标题优化|轮播图)/i.test(request);
 const phases=cups?[["整理美国杯子品牌","引用已有品牌知识；列出待确认的品牌及杯子类型"],["对比竞品价格","建立价格和容量对比表，未取到的价格标注待采集"],["筛选候选商品","按价格、差异化卖点和供货条件整理候选清单"]]:amazon?[["检查商品资料","从已有批次选择T恤商品，确认属性与图片"],["英文标题优化","引用标题技能，保留原标题及建议标题供审核"],["轮播图策划","引用图片技能，规划主图与后续卖点图"],["审核并整理成果","逐项确认修改建议，保存商品优化记录"]]:pod?[["新品与素材准备","确定商品、变体及印花方向"],["图片生成与审核","先审核印花，再核对产品图及SKU"],["上新准备与复盘","检查刊登资料，整理新品开发结果"]]:store?[["经营诊断","核对经营数据，定位商品和转化问题"],["商品与经营优化","制定优化方案，分批确认执行任务"],["效果复盘","比较经营变化，汇总项目成果"]]:[["目标与资料准备","确认目标、业务范围及所需资料"],["方案与执行","拆分可执行任务，逐项确认及推进"],["复盘与成果交付","核对实际任务成果，整理结论"]];
 const days=duration?Number(duration):0,first=Math.max(1,Math.floor(days*7/30)),second=Math.max(first+1,Math.floor(days*21/30));
 return {goal:cups?"整理美国杯子市场信息，完成候选商品清单。":amazon?"提升已有T恤商品标题及图片呈现质量，审核后保留优化结果。":pod?"完成目标商品的定制开发、审核及上新准备。":store?"诊断店铺经营表现，制定并落实商品及转化优化方案。":request.split(/[。；\n]/)[0].slice(0,140),duration:days?days+"天":"按阶段推进",stages:phases.map(([title,detail],i)=>({title,detail,period:days>=3?(i===0?"第1—"+Math.min(first,days-2)+"天":i===1?"第"+(Math.min(first,days-2)+1)+"—"+Math.min(second,days-1)+"天":"第"+(Math.min(second,days-1)+1)+"—"+days+"天"):"阶段 "+(i+1)})),outcomes:cups?["杯子品牌与品类清单","竞品价格核对表","候选商品选品报告"]:amazon?["已有商品资料检查记录","英文标题优化对照","亚马逊轮播图策划方案"]:pod?["新品与印花方案","审核及上新准备记录","新品开发总结报告"]:store?["店铺经营诊断报告","商品优化与执行记录","经营提升总结报告"]:["项目执行方案","阶段任务及成果记录","项目总结报告"]};
}
