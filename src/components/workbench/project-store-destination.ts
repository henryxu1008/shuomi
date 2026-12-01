/** Canonical destination for the existing ShowcaseStoreCenter "我的店铺" screen.
 * Never route to /workbench/stores/mine (legacy, unsupported in the showcase).
 * Store visibility is rechecked by the destination page before opening a record.
 */
export function projectStoreDestination(storeId?:string):string {
 const target=storeId?.trim();
 return "/workbench/stores?preview=1"+(target?"&storeId="+encodeURIComponent(target):"");
}
