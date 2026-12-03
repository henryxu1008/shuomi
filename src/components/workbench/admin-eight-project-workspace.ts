/**
 * Browser-local, recoverable migration of ONLY the administrator demo workspace.
 * Never enumerate all storage keys: business sources, images, stores, orders,
 * product batches, other organizations and Chat conversations are out of scope.
 */
const ADMIN_ORG="SM-ENT-000001";
const ADMIN_MEMBER="admin";
export const EIGHT_RESET_PREFIX="shuomi:admin-eight-project-reset-v11:";
export const EIGHT_BACKUP_PREFIX="shuomi:admin-eight-project-backup-v11:";
const scope=(org:string,member:string)=>encodeURIComponent(org)+":"+encodeURIComponent(member);
export const eightResetKey=(org:string,member:string)=>EIGHT_RESET_PREFIX+scope(org,member);
export const eightBackupKey=(org:string,member:string)=>EIGHT_BACKUP_PREFIX+scope(org,member);
const allowed=(org:string,member:string)=>org===ADMIN_ORG&&member===ADMIN_MEMBER;
export const eightWorkspaceKeys=(org:string,member:string)=>[
 "shuomi-preview-projects-clean-v1:"+scope(org,member),
 // Project groups are currently backed by an unscoped legacy key. Do not wipe
 // them until tenant-scoped migration can prove exclusive ownership.
 "shuomi-task-center-clean-v1:"+org+":"+member,
 "shuomi-showcase-knowledge-groups-clean-v1:"+org+":"+member,
 "shuomi-preview-personal-skills-clean-v1",
 "shuomi-preview-enabled-skills-clean-v1",
 "shuomi-preview-skill-groups-clean-v1:"+scope(org,member),
 "shuomi-reports-clean-v1:"+scope(org,member)
] as const;

export function prepareAdminEightSuiteOnce(org:string,member:string):boolean{
 if(!allowed(org,member)||typeof sessionStorage==="undefined"||typeof localStorage==="undefined")return false;
 // The explicitly opted-in legacy assessment workspace must not be reset by
 // nested project/task/resource mounts. The default admin still uses eight scenarios.
 if(sessionStorage.getItem("shuomi-assessment-demo-opt-in-v11:"+org+":"+member)==="done")return false;
 const marker=eightResetKey(org,member);
 if(sessionStorage.getItem(marker)==="done")return true;
 // A later fresh browser tab must not discard user changes made after the
 // first successful admin reset in this browser profile.
 if(localStorage.getItem(marker)==="done"){
  sessionStorage.setItem(marker,"done");
  return true;
 }
 const keys=eightWorkspaceKeys(org,member);
 const current=Object.fromEntries(keys.map(key=>[key,sessionStorage.getItem(key)])) as Record<string,string|null>;
 const backupKey=eightBackupKey(org,member);
 try{
  // Never overwrite the original pre-migration snapshot, even after reload.
  if(localStorage.getItem(backupKey)===null){
   localStorage.setItem(backupKey,JSON.stringify({version:11,org,member,savedAt:new Date().toISOString(),entries:current}));
  }
  const backup=JSON.parse(localStorage.getItem(backupKey)||"null");
  if(backup?.version!==11||backup.org!==org||backup.member!==member||!backup.entries)throw new Error("管理员演示备份不可验证");
  const replacements=[
   "[]","[]",JSON.stringify({groups:[],items:[]}),
   "[]","[]",JSON.stringify({groups:[],assignments:{}}),
   JSON.stringify({groups:[],reports:[]})
  ];
  try{
   keys.forEach((key,i)=>sessionStorage.setItem(key,replacements[i]!));
   const oldScope=org+":"+member;
   sessionStorage.setItem("shuomi-ai-workbench-verified-reset-v8:"+oldScope,"done");
   sessionStorage.setItem("shuomi-project-multi-state-fixtures-v1:"+oldScope,"done");
   sessionStorage.setItem("shuomi-project-final-acceptance-fixtures-v3:"+oldScope,"done");
   sessionStorage.setItem(marker,"done");
   localStorage.setItem(marker,"done");
  }catch(error){
   // Any failed marker write must not mark an incomplete reset as complete.
   try{sessionStorage.removeItem(marker);localStorage.removeItem(marker)}catch{}
   // The snapshot is already durable. Restore all keys if any write failed.
   for(const key of keys){
    try{if(current[key]===null)sessionStorage.removeItem(key);else sessionStorage.setItem(key,current[key]!)}catch{}
   }
   throw error;
  }
  return true;
 }catch{
  // Storage disabled/quota/full -> fail closed, never proceed with a partial reset.
  return false;
 }
}
/** Explicit recovery primitive for a later rollback; never run automatically. */
export function restoreAdminEightSuiteSnapshot(org:string,member:string):boolean{
 if(!allowed(org,member)||typeof sessionStorage==="undefined"||typeof localStorage==="undefined")return false;
 try{
  const snapshot=JSON.parse(localStorage.getItem(eightBackupKey(org,member))||"null");
  if(snapshot?.version!==11||snapshot.org!==org||snapshot.member!==member||!snapshot.entries)return false;
  const keys=eightWorkspaceKeys(org,member);
  if(keys.some(key=>!Object.prototype.hasOwnProperty.call(snapshot.entries,key)))return false;
  for(const key of keys){
   const raw=snapshot.entries[key];
   if(raw===null)sessionStorage.removeItem(key);
   else if(typeof raw==="string")sessionStorage.setItem(key,raw);
   else return false;
  }
  // Do not silently discard recovered data or restart the old fixture seeder.
  sessionStorage.setItem(eightResetKey(org,member),"done");
  localStorage.setItem(eightResetKey(org,member),"done");
  return true;
 }catch{return false}
}
