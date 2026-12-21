'use client';
import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
/** Polling refresh (SSE removed: in-process events don't work on serverless). */
export function useQueueStream(options:{slug?:string;queryKey?:string[];queryKeys?:string[][]}){
 const qc=useQueryClient(); const keys=options.queryKeys??(options.queryKey?[options.queryKey]:[]);
 const ref=useRef(keys); ref.current=keys; const sig=keys.map(k=>k.join(':')).join('|');
 useEffect(()=>{ if(options.slug==='')return; const id=setInterval(()=>{for(const key of ref.current)void qc.invalidateQueries({queryKey:key,refetchType:'active'});},4000); return ()=>clearInterval(id); },[options.slug,sig,qc]);
}
