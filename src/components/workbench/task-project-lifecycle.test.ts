import {describe,it,expect} from "vitest";
import {inheritedTaskLifecycle} from "./task-project-lifecycle";
describe("task project lifecycle",()=>{
 it("preserves pending state through pause, stop and resume",()=>{const t={projectId:"p",state:"pending"};expect(inheritedTaskLifecycle(t,{lifecycle:"paused"})).toBe("paused");expect(inheritedTaskLifecycle(t,{lifecycle:"stopped"})).toBe("stopped");expect(inheritedTaskLifecycle(t,{lifecycle:"active"})).toBeUndefined();expect(t.state).toBe("pending")});
 it("leaves completed, archived and independent history unchanged",()=>{for(const t of [{projectId:"p",state:"completed"},{projectId:"p",state:"pending",archivedAt:1},{state:"pending"}])expect(inheritedTaskLifecycle(t,{lifecycle:"stopped"})).toBeUndefined()});
});
