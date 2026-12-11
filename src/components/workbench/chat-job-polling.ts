/** One non-overlapping polling loop per conversation. Cancellation stops only
 * the browser reader, never the remote generation job. */
export type ChatJobRef={messageId:number;jobId:string};
export type ChatJobResponse={status?:string;sections?:unknown;error?:string};
export function startChatJobPolling(
 jobs:readonly ChatJobRef[],
 options:{
  read:(job:ChatJobRef,signal:AbortSignal)=>Promise<ChatJobResponse>;
  onResult:(job:ChatJobRef,result:ChatJobResponse)=>void;
  onUnavailable:(job:ChatJobRef)=>void;
  intervalMs?:number;
  requestTimeoutMs?:number;
 }
){
 let stopped=false;
 let next:ReturnType<typeof setTimeout>|undefined;
 let active:AbortController|undefined;
 let activeTimeout:ReturnType<typeof setTimeout>|undefined;
 const pending=new Map(jobs.map(job=>[JSON.stringify([job.messageId,job.jobId]),job]));
 const cycle=async()=>{
  for(const [key,job] of pending){
   if(stopped)return;
   const controller=new AbortController();
   active=controller;
   const timeout=setTimeout(()=>controller.abort(),options.requestTimeoutMs??30000);
   activeTimeout=timeout;
   try{
    const result=await options.read(job,controller.signal);
    if(stopped)return;
    if(controller.signal.aborted){options.onUnavailable(job);continue;}
    options.onResult(job,result);
    if(result.status==="completed"||result.status==="failed")pending.delete(key);
   }catch{if(!stopped)options.onUnavailable(job);}
   finally{clearTimeout(timeout);if(active===controller){active=undefined;activeTimeout=undefined;}}
  }
  if(!stopped&&pending.size)next=setTimeout(()=>{void cycle()},options.intervalMs??10000);
 };
 if(pending.size)void cycle();
 return ()=>{
  stopped=true;
  if(next!==undefined)clearTimeout(next);
  if(activeTimeout!==undefined)clearTimeout(activeTimeout);
  active?.abort();
 };
}
