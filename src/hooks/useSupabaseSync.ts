import {useCallback,useEffect,useRef,useState} from 'react';
import type {WbsData,SyncStatus} from '../types/wbs';
import {getSupabaseClient} from '../lib/supabaseClient';
import {loadUserProject,pushProject,subscribeProject,SyncConflictError} from '../services/supabaseService';
import {downloadJson} from '../utils/jsonIo';

type Conflict={local:WbsData;remote:WbsData};
const time=(value:string)=>{const n=new Date(value).getTime();return Number.isFinite(n)?n:0;};
const latest=(d:WbsData)=>Math.max(0,time(d.project.updatedAt),...d.tasks.map(t=>time(t.updatedAt)));
const normalizeTime=(value:string)=>{const n=time(value);return n?new Date(n).toISOString():value;};
const serialize=(d:WbsData)=>JSON.stringify({
 project:{...d.project,updatedAt:normalizeTime(d.project.updatedAt)},
 tasks:[...d.tasks].map(t=>({...t,updatedAt:normalizeTime(t.updatedAt)})).sort((a,b)=>a.id.localeCompare(b.id))
});
const same=(a:WbsData,b:WbsData)=>serialize(a)===serialize(b);
const rebaseProject=(data:WbsData,projectId:string):WbsData=>({...data,project:{...data.project,id:projectId},tasks:data.tasks.map(task=>({...task,projectId}))});

