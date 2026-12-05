import type { WbsData, WbsTask } from '../types/wbs';
import { getSupabaseClient } from '../lib/supabaseClient';

export async function requireAuthenticatedUser() {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabaseの環境設定がありません。.env.local または GitHub Secrets を確認してください。');
  const { data, error } = await client.auth.getUser();
  if (error) throw error;
  if (!data.user) throw new Error('同期するにはメールアドレスとパスワードでログインしてください。');
  return data.user;
}

export async function loadUserProject(): Promise<WbsData | null> {
  const client = getSupabaseClient(); if (!client) return null;
  const user = await requireAuthenticatedUser();
  const { data, error } = await client.from('wbs_projects').select('id,title,share_code,week_start,holidays,updated_at').eq('owner_id', user.id).maybeSingle();
  if (error) throw error; if (!data) return null;
  const tasksResult = await client.from('wbs_tasks').select('*').eq('project_id', data.id);
  if (tasksResult.error) throw tasksResult.error;
  return { project: { id:data.id,title:data.title,shareCode:data.share_code,weekStart:data.week_start,holidays:data.holidays??[],updatedAt:data.updated_at }, tasks:(tasksResult.data??[]).map(fromRow) };
}

function fromRow(row: Record<string, unknown>): WbsTask {
  return { id:String(row.id),projectId:String(row.project_id),parentId:row.parent_id?String(row.parent_id):null,level:Number(row.level) as 1|2|3,sortOrder:Number(row.sort_order),title:String(row.title),startDate:String(row.start_date),endDate:String(row.end_date),progress:Number(row.progress),status:row.status as WbsTask['status'],assignee:String(row.assignee??''),memo:String(row.memo??''),collapsed:Boolean(row.collapsed),updatedAt:String(row.updated_at),revision:Number(row.revision??1) };
}
export class SyncConflictError extends Error { constructor(){super('サーバー側に新しい変更があります');this.name='SyncConflictError';} }

export async function pushProject(data: WbsData, force = false) {
  const client=getSupabaseClient(); if(!client)return;
  const user=await requireAuthenticatedUser(); const project=data.project;
  if(!force){
    const {data:serverProject,error:projectReadError}=await client.from('wbs_projects').select('updated_at').eq('owner_id',user.id).maybeSingle();
    if(projectReadError)throw projectReadError;
    if(serverProject?.updated_at&&new Date(String(serverProject.updated_at)).getTime()>new Date(project.updatedAt).getTime())throw new SyncConflictError();
    const {data:serverTasks,error:taskReadError}=await client.from('wbs_tasks').select('id,revision,updated_at').eq('project_id',project.id);
    if(taskReadError)throw taskReadError;
    const localById=new Map(data.tasks.map(task=>[task.id,task]));
    for(const server of serverTasks??[]){const local=localById.get(String(server.id));if(local&&Number(server.revision)>local.revision&&new Date(String(server.updated_at)).getTime()>new Date(local.updatedAt).getTime())throw new SyncConflictError();}
  }
  const {error:projectError}=await client.from('wbs_projects').upsert({id:project.id,owner_id:user.id,title:project.title,share_code:project.shareCode,week_start:project.weekStart,holidays:project.holidays,updated_at:project.updatedAt},{onConflict:'id'});
  if(projectError)throw projectError;
  const rows=data.tasks.map(task=>({id:task.id,project_id:project.id,parent_id:task.parentId,level:task.level,sort_order:task.sortOrder,title:task.title,start_date:task.startDate,end_date:task.endDate,progress:task.progress,status:task.status,assignee:task.assignee,memo:task.memo,collapsed:task.collapsed,updated_at:task.updatedAt,revision:task.revision}));
  if(rows.length){const {error}=await client.from('wbs_tasks').upsert(rows,{onConflict:'id'});if(error)throw error;}
  const {data:existing,error:readError}=await client.from('wbs_tasks').select('id').eq('project_id',project.id);if(readError)throw readError;
  const keep=new Set(rows.map(row=>row.id));const stale=(existing??[]).map(row=>String(row.id)).filter(id=>!keep.has(id));
  if(stale.length){const {error}=await client.from('wbs_tasks').delete().eq('project_id',project.id).in('id',stale);if(error)throw error;}
}
export function subscribeProject(projectId:string,onChange:()=>void){const client=getSupabaseClient();if(!client)return null;return client.channel(`wbs-${projectId}`).on('postgres_changes',{event:'*',schema:'public',table:'wbs_tasks',filter:`project_id=eq.${projectId}`},onChange).on('postgres_changes',{event:'*',schema:'public',table:'wbs_projects',filter:`id=eq.${projectId}`},onChange).subscribe();}
