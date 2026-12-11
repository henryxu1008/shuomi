import {describe,expect,it} from "vitest";
import {listingReviewValidation} from "./listing-review-validation";
const valid={structureBlocked:false,structureIssues:[],invalidSkuCode:false,skuDisplayName:"SKU A",categoryNeedsReview:false,categoryImpactConfirmed:false};
const actions=["save","complete","approve"] as const;
describe("listing review preflight",()=>{
 it("accepts a complete draft for each action",()=>{
  for(const action of actions)expect(listingReviewValidation(action,valid)).toBeNull();
 });
 it("prioritizes structural issues over invalid SKU and category changes",()=>{
  for(const action of actions)expect(listingReviewValidation(action,{...valid,structureBlocked:true,structureIssues:["重复变体"],invalidSkuCode:true,categoryNeedsReview:true})).toBe("重复变体");
 });
 it("preserves action-specific SKU validation feedback",()=>{
  expect(listingReviewValidation("complete",{...valid,invalidSkuCode:true,skuDisplayName:" "})).toBe("商家SKU编码不能为空，且同一商品内不能重复。");
  expect(listingReviewValidation("complete",{...valid,skuDisplayName:" "})).toBe("SKU显示名称不能为空。");
  expect(listingReviewValidation("save",{...valid,invalidSkuCode:true})).toBe("请先检查SKU显示名称和商家SKU编码，编码不可重复。");
  expect(listingReviewValidation("approve",{...valid,skuDisplayName:" "})).toBe("请检查SKU编码及名称，不能留空或重复");
 });
 it("requires category impact confirmation without treating confirmation as platform approval",()=>{
  for(const action of actions){
   expect(listingReviewValidation(action,{...valid,categoryNeedsReview:true})).toContain("确认分类变更影响");
   expect(listingReviewValidation(action,{...valid,categoryNeedsReview:true,categoryImpactConfirmed:true})).toBeNull();
  }
 });
 it("keeps a structural confirmation fallback even with no validation detail",()=>{
  for(const action of actions)expect(listingReviewValidation(action,{...valid,structureBlocked:true})).toContain("变体结构");
 });
});
