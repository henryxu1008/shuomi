import {describe,it,expect} from "vitest";
import {projectStoreDestination} from "./project-store-destination";
describe("project store navigation",()=>{
 it("opens canonical existing my-stores module, never stale stores/mine",()=>{
  expect(projectStoreDestination()).toBe("/workbench/stores?preview=1");
  expect(projectStoreDestination("SIM-ADMIN-01")).toBe("/workbench/stores?preview=1&storeId=SIM-ADMIN-01");
  expect(projectStoreDestination("A/B")).toBe("/workbench/stores?preview=1&storeId=A%2FB");
  expect(projectStoreDestination("SIM-ADMIN-01")).not.toContain("/stores/mine");
 });
});
