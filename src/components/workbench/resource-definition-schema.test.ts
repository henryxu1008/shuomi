import {describe,expect,it} from "vitest";
import {decodeResourceText,decodeResourceSections,encodeResourceDefinition,resourceFields,validateResourceDefinition,prepareGeneratedArtifact} from "./resource-definition-schema";

describe("distinct resource definitions",()=>{
 it("uses different fixed fields for knowledge, skill and report",()=>{
  expect(resourceFields.knowledge.map(f=>f.key)).toEqual(["scope","content","source","version"]);
  expect(resourceFields.skill.map(f=>f.key)).toEqual(["goal","input","steps","output","validation","limits"]);
  expect(resourceFields.report.map(f=>f.key)).toEqual(["scope","source","analysis","conclusion","limits"]);
 });
 it("preserves legacy knowledge contents and source disclosure",()=>{
  const source="【适用项目】SHEIN 美国站\n【经营数据字段】订单、退款、费用\n【信息来源】内部演示资料";
  const parsed=decodeResourceText("knowledge","利润规则",source);
  expect(parsed.fields.find(x=>x.key==="content")?.value).toContain("订单、退款");
  expect(parsed.fields.find(x=>x.key==="source")?.value).toContain("内部演示");
  expect(encodeResourceDefinition(parsed)).toContain("【来源与核验】");
 });
 it("extracts operational skill inputs and outputs without treating them as an article",()=>{
  const source="【目标】优化标题\n【输入】商品ID和站点\n【处理】核验后整理\n【输出】标题草案\n【边界】未经人工确认不发布";
  const parsed=decodeResourceText("skill","标题技能",source);
  expect(parsed.fields.find(x=>x.key==="steps")?.value).toContain("核验");
  expect(parsed.fields.find(x=>x.key==="input")?.value).toContain("商品ID");
  expect(validateResourceDefinition(parsed)).toContain("请补充验收规则");
 });
 it("requires reports to contain evidence provenance and limitations",()=>{
  const parsed=decodeResourceSections("report","印花调研",[
   {heading:"研究范围",content:"美国市场"},
   {heading:"研究发现",content:"待核实样本"},
   {heading:"结论",content:"暂不能确定趋势"}
  ]);
  expect(validateResourceDefinition(parsed)).toContain("请补充数据来源与核验");
  expect(validateResourceDefinition(parsed)).toContain("请补充局限与待确认");
 });
});

it("completes generated report drafts with explicit missing evidence and preserves canonical fields",()=>{
 const draft=prepareGeneratedArtifact("report","市场调研",[{heading:"报告说明",content:"测试报告"},{heading:"数据来源与核验",content:"来源待核实"}]);
 expect(validateResourceDefinition(draft)).toEqual([]);
 expect(draft.fields.find(f=>f.key==="limits")?.value).toContain("尚待核实");
 expect(draft.fields.find(f=>f.key==="analysis")?.value).toContain("缺少可核验");
 expect(decodeResourceSections("report",draft.title,draft.fields.map(f=>({heading:f.label,content:f.value})))).toEqual(draft);
});
