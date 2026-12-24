'use client';
import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
/** Polling refresh (SSE removed: in-process events don't work on serverless). Skips polling when tab is hidden and refreshes immediately on return. */
export function useQueueStream(options:{slug?:string;queryKey?:string[];queryKeys?:string[][];intervalMs?:number}){
 const qc=useQueryClient(); const keys=options.queryKeys??(options.queryKey?[options.queryKey]:[]);
 const intervalMs=options.intervalMs??4000;
 const ref=useRef(keys); ref.current=keys; const sig=keys.map(k=>k.join(':')).join('|');
 useEffect(()=>{
  if(options.slug==='')return;
  const refresh=()=>{for(const key of ref.current)void qc.invalidateQueries({queryKey:key,refetchType:'active'});};
  const id=setInterval(()=>{if(!document.hidden)refresh();},intervalMs);
  const onVis=()=>{if(!document.hidden)refresh();};
  document.addEventListener('visibilitychange',onVis);
  return ()=>{clearInterval(id);document.removeEventListener('visibilitychange',onVis);};
 },[options.slug,sig,intervalMs,qc]);
}
