import {describe,it,expect} from "vitest";
import {ledgerTime,ledgerDay,ledgerTimestamp,usagePresentation,usageBalancePresentation,orderPresentation} from "./business-ledger-display";
describe("business ledger presentation",()=>{
 it("formats UTC, offset and historical Beijing timestamps without changing the instant",()=>{
  expect(ledgerTime("2026-12-04T10:23:42.543Z")).toBe("2026-12-04 18:23:42");
  expect(ledgerTime("2026/11/22 14:32:26")).toBe("2026-11-22 14:32:26");
  expect(ledgerTime("2026-11-22 10:09")).toBe("2026-11-22 10:09:00");
  expect(ledgerDay("2026-12-04T20:00:00Z")).toBe("2026-12-05");
  expect(ledgerTimestamp("2026-11-22 10:09")).toBe(Date.parse("2026-11-22T02:09:00Z"));
  expect(ledgerTime("未知")).toBe("未知");
 });
 it("summarizes simulation without dropping raw records or changing signed amounts",()=>{
  const row=["2026-12-04T10:23:42.543Z","数据额度","Amazon 数据集","独立模拟 API 交付 V1 · DC-DEMO-1","-3 条","49,997 条 可分配"];
  expect(usagePresentation(row)).toEqual(["2026-12-04 18:23:42","数据服务","数据服务","交付","-3 条","49,997 条"]);
  expect(row[3]).toContain("DC-DEMO-1");
  expect(usageBalancePresentation(row[5])).toEqual({value:"49,997 条",basis:"可分配"});
  expect(usageBalancePresentation("累计到账 17 期")).toEqual({value:"17 期",basis:"累计"});
  expect(usageBalancePresentation("购买容量 8.00 GiB")).toEqual({value:"8 GiB",basis:"总量"});
  expect(usageBalancePresentation()).toEqual({value:"—",basis:"未记录"});
  expect(usageBalancePresentation("0 期 成员可用")).toEqual({value:"0 期",basis:"成员可用"});
  expect(usageBalancePresentation("—（未记录历史余额）")).toEqual({value:"—",basis:"未记录"});
  expect(usagePresentation([row[0],"企业存储",row[2],"保存模拟交付 JSON 副本","+2.36 KiB","7.000 GiB 可分配"]).slice(3)).toEqual(["存储","+2.36 KiB","7 GiB"]);
  expect(usagePresentation([row[0],"企业存储",row[2],"释放模拟交付 JSON 副本","-1 KiB","8 GiB 可分配"])[3]).toBe("释放");
  expect(orderPresentation([row[0],"token 积分","¥1,000 × 10,000 积分/元 = 10,000,000 积分 · SIM-BUY-TOKEN-1000","¥1,000.00","模拟已到账"])[2]).toBe("充值 10,000,000 积分");
 });
});
