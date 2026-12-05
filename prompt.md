# プロジェクト概要・目的

スマートフォンでの片手操作・視認性を最優先としつつ、タブレット・PC画面ではWBS（作業分解構成図）とガントチャートを左右連動スプリット表示できる **「WBS＆ガントチャート統合管理ツール（React + Supabase版）」** を構築してください。

本アプリケーションは **Vite + React + TypeScript** で構築し、ビルド後の静的ファイル（`dist/`）を GitHub Pages などのサブパス環境や任意の静的ホスティングへそのまま配置して動作する設計とします。また、外部CDNや外部画像ファイルに依存せず完全オフラインでもローカルツールとして機能しつつ、オプションで **Supabase（PostgreSQL + 匿名認証/RLS）** と接続することで、スマートフォンとPC間でWBSデータをリアルタイムに同期・共有できます。

---

# 技術スタック・ディレクトリ構成・ビルド要件

## 1. 技術スタック制約
- **フレームワーク・言語**: React 18+ / TypeScript（`strict: true`）/ Vite
- **スタイリング**: Tailwind CSS（モバイルファースト設計、`100dvh` および `env(safe-area-inset-*)` 対応）
- **アイコン**: `lucide-react`（統一 `strokeWidth={2}`、ビルド時にバンドル同梱）＋ HTML5 `<canvas>` による動的PNGアプリアイコン・SVGファビコン生成
- **バックエンド連携**: `@supabase/supabase-js`（未設定時・オフライン時は `localStorage` ＋ JSONファイル入出力のみで完全動作）
- **ルーティング・パス解決**: GitHub Pages 等のサブディレクトリ配信（`https://<user>.github.io/<repo>/`）で404やアセットパス崩れが起きないよう、`vite.config.ts` に `base: './'` を設定し、画面切替はReactの状態管理（およびURLハッシュ）で完結させること（`BrowserRouter` は不使用）。

## 2. ディレクトリ・ファイル構成
以下の通り責務・レイヤーごとにファイルを分離して実装してください。

```text
wbs-gantt-react/
├── index.html                  # セマンティックHTML・初期テーマ適用スクリプト（FOUC防止）
├── package.json                # React, TypeScript, Vite, Tailwind CSS, lucide-react, @supabase/supabase-js
├── vite.config.ts              # base: './' 相対パス設定・静的ビルド最適化
├── tsconfig.json               # strict: true 型チェック設定
├── .env.example                # VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY テンプレート
└── src/
    ├── main.tsx                # エントリーポイント・動的アプリアイコン/ファビコン注入
    ├── App.tsx                 # レイアウト統合（スマホボトムナビ＋FAB / PCスプリット）・テーマ/タブ同期
    ├── index.css               # Tailwindディレクティブ・100dvh/safe-area・カスタムスクロールバー
    ├── types/
    │   └── wbs.ts              # Project, WbsTask, SyncStatus, ViewMode, FilterState 型定義
    ├── lib/
    │   └── supabaseClient.ts   # Supabaseクライアント初期化（環境変数＆localStorage設定の両対応）
    ├── services/
    │   └── supabaseService.ts  # CRUD・楽観的ロック(revision比較)・リトライ・エラー分類
    ├── hooks/
    │   ├── useWbsStore.ts      # WBS状態管理・localStorage安全永続化・タブ間storage同期
    │   └── useSupabaseSync.ts  # 500msデバウンス自動同期・オフラインキュー・競合解決ハンドラ
    ├── utils/
    │   ├── wbsCalculator.ts    # 3階層ロールアップ集計・循環参照検出・稼働日/遅延日数計算
    │   ├── jsonIo.ts           # タイムスタンプ付JSON入出力（wbs-gantt-YYYYMMDD-HHMMSS.json）・検証/マージ・CSV出力
    │   └── appIcons.ts         # Canvas動的PNGアプリアイコン(180/192)＆SVGファビコン生成・フォールバック
    ├── constants/
    │   └── guideContent.ts     # 組み込み操作ガイド＆コピペ用Supabaseテーブル作成SQL(DDL)・RLSポリシー
    └── components/
        ├── HeaderBar.tsx       # プロジェクト名・同期ステータスバッジ・ガイド/設定トリガー
        ├── BottomNav.tsx       # スマホ親指操作用ボトムナビ＋右下FAB（44px以上タップ領域）
        ├── FilterToolbar.tsx   # キーワード検索・クイックフィルタチップ・親タスク一括開閉
        ├── WbsTreeList.tsx     # 3階層WBSリスト/カード表示・クイック進捗操作・アコーディオン
        ├── GanttChart.tsx      # 日/週/月スケール切替・スティッキー左列・今日線・休日網掛けガント
        ├── TaskEditorSheet.tsx # スマホボトムシート / PC右ドロワー自動変形タスク編集フォーム
        ├── ConflictModal.tsx   # Supabase競合解決ダイアログ（サーバー優先/ローカル上書き/差分比較）
        ├── SettingsModal.tsx   # Supabase接続設定・休日設定・JSON/CSV入出力・テーマ切替
        └── GuideDrawer.tsx     # 組み込みチュートリアル＆Supabase SQLセットアップコピー画面
```

