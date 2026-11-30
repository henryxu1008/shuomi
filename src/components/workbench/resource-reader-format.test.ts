import {describe,expect,it} from "vitest";
import {cleanResourceHeading,resourceSectionRole} from "./resource-reader-format";

describe("resource reader headings",()=>{
  it("removes duplicate chapter prefixes from legacy reports",()=>{
    expect(cleanResourceHeading("一、报告说明")).toBe("报告说明");
    expect(cleanResourceHeading("01 一、报告说明")).toBe("报告说明");
    expect(cleanResourceHeading("【三、研究结论】")).toBe("研究结论");
    expect(cleanResourceHeading("第2章 数据分析")).toBe("数据分析");
  });
  it("preserves meaningful titles and stored resource semantics",()=>{
    expect(cleanResourceHeading("SHEIN 美国站 30 天经营诊断")).toBe("SHEIN 美国站 30 天经营诊断");
    expect(cleanResourceHeading("【适用范围】")).toBe("适用范围");
    expect(resourceSectionRole("knowledge","来源与核验")).toBe("source");
    expect(resourceSectionRole("skill","执行步骤")).toBe("flow");
    expect(resourceSectionRole("report","摘要")).toBe("summary");
  });
});
