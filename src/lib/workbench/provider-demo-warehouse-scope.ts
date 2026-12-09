/** Local demo role evaluator. This is not server authentication or a tenant
 * security boundary. The authenticated production principal must be resolved
 * server-side before this policy can be used for real operations. */
export const warehouseSubaccountKey="shuomi:admin-subaccount-config-demo-v1";
type Role={id:string;permissions:string[]};
type Account={id:string;enabled:boolean;role:string;permissions?:string[];warehouses:string[];executorId?:string};
export function canDemoWarehouseOperate(raw:unknown,scope:{accountId:string;warehouseId:string;executorId?:string;permissions:readonly string[]}):boolean{
 if(!raw||typeof raw!=="object"||!scope.accountId||!scope.warehouseId||!scope.permissions.length)return false;
 const v=raw as {roles?:Role[];accounts?:Account[]};
 if(!Array.isArray(v.roles)||!Array.isArray(v.accounts))return false;
 const accounts=v.accounts.filter(a=>a&&a.id===scope.accountId);
 if(accounts.length!==1)return false;
 const a=accounts[0],roles=v.roles.filter(r=>r&&r.id===a.role);
 if(a.enabled!==true||roles.length!==1||!Array.isArray(a.warehouses)||!a.warehouses.includes(scope.warehouseId)||scope.executorId!==undefined&&a.executorId!==scope.executorId)return false;
 const p=a.permissions??roles[0].permissions;
 return Array.isArray(p)&&p.every(x=>typeof x==="string")&&scope.permissions.every(x=>p.includes(x));
}
export function demoWarehouseActorAllowed(scope:Parameters<typeof canDemoWarehouseOperate>[1]){
 try{return canDemoWarehouseOperate(JSON.parse(localStorage.getItem(warehouseSubaccountKey)||"null"),scope)}catch{return false}
}