---

# コアデータモデルとWBS自動計算ロジック（`src/types/wbs.ts`, `src/utils/wbsCalculator.ts`）

## 1. データ型定義
- **`WbsTask`**:
  - `id: string`（UUID）
  - `projectId: string`
  - `parentId: string | null`（ルート直下は `null`）
  - `level: 1 | 2 | 3`（最大3階層：1=プロジェクト / 2=フェーズ / 3=タスク）
  - `sortOrder: number`（同一親配下での表示順）
  - `title: string`（必須、1〜120文字）
  - `startDate: string`（`YYYY-MM-DD` 形式、ローカルタイム基準）
  - `endDate: string`（`YYYY-MM-DD` 形式、`startDate <= endDate` を保証）
  - `progress: number`（`0` 〜 `100` の整数）
  - `status: 'todo' | 'in_progress' | 'done' | 'blocked'`（未着手 / 進行中 / 完了 / 保留）
  - `assignee: string`（担当者名、任意）
  - `memo: string`（メモ、任意）
  - `collapsed: boolean`（子タスクの折りたたみ状態）
  - `updatedAt: string`（ISO8601タイムスタンプ文字列）
  - `revision: number`（更新ごとにインクリメントされる整数リビジョン番号）
- **`ProjectConfig`**:
  - `id: string`
  - `title: string`（デフォルト: `'新規プロジェクト WBS'`）
  - `shareCode: string`（Supabase共有時のプロジェクト識別コード）
  - `weekStart: 'monday' | 'sunday'`（デフォルト: `'monday'`）
  - `holidays: string[]`（`YYYY-MM-DD` 配列）
  - `updatedAt: string`

## 2. WBS階層ロールアップ計算ルール（純粋関数 `recalculateWbsTree`）
- **階層制限と循環参照防止**:
  - 最大3階層までに制限し、`level === 3` のタスク配下には子タスクを追加不可とする。
  - 親タスク変更やJSONインポート時は必ず循環参照（自分自身や子孫を親に指定する不正構造）を検出し拒否する。
- **親タスク自動集計（手動上書き不可）**:
  - 子タスクを1つ以上持つ親タスク（サマリー行）は、子孫タスクの追加・編集・削除時に以下を自動再計算する（編集フォームでも読み取り専用表示とし「子タスクから自動計算」と明記）：
    1. **開始日（`startDate`）**: 配下全子タスクの `startDate` の最小値。
    2. **終了日（`endDate`）**: 配下全子タスクの `endDate` の最大値。
    3. **進捗率（`progress`）**: 配下全子タスクの期間日数（`(endDate - startDate) + 1` 日、または稼働日設定時は稼働日数）による加重平均（四捨五入整数）。
    4. **ステータス（`status`）**: 全子が `done` なら `done`、1つでも `blocked` があれば `blocked`、`in_progress` または一部 `done` が混在すれば `in_progress`、すべて `todo` なら `todo`。
- **マイルストーン自動判定**:
  - 子を持たないリーフタスクで `startDate === endDate` のタスクはマイルストーンとみなし、ガントチャート上でダイヤモンド（ひし形）マーカーとして描画する。

---

# モバイルファーストUI/UX・レスポンシブ仕様

## 1. スマホ片手操作レイアウトとPCスプリット連動（`App.tsx`, `HeaderBar.tsx`, `BottomNav.tsx`）
- ルートコンテナに `min-h-[100dvh]` を適用し、`pt-[env(safe-area-inset-top)]` および `pb-[env(safe-area-inset-bottom)]` でノッチ・ホームバー領域を保護する。
- **スマートフォン表示（`< 768px`）**:
  - **上部ヘッダー（高さ 52px 固定）**: プロジェクトタイトル（タップで名称編集）、Supabase同期状態バッジ（ローカルのみ / 同期済 / 同期中 / 未同期・再送 / オフライン）、ガイド（`?`）ボタンを配置。
  - **下部固定ボトムナビゲーション（高さ 60px + safe-area）**: 親指で確実にタップできるよう下端に固定し、以下を配置：
    1. `WBS` タブ
    2. `ガント` タブ
    3. `フィルタ` ボタン（適用件数バッジ付）
    4. `設定・入出力` ボタン
  - **右下FAB（フローティングアクションボタン）**: ボトムナビ右上に `56×56px` の「＋タスク追加」ボタンを配置。
