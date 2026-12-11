import {describe,expect,it} from "vitest";
import {createChatMessageIdAllocator} from "./chat-message-id";

describe("Chat message identity allocation",()=>{
 it("reserves non-overlapping ranges before React commits state",()=>{
  const reserve=createChatMessageIdAllocator([{id:100}],()=>100);
  expect(reserve(2)).toBe(101);
  expect(reserve(2)).toBe(103);
  expect(reserve()).toBe(105);
 });
 it("preserves existing numerical links across reloads and a backward clock",()=>{
  const history=[{id:900},{id:42},{id:901}];
  const reserve=createChatMessageIdAllocator(history,()=>10);
  expect(reserve()).toBe(902);
  expect(history.map(row=>row.id)).toEqual([900,42,901]);
  expect(reserve(2,[{id:1000}])).toBe(1001);
  expect(reserve()).toBe(1003);
 });
 it("ignores malformed historical IDs and rejects invalid reservation ranges",()=>{
  const reserve=createChatMessageIdAllocator([{id:NaN},{id:Infinity},{id:-1},{id:1.5}],()=>100);
  expect(reserve()).toBe(100);
  expect(()=>reserve(0)).toThrow();
  expect(()=>reserve(1.5)).toThrow();
  const exhausted=createChatMessageIdAllocator([{id:Number.MAX_SAFE_INTEGER}],()=>100);
  expect(()=>exhausted()).toThrow();
  const edge=createChatMessageIdAllocator([{id:Number.MAX_SAFE_INTEGER-1}],()=>100);
  expect(()=>edge(2)).toThrow();
  expect(edge()).toBe(Number.MAX_SAFE_INTEGER);
  expect(()=>edge()).toThrow();
 });
});
