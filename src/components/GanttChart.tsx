import {useMemo,useRef,useState,type CSSProperties} from 'react';
import type {WbsTask} from '../types/wbs';

type Props={tasks:WbsTask[];onEdit:(t:WbsTask)=>void;holidays:string[]};
type Scale='day'|'week'|'month';
type Cell={start:Date;end:Date;label:string;holiday:boolean;today:boolean};
const keyOf=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const plusDays=(d:Date,n:number)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x;};
const mondayOf=(d:Date)=>{const x=new Date(d);x.setDate(x.getDate()-((x.getDay()+6)%7));return x;};

export function GanttChart({tasks,onEdit,holidays}:Props){
 const [scale,setScale]=useState<Scale>('day');const [compact,setCompact]=useState(false);const scroll=useRef<HTMLDivElement>(null);
 const today=keyOf(new Date());
 const cellWidth=scale==='day'?38:scale==='week'?70:84;
 const cells=useMemo<Cell[]>(()=>{
  const dates=tasks.flatMap(t=>[new Date(`${t.startDate}T00:00:00`),new Date(`${t.endDate}T00:00:00`)]).filter(d=>!Number.isNaN(d.getTime()));
  let start=dates.length?new Date(Math.min(...dates.map(d=>d.getTime()))):new Date();
  let end=dates.length?new Date(Math.max(...dates.map(d=>d.getTime()))):new Date();
  start=plusDays(start,-7);end=plusDays(end,21);
  if(scale==='week'){start=mondayOf(start);end=mondayOf(end);}
  if(scale==='month'){start=new Date(start.getFullYear(),start.getMonth(),1);end=new Date(end.getFullYear(),end.getMonth(),1);}
  const out:Cell[]=[];
  if(scale==='day'){
   for(let d=new Date(start);d<=end;d=plusDays(d,1)){const key=keyOf(d);out.push({start:new Date(d),end:new Date(d),label:String(d.getDate()),holiday:d.getDay()===0||d.getDay()===6||holidays.includes(key),today:key===today});}
  }else if(scale==='week'){
   for(let d=new Date(start);d<=end;d=plusDays(d,7)){const e=plusDays(d,6);const label=`${d.getMonth()+1}/${d.getDate()}`;out.push({start:new Date(d),end:e,label,holiday:holidays.some(h=>h>=keyOf(d)&&h<=keyOf(e)),today:today>=keyOf(d)&&today<=keyOf(e)});}
  }else{
   for(let d=new Date(start);d<=end;d=new Date(d.getFullYear(),d.getMonth()+1,1)){const e=new Date(d.getFullYear(),d.getMonth()+1,0);out.push({start:new Date(d),end:e,label:`${d.getFullYear()}/${d.getMonth()+1}`,holiday:holidays.some(h=>h>=keyOf(d)&&h<=keyOf(e)),today:today>=keyOf(d)&&today<=keyOf(e)});}
  }
  return out;
 },[tasks,scale,holidays,today]);
 const indexFor=(value:string)=>{const d=new Date(`${value}T00:00:00`);return cells.findIndex(c=>d>=c.start&&d<=c.end);};
 const goToday=()=>{const i=cells.findIndex(c=>c.today);if(scroll.current&&i>=0)scroll.current.scrollTo({left:i*cellWidth,behavior:'smooth'});};
 return <section className="gantt-wrap">
  <div className="gantt-tools"><span>表示単位</span>{(['day','week','month'] as const).map(s=><button key={s} className={scale===s?'selected':''} onClick={()=>setScale(s)}>{s==='day'?'日':s==='week'?'週':'月'}</button>)}<button className="today-btn" onClick={goToday}>今日へ</button><button className="compact-btn" onClick={()=>setCompact(v=>!v)} aria-pressed={compact}>{compact?'列を広げる':'列を縮める'}</button></div>
  <div className="gantt-scroll" ref={scroll}><div className="gantt-inner" style={{minWidth:cells.length*cellWidth+(compact?72:124)}}>
   <div className="gantt-head"><div className={`gantt-sticky ${compact?'compact':''}`}>タスク</div><div className="gantt-days">{cells.map((c,i)=><div key={i} className={`gantt-day ${c.holiday?'holiday':''} ${c.today?'today':''}`} style={{width:cellWidth}}>{c.label}</div>)}</div></div>
   {tasks.map(t=>{
    const start=Math.max(0,indexFor(t.startDate));const end=Math.max(start,indexFor(t.endDate));const left=start*cellWidth;const width=(end-start+1)*cellWidth;
    const milestone=t.startDate===t.endDate&&!tasks.some(x=>x.parentId===t.id);
    return <div className="gantt-row" key={t.id}><button className={`gantt-sticky gantt-task ${compact?'compact':''}`} style={{paddingLeft:compact?8:9+(t.level-1)*12}} onClick={()=>onEdit(t)}>{compact?`L${t.level}`:t.title}</button><div className="gantt-track" style={{width:cells.length*cellWidth}}>{cells.map((c,i)=><div key={i} className={`gantt-grid-cell ${c.holiday?'holiday':''} ${c.today?'today':''}`} style={{width:cellWidth}}/>)}{milestone?<button aria-label={`${t.title} マイルストーン`} className="milestone" style={{left:left+cellWidth/2-7}} onClick={()=>onEdit(t)}/>:<button className={`gantt-bar ${t.status}`} style={{left,width:Math.max(cellWidth,width),'--progress':`${t.progress}%`} as CSSProperties & {'--progress':string}} onClick={()=>onEdit(t)}><span>{t.progress}%</span></button>}</div></div>;
   })}
  </div></div>
 </section>;
}
