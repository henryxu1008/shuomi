import {describe,it,expect} from "vitest";
import {emptyExecutorBook,executorPositions,appendExecutorAdjustments,closeExecutorSettlement,validateExecutorBook,type ExecutorSource} from "./provider-executor-settlement";
import {quoteApprovedPurchase,type PurchaseAgreement} from "./provider-purchase-agreement";
import {fulfillmentAllocation,type AllocationRefund,type ExecutionEvidence} from "./provider-fulfillment-settlement";
import {canDemoWarehouseOperate} from "./provider-demo-warehouse-scope";
import {applyExecutorPayout,emptyExecutorPayout,validateExecutorPayout} from "./provider-executor-payout";
import {allocateExecutorRefunds} from "./provider-executor-refund";
import {fulfillmentServiceKeys} from "./provider-fulfillment-pricing";
const agreement:PurchaseAgreement={id:"A",version:1,status:"approved",providerAccountId:"org",supplierId:"S",productId:"P",skuId:"SKU",warehouseId:"W",warehouseKind:"partner",mode:"delegated",executorId:"X",supplierCents:1000,customerCents:1500,rates:{labeling:{basis:"unit",sale:100,settlement:50},inspection:{basis:"unit",sale:100,settlement:50},packing:{basis:"order",sale:200,settlement:100},dispatch:{basis:"order",sale:300,settlement:150}}};
const order=quoteApprovedPurchase(agreement,{providerAccountId:"org",supplierId:"S",productId:"P",skuId:"SKU",quantity:2,availableQuantity:10,expectedAgreementId:"A",expectedVersion:1,freightCents:400});
const at=(day:number)=>"2026-12-"+String(day).padStart(2,"0")+"T00:00:00Z";
const evidence:ExecutionEvidence[]=fulfillmentServiceKeys.map(key=>({key,state:"completed",executorId:"X",warehouseId:"W",at:at(3)}));
const base={paid:true,completed:true,shippedAt:at(4),completedAt:at(5),eligibleAt:at(7),openDispute:false,evidence,refunds:[] as AllocationRefund[],booked:{supplierCents:0,executorCents:0},now:at(9)};
const refund:AllocationRefund={id:"R",confirmedAt:at(2),goodsCustomerCents:500,goodsSupplierCents:300,services:{labeling:{customerCents:100,executorCents:50}},freightCents:0};
describe("independent fulfillment settlement",()=>{
 it("splits merchandise, executor, retained margin and freight",()=>{
  const a=fulfillmentAllocation(order,base);
  expect(a.supplier.availableCents).toBe(2000);expect(a.executor.availableCents).toBe(450);expect(a.customerNetCents).toBe(4300);expect(a.platformRetainedBeforeFreightAndOwnCostsCents).toBe(1450);expect(a.freightNetCents).toBe(400);
 });
 it("holds positive balances during the warranty period, disputes or unverified execution",()=>{
  expect(fulfillmentAllocation(order,{...base,now:at(6)}).supplier.heldCents).toBe(2000);
  expect(fulfillmentAllocation(order,{...base,openDispute:true}).executor.heldCents).toBe(450);
  expect(fulfillmentAllocation(order,{...base,evidence:[]}).executor.availableCents).toBe(0);
 });
 it("calculates independent negative adjustments without editing historical booked amounts",()=>{
  const a=fulfillmentAllocation(order,{...base,refunds:[refund],booked:{supplierCents:2000,executorCents:450},openDispute:true});
  expect(a.supplier.availableCents).toBe(-300);expect(a.executor.availableCents).toBe(-50);
  expect(fulfillmentAllocation(order,{...base,refunds:[refund],booked:{supplierCents:1700,executorCents:400}}).executor.availableCents).toBe(0);
 });
 it("does not merge liabilities when supplier is also executor; platform mode has no external service liability",()=>{
  const req={providerAccountId:"org",supplierId:"S",productId:"P",skuId:"SKU",quantity:2,availableQuantity:10,expectedAgreementId:"A",expectedVersion:1,freightCents:400};
  const same=quoteApprovedPurchase({...agreement,executorId:"S",warehouseKind:"supplier"},req);
  const a=fulfillmentAllocation(same,{...base,evidence:evidence.map(e=>({...e,executorId:"S"}))});
  expect(a.supplier.recipientId).toBe(a.executor.recipientId);expect(a.supplier.role).not.toBe(a.executor.role);
  expect(a.supplier.availableCents).toBe(2000);expect(a.executor.availableCents).toBe(450);
  const rates=Object.fromEntries(Object.entries(agreement.rates).map(([key,rate])=>[key,{...rate,settlement:0}])) as PurchaseAgreement["rates"];
  const own=quoteApprovedPurchase({...agreement,warehouseKind:"supplier",mode:"platform",executorId:"platform",rates},req);
  expect(fulfillmentAllocation(own,{...base,evidence:evidence.map(e=>({...e,executorId:"platform"}))}).executor.availableCents).toBe(0);
 });
 it("rejects wrong executor, duplicate refunds, over-refunds and post-shipment service refunds",()=>{
  expect(()=>fulfillmentAllocation(order,{...base,evidence:[{...evidence[0],executorId:"other"}]})).toThrow();
  expect(()=>fulfillmentAllocation(order,{...base,refunds:[refund,refund]})).toThrow();
  expect(()=>fulfillmentAllocation(order,{...base,refunds:[{...refund,goodsCustomerCents:4000}]})).toThrow();
  expect(()=>fulfillmentAllocation(order,{...base,refunds:[{...refund,confirmedAt:at(5)}]})).toThrow();
  expect(()=>fulfillmentAllocation(order,{...base,refunds:[{...refund,confirmedAt:at(5),services:{},freightCents:100}]})).toThrow();
 });
});

