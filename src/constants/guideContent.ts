import setupSql from '../../supabase/schema.sql?raw';

export { setupSql };
export const guideText = 'Supabaseを使う場合は、管理者が環境変数にプロジェクトURLとanon/publishableキーを設定します。利用者は設定画面でメールアドレスとパスワードを使って新規登録・ログインします。ログインした同一アカウントの端末間でWBSデータが同期されます。テーブルとRLS設定の完全版SQLはプロジェクトルートの supabase/schema.sql をSupabase SQL Editorで実行してください。service_roleキーはブラウザに絶対に設定しないでください。';
