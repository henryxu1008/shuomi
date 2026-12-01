import {beforeEach,describe,expect,it,vi} from "vitest";
import {activeResourceUsage} from "./resource-removal-usage";
import {readPreviewProjects} from "./showcase-project-data";

vi.mock("./showcase-project-data",()=>({readPreviewProjects:vi.fn()}));
const project=(status:"已完成"|"进行中"|"待确认"|"已归档",kind:"skill"|"knowledge"|"report",id:string,previousStatus?:"已完成"|"进行中")=>({id:status+"-"+kind,name:"测试",status,previousStatus,links:[{kind,id,label:"演示资源"}]});

describe("resource removal lifecycle",()=>{
 beforeEach(()=>{
  vi.mocked(readPreviewProjects).mockReset();
  vi.stubGlobal("sessionStorage",{getItem:vi.fn(()=>null)});
 });
 it.each(["skill","knowledge","report"] as const)("allows removing %s after finished projects and tasks",kind=>{
  vi.mocked(readPreviewProjects).mockReturnValue([project("已完成",kind,"resource-1"),project("已归档",kind,"resource-1","已完成")] as never);
  vi.stubGlobal("sessionStorage",{getItem:vi.fn(()=>JSON.stringify([{state:"completed",resourceRefs:[{kind,id:"resource-1"}]}]))});
  expect(activeResourceUsage("org","member",kind,"resource-1")).toMatchObject({projects:0,tasks:0,total:0,completedProjects:2,completedTasks:1});
 });
 it.each(["skill","knowledge","report"] as const)("blocks removing %s when work is unfinished",kind=>{
  vi.mocked(readPreviewProjects).mockReturnValue([project("进行中",kind,"resource-1"),project("已完成",kind,"resource-1")] as never);
  vi.stubGlobal("sessionStorage",{getItem:vi.fn(()=>JSON.stringify([{state:"pending",resourceRefs:[{kind,id:"resource-1"}]}]))});
  expect(activeResourceUsage("org","member",kind,"resource-1")).toMatchObject({projects:1,tasks:1,total:2});
 });
});
