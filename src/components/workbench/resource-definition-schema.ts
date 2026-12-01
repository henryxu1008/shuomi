/**
 * Showcase artifact contracts. Display layouts may share a dialog, but the three
 * resources have different schemas and runtime roles. Text adapters preserve
 * existing local preview records and project IDs; these are NOT backend APIs.
 */
export type ResourceKind="knowledge"|"skill"|"report";
export type ResourceField={key:string;label:string;value:string};
export type ResourceDefinition={kind:ResourceKind;title:string;fields:ResourceField[];schemaVersion:1};
export const resourceFields:Record<ResourceKind,readonly {key:string;label:string;hint:string}[]>={
 knowledge:[
  {key:"scope",label:"适用范围",hint:"国家、平台、站点和适用条件"},
  {key:"content",label:"知识正文",hint:"规则、事实与具体业务知识"},
  {key:"source",label:"来源与核验",hint:"原始链接或文件、来源日期及核验状态"},
  {key:"version",label:"版本与更新",hint:"资料版本、更新时间及失效条件"}
 ],
 skill:[
  {key:"goal",label:"技能目标",hint:"该技能实际解决的问题"},
  {key:"input",label:"输入参数与资源",hint:"字段、类型、必填值、已授权资源"},
  {key:"steps",label:"执行步骤",hint:"按顺序调用的实际模型或工具步骤"},
  {key:"output",label:"输出结构",hint:"返回字段、文件类型或报告内容"},
  {key:"validation",label:"验收规则",hint:"可测试的校验条件与人工确认"},
  {key:"limits",label:"执行边界与异常",hint:"失败、重试、授权和禁止动作"}
 ],
 report:[
  {key:"scope",label:"研究范围与口径",hint:"市场、时间范围、样本和统计方法"},
  {key:"source",label:"数据来源与核验",hint:"引用数据集、链接、日期及可信度"},
  {key:"analysis",label:"分析结果与证据",hint:"可复核的事实、数据、图表及计算"},
  {key:"conclusion",label:"结论与建议",hint:"基于证据得出的结论及行动建议"},
  {key:"limits",label:"局限与待确认",hint:"缺失数据、假设、风险和后续核实"}
 ]
};
const aliases:Record<ResourceKind,Record<string,RegExp>>={
 knowledge:{scope:/适用|范围|项目|站点/,content:/知识正文|经营数据|规则|规范|说明|内容|处理约束|异常识别|图片验收|选品检查/,source:/来源|参考资料|核验|证据/,version:/版本|更新|有效期|失效/},
 skill:{goal:/技能目标|^目标$|适用场景/,input:/输入|资源|参数/,steps:/执行|处理|流程|步骤/,output:/输出|成果|返回/,validation:/验收|校验|验证|检查/,limits:/边界|异常|限制|人工/},
 report:{scope:/范围|口径|方法|说明|研究目标|样本/,source:/来源|核验|数据来源/,analysis:/分析|发现|数据|结果|指标|比较|观察/,conclusion:/结论|建议|动作|下一步/,limits:/局限|限制|风险|待确认/}
};
export function decodeResourceSections(kind:ResourceKind,title:string,sections:readonly {heading:string;content:string}[]):ResourceDefinition{
 const fields=resourceFields[kind].map(descriptor=>({key:descriptor.key,label:descriptor.label,value:""}));
 const unknown:string[]=[];
 for(const section of sections){
  const value=section.content.replace(/\\r\\n|\\n/g,"\n").trim();
  if(!value)continue;
  const heading=section.heading.trim().replace(/^【|】$/g,"").replace(/^(?:\d{1,2}[.、．]\s*|[一二三四五六七八九十]+、\s*)/,"");
  // Exact canonical labels take precedence. Fallback aliases are checked in
  // contract order, with a single owner for each section: no duplicate content.
  const exact=resourceFields[kind].find(descriptor=>descriptor.label===heading);
  const target=exact??resourceFields[kind].find(descriptor=>aliases[kind][descriptor.key].test(heading));
  if(!target){unknown.push(section.heading+"\n"+value);continue}
  const field=fields.find(item=>item.key===target.key)!;
  field.value=[field.value,value].filter(Boolean).join("\n\n");
 }
 if(unknown.length){
  const primary=kind==="knowledge"?"content":kind==="skill"?"steps":"analysis";
  const field=fields.find(item=>item.key===primary)!;
  field.value=[field.value,unknown.join("\n\n")].filter(Boolean).join("\n\n");
 }
 return {kind,title,schemaVersion:1,fields};
}
export function decodeResourceText(kind:ResourceKind,title:string,text:string):ResourceDefinition{
 const pieces=text.split(/(?=【[^】]+】)/g).filter(Boolean).map(chunk=>{const m=chunk.match(/^【([^】]+)】\s*/);return {heading:m?.[1]||"正文",content:(m?chunk.slice(m[0].length):chunk).trim()}});
 return decodeResourceSections(kind,title,pieces);
}
export function encodeResourceDefinition(def:ResourceDefinition):string{
 return def.fields.map(field=>"【"+field.label.replace(/[【】]/g,"")+"】\n"+field.value.trim()).join("\n\n");
}
export function validateResourceDefinition(def:ResourceDefinition):string[]{
 const errors:string[]=[];
 if(!def.title.trim())errors.push("请填写资源名称");
 for(const key of def.kind==="knowledge"?["content","source"]:def.kind==="skill"?["goal","input","steps","output","validation","limits"]:["scope","source","analysis","conclusion","limits"]){
  if(!def.fields.find(field=>field.key===key)?.value.trim())errors.push("请补充"+resourceFields[def.kind].find(f=>f.key===key)?.label);
 }
 return errors;
}