describe("recipient-scoped fulfillment settlement book",()=>{
 const source:ExecutorSource={...base,orderId:"O",storeId:"STORE",purchaseId:"PO",snapshot:order};
 const close=(book:ReturnType<typeof emptyExecutorBook>,sources:ExecutorSource[],id="B1")=>closeExecutorSettlement(book,sources,{id,cutoff:at(9),now:at(9)});
 it("books executor fees only, once, without merchandise or freight",()=>{
  const b=emptyExecutorBook("org","X");
  const done=close(b,[source]);
  expect(done.statements[0]).toMatchObject({positiveCents:450,payableCents:450});
  expect(executorPositions(done,[source],at(9))[0].availableCents).toBe(0);
  expect(close(done,[source])).toBe(done);
  expect(()=>close(done,[source],"B2")).toThrow();
 });
 it("isolates recipients, refuses missing historical sources, and detects tampered statements",()=>{
  const b=close(emptyExecutorBook("org","X"),[source]);
  expect(()=>executorPositions(emptyExecutorBook("org","OTHER"),[source],at(9))).toThrow();
  expect(()=>executorPositions(b,[],at(9))).toThrow();
  expect(()=>validateExecutorBook({...b,statements:[{...b.statements[0],payableCents:100}]})).toThrow();
 });
 it("carries negative adjustments within the recipient, preserving original statements",()=>{
  const b=close(emptyExecutorBook("org","X"),[source]);
  const refunded={...source,refunds:[refund]};
  const adjusted=appendExecutorAdjustments(b,[refunded],at(9));
  expect(adjusted.lines.at(-1)?.amountCents).toBe(-50);
  expect(appendExecutorAdjustments(adjusted,[refunded],at(9)).lines).toHaveLength(2);
  const next=close(adjusted,[refunded],"B2");
  expect(next.statements[1]).toMatchObject({payableCents:0,carryOutCents:50});
  expect(next.statements[0]).toEqual(b.statements[0]);
  const other={...source,orderId:"O2",purchaseId:"PO2"};
  expect(close(next,[refunded,other],"B3").statements[2]).toMatchObject({positiveCents:450,carryInCents:50,payableCents:400});
 });
 it("holds settlement during an open dispute or before eligibility",()=>{
  const b=emptyExecutorBook("org","X");
  expect(executorPositions(b,[{...source,openDispute:true}],at(9))[0].heldCents).toBe(450);
  expect(()=>closeExecutorSettlement(b,[source],{id:"early",cutoff:at(6),now:at(9)})).toThrow();
 });
});

