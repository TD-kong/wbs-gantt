import type {WbsData,WbsTask} from '../types/wbs';import {validateTree,recalculateWbsTree} from './wbsCalculator';
const stamp=()=>{const d=new Date();return `${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getDate()).padStart(2,'0')}-${String(d.getHours()).padStart(2,'0')}${String(d.getMinutes()).padStart(2,'0')}${String(d.getSeconds()).padStart(2,'0')}`;};
export function downloadJson(data:WbsData){download(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),`wbs-gantt-${stamp()}.json`);}
export function downloadCsv(tasks:WbsTask[]){const q=(v:string|number)=>`"${String(v??'').replace(/"/g,'""')}"`;const rows=[['ID','親ID','階層','タスク名','開始日','終了日','進捗率','ステータス','担当者','メモ'],...tasks.map(t=>[t.id,t.parentId??'',t.level,t.title,t.startDate,t.endDate,t.progress,t.status,t.assignee,t.memo])];download(new Blob(['\ufeff'+rows.map(r=>r.map(q).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),`wbs-gantt-${stamp()}.csv`);}
function download(blob:Blob,name:string){const u=URL.createObjectURL(blob);const a=document.createElement('a');a.href=u;a.download=name;a.click();URL.revokeObjectURL(u);}
export async function readJson(file:File):Promise<WbsData>{
 const raw=JSON.parse(await file.text()) as WbsData;
 if(!raw||!raw.project||typeof raw.project.id!=='string'||!raw.project.id||typeof raw.project.title!=='string'||!raw.project.title.trim()||typeof raw.project.shareCode!=='string'||!Array.isArray(raw.project.holidays)||!['monday','sunday'].includes(raw.project.weekStart)||!Array.isArray(raw.tasks))throw new Error('JSONの形式が正しくありません');
 const err=validateTree(raw.tasks);if(err)throw new Error(err);
 const ids=new Set<string>();for(const t of raw.tasks){if(!t||typeof t.id!=='string'||ids.has(t.id)||typeof t.title!=='string'||t.title.trim().length<1||t.title.length>120||!/^\d{4}-\d{2}-\d{2}$/.test(t.startDate)||!/^\d{4}-\d{2}-\d{2}$/.test(t.endDate)||t.startDate>t.endDate||!Number.isInteger(t.progress)||t.progress<0||t.progress>100)throw new Error(`タスク「${t?.title??'不明'}」のID・名称・日付・進捗に不正があります`);ids.add(t.id);}
 return {...raw,tasks:recalculateWbsTree(raw.tasks)};
}
export function mergeWbsData(current:WbsData,incoming:WbsData):WbsData{
 if(current.project.id!==incoming.project.id)throw new Error('別プロジェクトのJSONはID照合マージできません。全置換を選択してください。');
 const byId=new Map(current.tasks.map(t=>[t.id,t]));
 for(const task of incoming.tasks){const old=byId.get(task.id);if(!old||new Date(task.updatedAt).getTime()>new Date(old.updatedAt).getTime())byId.set(task.id,task);}
 const tasks=[...byId.values()];const invalid=validateTree(tasks);if(invalid)throw new Error(`マージできません: ${invalid}`);
 return {project:{...current.project,...(new Date(incoming.project.updatedAt).getTime()>new Date(current.project.updatedAt).getTime()?incoming.project:{})},tasks:recalculateWbsTree(tasks)};
}
