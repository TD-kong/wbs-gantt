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

アプリ内の「ガイド」からセットアップSQLをコピーし、Supabase SQL Editorで実行します。接続設定にはProject URLとanon / publishable keyを入力してください。`service_role` はフロントエンドで使用しないでください。

> 注意：現在のSQLポリシーは匿名認証ユーザーに対する共有テーブルアクセスを許可する簡易構成です。機密情報や公開したくないプロジェクトを保存する用途では、所有者・メンバー単位の認可ポリシーへ変更してから利用してください。

## 現在の実装範囲

- localStorageによるローカル保存とstorageイベント同期
- WBSの最大3階層、親タスクの日付・進捗・状態ロールアップ
- タスク編集、クイック進捗、削除
- ガントチャートの日・週・月表示、今日線、休日表示、マイルストーン
- JSON全置換インポート／エクスポート、CSVエクスポート
- Supabase匿名セッションとデバウンスupsert
- テーマ、休日、組み込みガイド

Supabaseのリモート読み込み・双方向リアルタイム反映・完全なrevision競合解決、WBSとガントの行スクロール完全同期、インポートのIDマージは今後の拡張項目です。