describe("pinned cumulative executor refund policy",()=>{
 const refundSource=(id:string,labeling:number,day:number)=>({confirmedAt:at(day),refund:{id,reason:"未执行服务",customerCents:0,supplierCents:0,deliveryRefunds:{labeling,inspection:0,packing:0,freight:0}}});
 it("splits partial service refunds deterministically, with no cent leakage",()=>{
  const rows=allocateExecutorRefunds(order,[refundSource("R3",100,3),refundSource("R1",33,1),refundSource("R2",67,2)]);
  expect(rows.map(x=>x.services.labeling?.executorCents)).toEqual([16,34,50]);
  expect(rows.reduce((n,x)=>n+(x.services.labeling?.executorCents??0),0)).toBe(100);
 });
 it("rejects excess or duplicate refunds and missing policy",()=>{
  expect(()=>allocateExecutorRefunds(order,[refundSource("R",201,1)])).toThrow();
  expect(()=>allocateExecutorRefunds(order,[refundSource("R",1,1),refundSource("R",1,2)])).toThrow();
  expect(()=>allocateExecutorRefunds({...order,executorRefundPolicy:undefined},[refundSource("R",1,1)])).toThrow();
 });
 it("applies verified partial refund to executor book independently of product liability",()=>{
  const rows=allocateExecutorRefunds(order,[refundSource("R",100,2)]);
  const p=fulfillmentAllocation(order,{...base,refunds:rows});
  expect(p.executor.netCents).toBe(400);
  expect(p.supplier.netCents).toBe(2000);
 });
});

describe("independent executor demo withdrawal",()=>{
 const source:ExecutorSource={...base,orderId:"O",storeId:"STORE",purchaseId:"PO",snapshot:order};
 const book=closeExecutorSettlement(emptyExecutorBook("org","X"),[source],{id:"B",cutoff:at(9),now:at(9)});
 const configure={type:"configure_account" as const,id:"ACCOUNT",recipientId:"X",label:"银行卡 · ****1234"};
 const request={type:"withdraw" as const,id:"WD",recipientId:"X",statementId:"B",accountId:"ACCOUNT"};
 const confirm={type:"confirm_receipt" as const,id:"CONF",recipientId:"X",withdrawalId:"WD"};
 it("retains separate account and request evidence, permits one simulated receipt only",()=>{
  const a=applyExecutorPayout(emptyExecutorPayout(),[book],[source],configure,at(9));
  const b=applyExecutorPayout(a,[book],[source],request,at(9));
  expect(b.withdrawals[0]).toMatchObject({amountCents:450,status:"pending"});
  expect(()=>applyExecutorPayout(b,[book],[source],request,at(9))).toThrow();
  expect(()=>applyExecutorPayout(b,[book],[source],{...configure,id:"NEW"},at(9))).toThrow();
  expect(()=>applyExecutorPayout(b,[book],[source],{...confirm,recipientId:"OTHER"},at(9))).toThrow();
  const done=applyExecutorPayout(b,[book],[source],confirm,at(9));
  expect(done.withdrawals[0]).toMatchObject({status:"paid",reference:"EX-PAYOUT-DEMO-WD"});
  expect(()=>applyExecutorPayout(done,[book],[source],confirm,at(9))).toThrow();
  expect(()=>validateExecutorPayout({...done,withdrawals:[{...done.withdrawals[0],amountCents:1}]},[book])).toThrow();
 });
 it("blocks disputes, unallocated refunds and unmasked account numbers",()=>{
  const a=applyExecutorPayout(emptyExecutorPayout(),[book],[source],configure,at(9));
  expect(()=>applyExecutorPayout(emptyExecutorPayout(),[book],[source],{...configure,label:"银行卡 · 1234567890"},at(9))).toThrow();
  const pending=applyExecutorPayout(a,[book],[source],request,at(9));
  expect(()=>applyExecutorPayout(pending,[book],[{...source,openDispute:true}],confirm,at(9))).toThrow();
  const refunded={...source,refunds:[refund]},adjusted=appendExecutorAdjustments(book,[refunded],at(9));
  expect(()=>applyExecutorPayout(pending,[adjusted],[refunded],confirm,at(9))).toThrow();
  const rejected=applyExecutorPayout(pending,[adjusted],[refunded],{type:"reject_withdrawal",id:"REJECT",recipientId:"X",withdrawalId:"WD",reason:"售后核验"},at(9));
  expect(rejected.withdrawals[0].status).toBe("rejected");
 });
});

