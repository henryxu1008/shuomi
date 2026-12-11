"use client";
import {useEffect,useState} from "react";
import {loadChatDeliveredDatasets,readChatResourceCatalog} from "./chat-resource-catalog";
import type {ShowcaseUploadTask} from "./listing/showcase-upload-tasks";

/** The resource catalog remains the single read model; this hook owns its refresh lifecycle. */
export function useChatResources(organizationId:string,memberId:string,observedTasks?:readonly ShowcaseUploadTask[]){
  const [deliveredDatasets,setDeliveredDatasets]=useState<Awaited<ReturnType<typeof loadChatDeliveredDatasets>>>([]);
  const [datasetNotice,setDatasetNotice]=useState("");
  const [,refreshResources]=useState(0);
  useEffect(()=>{const events=["focus","storage","shuomi-skills-changed","shuomi-knowledge-changed","shuomi-projects-changed","shuomi-reports-changed","shuomi:demo-agent-state-updated","shuomi:agent-preview-templates-changed","shuomi:showcase-tools-changed","shuomi:ecology-catalog-changed","shuomi:demo-batches-updated","shuomi:own-products-updated","shuomi:optimized-datasets-changed"];const update=()=>refreshResources(v=>v+1);events.forEach(event=>window.addEventListener(event,update));return()=>events.forEach(event=>window.removeEventListener(event,update));},[]);
  useEffect(()=>{const controller=new AbortController();setDeliveredDatasets([]);setDatasetNotice("正在读取已交付数据集…");void loadChatDeliveredDatasets(organizationId,memberId,controller.signal).then(rows=>{if(!controller.signal.aborted){setDeliveredDatasets(rows);setDatasetNotice("")}}).catch(()=>{if(!controller.signal.aborted)setDatasetNotice("正式数据集服务暂不可读；本地已保存资源仍可引用。")});return()=>controller.abort();},[organizationId,memberId]);
  const resourceCatalog=readChatResourceCatalog(organizationId,memberId,deliveredDatasets,observedTasks);
  return {resourceCatalog,datasetNotice,refreshResources};
}
