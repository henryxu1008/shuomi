import {describe,it,expect} from "vitest";
import {applyAiSimulation,applyDeliverySimulation} from "./showcase-metering";
import {emptyMeter,meterUsage,utf8Bytes} from "./showcase-meter-state";
const at="2026-12-04T10:00:00Z",limit={points:10000,rows:50,bytes:1000000};
describe("isolated demo metering",()=>{
 it("records one simulated call with measured estimates and refuses duplicate receipts",()=>{const a=applyAiSimulation(emptyMeter(),limit,"id","chat","你好","完成",at);expect(meterUsage(a).aiPoints).toBe(4);expect(applyAiSimulation(a,limit,"id","chat","你好","完成",at)).toBe(a);expect(()=>applyAiSimulation(a,{...limit,points:4},"other","chat","你好","完成",at)).toThrow();});
 it("delivers actual sample rows and counts the persisted JSON bytes without duplicate deductions",()=>{const a=applyDeliverySimulation(emptyMeter(),limit,at);expect(meterUsage(a).dataRows).toBe(3);expect(meterUsage(a).storageBytes).toBe(utf8Bytes(Object.values(a.copies)[0]));expect(applyDeliverySimulation(a,limit,at)).toBe(a);expect(()=>applyDeliverySimulation(emptyMeter(),{...limit,rows:2},at)).toThrow();});
});
