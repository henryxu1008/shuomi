/** Local demo role evaluator. This is not server authentication or a tenant
 * security boundary. The authenticated production principal must be resolved
 * server-side before this policy can be used for real operations. */
export const warehouseSubaccountKey="shuomi:admin-subaccount-config-demo-v1";
type Role={id:string;permissions:string[]};
type Account={id:string;enabled:boolean;role:string;permissions?:string[];warehouses?:string[];executorId?:string};
type Assignment={accountId:string;warehouseId:string;executorId?:string};
export function canDemoWarehouseOperate(raw:unknown,scope:{accountId:string;warehouseId:string;executorId?:string;requirePlatformAssignment?:boolean;permissions:readonly string[]}):boolean{
 if(!raw||typeof raw!=="object"||!scope.accountId||!scope.warehouseId||!scope.permissions.length)return false;
 const v=raw as {schema?:number;roles?:Role[];accounts?:Account[];warehouseAssignments?:Assignment[]};
 if(!Array.isArray(v.roles)||!Array.isArray(v.accounts))return false;
 const accounts=v.accounts.filter(a=>a&&a.id===scope.accountId);
 if(accounts.length!==1)return false;
 const a=accounts[0],roles=v.roles.filter(r=>r&&r.id===a.role);
 if(a.enabled!==true||roles.length!==1)return false;
 let p:string[]|undefined;
 if(v.schema===2){
  // New records only inherit the current role; old account overrides are not an authorization source.
  if(!Array.isArray(v.warehouseAssignments))return false;
  const matches=v.warehouseAssignments.filter(x=>x&&x.accountId===a.id&&x.warehouseId===scope.warehouseId);
  if(matches.length!==1||scope.executorId!==undefined&&matches[0].executorId!==scope.executorId||scope.requirePlatformAssignment&&matches[0].executorId!==undefined&&matches[0].executorId!=="platform")return false;
  p=roles[0].permissions;
 }else if(v.schema===undefined||v.schema===1){
  // Legacy configuration before its first administrative migration.
  if(!Array.isArray(a.warehouses)||!a.warehouses.includes(scope.warehouseId)||scope.executorId!==undefined&&a.executorId!==scope.executorId||scope.requirePlatformAssignment&&a.executorId!==undefined&&a.executorId!=="platform")return false;
  p=a.permissions??roles[0].permissions;
 }else return false;
 return Array.isArray(p)&&p.every(x=>typeof x==="string")&&scope.permissions.every(x=>p.includes(x));
}
export function demoWarehouseActorAllowed(scope:Parameters<typeof canDemoWarehouseOperate>[1]){
 try{return canDemoWarehouseOperate(JSON.parse(localStorage.getItem(warehouseSubaccountKey)||"null"),scope)}catch{return false}
}