- **タブレット・PC表示（`>= 768px`）**:
  - 上部ヘッダーにビュー切替（「スプリット（WBS＋ガント）」「WBS全画面」「ガント全画面」）、検索・フィルタ、同期ボタン、設定、`?` ガイドを統合。
  - スプリット表示時は左ペインにWBSツリー、右ペインにガントチャートを並置し、**縦スクロール位置と行高さ（`48px` 固定）を完全同期**させる。

## 2. タップターゲット寸法とガントチャートのスマホ横スクロール制御（`GanttChart.tsx`）
- すべてのボタン、チェックボックス、フィルタチップ、アコーディオン開閉ボタンは最小 **`44×44px`**（`min-h-[44px] min-w-[44px]`）のタップ領域を確保する。
- **ガントチャート仕様**:
  - 左側のタスク名列（スマホ時は幅 `124px`、開閉ボタンで `44px` の階層インジケータ幅へ折りたたみ可能）を `sticky left-0 z-10` で固定。
  - 右側タイムライン領域は横スクロール可能とし、`overscroll-x-contain` を付与してブラウザの「戻る」スワイプ誤爆を防止する。
  - 時間軸スケールを **「日」「週」「月」** の3段階でワンタップ切替でき、「今日（Today）」へ自動スクロールするボタンと今日の縦アクセントラインを描画する。
  - 土日および登録された祝日リスト（`holidays`）の列背景をグレーアウト（淡い網掛け）で区別する。

## 3. タスク編集ボトムシート＆クイック進捗操作（`TaskEditorSheet.tsx`, `WbsTreeList.tsx`）
- タスク行またはガントバーをタップすると、スマホ（`< 768px`）では画面下部からスライドアップする **ボトムシート**、PC（`>= 768px`）では **右スライドイン・ドロワー** として同一コンポーネント `TaskEditorSheet` を表示する。
- フォーム内でタスク名、親タスク選択、開始日、終了日、進捗率スライダー（`0〜100%`・`5%`刻み＋クイックボタン `0% / 25% / 50% / 75% / 100%`）、ステータス、担当者、メモの編集、および「子タスク追加」「削除（確認ダイアログ付）」を行える。
- WBS一覧上でも、リーフタスクに対してワンタップで完了切替（`0% ⇔ 100%`）および `+10%` 加算できるクイック操作を提供する。

## 4. テーマ・色覚多様性配慮・アクセシビリティ
- **テーマ切替とFOUC防止**: `light` / `dark` / `system` の3モード切替を実装。`index.html` の `<head>` 内に同期インラインスクリプトを配置し、Reactマウント前に `localStorage` と `prefers-color-scheme` を判定して `<html>` に `dark` クラスを付与することで初期ロード時の画面フラッシュを防止する。
- **非色依存の視覚区別**: 遅延タスク（`endDate < 今日` かつ `progress < 100`）は赤色強調だけでなく、警告アイコンと `遅延 +X日` テキストバッジを明示。ガントバー内部も全体枠・進捗塗りつぶし領域・進捗率 `%` テキストを併用する。
- **アクセシビリティ**: セマンティックHTML要素（`<button>`, `<nav>`, `<main>`）、アイコンボタンへの `aria-label`、アコーディオンへの `aria-expanded`、`Esc` キーでのシート/モーダル閉じ、`focus-visible` リング、トースト通知の `aria-live="polite"` を実装する。

## 5. 動的アプリアイコン＆ファビコン生成（`src/utils/appIcons.ts`）
- `main.tsx` の初期化時にオフスクリーン HTML5 `<canvas>` を用いて、角丸グラデーション背景にWBS階層とガントバーを表現したアプリアイコンを `180×180` および `192×192` のPNGデータURLとして生成し、`<link rel="icon">` と `<link rel="apple-touch-icon">` に動的注入する（Canvas非対応環境向けインラインSVGフォールバック付き）。

---

