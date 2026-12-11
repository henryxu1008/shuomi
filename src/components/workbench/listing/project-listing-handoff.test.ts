import {beforeEach,describe,expect,it,vi} from "vitest";
import {prepareProjectListingChange} from "./project-listing-handoff";

const mocks=vi.hoisted(()=>({
 readLedger:vi.fn(),writeLedger:vi.fn(),readProjects:vi.fn(),readBatches:vi.fn(),readTasks:vi.fn(),readStores:vi.fn(),intake:vi.fn()
}));
vi.mock("./showcase-upload-tasks",()=>({readShowcaseUploadTasks:mocks.readLedger,persistShowcaseUploadTaskRecords:mocks.writeLedger,showcaseUploadTasksEvent:"test"}));
vi.mock("../showcase-project-data",()=>({readPreviewProjects:mocks.readProjects,summarizeProjectWorkflow:()=>({acceptanceValid:true})}));
vi.mock("../showcase-collection-batches",()=>({readDemoCollectionBatches:mocks.readBatches}));
vi.mock("../showcase-task-center",()=>({readShowcaseTaskCenterTasks:mocks.readTasks}));
vi.mock("../showcase-chat-product-handoff",()=>({isLocalProductHandoffPlan:()=>true}));
vi.mock("./project-listing-intake",()=>({prepareProjectListingIntake:mocks.intake}));
vi.mock("../store-binding-demo",()=>({readDemoStoreBindings:mocks.readStores,demoStoreServiceActive:()=>true}));

describe("prepare project listing changes independently of storage",()=>{
 beforeEach(()=>{
  vi.clearAllMocks();
  mocks.readProjects.mockReturnValue([{id:"project",started:true,stages:[{taskId:"facts"},{taskId:"title"},{taskId:"image"}]}]);
  mocks.readTasks.mockReturnValue([]);
  mocks.readBatches.mockReturnValue([{id:"batch",name:"Batch",organizationId:"org",ownerMemberId:"member",demo:true,products:[{id:"product",name:"Product",price:"$12",status:"演示数据",description:"Description"}]}]);
  mocks.readStores.mockReturnValue([{id:"store",name:"Store",ownerMemberId:"member",platform:"SHEIN",region:"US",type:"全托管",platformStoreId:"SIM-STORE"}]);
  mocks.intake.mockReturnValue({ok:true,intake:{batchId:"batch",imageTaskId:"image",products:[{productId:"product",sourceVersion:"v1",adoptedTitle:{value:"Adopted title"},referenceImages:["/assets/product.png"],skuImages:[{sku:"SKU",url:"/assets/product.png"}]}]}});
 });
 it("prepares create, review and submit without reading or writing the listing ledger",()=>{
  const observed:readonly import("./showcase-upload-tasks").ShowcaseUploadTask[]=[];
  const draft=prepareProjectListingChange("org","member","project","store","create",undefined,observed);
  expect(mocks.readTasks).toHaveBeenCalledWith("org","member",observed);
  expect(draft.status).toBe("待审核");
  expect(()=>prepareProjectListingChange("org","member","project","store","submit",draft)).toThrow();
  const reviewed=prepareProjectListingChange("org","member","project","store","review",draft);
  const submitted=prepareProjectListingChange("org","member","project","store","submit",reviewed);
  expect(submitted).toMatchObject({status:"模拟已提交",demoSubmission:{externalReceiptId:null,listingStatus:"未上架",simulatedReceiptId:"SIM-RECEIPT-PROJECT-LOCAL-LIST:project"}});
  expect(prepareProjectListingChange("org","member","project","store","submit",submitted)).toBe(submitted);
  expect(draft.status).toBe("待审核");
  expect(mocks.readLedger).not.toHaveBeenCalled();
  expect(mocks.writeLedger).not.toHaveBeenCalled();
 });
 it("rejects a foreign observed record and rechecks source evidence before review",()=>{
  const draft=prepareProjectListingChange("org","member","project","store","create",undefined);
  expect(()=>prepareProjectListingChange("org","member","project","store","review",{...draft,memberId:"other"})).toThrow("身份或项目不一致");
  mocks.intake.mockReturnValue({ok:false,reason:"source changed"});
  expect(()=>prepareProjectListingChange("org","member","project","store","review",draft)).toThrow("source changed");
  expect(mocks.writeLedger).not.toHaveBeenCalled();
 });
});
