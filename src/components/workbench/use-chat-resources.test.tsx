// @vitest-environment jsdom
import {act,cleanup,renderHook,waitFor} from "@testing-library/react";
import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {loadChatDeliveredDatasets,readChatResourceCatalog} from "./chat-resource-catalog";
import {useChatResources} from "./use-chat-resources";

vi.mock("./chat-resource-catalog",()=>({loadChatDeliveredDatasets:vi.fn(),readChatResourceCatalog:vi.fn(()=>[])}));
const load=vi.mocked(loadChatDeliveredDatasets);
const read=vi.mocked(readChatResourceCatalog);
type Delivered=Awaited<ReturnType<typeof loadChatDeliveredDatasets>>;
describe("Chat resource lifecycle",()=>{
 beforeEach(()=>{vi.clearAllMocks();load.mockResolvedValue([]);});
 afterEach(cleanup);
 it("refreshes the catalog after resource events and explicit refresh, without repeating the delivery request",async()=>{
  const {result,unmount}=renderHook(()=>useChatResources("org","member"));
  await waitFor(()=>expect(result.current.datasetNotice).toBe(""));
  const before=read.mock.calls.length;
  act(()=>window.dispatchEvent(new Event("shuomi-knowledge-changed")));
  expect(read.mock.calls.length).toBeGreaterThan(before);
  const after=read.mock.calls.length;
  act(()=>result.current.refreshResources(v=>v+1));
  expect(read.mock.calls.length).toBeGreaterThan(after);
  expect(load).toHaveBeenCalledTimes(1);
  unmount();
  const final=read.mock.calls.length;
  act(()=>window.dispatchEvent(new Event("shuomi-knowledge-changed")));
  expect(read.mock.calls.length).toBe(final);
 });
 it("aborts the old scope and ignores its late response",async()=>{
  let resolveOld!:(value:Delivered)=>void;
  let oldSignal!:AbortSignal;
  load.mockImplementation((org,_member,signal)=>{
   if(org==="old"){oldSignal=signal;return new Promise(resolve=>{resolveOld=resolve});}
   return Promise.resolve([]);
  });
  const {result,rerender}=renderHook(({org})=>useChatResources(org,"member"),{initialProps:{org:"old"}});
  expect(result.current.datasetNotice).toContain("正在读取");
  rerender({org:"new"});
  await waitFor(()=>expect(result.current.datasetNotice).toBe(""));
  expect(oldSignal.aborted).toBe(true);
  const before=read.mock.calls.length;
  await act(async()=>resolveOld([]));
  expect(read.mock.calls.length).toBe(before);
  expect(read.mock.calls.at(-1)?.[0]).toBe("new");
 });
 it("keeps local catalog readable when the delivered dataset service is unavailable",async()=>{
  load.mockRejectedValueOnce(new Error("offline"));
  const {result}=renderHook(()=>useChatResources("org","member"));
  await waitFor(()=>expect(result.current.datasetNotice).toContain("本地已保存资源仍可引用"));
  expect(read).toHaveBeenLastCalledWith("org","member",[],undefined);
  expect(result.current.resourceCatalog).toEqual([]);
 });
});