describe("local demo warehouse scope",()=>{
 const permissions=["warehouse.orders.read","warehouse.ship","warehouse.tracking"];
 const role={id:"R",permissions};
 const account={id:"A",role:"R",enabled:true,warehouses:["W"],executorId:"X"};
 const scope={accountId:"A",warehouseId:"W",executorId:"X",permissions};
 it("allows only an enabled operator in its configured warehouse and executor",()=>{
  expect(canDemoWarehouseOperate({roles:[role],accounts:[account]},scope)).toBe(true);
  for(const patch of [{enabled:false},{warehouses:["OTHER"]},{executorId:"OTHER"},{permissions:["warehouse.orders.read"]}])expect(canDemoWarehouseOperate({roles:[role],accounts:[{...account,...patch}]},scope)).toBe(false);
  expect(canDemoWarehouseOperate({roles:[role],accounts:[account,account]},scope)).toBe(false);
  expect(canDemoWarehouseOperate(null,scope)).toBe(false);
 });
});

describe("role-inherited warehouse business assignment",()=>{
 const permissions=["warehouse.orders.read","warehouse.ship","warehouse.tracking"];
 const a={id:"A",role:"R",enabled:true},assignment={accountId:"A",warehouseId:"W",executorId:"X"};
 const scope={accountId:"A",warehouseId:"W",executorId:"X",permissions};
 const config={schema:2,roles:[{id:"R",permissions}],accounts:[a],warehouseAssignments:[assignment]};
 it("inherits current role permissions and only explicit business assignments",()=>{
  expect(canDemoWarehouseOperate(config,scope)).toBe(true);
  expect(canDemoWarehouseOperate({...config,warehouseAssignments:[]},scope)).toBe(false);
  expect(canDemoWarehouseOperate({...config,warehouseAssignments:[assignment,assignment]},scope)).toBe(false);
  expect(canDemoWarehouseOperate(config,{...scope,warehouseId:"OTHER"})).toBe(false);
  expect(canDemoWarehouseOperate(config,{...scope,executorId:"OTHER"})).toBe(false);
  expect(canDemoWarehouseOperate({...config,roles:[{id:"R",permissions:["warehouse.orders.read"]}],accounts:[{...a,permissions}]},scope)).toBe(false);
  expect(canDemoWarehouseOperate({...config,accounts:[{...a,enabled:false}]},scope)).toBe(false);
  expect(canDemoWarehouseOperate({...config,schema:3},scope)).toBe(false);
 });
});

describe("platform warehouse operator scope",()=>{
 const permissions=["warehouse.orders.read","warehouse.ship","warehouse.tracking"],account={id:"A",role:"R",enabled:true};
 const scope={accountId:"A",warehouseId:"W",requirePlatformAssignment:true,permissions};
 const config={schema:2,roles:[{id:"R",permissions}],accounts:[account],warehouseAssignments:[{accountId:"A",warehouseId:"W"}]};
 it("rejects delegated identities and cross-warehouse or revoked dispatch",()=>{
  expect(canDemoWarehouseOperate(config,scope)).toBe(true);
  expect(canDemoWarehouseOperate({...config,warehouseAssignments:[{accountId:"A",warehouseId:"W",executorId:"X"}]},scope)).toBe(false);
  expect(canDemoWarehouseOperate(config,{...scope,warehouseId:"OTHER"})).toBe(false);
  expect(canDemoWarehouseOperate({...config,roles:[{id:"R",permissions:["warehouse.orders.read"]}]},scope)).toBe(false);
 });
});
