/** Shared preflight checks; persistence and approval remain in the listing command layer. */
type ReviewAction="save"|"complete"|"approve";
type ReviewInput={
 structureBlocked:boolean;structureIssues:readonly string[];
 invalidSkuCode:boolean;skuDisplayName:string;
 categoryNeedsReview:boolean;categoryImpactConfirmed:boolean;
};
export function listingReviewValidation(action:ReviewAction,input:ReviewInput):string|null{
 const {structureBlocked,structureIssues,invalidSkuCode,skuDisplayName,categoryNeedsReview,categoryImpactConfirmed}=input;
 if(structureBlocked)return structureIssues[0]??(action==="save"?"请确认变体结构变更及受影响的SKU后再保存":action==="complete"?"请先确认变体结构调整影响":"请先确认变体结构的变更影响");
 if(action==="complete"){
  if(invalidSkuCode)return "商家SKU编码不能为空，且同一商品内不能重复。";
  if(!skuDisplayName.trim())return "SKU显示名称不能为空。";
 }else if(invalidSkuCode||!skuDisplayName.trim()){
  return action==="save"?"请先检查SKU显示名称和商家SKU编码，编码不可重复。":"请检查SKU编码及名称，不能留空或重复";
 }
 if(categoryNeedsReview&&!categoryImpactConfirmed)return action==="save"?"请先确认分类变更影响。":action==="complete"?"请确认分类变更影响，然后保存草稿。":"请先确认分类变更影响";
 return null;
}
