/** Reserve numeric message IDs synchronously before queuing React updates.
 * Keep the existing numeric link contract and never renumber historical rows.
 */
export function createChatMessageIdAllocator(
 initial:readonly {id:number}[],
 clock:()=>number=Date.now
){
 let last=initial.reduce((max,row)=>Number.isSafeInteger(row.id)&&row.id>max?row.id:max,0);
 return (count=1,observed:readonly {id:number}[]=[])=>{
  if(!Number.isSafeInteger(count)||count<1)throw Error("Invalid message ID count");
  const latest=observed.reduce((max,row)=>Number.isSafeInteger(row.id)&&row.id>max?row.id:max,last);
  const first=Math.max(1,clock(),latest+1);
  if(!Number.isSafeInteger(first)||count-1>Number.MAX_SAFE_INTEGER-first)throw Error("Message ID range exhausted");
  last=first+(count-1);
  return first;
 };
}
