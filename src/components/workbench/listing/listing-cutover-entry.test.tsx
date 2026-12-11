// @vitest-environment jsdom
import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {act,cleanup,fireEvent,render,screen} from "@testing-library/react";
import type {ReactNode} from "react";
import {ListingCutoverEntry} from "./listing-cutover-entry";
import {ShowcaseListingStageHeader} from "./showcase-listing-stage-header";
import {listingCutoverKey} from "./listing-cutover-guard";
const fixture=vi.hoisted(()=>({enabled:false}));
vi.mock("../admin-eight-project-workspace",()=>({wantsWorkbenchFixtures:()=>fixture.enabled}));
vi.mock("./listing-cutover-provider",()=>({ListingCutoverProvider:({organizationId,memberId,legacyTabsClosed,children}:{organizationId:string;memberId:string;legacyTabsClosed:boolean;children:ReactNode})=><div data-testid="provider" data-scope={organizationId+"/"+memberId} data-confirmed={String(legacyTabsClosed)}>{children}</div>}));
const scope={organizationId:"org",memberId:"member"};
const url=(query="")=>window.history.replaceState(null,"",window.location.pathname+query);
const marker=(state:"ready"|"pending")=>JSON.stringify({state,digest:"a".repeat(64)});
beforeEach(()=>{localStorage.clear();sessionStorage.clear();fixture.enabled=false;url()});
afterEach(()=>{cleanup();url();localStorage.clear()});
describe("coordinated showcase entry",()=>{
 it("keeps ordinary navigation in legacy mode without writing a marker",()=>{
  render(<ListingCutoverEntry {...scope}><p>Business</p></ListingCutoverEntry>);
  expect(screen.getByText("Business")).toBeTruthy();
  expect(screen.queryByTestId("provider")).toBeNull();
  expect(localStorage.getItem(listingCutoverKey(scope))).toBeNull();
 });
 it("offers a discoverable migration action without starting import on navigation",()=>{
  render(<ListingCutoverEntry {...scope} offerMigration><ShowcaseListingStageHeader stage="waiting"/><p>Business</p></ListingCutoverEntry>);
  expect(screen.getByText("Business")).toBeTruthy();
  expect(localStorage.getItem(listingCutoverKey(scope))).toBeNull();
  fireEvent.click(screen.getByRole("button",{name:"切换新版刊登账本"}));
  expect(screen.queryByText("Business")).toBeNull();
  expect(screen.queryByTestId("provider")).toBeNull();
  expect(localStorage.getItem(listingCutoverKey(scope))).toBeNull();
  fireEvent.click(screen.getByRole("button",{name:"已关闭其他页面，确认迁移"}));
  expect(screen.getByTestId("provider").getAttribute("data-confirmed")).toBe("true");
 });
 it("unmounts business until an explicit first-import confirmation",()=>{
  url("?listingRepository=1");
  render(<ListingCutoverEntry {...scope}><p>Business</p></ListingCutoverEntry>);
  expect(screen.queryByText("Business")).toBeNull();
  expect(screen.queryByTestId("provider")).toBeNull();
  fireEvent.click(screen.getByRole("button",{name:"已关闭其他页面，确认迁移"}));
  expect(screen.getByTestId("provider").getAttribute("data-confirmed")).toBe("true");
  expect(screen.getByText("Business")).toBeTruthy();
 });
 it("resumes only a previously fenced scope and resets the identity on account switch",()=>{
  localStorage.setItem(listingCutoverKey(scope),marker("ready"));
  const view=render(<ListingCutoverEntry {...scope}><p>Business</p></ListingCutoverEntry>);
  expect(screen.getByTestId("provider").getAttribute("data-confirmed")).toBe("false");
  expect(screen.getByTestId("provider").getAttribute("data-scope")).toBe("org/member");
  view.rerender(<ListingCutoverEntry {...scope} memberId="other"><p>Business</p></ListingCutoverEntry>);
  expect(screen.queryByTestId("provider")).toBeNull();
  expect(screen.getByText("Business")).toBeTruthy();
 });
 it("stops a legacy tab when another upgraded tab creates a pending fence",()=>{
  render(<ListingCutoverEntry {...scope}><p>Business</p></ListingCutoverEntry>);
  act(()=>{localStorage.setItem(listingCutoverKey(scope),marker("pending"));window.dispatchEvent(new Event("storage"))});
  expect(screen.queryByText("Business")).toBeNull();
  expect(screen.getByRole("button",{name:"已关闭其他页面，确认迁移"})).toBeTruthy();
 });
 it("blocks malformed markers and incompatible regression fixtures",()=>{
  localStorage.setItem(listingCutoverKey(scope),"{broken");
  const view=render(<ListingCutoverEntry {...scope}><p>Business</p></ListingCutoverEntry>);
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(screen.queryByText("Business")).toBeNull();
  view.unmount();
  localStorage.setItem(listingCutoverKey(scope),marker("ready"));fixture.enabled=true;
  render(<ListingCutoverEntry {...scope}><p>Business</p></ListingCutoverEntry>);
  expect(screen.getByRole("alert").textContent).toContain("独立浏览器环境");
  expect(screen.queryByTestId("provider")).toBeNull();
 });
 it("does not initialize a scope from a denied route",()=>{
  url("?listingRepository=1");
  render(<ListingCutoverEntry {...scope} authorized={false}><p>Access denied</p></ListingCutoverEntry>);
  expect(screen.getByText("Access denied")).toBeTruthy();
  expect(screen.queryByTestId("provider")).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
 });
});
