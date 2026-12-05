# WBS & ガントチャート統合管理ツール

Vite + React + TypeScript の静的Webアプリです。GitHub Pagesのサブパス配信を想定し、`vite.config.ts` の `base` は `./` にしています。

## 開発

```bash
npm install
npm run dev
npm run build
npm run preview
```

## GitHub Pages

1. このディレクトリの内容をGitHubリポジトリのルートへ配置します。
2. GitHubリポジトリの **Settings → Pages → Build and deployment → Source** を `GitHub Actions` にします。
3. 必要に応じて **Settings → Secrets and variables → Actions** に `VITE_SUPABASE_URL` と `VITE_SUPABASE_ANON_KEY` を登録します。ローカル専用なら不要です。
4. `main` ブランチへpushすると `.github/workflows/deploy.yml` がビルド・公開します。

このワークフローは依存関係を再現可能に固定する `package-lock.json` がまだないため、`npm install` を使用します。初回ローカルセットアップ後に `npm install` が成功したら `package-lock.json` をコミットし、ワークフローのインストールを `npm ci` に変更する運用を推奨します。

## Supabase

Supabase SQL Editorで `supabase/schema.sql` を実行してください。SupabaseのProject URLとanon / publishable keyは `.env.local` またはGitHub Actions Secretsでビルド時に設定し、利用者はアプリの設定画面でメールアドレスとパスワードを使ってログインします。`service_role` はフロントエンドで使用しないでください。

> RLSはログインユーザー本人が所有するプロジェクトとタスクだけを読み書きできる設定です。

## 現在の実装範囲

- localStorageによるローカル保存とstorageイベント同期
- WBSの最大3階層、親タスクの日付・進捗・状態ロールアップ
- タスク編集、クイック進捗、削除
- ガントチャートの日・週・月の期間単位表示、今日への移動、休日網掛け、マイルストーン
- PCスプリット表示でのWBS／ガント縦スクロール連動、階層・折りたたみ状態の行連動
- JSON全置換／ID照合マージ（更新日時優先）インポート、JSONエクスポート、CSVエクスポート
- 初回起動ウェルカム画面とサンプルWBS
- Supabaseメールアドレス／パスワード認証、ユーザー別RLS、デバウンス同期、削除同期、Realtime変更検知、revision／更新日時ベースの競合確認
- テーマ、休日、組み込みガイド

Supabaseの同期は、同一アカウントでログインした端末間で行います（現行アプリは1アカウントにつき1プロジェクト）。競合検知時はダイアログでサーバー優先／ローカル上書き／バックアップ後サーバー優先を選択できます。


## Supabaseメールアドレス・パスワード認証

1. Supabaseプロジェクトを作成し、Authentication > Providers > Email を有効にします。
2. Authentication > URL Configuration の Site URL と Redirect URLs に、公開するGitHub Pages URL（例: `https://<user>.github.io/<repo>/`）を登録します。
3. Supabase SQL Editorで、リポジトリ直下の `supabase/schema.sql` を全文実行します。既存の匿名認証用の全公開RLSポリシーも削除し、ログインユーザー本人のデータだけに制限します。
4. GitHubリポジトリの Settings > Secrets and variables > Actions に `VITE_SUPABASE_URL` と `VITE_SUPABASE_ANON_KEY` を登録します。これらはアプリの接続先設定であり、利用者のログイン資格情報ではありません。`service_role` キーは絶対に登録しないでください。
5. GitHub Actionsで再デプロイします。利用者はアプリの「設定・入出力」からメールアドレス・パスワードで新規登録またはログインします。

ログインした同一アカウントの端末間で、そのアカウントに紐づくWBSプロジェクトが同期されます。新規登録時にメール確認を有効にしている場合、確認メール内のリンクを開いてからログインしてください。ログアウトしても端末内のlocalStorageデータは削除されません。

### 旧匿名認証データについて

旧スキーマで保存した行は `owner_id` がNULLのまま残り、新しいRLSでは誰からも参照できません。必要なデータは旧環境でJSONバックアップし、新アカウントでログインした後にJSONインポートしてください。既存行をSQLで特定ユーザーに割り当てる運用をする場合は、`supabase/schema.sql` 末尾のコメントを確認し、対象の `auth.users.id` を正確に指定してください。
