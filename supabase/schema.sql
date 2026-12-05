-- WBS & Gantt: Supabase schema (email/password authentication + per-user private data)
-- Run this entire file in Supabase Dashboard > SQL Editor.
-- The browser app uses only the project's anon/publishable key. Never expose service_role.
create extension if not exists pgcrypto;
create table if not exists public.wbs_projects (
  id uuid primary key,
  owner_id uuid references auth.users(id) on delete cascade,
  title text not null,
  share_code text unique not null,
  week_start text not null default 'monday' check (week_start in ('monday', 'sunday')),
  holidays text[] not null default '{}',
  updated_at timestamptz not null default now()
);
alter table public.wbs_projects add column if not exists owner_id uuid references auth.users(id) on delete cascade;
create unique index if not exists wbs_projects_owner_id_uidx on public.wbs_projects(owner_id) where owner_id is not null;
create table if not exists public.wbs_tasks (
  id uuid primary key,
  project_id uuid not null references public.wbs_projects(id) on delete cascade,
  parent_id uuid references public.wbs_tasks(id) on delete cascade,
  level integer not null check (level between 1 and 3),
  sort_order integer not null default 0,
  title text not null check (char_length(title) between 1 and 120),
  start_date date not null,
  end_date date not null check (end_date >= start_date),
  progress integer not null default 0 check (progress between 0 and 100),
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'done', 'blocked')),
  assignee text not null default '', memo text not null default '', collapsed boolean not null default false,
  updated_at timestamptz not null default now(), revision integer not null default 1
);
create index if not exists wbs_tasks_project_idx on public.wbs_tasks(project_id);
create index if not exists wbs_tasks_parent_idx on public.wbs_tasks(parent_id);
alter table public.wbs_projects enable row level security;
alter table public.wbs_tasks enable row level security;
drop policy if exists "projects public anon access" on public.wbs_projects;
drop policy if exists "tasks public anon access" on public.wbs_tasks;
drop policy if exists "wbs_projects_select_own" on public.wbs_projects;
drop policy if exists "wbs_projects_insert_own" on public.wbs_projects;
drop policy if exists "wbs_projects_update_own" on public.wbs_projects;
drop policy if exists "wbs_projects_delete_own" on public.wbs_projects;
drop policy if exists "wbs_tasks_select_own" on public.wbs_tasks;
drop policy if exists "wbs_tasks_insert_own" on public.wbs_tasks;
drop policy if exists "wbs_tasks_update_own" on public.wbs_tasks;
drop policy if exists "wbs_tasks_delete_own" on public.wbs_tasks;
create policy "wbs_projects_select_own" on public.wbs_projects for select to authenticated using (owner_id = (select auth.uid()));
create policy "wbs_projects_insert_own" on public.wbs_projects for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "wbs_projects_update_own" on public.wbs_projects for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "wbs_projects_delete_own" on public.wbs_projects for delete to authenticated using (owner_id = (select auth.uid()));
create policy "wbs_tasks_select_own" on public.wbs_tasks for select to authenticated using (exists (select 1 from public.wbs_projects p where p.id = project_id and p.owner_id = (select auth.uid())));
create policy "wbs_tasks_insert_own" on public.wbs_tasks for insert to authenticated with check (exists (select 1 from public.wbs_projects p where p.id = project_id and p.owner_id = (select auth.uid())));
create policy "wbs_tasks_update_own" on public.wbs_tasks for update to authenticated using (exists (select 1 from public.wbs_projects p where p.id = project_id and p.owner_id = (select auth.uid()))) with check (exists (select 1 from public.wbs_projects p where p.id = project_id and p.owner_id = (select auth.uid())));
create policy "wbs_tasks_delete_own" on public.wbs_tasks for delete to authenticated using (exists (select 1 from public.wbs_projects p where p.id = project_id and p.owner_id = (select auth.uid())));
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.wbs_projects to authenticated;
grant select, insert, update, delete on public.wbs_tasks to authenticated;
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='wbs_projects') then alter publication supabase_realtime add table public.wbs_projects; end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='wbs_tasks') then alter publication supabase_realtime add table public.wbs_tasks; end if;
end $$;
-- Existing anonymous-mode rows have owner_id NULL and remain private/inaccessible.
-- If you need to migrate a legacy row, assign owner_id to the intended auth.users.id manually after signup.
