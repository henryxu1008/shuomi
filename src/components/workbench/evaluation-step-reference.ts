export function evaluationStepMatches(text:string,needName:string,resourceName:string){
 const label=needName+" "+resourceName;
 const categories=[/标题|文案|关键词/,/轮播|主图|图片|图像|印花|POD/i,/选品|商品筛选|货盘/,/经营|诊断|利润|复盘/,/订单|履约|物流/,/库存/,/规则|规范|合规|标准/];
 const specific=categories.filter(pattern=>pattern.test(label));
 return specific.length?specific.some(pattern=>pattern.test(text)):Boolean(resourceName&&text.includes(resourceName));
}
