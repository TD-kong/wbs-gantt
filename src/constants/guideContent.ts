export const setupSql=`create extension if not exists pgcrypto;
create table if not exists public.wbs_projects (id uuid primary key, title text not null, share_code text unique not null, week_start text not null default 'monday', holidays text[] not null default '{}', updated_at timestamptz not null default now());
create table if not exists public.wbs_tasks (id uuid primary key, project_id uuid not null references public.wbs_projects(id) on delete cascade, parent_id uuid references public.wbs_tasks(id) on delete cascade, level int not null check(level between 1 and 3), sort_order int not null default 0, title text not null, start_date date not null, end_date date not null, progress int not null default 0 check(progress between 0 and 100), status text not null default 'todo', assignee text not null default '', memo text not null default '', collapsed boolean not null default false, updated_at timestamptz not null default now(), revision int not null default 1);
create index if not exists wbs_tasks_project_idx on public.wbs_tasks(project_id);
alter table public.wbs_projects enable row level security; alter table public.wbs_tasks enable row level security;
create policy "projects public anon access" on public.wbs_projects for all to anon, authenticated using (true) with check (true);
create policy "tasks public anon access" on public.wbs_tasks for all to anon, authenticated using (true) with check (true);
alter publication supabase_realtime add table public.wbs_tasks;`;
export const guideText='スマートフォンでは下部タブでWBSとガントを切り替えます。タスク行を選択すると編集画面が開きます。PCではWBSとガントを左右に並べて確認できます。設定からSupabase接続、JSONバックアップ、CSV出力、テーマ変更ができます。Supabaseを使う場合はSQL EditorでセットアップSQLを実行し、URLとanon/publishableキーを登録してください。service_roleキーは絶対に入力しないでください。';
