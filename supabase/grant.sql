-- publicスキーマの使用権限
GRANT USAGE ON SCHEMA public TO authenticated;

-- wbs_projectsテーブルの操作権限
GRANT SELECT, INSERT, UPDATE, DELETE
ON TABLE public.wbs_projects
TO authenticated;

-- wbs_tasksテーブルの操作権限
GRANT SELECT, INSERT, UPDATE, DELETE
ON TABLE public.wbs_tasks
TO authenticated;

--確認
SELECT
    has_table_privilege('authenticated', 'public.wbs_projects', 'SELECT') AS wbs_projects_select,
    has_table_privilege('authenticated', 'public.wbs_projects', 'INSERT') AS wbs_projects_insert,
    has_table_privilege('authenticated', 'public.wbs_projects', 'UPDATE') AS wbs_projects_update,
    has_table_privilege('authenticated', 'public.wbs_projects', 'DELETE') AS wbs_projects_delete;
    has_table_privilege('authenticated', 'public.wbs_tasks', 'SELECT') AS wbs_tasks_select,
    has_table_privilege('authenticated', 'public.wbs_tasks', 'INSERT') AS wbs_tasks_insert,
    has_table_privilege('authenticated', 'public.wbs_tasks', 'UPDATE') AS wbs_tasks_update,
    has_table_privilege('authenticated', 'public.wbs_tasks', 'DELETE') AS wbs_tasks_delete;
