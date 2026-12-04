"use client";
import {useEffect,useState} from "react";
export const METER_ORG="SM-ENT-000001";
export const METER_MEMBER="admin";
export const METER_EVENT="shuomi:demo-meter-changed";
export const meterKey=(org:string)=>"shuomi:demo-meter-v1:"+encodeURIComponent(org);
export const GIB=1024**3;
export const utf8Bytes=(text:string)=>new TextEncoder().encode(text).byteLength;
export type MeterEvent={id:string;at:string;member:string;kind:"ai"|"data"|"storage";object:string;detail:string;delta:number;balance:number;sourceId:string};
export type MeterState={events:MeterEvent[];copies:Record<string,string>};
export const emptyMeter=():MeterState=>({events:[],copies:{}});
export function validMeter(v:unknown):v is MeterState{if(!v||typeof v!=="object")return false;const s=v as MeterState;return Array.isArray(s.events)&&s.events.every(e=>e&&typeof e.id==="string"&&typeof e.at==="string"&&typeof e.member==="string"&&["ai","data","storage"].includes(e.kind)&&Number.isSafeInteger(e.delta)&&Number.isSafeInteger(e.balance)&&e.balance>=0&&typeof e.object==="string"&&typeof e.detail==="string"&&typeof e.sourceId==="string")&&Boolean(s.copies&&typeof s.copies==="object"&&!Array.isArray(s.copies)&&Object.values(s.copies).every(p=>typeof p==="string"));}
export function readMeter(org:string):MeterState{
 if(org!==METER_ORG||typeof window==="undefined")return emptyMeter();
 try{const raw=localStorage.getItem(meterKey(org));if(!raw)return emptyMeter();const v=JSON.parse(raw) as MeterState;if(!validMeter(v))throw Error("invalid meter");return v}catch{return emptyMeter()}
}
export function meterUsage(state:MeterState){return {aiPoints:state.events.filter(e=>e.kind==="ai").reduce((s,e)=>s-e.delta,0),dataRows:state.events.filter(e=>e.kind==="data").reduce((s,e)=>s-e.delta,0),storageBytes:Object.values(state.copies).reduce((s,p)=>s+utf8Bytes(p),0)}}
export function formatMeterBytes(bytes:number){return bytes>=GIB?(bytes/GIB).toFixed(3)+" GiB":bytes>=1024**2?(bytes/1024**2).toFixed(2)+" MiB":bytes>=1024?(bytes/1024).toFixed(2)+" KiB":bytes+" B"}
export function useShowcaseMeter(org:string){const [value,setValue]=useState<MeterState>(emptyMeter);useEffect(()=>{const refresh=()=>setValue(readMeter(org));refresh();const onStorage=(e:StorageEvent)=>{if(e.key===meterKey(org))refresh()};window.addEventListener("storage",onStorage);window.addEventListener(METER_EVENT,refresh);return()=>{window.removeEventListener("storage",onStorage);window.removeEventListener(METER_EVENT,refresh)}},[org]);return org===METER_ORG?value:emptyMeter()}
