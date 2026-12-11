// @vitest-environment jsdom
import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {observeLegacyListing,saveLegacyListing} from "./listing-legacy-storage";
const key="legacy-listing-test";
const old=[{id:"old",title:"previous"}],next=[{id:"old",title:"saved"}];
const write=(storage:Storage,value:unknown)=>storage.setItem(key,JSON.stringify(value));
beforeEach(()=>{sessionStorage.clear();localStorage.clear()});
afterEach(()=>vi.restoreAllMocks());
describe("legacy ledger compatibility before IndexedDB cutover",()=>{
 it("keeps a readable session if the durable ledger read fails",()=>{
  write(sessionStorage,old);
  const original=Storage.prototype.getItem;
  vi.spyOn(Storage.prototype,"getItem").mockImplementation(function(this:Storage,k:string){if(this===localStorage&&k===key)throw Error("blocked");return original.call(this,k)});
  const observed=observeLegacyListing(key);
  expect(observed.rows).toEqual(old);expect(observed.writable).toBe(false);
  expect(()=>saveLegacyListing(key,next)).toThrow();
  expect(sessionStorage.getItem(key)).toBe(JSON.stringify(old));
 });
 it("reads a valid durable ledger if the session is malformed without overwriting evidence",()=>{
  sessionStorage.setItem(key,"{broken");write(localStorage,old);
  expect(observeLegacyListing(key).rows).toEqual(old);
  expect(()=>saveLegacyListing(key,next)).toThrow();
  expect(sessionStorage.getItem(key)).toBe("{broken");
  expect(localStorage.getItem(key)).toBe(JSON.stringify(old));
 });
 it("preserves divergent valid histories and forbids replacing either through a legacy save",()=>{
  write(sessionStorage,old);write(localStorage,next);
  expect(observeLegacyListing(key).rows).toEqual(old);
  expect(()=>saveLegacyListing(key,[])).toThrow(/不同版本/);
  expect(sessionStorage.getItem(key)).toBe(JSON.stringify(old));expect(localStorage.getItem(key)).toBe(JSON.stringify(next));
 });
 it("a quota-limited session cache cannot shadow a successful durable commit or its later updates",()=>{
  write(sessionStorage,old);write(localStorage,old);
  const original=Storage.prototype.setItem;
  vi.spyOn(Storage.prototype,"setItem").mockImplementation(function(this:Storage,k:string,v:string){if(this===sessionStorage&&k===key)throw new DOMException("quota","QuotaExceededError");return original.call(this,k,v)});
  saveLegacyListing(key,next);
  expect(sessionStorage.getItem(key)).toBeNull();expect(observeLegacyListing(key).rows).toEqual(next);
  const later=[{id:"old",title:"newer durable commit"}];write(localStorage,later);
  expect(observeLegacyListing(key).rows).toEqual(later);
  vi.restoreAllMocks();saveLegacyListing(key,[]);
  expect(observeLegacyListing(key).rows).toEqual([]);
 });
 it("durable quota failure retains session-only history and does not report saved",()=>{
  write(sessionStorage,old);
  const original=Storage.prototype.setItem;
  vi.spyOn(Storage.prototype,"setItem").mockImplementation(function(this:Storage,k:string,v:string){if(this===localStorage&&k===key)throw new DOMException("quota","QuotaExceededError");return original.call(this,k,v)});
  expect(()=>saveLegacyListing(key,next)).toThrow(/持久保存失败/);
  expect(sessionStorage.getItem(key)).toBe(JSON.stringify(old));expect(localStorage.getItem(key)).toBeNull();
 });
 it("shrinks a nearly full ledger without allocating any extra durable snapshot or receipt",()=>{
  const large=[{id:"old",title:"x".repeat(2000)}];write(sessionStorage,large);write(localStorage,large);
  const original=Storage.prototype.setItem;
  vi.spyOn(Storage.prototype,"setItem").mockImplementation(function(this:Storage,k:string,v:string){if(this===localStorage&&(k!==key||v.length>localStorage.getItem(key)!.length))throw new DOMException("quota","QuotaExceededError");return original.call(this,k,v)});
  saveLegacyListing(key,[]);
  expect(localStorage.length).toBe(1);expect(observeLegacyListing(key).rows).toEqual([]);
 });
});
