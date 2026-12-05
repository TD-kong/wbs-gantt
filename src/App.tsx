import {useEffect,useMemo,useState} from 'react';
import {Plus,Filter,Layers3,Database,FilePlus2,Sparkles} from 'lucide-react';
import type {FilterState,ViewMode,WbsTask} from './types/wbs';
import {useWbsStore} from './hooks/useWbsStore';
import {useSupabaseSync} from './hooks/useSupabaseSync';
import {HeaderBar} from './components/HeaderBar';
import {BottomNav} from './components/BottomNav';
import {FilterToolbar} from './components/FilterToolbar';
import {WbsTreeList} from './components/WbsTreeList';
import {GanttChart} from './components/GanttChart';
import {TaskEditorSheet} from './components/TaskEditorSheet';
import {SettingsModal} from './components/SettingsModal';
import {GuideDrawer} from './components/GuideDrawer';
import {ConflictModal} from './components/ConflictModal';
import {isDelayed} from './utils/wbsCalculator';

const dateOffset=(days:number)=>{const d=new Date();d.setDate(d.getDate()+days);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
const sampleTasks=(projectId:string):WbsTask[]=>{
 const now=new Date().toISOString();
 const make=(id:string,parentId:string|null,level:1|2|3,sortOrder:number,title:string,start:number,end:number,progress:number,status:WbsTask['status']):WbsTask=>({id,projectId,parentId,level,sortOrder,title,startDate:dateOffset(start),endDate:dateOffset(end),progress,status,assignee:level===3?'担当者':'',memo:'',collapsed:false,updatedAt:now,revision:1});
 const phase=crypto.randomUUID(),design=crypto.randomUUID(),build=crypto.randomUUID();
 return [make(phase,null,1,0,'企画・設計',0,14,0,'in_progress'),make(design,phase,2,0,'要件定義',0,5,100,'done'),make(crypto.randomUUID(),design,3,0,'要件整理',0,2,100,'done'),make(crypto.randomUUID(),design,3,1,'レビュー',3,5,100,'done'),make(build,phase,2,1,'開発・検証',6,14,0,'todo'),make(crypto.randomUUID(),build,3,0,'画面実装',6,10,25,'in_progress'),make(crypto.randomUUID(),build,3,1,'受入テスト',11,14,0,'todo'),make(crypto.randomUUID(),null,1,1,'リリース',15,15,0,'todo')];
};

export default function App(){
 const store=useWbsStore();const sync=useSupabaseSync(store.data,store.replaceData);const status=sync.status;
 const [view,setView]=useState<ViewMode>('split');const [filter,setFilter]=useState<FilterState>({keyword:'',status:'all',delayed:false});
 const [editing,setEditing]=useState<WbsTask|null>(null);const [settings,setSettings]=useState(false);const [guide,setGuide]=useState(false);const [filterOpen,setFilterOpen]=useState(false);
 const tasks=store.data.tasks;
 const filtered=useMemo(()=>tasks.filter(t=>(!filter.keyword||t.title.toLowerCase().includes(filter.keyword.toLowerCase())||t.assignee.toLowerCase().includes(filter.keyword.toLowerCase()))&&(filter.status==='all'||t.status===filter.status)&&(!filter.delayed||isDelayed(t))),[tasks,filter]);
 const visibleTasks=useMemo(()=>{const matches=new Set(filtered.map(t=>t.id));const out:WbsTask[]=[];const walk=(parentId:string|null)=>{tasks.filter(t=>t.parentId===parentId&&matches.has(t.id)).sort((a,b)=>a.sortOrder-b.sortOrder).forEach(t=>{out.push(t);if(!t.collapsed)walk(t.id);});};walk(null);return out;},[tasks,filtered]);
 const add=(parent:string|null=null)=>{const t=store.addTask(parent);if(t)setEditing(t);};
 const save=(t:WbsTask)=>store.saveTask(t);
 const loadSample=()=>store.setData(d=>({...d,tasks:sampleTasks(d.project.id)}));
 useEffect(()=>{
  const wbs=document.querySelector<HTMLElement>('.wbs-list');const gantt=document.querySelector<HTMLElement>('.gantt-scroll');
  if(!wbs||!gantt)return;let locked=false;
  const sync=(source:HTMLElement,target:HTMLElement)=>{if(locked)return;locked=true;target.scrollTop=source.scrollTop;requestAnimationFrame(()=>{locked=false;});};
  const fromWbs=()=>sync(wbs,gantt);const fromGantt=()=>sync(gantt,wbs);
  wbs.addEventListener('scroll',fromWbs,{passive:true});gantt.addEventListener('scroll',fromGantt,{passive:true});
  return()=>{wbs.removeEventListener('scroll',fromWbs);gantt.removeEventListener('scroll',fromGantt);};
 },[view,tasks.length]);
 const wbs=tasks.length?<WbsTreeList tasks={tasks} filter={filter} onEdit={setEditing} onAdd={add} onDelete={store.deleteTask} onSave={save}/>:<div className="welcome-panel">
  <div className="welcome-icon"><Layers3 size={25}/></div><h2>WBS＆ガントチャートへようこそ</h2><p>まずはサンプルで操作を試すか、新しいプロジェクトを始めてください。</p>
  <button className="primary" onClick={loadSample}><Sparkles size={17}/> サンプルWBSで試す</button>
  <button className="secondary" onClick={()=>add(null)}><FilePlus2 size={17}/> 新規プロジェクトを開始</button>
  <button className="welcome-link" onClick={()=>setSettings(true)}><Database size={16}/> Supabase接続設定</button>
 </div>;
 const gantt=<GanttChart tasks={visibleTasks} onEdit={setEditing} holidays={store.data.project.holidays}/>;
 return <div className="app-shell">
  <HeaderBar title={store.data.project.title} status={status} view={view} setView={setView} onTitle={v=>store.updateProject({title:v})} onSettings={()=>setSettings(true)} onGuide={()=>setGuide(true)}/>
  {filterOpen&&<FilterToolbar filter={filter} setFilter={setFilter} onClose={()=>setFilterOpen(false)}/>}
  <main className={`workspace view-${view}`}>
   <section className="pane wbs-pane"><div className="pane-heading"><div><Layers3 size={17}/> WBS <span>{filtered.length}件</span></div><button className="small-add" onClick={()=>add(null)}><Plus size={16}/> 追加</button></div>{wbs}</section>
   <section className="pane gantt-pane"><div className="pane-heading"><div>ガントチャート <span>{filtered.length}件</span></div></div>{gantt}</section>
  </main>
  {store.storageWarning&&<div className="warning-banner">保存容量が不足しています。JSONバックアップをダウンロードしてください。<button onClick={()=>import('./utils/jsonIo').then(m=>m.downloadJson(store.data))}>バックアップ</button></div>}
  <BottomNav view={view} setView={setView} onFilter={()=>setFilterOpen(v=>!v)} onSettings={()=>setSettings(true)} onAdd={()=>add(null)} filterCount={(filter.keyword?1:0)+(filter.status!=='all'?1:0)+(filter.delayed?1:0)}/>
  {editing&&<TaskEditorSheet task={editing} tasks={tasks} onClose={()=>setEditing(null)} onSave={save} onDelete={store.deleteTask} onAddChild={id=>{const t=store.addTask(id);if(t)setEditing(t)}}/>}
  {settings&&<SettingsModal data={store.data} onClose={()=>setSettings(false)} onImport={d=>{store.replaceData(d);setSettings(false)}} onMerge={d=>{try{store.mergeData(d);setSettings(false)}catch(e){alert(e instanceof Error?e.message:'マージできません')}}} onProject={store.updateProject}/>}
  {guide&&<GuideDrawer onClose={()=>setGuide(false)}/>}
  {sync.conflict&&<ConflictModal local={sync.conflict.local} remote={sync.conflict.remote} onResolve={choice=>{void sync.resolveConflict(choice)}}/>}
  <div className="mobile-filter-trigger"><button onClick={()=>setFilterOpen(v=>!v)} aria-label="フィルタ"><Filter/></button></div>
 </div>;
}