export function useSupabaseSync(data:WbsData,onRemote:(d:WbsData)=>void){
 const [status,setStatus]=useState<SyncStatus>(getSupabaseClient()?'pending':'local');
 const [conflict,setConflict]=useState<Conflict|null>(null);
 const [ready,setReady]=useState(false);
 const [authVersion,setAuthVersion]=useState(0);
 const [retryVersion,setRetryVersion]=useState(0);
 const timer=useRef<number|undefined>(undefined);
 const remoteTimer=useRef<number|undefined>(undefined);
 const last=useRef('');
 const dataRef=useRef(data);
 const callbackRef=useRef(onRemote);
 const conflictRef=useRef(conflict);
 const inFlight=useRef(false);
 const ignoreRealtimeUntil=useRef(0);
 const generation=useRef(0);
 dataRef.current=data;callbackRef.current=onRemote;conflictRef.current=conflict;

 // Token refresh / initial-session events must not restart the entire bootstrap.
 useEffect(()=>{
  const client=getSupabaseClient();if(!client){setStatus('local');setReady(false);return;}
  const {data:authListener}=client.auth.onAuthStateChange((event)=>{
   if(event!=='SIGNED_IN'&&event!=='SIGNED_OUT'&&event!=='USER_UPDATED')return;
   window.clearTimeout(timer.current);
   generation.current+=1;
   setReady(false);
   if(event==='SIGNED_OUT'){setConflict(null);setStatus('local');last.current='';}
   setAuthVersion(v=>v+1);
  });
  return()=>authListener.subscription.unsubscribe();
 },[]);

 // Bootstrap only when the authenticated identity changes, not when project data changes.
 useEffect(()=>{
  const client=getSupabaseClient();if(!client){setStatus('local');setReady(false);return;}
  let active=true;
  const currentGeneration=++generation.current;
  let channel:ReturnType<typeof subscribeProject>=null;
  window.clearTimeout(timer.current);
  setReady(false);
  const bootstrap=async()=>{
   try{
    const {data:sessionData,error:sessionError}=await client.auth.getSession();
    if(sessionError)throw sessionError;
    if(!active||currentGeneration!==generation.current)return;
    if(!sessionData.session){setReady(false);setStatus('local');return;}
    const remote=await loadUserProject();
    if(!active||currentGeneration!==generation.current)return;
    let hasConflict=false;
    if(remote){
     const local=dataRef.current;
     if(!local.tasks.length){callbackRef.current(remote);last.current=serialize(remote);}
     else {
      const rebasedLocal=rebaseProject(local,remote.project.id);
      if(!same(rebasedLocal,remote)){
       if(latest(remote)>latest(rebasedLocal)){
        setConflict({local:rebasedLocal,remote});hasConflict=true;
       } else {
        callbackRef.current(rebasedLocal);
        await pushProject(rebasedLocal);
        if(!active||currentGeneration!==generation.current)return;
        last.current=serialize(rebasedLocal);
        ignoreRealtimeUntil.current=Date.now()+1200;
       }
      } else {
       callbackRef.current(remote);last.current=serialize(remote);
      }
     }
    }
    if(!active||currentGeneration!==generation.current)return;
    const projectId=remote?.project.id??dataRef.current.project.id;
    channel=subscribeProject(projectId,()=>{
     if(!active||Date.now()<ignoreRealtimeUntil.current)return;
     window.clearTimeout(remoteTimer.current);
     remoteTimer.current=window.setTimeout(async()=>{
      if(!active||inFlight.current)return;
      try{
       const fresh=await loadUserProject();if(!active||!fresh)return;
       const local=dataRef.current;
       if(same(local,fresh))return;
       if(latest(fresh)>latest(local))setConflict({local,remote:fresh});
      }catch(error){console.error('[Supabase sync] Realtime後の読み込みに失敗しました:',error);setStatus('error');}
     },400);
    });
    setReady(true);
    setStatus(hasConflict?'pending':'synced');
   }catch(error){
    if(active&&currentGeneration===generation.current){
     console.error('[Supabase sync] 初期読み込みに失敗しました:',error);
     if(error instanceof SyncConflictError){try{const remote=await loadUserProject();if(remote)setConflict({local:dataRef.current,remote});}catch(readError){console.error('[Supabase sync] 競合データの再取得に失敗しました:',readError);}}
     setReady(true);setStatus(error instanceof SyncConflictError?'pending':'error');
    }
   }
  };
  void bootstrap();
  return()=>{active=false;window.clearTimeout(remoteTimer.current);if(channel){const c=getSupabaseClient();if(c)void c.removeChannel(channel);}};
 },[authVersion]);

 // Debounced, single-flight upload. Local edits made during a request are sent afterwards.
 useEffect(()=>{
  const client=getSupabaseClient();if(!client){setStatus('local');return;}
  if(!ready||conflict)return;
  const serialized=serialize(data);if(serialized===last.current)return;
  setStatus(navigator.onLine?'pending':'offline');
  window.clearTimeout(timer.current);
  timer.current=window.setTimeout(async()=>{
   if(!navigator.onLine){setStatus('offline');return;}
   if(inFlight.current)return;
   inFlight.current=true;
   const snapshot=dataRef.current;
   const snapshotSerialized=serialize(snapshot);
   let uploadSucceeded=false;
   try{
    setStatus('syncing');
    await pushProject(snapshot);
    uploadSucceeded=true;
    last.current=snapshotSerialized;
    ignoreRealtimeUntil.current=Date.now()+1200;
    setStatus('synced');
   }catch(error){
    console.error('[Supabase sync] データ送信に失敗しました:',error);
    if(error instanceof SyncConflictError){
     try{const remote=await loadUserProject();if(remote)setConflict({local:snapshot,remote});}
     catch(readError){console.error('[Supabase sync] 競合データの再取得に失敗しました:',readError);setStatus('error');}
     if(!conflictRef.current)setStatus('pending');
    }else setStatus('error');
   }finally{
    inFlight.current=false;
    // If edits arrived during the request, schedule exactly one follow-up pass.
    if(uploadSucceeded&&serialize(dataRef.current)!==snapshotSerialized&&ready&&!conflictRef.current){
     setRetryVersion(v=>v+1);
    }
   }
  },600);
  return()=>window.clearTimeout(timer.current);
 },[data,ready,conflict,retryVersion]);

 useEffect(()=>{
  const online=()=>{
   if(!ready||conflictRef.current||inFlight.current)return;
   setStatus('pending');
   // Reconnect by nudging the current data through the normal debounce effect.
   last.current='';
   setRetryVersion(v=>v+1);
  };
  const offline=()=>setStatus('offline');
  window.addEventListener('online',online);window.addEventListener('offline',offline);
  return()=>{window.removeEventListener('online',online);window.removeEventListener('offline',offline);};
 },[ready]);

 const resolveConflict=useCallback(async(choice:'server'|'local'|'backup')=>{
  if(!conflict)return;
  try{
   if(choice==='backup')downloadJson(conflict.local);
   if(choice==='local'){
    setStatus('syncing');callbackRef.current(conflict.local);
    await pushProject(conflict.local,true);last.current=serialize(conflict.local);
    ignoreRealtimeUntil.current=Date.now()+1200;
   }else{callbackRef.current(conflict.remote);last.current=serialize(conflict.remote);}
   setConflict(null);setStatus('synced');
  }catch(error){console.error('[Supabase sync] 競合解決に失敗しました:',error);setStatus('error');}
 },[conflict]);
 return {status,conflict,resolveConflict};
}