/** A complete schema is not proof of reliable source data or executable skills. */
export function resourceReadiness(def:ResourceDefinition):{status:"needs-review"|"ready-for-review";warnings:string[]}{
 const warnings:string[]=[];
 const byKey=(key:string)=>def.fields.find(field=>field.key===key)?.value.trim()||"";
 const placeholder=/待补充|待核验|尚未|未提供|未经核验|缺少可核验|证据不足|暂不能|待确认|尚待核实|未接入|待配置|尚未验证|仍需核实|未验证/;
 if(def.kind==="knowledge"){
  if(!byKey("source")||placeholder.test(byKey("source")))warnings.push("知识来源尚未核实，不应作为已确认的官方规则或市场事实");
  if(!byKey("version"))warnings.push("缺少资料版本或有效期，引用前需核对规则是否更新");
 }else if(def.kind==="skill"){
  if(def.fields.some(field=>placeholder.test(field.value)))warnings.push("技能定义含待补信息，不能标记为已具备执行能力");
  warnings.push("保存技能定义不代表工具、权限和执行器已接入，正式执行须验收");
 }else{
  if(!byKey("source")||placeholder.test(byKey("source")))warnings.push("数据来源尚未核验，不能将报告视为正式研究结论");
  if(!byKey("analysis")||placeholder.test(byKey("analysis")))warnings.push("缺少可复核的分析证据，不能据此作出事实性结论");
 }
 return {status:warnings.length?"needs-review":"ready-for-review",warnings};
}

/** Complete generated draft fields without claiming that missing evidence exists. */
export function prepareGeneratedArtifact(kind:"skill"|"report",title:string,sections:readonly {heading:string;content:string}[]):ResourceDefinition{
 const def=decodeResourceSections(kind,title,sections);
 const reportMissing:Record<string,string>={scope:"研究范围和统计口径尚待确认。",source:"尚未提供可核验的数据来源；不得视为已核验。",analysis:"缺少可核验的分析证据，暂不提供事实性结果。",conclusion:"证据不足，暂不能得出结论。",limits:"资料与样本尚待核实，正式使用前需人工确认。"};
 return {...def,fields:def.fields.map(field=>field.value.trim()?field:{...field,value:kind==="report"?reportMissing[field.key]:"待补充并核对具体的执行定义；尚未验证执行能力。"})};
}
