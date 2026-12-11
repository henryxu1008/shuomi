export type PreviewChatProjectStep = {
  title: string;
  detail: string;
  period: string;
  storeScope?: "none" | "required";
  output?: "product-facts" | "title-drafts" | "image-plan" | "business-source";
  expectedOutcome?: string;
};

export const localProductHandoffName = "商品资料交接（本地演示）";

const localSteps = [
  {title:"核对商品资料",detail:"在原任务中选择已有的演示商品，核对商品身份、规格和现有资料。",output:"product-facts",expectedOutcome:"已核对的商品资料"},
  {title:"审核并采用标题",detail:"沿用上一项的原商品资料，生成本地标题建议；审核后由操作者明确采用。",output:"title-drafts",expectedOutcome:"已采用的商品标题"},
  {title:"整理轮播图策划",detail:"沿用已采用标题对应的原商品及图片资料，形成轮播图策划。不生成图片、不提交平台。",output:"image-plan",expectedOutcome:"商品轮播图策划"},
] as const;

export function localProductHandoffSteps():PreviewChatProjectStep[]{
  return localSteps.map(step=>({...step,period:"按顺序",storeScope:"none"}));
}

export function isLocalProductHandoffPlan(steps:readonly PreviewChatProjectStep[]):boolean{
  return steps.length===localSteps.length&&localSteps.every((step,index)=>
    steps[index].output===step.output&&steps[index].expectedOutcome===step.expectedOutcome&&steps[index].storeScope==="none");
}

export function stageOutputFields(stage:object):Pick<PreviewChatProjectStep,"output"|"storeScope"|"expectedOutcome">{
  const input=stage as Partial<PreviewChatProjectStep>;
  return {
    output:input.output==="product-facts"||input.output==="title-drafts"||input.output==="image-plan"||input.output==="business-source"?input.output:undefined,
    storeScope:input.storeScope==="none"||input.storeScope==="required"?input.storeScope:undefined,
    expectedOutcome:typeof input.expectedOutcome==="string"&&input.expectedOutcome.trim()?input.expectedOutcome.trim():undefined,
  };
}
