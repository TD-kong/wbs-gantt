export type TaskStatus = 'todo'|'in_progress'|'done'|'blocked';
export type WbsTask = {id:string;projectId:string;parentId:string|null;level:1|2|3;sortOrder:number;title:string;startDate:string;endDate:string;progress:number;status:TaskStatus;assignee:string;memo:string;collapsed:boolean;updatedAt:string;revision:number};
export type ProjectConfig = {id:string;title:string;shareCode:string;weekStart:'monday'|'sunday';holidays:string[];updatedAt:string};
export type SyncStatus = 'local'|'synced'|'syncing'|'pending'|'offline'|'error';
export type ViewMode = 'split'|'wbs'|'gantt';
export type FilterState = {keyword:string;status:TaskStatus|'all';delayed:boolean};
export type WbsData = {project:ProjectConfig;tasks:WbsTask[]};
