"use client";
import {useRef,useState} from "react";
import type {ListingPageRepository} from "./listing-repository-boundary";
import {executeListingEdit,type ListingEditCommand} from "./listing-repository-commands";
import type {ListingRecord} from "./listing-transaction-repository";
import type {ListingSessionState} from "./listing-repository-session";

type ReadyListingState=Extract<ListingSessionState,{status:"ready"}>;
/** One captured editor version and one write guard for the listing stage. */
export function useListingEditorTransaction(scope:{organizationId:string;memberId:string},repository?:{session:ListingPageRepository;state:ReadyListingState}){
 const capturedEdit=useRef<ListingRecord|undefined>(undefined);
 const [ownEdit,setOwnEdit]=useState<ListingRecord|undefined>(undefined);
 const commandBusy=useRef(false);
 const [writing,setWriting]=useState(false);
 const runCommand=async<T,>(work:()=>Promise<T>):Promise<T>=>{
  if(commandBusy.current||repository?.state.writing)throw Error("已有刊登操作正在保存");
  commandBusy.current=true;setWriting(true);
  try{return await work()}finally{commandBusy.current=false;setWriting(false)}
 };
 const captureEdit=(id:string|undefined)=>{
  const row=repository?.state.data.records.find(row=>row.task.id===id);
  capturedEdit.current=row?structuredClone(row):undefined;
  setOwnEdit(capturedEdit.current);
 };
 const edit=async(commands:readonly ListingEditCommand[],observed=capturedEdit.current)=>{
  if(!repository||!observed)throw Error("缺少原编辑版本，请重新打开商品");
  return runCommand(async()=>{
   const result=await executeListingEdit(repository.session,scope,observed,commands);
   if(capturedEdit.current===observed){capturedEdit.current=result;setOwnEdit(result);}
   return result.task;
  });
 };
 return {capturedEdit,ownEdit,setOwnEdit,commandBusy,writing,runCommand,captureEdit,edit};
}
