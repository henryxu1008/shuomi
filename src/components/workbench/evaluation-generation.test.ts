import {describe,it,expect} from "vitest";
import {evaluationAutoPath,evaluationGenerationMode,evaluationCanGenerate} from "./evaluation-generation";
describe("assessment resource generation",()=>{
 it("does not offer automatic generation without configured service",()=>{
  expect(evaluationCanGenerate("","skill")).toBe(false);
  expect(evaluationCanGenerate("https://example.invalid/jobs","store")).toBe(false);
  expect(evaluationCanGenerate("https://example.invalid/jobs","skill")).toBe(true);
 });
 it("keeps target route identity and distinguishes supported artifacts",()=>{
  expect(evaluationAutoPath("/chat?evaluationTaskId=t& evaluationNeedKey=n")).toContain("&evaluationAuto=1");
  expect(evaluationAutoPath(undefined)).toBeUndefined();
  expect(["knowledge","skill","report","store"].map(evaluationGenerationMode)).toEqual([3,4,5,null]);
 });
});
