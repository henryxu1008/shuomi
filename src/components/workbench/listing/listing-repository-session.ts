import {
 openListingRepository,readListingRecords,subscribeListingRepository,commitListingChanges,resolveListingConflict,
 type ListingScope,type ListingChange,type ListingConflict,type ListingRecord
} from "./listing-transaction-repository";

type ListingData=Awaited<ReturnType<typeof readListingRecords>>;
export type ListingSessionState=
 |{status:"loading";writing:false}
 |{status:"unmigrated";writing:false}
 |{status:"ready";writing:boolean;data:ListingData}
 |{status:"error";writing:boolean;message:string};

/** Scoped async state adapter. It never migrates or writes the legacy ledger.
 * The application must explicitly complete cutover before enabling this session.
 * A refresh invalidates display data, not a user's captured edit version.
 */
export async function createListingRepositorySession(scope:ListingScope,databaseName?:string){
 const identity={...scope};
 const db=await openListingRepository(databaseName);
 let state:ListingSessionState={status:"loading",writing:false};
 let disposed=false,writing=false,dirty=false;
 let refreshing:Promise<void>|undefined;
 const listeners=new Set<()=>void>();
 const publish=(next:ListingSessionState)=>{
  if(disposed)return;
  state=next;
  for(const listener of listeners)try{listener()}catch{/* UI observers must not affect committed results. */}
 };
 const refresh=():Promise<void>=>{
  if(disposed)return Promise.resolve();
  dirty=true;
  if(refreshing)return refreshing;
  // Defer the loop to ensure the shared promise is installed before callbacks.
  refreshing=Promise.resolve().then(async()=>{
   while(dirty&&!disposed){
    dirty=false;
    try{
     const data=await readListingRecords(db,identity);
     if(dirty||disposed)continue;
     publish(data.migrated?{status:"ready",writing,data}:{status:"unmigrated",writing:false});
    }catch(error){
     if(!dirty&&!disposed)publish({status:"error",writing,message:error instanceof Error?error.message:String(error)});
    }
   }
  }).finally(()=>{refreshing=undefined;if(dirty&&!disposed)void refresh()});
  return refreshing;
 };
 const unsubscribe=subscribeListingRepository(db,identity,()=>{void refresh()});
 async function execute<T>(command:()=>Promise<T>):Promise<T>{
  if(disposed||state.status!=="ready")throw Error("刊登账本未就绪，不能写入");
  if(writing)throw Error("已有刊登事务正在提交");
  writing=true;
  publish({...state,writing:true});
  try{return await command()}
  finally{
   writing=false;
   // A successful commit remains successful even if the following read fails.
   if(!disposed){await refresh()}
  }
 }
 const session={
  getScope:()=>({...identity}),
  getSnapshot:()=>state,
  subscribe(listener:()=>void){if(disposed)return ()=>{};listeners.add(listener);return ()=>{listeners.delete(listener)}},
  refresh,
  commit(changes:readonly ListingChange[]):Promise<ListingRecord[]>{
   // Copy the caller's observed versions and content before any await.
   const frozen=structuredClone([...changes]);
   return execute(()=>commitListingChanges(db,identity,frozen));
  },
  resolve(observed:ListingConflict,selectedIndex:number):Promise<ListingRecord>{
   const frozen=structuredClone(observed);
   return execute(()=>resolveListingConflict(db,identity,frozen,selectedIndex));
  },
  dispose(){if(disposed)return;disposed=true;unsubscribe();listeners.clear();db.close()}
 };
 await refresh();
 return session;
}

export type ListingRepositorySession=Awaited<ReturnType<typeof createListingRepositorySession>>;
