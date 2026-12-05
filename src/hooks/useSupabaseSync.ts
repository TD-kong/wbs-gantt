import {useCallback,useEffect,useRef,useState} from 'react';
import type {WbsData,SyncStatus} from '../types/wbs';
import {getSupabaseClient} from '../lib/supabaseClient';
import {loadUserProject,pushProject,subscribeProject,SyncConflictError} from '../services/supabaseService';
import {downloadJson} from '../utils/jsonIo';

type Conflict={local:WbsData;remote:WbsData};
const latest=(d:WbsData)=>Math.max(0,...[d.project.updatedAt,...d.tasks.map(t=>t.updatedAt)].map(v=>new Date(v).getTime()).filter(Number.isFinite));
const serialize=(d:WbsData)=>JSON.stringify({...d,project:{...d.project,updatedAt:new Date(d.project.updatedAt).toISOString()},tasks:[...d.tasks].map(t=>({...t,updatedAt:new Date(t.updatedAt).toISOString()})).sort((a,b)=>a.id.localeCompare(b.id))});
const same=(a:WbsData,b:WbsData)=>serialize(a)===serialize(b);
const rebaseProject=(data:WbsData,projectId:string):WbsData=>({...data,project:{...data.project,id:projectId},tasks:data.tasks.map(task=>({...task,projectId}))});

export function useSupabaseSync(data:WbsData,onRemote:(d:WbsData)=>void){
 const [status,setStatus]=useState<SyncStatus>(getSupabaseClient()?'pending':'local');
 const [conflict,setConflict]=useState<Conflict|null>(null);
 const [ready,setReady]=useState(false);
 const [authVersion,setAuthVersion]=useState(0);
 const timer=useRef<number|undefined>(undefined);const remoteTimer=useRef<number|undefined>(undefined);
 const last=useRef('');const dataRef=useRef(data);const callbackRef=useRef(onRemote);const conflictRef=useRef(conflict);
 dataRef.current=data;callbackRef.current=onRemote;conflictRef.current=conflict;

 useEffect(()=>{
  const client=getSupabaseClient();if(!client){setStatus('local');setReady(false);return;}
  const {data:authListener}=client.auth.onAuthStateChange((event)=>{
   // Pause queued writes immediately when the auth session changes.
   window.clearTimeout(timer.current);
   setReady(false);
   if(event==='SIGNED_OUT'){setConflict(null);setStatus('local');last.current='';}
   setAuthVersion(v=>v+1);
  });
  let active=true;let channel:ReturnType<typeof subscribeProject>=null;
  const bootstrap=async()=>{
   try{
    const {data:sessionData,error:sessionError}=await client.auth.getSession();if(sessionError)throw sessionError;
    if(!sessionData.session){if(active){setReady(false);setStatus('local');}return;}
    const remote=await loadUserProject();
    if(!active)return;
    if(remote){
     const local=dataRef.current;
     if(!local.tasks.length){callbackRef.current(remote);last.current=serialize(remote);}
     else {
      const rebasedLocal=rebaseProject(local,remote.project.id);
      if(!same(rebasedLocal,remote)){
       if(latest(remote)>latest(rebasedLocal)){setConflict({local:rebasedLocal,remote});setStatus('pending');}
       else {callbackRef.current(rebasedLocal);await pushProject(rebasedLocal);last.current=serialize(rebasedLocal);}
      }else {callbackRef.current(remote);last.current=serialize(remote);}
     }
    }
    if(!active)return;
    channel=subscribeProject(remote?.project.id ?? data.project.id,()=>{
     window.clearTimeout(remoteTimer.current);
     remoteTimer.current=window.setTimeout(async()=>{
      try{
       const fresh=await loadUserProject();if(!active||!fresh)return;
       const local=dataRef.current;if(same(local,fresh))return;
       if(latest(fresh)>latest(local))setConflict({local,remote:fresh});
      }catch{setStatus('pending');}
     },250);
    });
    setReady(true);setStatus('synced');
   }catch(error){if(active){console.error('[Supabase sync] 初期読み込みに失敗しました:',error);if(error instanceof SyncConflictError){try{const remote=await loadUserProject();if(remote)setConflict({local:dataRef.current,remote});}catch(readError){console.error('[Supabase sync] 競合データの再取得に失敗しました:',readError);}}setReady(true);setStatus(error instanceof SyncConflictError?'pending':'error');}}
  };
  void bootstrap();
  return()=>{active=false;authListener.subscription.unsubscribe();window.clearTimeout(remoteTimer.current);if(channel)void client.removeChannel(channel);};
 },[data.project.id,data.project.shareCode,authVersion]);

 useEffect(()=>{
  const client=getSupabaseClient();if(!client){setStatus('local');return;}
  if(!ready||conflict)return;
  const serialized=serialize(data);if(serialized===last.current)return;
  setStatus(navigator.onLine?'pending':'offline');window.clearTimeout(timer.current);
  timer.current=window.setTimeout(async()=>{
   if(!navigator.onLine){setStatus('offline');return;}
   try{setStatus('syncing');await pushProject(data);last.current=serialized;setStatus('synced');}
   catch(error){console.error('[Supabase sync] データ送信に失敗しました:',error);if(error instanceof SyncConflictError){try{const remote=await loadUserProject();if(remote)setConflict({local:data,remote});}catch(readError){console.error('[Supabase sync] 競合データの再取得に失敗しました:',readError);}}setStatus(error instanceof SyncConflictError?'pending':'error');}
  },500);
  return()=>window.clearTimeout(timer.current);
 },[data,ready,conflict]);

 useEffect(()=>{const online=async()=>{setStatus('pending');if(conflictRef.current)return;try{setStatus('syncing');const current=dataRef.current;await pushProject(current);last.current=serialize(current);setStatus('synced');}catch(error){console.error('[Supabase sync] オンライン復帰後の同期に失敗しました:',error);if(error instanceof SyncConflictError){try{const remote=await loadUserProject();if(remote)setConflict({local:dataRef.current,remote});}catch(readError){console.error('[Supabase sync] 競合データの再取得に失敗しました:',readError);}}setStatus(error instanceof SyncConflictError?'pending':'error');}};const offline=()=>setStatus('offline');window.addEventListener('online',online);window.addEventListener('offline',offline);return()=>{window.removeEventListener('online',online);window.removeEventListener('offline',offline);};},[]);
 const resolveConflict=useCallback(async(choice:'server'|'local'|'backup')=>{
  if(!conflict)return;
  try{
   if(choice==='backup')downloadJson(conflict.local);
   if(choice==='local'){setStatus('syncing');callbackRef.current(conflict.local);await pushProject(conflict.local,true);last.current=serialize(conflict.local);}
   else {callbackRef.current(conflict.remote);last.current=serialize(conflict.remote);}
   setConflict(null);setStatus('synced');
  }catch{setStatus('pending');}
 },[conflict]);
 return {status,conflict,resolveConflict};
}
