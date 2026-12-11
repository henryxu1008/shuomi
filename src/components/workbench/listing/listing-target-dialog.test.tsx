// @vitest-environment jsdom
import {afterEach,describe,expect,it,vi} from "vitest";
import {cleanup,fireEvent,render,screen} from "@testing-library/react";
import {ListingTargetDialog} from "./listing-target-dialog";

const stores=[
 {id:"one",name:"First",platform:"SHEIN",region:"US",type:"全托管"},
 {id:"two",name:"Second",platform:"SHEIN",region:"US",type:"半托管"},
 {id:"three",name:"Third",platform:"SHEIN",region:"EU",type:"全托管"},
 {id:"four",name:"Fourth",platform:"Amazon",region:"US",type:"自营"},
];
const select=(name:string,value:string)=>fireEvent.change(screen.getByLabelText(name),{target:{value}});
const confirm=()=>screen.getByRole("button",{name:"确认目标店铺"});
describe("listing target selection",()=>{
 afterEach(cleanup);
 it("requires a complete exact target and clears dependent choices on platform changes",()=>{
  const onConfirm=vi.fn(),onClose=vi.fn();
  render(<ListingTargetDialog stores={stores} onConfirm={onConfirm} onClose={onClose}/>);
  expect(confirm()).toHaveProperty("disabled",true);
  select("选择目标平台","SHEIN");
  select("选择目标站点","US");
  select("选择目标店铺类型","全托管");
  select("选择本次目标店铺","one");
  expect(confirm()).toHaveProperty("disabled",false);
  select("选择目标平台","Amazon");
  expect(screen.getByLabelText("选择目标站点")).toHaveProperty("value","");
  expect(screen.getByLabelText("选择目标店铺类型")).toHaveProperty("value","");
  expect(screen.getByLabelText("选择本次目标店铺")).toHaveProperty("value","");
  expect(confirm()).toHaveProperty("disabled",true);
  select("选择目标站点","US");
  select("选择目标店铺类型","自营");
  select("选择本次目标店铺","four");
  fireEvent.click(confirm());
  expect(onConfirm).toHaveBeenCalledWith("four","Amazon · US");
  expect(onClose).not.toHaveBeenCalled();
 });
 it("initializes from the confirmed selection and cancellation commits no changes",()=>{
  const onConfirm=vi.fn(),onClose=vi.fn();
  render(<ListingTargetDialog stores={stores} selected={stores[1]} onConfirm={onConfirm} onClose={onClose}/>);
  expect(screen.getByLabelText("选择本次目标店铺")).toHaveProperty("value","two");
  select("选择目标店铺类型","全托管");
  expect(confirm()).toHaveProperty("disabled",true);
  fireEvent.click(screen.getByRole("button",{name:"取消"}));
  expect(onClose).toHaveBeenCalledOnce();
  expect(onConfirm).not.toHaveBeenCalled();
 });
 it("blocks confirmation if the selected store becomes unavailable",()=>{
  const onConfirm=vi.fn(),onClose=vi.fn();
  const view=render(<ListingTargetDialog stores={stores} selected={stores[0]} onConfirm={onConfirm} onClose={onClose}/>);
  expect(confirm()).toHaveProperty("disabled",false);
  view.rerender(<ListingTargetDialog stores={stores.slice(1)} selected={stores[0]} onConfirm={onConfirm} onClose={onClose}/>);
  expect(confirm()).toHaveProperty("disabled",true);
  expect(onConfirm).not.toHaveBeenCalled();
 });
});