# Supabase 同期・競合解決・JSON入出力・セキュリティ仕様

## 1. Supabase 接続・認証・楽観的ロック同期（`supabaseClient.ts`, `supabaseService.ts`, `useSupabaseSync.ts`, `ConflictModal.tsx`）
- **柔軟な接続初期化**: ビルド時環境変数（`VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`）または画面内「設定モーダル」から入力して `localStorage` に保存した設定値のいずれかから Supabase クライアントを動的に生成する。未設定時はローカル専用モードとしてエラーなく動作する。
- **匿名認証＋共有コード**: 設定有効化時に `supabase.auth.signInAnonymously()` を自動実行（すでにセッションがある場合は再利用）し、プロジェクトの `shareCode` に紐づくレコードをCRUDする。
- **楽観的UI＋500msデバウンス自動同期**: タスク変更時は即座にReact状態と `localStorage` を更新し、500msのデバウンス後にバックグラウンドで Supabase へ `upsert` / `delete` を送信する。オフラインやタイムアウト（10秒）・通信失敗時は未同期キューを保持し、ヘッダーに「未同期（再送）」バッジを表示する。
- **レコード単位の楽観的ロックと競合解決（`ConflictModal.tsx`）**:
  - 各タスクの `revision` と `updatedAt` を Supabase 上の最新レコードと照合。サーバー側に新しい `revision` の更新が存在することを検知した場合、無条件上書きを停止して `ConflictModal` を開き、以下の3択を提示する：
    1. **サーバー最新データを取り込む（ローカル変更を破棄）**
    2. **ローカルの内容でサーバーを上書きする**
    3. **JSONバックアップを保存してからサーバー最新を取り込む**

## 2. 組み込みセットアップガイド＆SQLテンプレート（`src/constants/guideContent.ts`, `GuideDrawer.tsx`）
- 初回起動時（タスク0件時）には **「サンプルWBSで試す」「新規空プロジェクト開始」「Supabase接続設定」** の3択ウェルカムカードを表示する。
- ヘッダーの「`?`（ガイド・SQL設定）」ボタンからいつでも開ける `GuideDrawer` 内に、スマホ・PCの操作手順と、ユーザーが自分の Supabase SQL Editor に貼り付けて実行できる **テーブル作成DDL（`wbs_projects` / `wbs_tasks`）・インデックス・RLSポリシー定義SQL全文** をワンタップ「SQLをコピー」ボタン付きで内蔵する。

## 3. JSON / CSV 入出力とデータ保護（`src/utils/jsonIo.ts`, `useWbsStore.ts`）
- **JSONエクスポート**: ローカル日時タイムスタンプ付きのファイル名 `wbs-gantt-YYYYMMDD-HHMMSS.json` でダウンロード。
- **JSONインポート**: JSON構文・スキーマ型・日付フォーマット・階層深度（1〜3）・循環親子参照の厳密なバリデーションを実施し、不正時は具体的理由を表示して拒否。正常時は **「全置換（リストア）」** と **「ID照合マージ（新規追加＋新しい `updatedAt` のみ反映）」** を選択可能にする。
- **CSVエクスポート**: Excel文字化け防止のUTF-8 BOM付きCSV出力に対応。
- **`localStorage` 容量超過保護**: すべての `localStorage.setItem()` を `try-catch` で保護し、`QuotaExceededError` 発生時はクラッシュさせず警告バナー＋「JSONバックアップ即ダウンロード」ボタンを提示する。
- **複数タブ同時起動同期**: `window.addEventListener('storage', ...)` で別タブの更新を検知して自動反映（編集シートを開いている最中は警告バナーを表示して上書きを保留）。

## 4. セキュリティ要件
- `dangerouslySetInnerHTML` の使用を全面禁止し、React標準のテキストバインディングでXSSを防止する。
- メモ内のURLをリンク表示する場合は `http:` / `https:` スキームのみホワイトリスト許可し、`javascript:` や `data:` スキームを遮断する。
- 設定画面の `anon` キー入力欄はパスワードマスク表示とし、秘密鍵である `service_role` キーはフロントエンドに絶対に入力・保持しないよう注意書きを明記する。

---

# 実装出力指示

上記の設計仕様に基づき、`wbs-gantt-react/` プロジェクトの全ファイル（`package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `.env.example`, および `src/` 配下の全モジュール・全コンポーネント）の完全な実装コードを省略なく生成してください。すべての機能がプレースホルダーや `TODO` なしで `npm install && npm run build` により即座にビルド・動作する品質で仕上げてください。