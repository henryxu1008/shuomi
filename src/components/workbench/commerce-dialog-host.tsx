"use client";
import {ShowcaseOrderDemo} from "./stores/showcase-order-demo";
import {ShowcasePurchaseManagement} from "./stores/showcase-purchase-management";
import {ShowcaseSelectedMarket} from "./showcase-selected-market";
import {readDemoStoreBindings} from "./store-binding-demo";
import {getDemoMembership} from "../../../showcase/demo-identity";
import {commerceKey,type CommerceView,type CommerceNavigation} from "./commerce-dialog-navigation";
import css from "./stores/showcase-store-center.module.css";
export function CommerceDialogHost({organizationId,memberId,view,navigation}:{organizationId:string;memberId:string;view:CommerceView;navigation:CommerceNavigation}){
 const administrator=memberId==="admin"||getDemoMembership({organizationId,memberId})?.role==="管理员";
 const stores=readDemoStoreBindings(organizationId).filter(s=>!s.archived&&(administrator||s.ownerMemberId===memberId));
 const embedded={view,navigation};
 return <div className={css.page+" "+css.commerceHost} data-commerce-dialog-host key={commerceKey(view)}>
 {view.kind==="purchase"?<ShowcasePurchaseManagement organizationId={organizationId} memberId={memberId} administrator={administrator} embedded={embedded}/>:view.kind==="order"?<ShowcaseOrderDemo organizationId={organizationId} memberId={memberId} stores={stores} onStores={()=>{}} onPurchase={()=>{}} embedded={embedded}/>:<ShowcaseSelectedMarket organizationId={organizationId} memberId={memberId} embedded={embedded}/>}
 </div>;
}
