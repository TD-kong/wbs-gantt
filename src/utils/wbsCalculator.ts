import type {WbsTask,TaskStatus} from '../types/wbs';
const day=(s:string)=>new Date(`${s}T00:00:00`).getTime();
const localKey=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
export function detectCycles(tasks:WbsTask[]):boolean { const map=new Map(tasks.map(t=>[t.id,t])); for(const t of tasks){let p=t.parentId;const seen=new Set([t.id]);while(p){if(seen.has(p))return true;seen.add(p);p=map.get(p)?.parentId??null;}}return false; }
export function validateTree(tasks:WbsTask[]):string|null {
 const map=new Map(tasks.map(t=>[t.id,t]));if(new Set(tasks.map(t=>t.id)).size!==tasks.length)return 'タスクIDが重複しています';
 for(const t of tasks){
  if(!t.title?.trim()||t.title.length>120)return 'タスク名は1〜120文字で入力してください';
  const validDate=(s:string)=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(`${s}T00:00:00`);return !Number.isNaN(d.getTime())&&localKey(d)===s;};
  if(!validDate(t.startDate)||!validDate(t.endDate)||t.startDate>t.endDate)return `日付が不正です：${t.title}`;
  if(!Number.isInteger(t.progress)||t.progress<0||t.progress>100)return `進捗率が不正です：${t.title}`;
  if(!['todo','in_progress','done','blocked'].includes(t.status))return `ステータスが不正です：${t.title}`;
  if(!t.parentId&&t.level!==1)return `最上位タスクの階層が不正です：${t.title}`;
  if(t.parentId){const p=map.get(t.parentId);if(!p)return `親タスクが存在しません：${t.title}`;if(p.level===3||t.level!==p.level+1)return `階層が不正です：${t.title}`;}
 }
 if(detectCycles(tasks))return '循環参照を検出しました';return null;
}
export function recalculateWbsTree(input:WbsTask[]):WbsTask[]{
 const tasks=input.map(t=>({...t}));const children=(id:string)=>tasks.filter(t=>t.parentId===id);
 const roll=(t:WbsTask):WbsTask=>{const cs=children(t.id);if(!cs.length)return t;const nested=cs.map(roll);const min=nested.reduce((a,b)=>a.startDate<b.startDate?a:b).startDate;const max=nested.reduce((a,b)=>a.endDate>b.endDate?a:b).endDate;const weights=nested.map(c=>Math.max(1,Math.round((day(c.endDate)-day(c.startDate))/86400000)+1));const total=weights.reduce((a,b)=>a+b,0);const progress=Math.round(nested.reduce((sum,c,i)=>sum+c.progress*weights[i],0)/total);let status:TaskStatus='todo';if(nested.every(c=>c.status==='done'))status='done';else if(nested.some(c=>c.status==='blocked'))status='blocked';else if(nested.some(c=>c.status==='in_progress'||c.status==='done'))status='in_progress';return {...t,startDate:min,endDate:max,progress,status};};
 const now=new Date().toISOString();
 return tasks.map(original=>{const calculated=roll(original);const changed=calculated.startDate!==original.startDate||calculated.endDate!==original.endDate||calculated.progress!==original.progress||calculated.status!==original.status;return {...calculated,updatedAt:changed?now:(original.updatedAt||now),revision:changed?(Number.isInteger(original.revision)?original.revision:0)+1:(Number.isInteger(original.revision)?original.revision:1)};});
}
export const isDelayed=(t:WbsTask,today=localKey(new Date()))=>t.endDate<today&&t.progress<100;
export const workingDays=(start:string,end:string,holidays:string[]=[])=>{let n=0;for(let d=new Date(`${start}T00:00:00`);d<=new Date(`${end}T00:00:00`);d.setDate(d.getDate()+1)){const s=localKey(d);if(d.getDay()!==0&&d.getDay()!==6&&!holidays.includes(s))n++;}return n;};
