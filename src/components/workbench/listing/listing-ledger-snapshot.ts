/** Exact snapshots, not timestamps or last-writer-wins. The previous durable
 * observation disambiguates a stale tab from a local legacy session update.
 * This is optimistic detection only, not an atomic cross-document transaction.
 */
export type LedgerSnapshot<T> = {
 raw:string|null;
 rows:T[]|null;
};
export function parseLedgerSnapshot<T>(raw:string|null):LedgerSnapshot<T>{
 if(raw===null)return {raw,rows:null};
 try{const decoded:unknown=JSON.parse(raw);return {raw,rows:Array.isArray(decoded)?decoded as T[]:null}}
 catch{return {raw,rows:null}}
}
export type LedgerSelection<T>={rows:T[];conflict:boolean;refreshSession:boolean};
export function selectLedgerSnapshot<T>(
 session:LedgerSnapshot<T>,durable:LedgerSnapshot<T>,lastSynced:string|null
):LedgerSelection<T>{
 if(!session.rows)return {rows:durable.rows??[],conflict:false,refreshSession:Boolean(durable.rows)};
 if(!durable.rows)return {rows:session.rows,conflict:false,refreshSession:false};
 if(session.raw===durable.raw)return {rows:session.rows,conflict:false,refreshSession:false};
 if(lastSynced===session.raw)return {rows:durable.rows,conflict:false,refreshSession:true};
 if(lastSynced===durable.raw)return {rows:session.rows,conflict:false,refreshSession:false};
 // Both snapshots may contain edits. Keep the session readable but do not
 // permit an ordinary save to discard the other snapshot.
 return {rows:session.rows,conflict:true,refreshSession:false};
}
