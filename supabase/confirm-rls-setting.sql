-- ① RLSの有効状態を確認
SELECT
    tablename,
    rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN ('wbs_projects','wbs_tasks');

-- ② RLSポリシーの設定内容を確認
SELECT
    tablename,
    policyname,
    cmd,
    roles,
    qual,
    with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('wbs_projects','wbs_tasks')
ORDER BY tablename, policyname;

-- ③ authenticatedユーザーのテーブル権限を確認
SELECT
    has_table_privilege('authenticated', 'public.wbs_projects', 'SELECT') AS wbs_projects_select,
    has_table_privilege('authenticated', 'public.wbs_projects', 'INSERT') AS wbs_projects_insert,
    has_table_privilege('authenticated', 'public.wbs_tasks', 'SELECT') AS wbs_tasks_select,
    has_table_privilege('authenticated', 'public.wbs_tasks', 'INSERT') AS wbs_tasks_insert;
