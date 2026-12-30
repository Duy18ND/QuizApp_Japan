# Nihongo 問 — ベトナム語話者向け JLPT（N5〜N2）学習Webアプリ

[![CI](https://github.com/Duy18ND/QuizApp_Japan/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/Duy18ND/QuizApp_Japan/actions/workflows/ci.yml)

[Tiếng Việt](README.md) | [English](README.en.md) | **日本語**

毎日の学習ロードマップ、FSRSによる間隔反復（SRS）復習、漢字の書き順練習、文法問題、JLPT形式の模擬試験、ミニゲームを1つにまとめた学習アプリです。オフラインでも復習でき、PCとスマートフォンで進捗を同期できます。講師が自作の教材を生徒に配り、生徒の同意を得たうえで学習状況を確認する機能もあります。

**デモ:** https://duy18nd.github.io/QuizApp_Japan/

ログイン画面の「**Dùng thử, không cần tài khoản**」（登録なしで試す）またはトップの「**Học thử 5 phút**」（N5の12枚サンプルカード）から、アカウントを作らずにすぐ学習を試せます。お試し後にアカウントを作成すると、復習履歴などの進捗を引き継ぐこともできます。

画面つきの使い方ガイド（ベトナム語）: [docs/huong-dan-su-dung.md](docs/huong-dan-su-dung.md)

> 画面はベトナム語です（対象ユーザーがベトナム人の日本語学習者のため）。

## スクリーンショット

| ホーム | 学習ロードマップ |
| :---: | :---: |
| ![ホーム画面](docs/images/home.jpg) | ![学習ロードマップ](docs/images/roadmap.jpg) |
| **JLPT形式の模擬試験** | **漢字の書き順練習** |
| ![JLPT形式の模擬試験](docs/images/jlpt-test.jpg) | ![漢字の書き順練習](docs/images/kanji-practice.jpg) |
| **ミニゲーム** | **講師向け：生徒の学習レポート** |
| ![ミニゲーム](docs/images/mini-games.jpg) | ![生徒の学習レポート](docs/images/tutor-learner-report.jpg) |

<p align="center"><img src="docs/images/mobile-home.jpg" width="260" alt="スマートフォン表示"></p>

## 概要

| 項目 | 内容 |
| :--- | :--- |
| 開発形態 | 個人開発（2026年9月〜12月、約185コミット） |
| 担当 | 企画、要件定義（SRS）、画面設計、フロントエンド、DB設計、テスト、デプロイ、運用 |
| 対象ユーザー | ベトナム語話者の日本語学習者（N5〜N2）と、その講師 |
| 構成 | React SPA（GitHub Pages）＋ Supabase（PostgreSQL・認証・Edge Function） |

## 主な機能

- **間隔反復（SRS/FSRS）復習とオフライン学習**: `ts-fsrs` を用いた復習画面 `/review`（単語・漢字・文法、キーボード操作対応）、現地時間4:00切り替えの学習日、週1日休んでも切れない柔軟な連続学習日数、日曜日の週次ふりかえりカード。Service Worker でオフライン復習に対応し、復帰時に復習ログをクラウドへ自動同期します。
- **学習ロードマップ**: 1日の学習時間（10〜120分、45分以上は複数の短いセッションに自動分割）と試験日からの逆算計画に合わせて、語彙・漢字・文法・クイズの量を自動で調整します。ステージ制で、クリアすると次のステージに進めます。
- **分野別の練習**: 語彙（フラッシュカード、クイズ）、文法（ルールベースの問題自動生成、間違えた問題の復習）、漢字（書き順練習3モード）、読解・聴解（Web Speech APIで読み上げ）。
- **JLPT形式の模擬試験（N5〜N2）**: 本試験形式20回、ミニテスト24回、NAT-TEST形式16回。制限時間つきで、180点満点の合否判定（基準点を含む）を行います。
- **ミニゲーム6種類**: XPと帯のランクで、学習の継続を促します。
- **講師向け機能（無料）**:
  - 自作のロードマップと問題を、8文字の短いコードかリンクで共有できます。
  - 生徒は更新ボタンで最新版を受け取れます。生徒自身の進捗はそのまま残ります。
  - 生徒が同意した場合だけ、講師はクリア済みのステージ、クイズとミニゲームの点数、間違えた問題を確認できます。Excelでのダウンロードと、生徒ごとのコメント記入もできます。
- **その他**: 画面上の日本語を選ぶとその場で辞書を表示、教材のPDF出力、期限カード数に応じたスマートWeb Pushリマインダー（PWA）、アカウントと全データの自己削除、クライアントエラー収集タブを備えた3段階権限の管理画面。

## 工夫した点

1. **サーバーのない静的ホスティングで、データを安全に共有する**
   - 課題: GitHub Pagesにはサーバーがないため、権限のチェックをブラウザ側に任せられません。
   - 対応: すべてのテーブルにPostgreSQLの行レベルセキュリティ（RLS）を設定しました。共有コードの発行と学習レポートの保存は、入力を検証する `SECURITY DEFINER` のRPCを通してしか行えません。講師は自分のロードマップに参加した生徒の行だけ、生徒は自分の行だけを読めます。管理者も生徒の学習データは読めません。
   - 確認: これらの権限は、使い捨てのPostgreSQL（PGlite）上で自動テストしています。
   - ファイル: `supabase/migrations_manual/add_shared_roadmaps.sql`、`add_roadmap_members.sql`、`client/tests/db/`
2. **共有コードを「外部からの入力」として扱う**
   - 課題: 長い共有コード（`NIHON-…`）は誰でも作れるため、不正なリンクや巨大なデータが入る可能性があります。
   - 対応: サイズに上限を設け、リンクはアプリ内のページだけを許可し、不正な項目は捨てて件数を表示します。同じロードマップを取り込み直すと上書き更新になり、生徒の進捗や通知時刻などの個人設定は残ります。手元の版より古いコードでは上書きしません。
   - ファイル: `client/src/services/roadmapShareCodec.ts`、`client/tests/unit/roadmapShare.test.ts`
3. **複数端末の同期とアカウントの分離**
   - 課題: PCとスマートフォンで進捗が上書きされたり、アカウントを切り替えたときに前のユーザーのデータが残ったりします。
   - 対応: 端末ごとのデータを項目単位でマージします（覚えた語や漢字は和集合、ハイスコアは最大値、設定は新しい方）。ログアウト時とアカウント切り替え時には、ローカルの学習データを消去します。
   - ファイル: `client/src/services/sessionScope.ts`、`deviceSyncService.ts`、`deviceSyncMerge.ts`
4. **ライブラリを使わないExcel出力**
   - 課題: ベトナム語版WindowsのExcelはCSVを「;」区切りで読むため、列が崩れます。
   - 対応: 小さな.xlsxライター（無圧縮ZIP、CRC32、SpreadsheetML）を自作しました。数式が実行されないよう、セルには文字列か数値だけを書き込みます。
   - ファイル: `client/src/utils/xlsxWriter.ts`、`client/tests/unit/xlsx.test.ts`
5. **HashRouterでのGoogleログインとアプリ内ブラウザ**
   - 課題: GitHub Pagesでは `#/` のルーティングを使うため、OAuthのコールバック（`#access_token=…`）がルーターと衝突します。また、GoogleはZaloやMessengerなどのアプリ内ブラウザでのログインをブロックします。
   - 対応: ルーターが起動する前にトークンを取り出し、ログイン前に開いていたページへ戻します。アプリ内ブラウザを検出した場合は、外部ブラウザで開くよう案内します。
   - ファイル: `client/src/services/supabaseClient.ts`、`client/src/components/auth/ProtectedRoute.tsx`
6. **iOSのPWAでのプッシュ通知とビルドサイズ**
   - 課題: iOSではアプリを閉じた瞬間に通信が切れるため、テスト通知が届かないことがありました。また、日本語フォントのパッケージが古い `.woff` 形式も含んでいて、ビルドが大きくなっていました。
   - 対応: Edge Functionで `EdgeRuntime.waitUntil()` を使ってバックグラウンドで送信し、最後にアプリを開いた時刻をもとにリマインダーを止めます。Viteのプラグインで `.woff2` だけを残すようにしました。
   - ファイル: `supabase/functions/send-study-reminders/index.ts`、`client/vite.config.ts`
7. **登録不要のお試しモードと進捗の引き継ぎ**
   - サーバーには何も作らず、データはそのブラウザのタブの中だけに残ります。お試し後にアカウントを作成した場合は、スナップショット（7日間有効）から重複なく本番アカウントへ引き継げます。
   - ファイル: `client/src/context/AuthContext.tsx`、`client/src/services/demoCarryOver.ts`
8. **復習履歴を元データにしたオフラインSRS同期**
   - 課題: 2台の端末がオフラインのまま復習すると、カードの次回日付を上書きし合ってスケジュールが壊れます。
   - 対応: 復習ログ（UUID付き）を追記専用で保存し、オンライン復帰時に `submit_srs_reviews` RPCで500件単位に重複排除しながら送信、FSRS状態は履歴から決定論的に再計算します。あわせて `asset-manifest.json` ベースのPWAキャッシュで圏外でも復習できます。
   - ファイル: `client/src/services/srs/srsEngine.ts`、`client/src/services/srs/srsSyncService.ts`、`client/public/sw.js`、`supabase/migrations_manual/add_srs_tables.sql`

## 技術スタック

| 分類 | 技術 |
| :--- | :--- |
| フロントエンド | React 19、TypeScript 6、Vite 8、Tailwind CSS v4、Redux Toolkit（6 slice）、React Router v7（HashRouter、29画面を遅延読み込み）、`ts-fsrs` |
| バックエンド | Supabase（PostgreSQL 20テーブル・23関数、RLS、RPC、Auth：メール／Google、Deno Edge Function 2本：`send-study-reminders` / `delete-account`） |
| ブラウザAPI | IndexedDB（SRSカード保管）、hanzi-writer（書き順）、Web Speech API（読み上げ）、Intl.Segmenter（単語分割）、Service Worker（オフラインキャッシュ・Web Push） |
| テスト | Vitest、PGlite、Playwright、Lighthouse CI |
| CI/CD | GitHub Actions → GitHub Pages |

## アーキテクチャ

```mermaid
flowchart LR
    Client["React SPA + Offline PWA<br/>(GitHub Pages)"] -->|"メール / Google OAuth"| Auth["Supabase Auth"]
    Client -->|"REST + JWT（RLSで制御）"| DB["PostgreSQL<br/>20テーブル"]
    Client -->|"RPC：SRS同期・共有コード・学習レポート・エラー記録"| DB
    Client -->|"確認語句付き自己削除"| DelEdge["Edge Function<br/>delete-account"]
    DelEdge -->|"全関連データ削除"| Auth
    Cron["外部Cron<br/>(x-cron-secret)"] -->|"定期実行"| Edge["Edge Function<br/>send-study-reminders"]
    Edge -->|"期限カード数集計 → Web Push（VAPID）"| Client
```

## テストとCI

| 種類 | ツール | 内容 |
| :--- | :--- | :--- |
| ユニットテスト | Vitest | FSRS（シード付き1,000系列）、日次キュー、試験日逆算、柔軟な連続学習、学習継続集計、端末マージ、JLPT180点採点、文法問題生成、共有コード、Excel出力、ロードマップ補助、N2問題データの検証（33ファイル） |
| DBテスト | Vitest + PGlite | RLS・RPC権限、SRSバッチ同期、講師リマインド制御（1日1回・オプトアウト）、クライアントエラーのPII除去・レート制限、アカウント完全削除と最後の `SUPER_ADMIN` 保護、4タイムゾーンの4:00学習日一致（10ファイル） |
| E2Eテスト | Playwright | お試し・復習・オフライン・試験日計画・ロードマップの10シナリオ × PC/モバイル（20実行）、さらにSupabaseモックを用いた講師↔生徒2ブラウザ連携テスト |
| CI | GitHub Actions | `develop` へのpushと `main` へのPRで、Lint・型チェック・全Vitest・全Playwright・Lighthouse CIを実行。`main` へのpushでは、テストのあとにデプロイ |

```bash
cd client
npm run lint        # oxlint（0件）
npx tsc -b          # 型チェック（テストコードを含む）
npm test            # Vitest：ユニット + DB（43ファイル、680件成功）
npm run test:e2e    # Playwright（初回のみ npx playwright install chromium）
npx playwright test -c playwright.tutor.config.ts  # 講師↔生徒 2ブラウザE2E
```

## 開発の進め方とAIの活用

- 要件定義（[SRS](docs/SRS_Nihongo_App.md)）→ タスク分割（[WBS](docs/Nihongo_Project_Management.xlsx)）→ 実装 → テスト → デプロイ、の順で進めました。機能ごとの設計メモは [docs/design/](docs/design/) にあります（ベトナム語）。
- コードと学習コンテンツの作成には、AIコーディングツール（Claude Code、Gemini）を使いました。データ生成に使ったプロンプトの例は [docs/prompts/](docs/prompts/) にあります。
- 機能と仕様の決定、AIが書いたコードのレビューと修正の指示、PCとスマートフォンでの動作確認、学習コンテンツの確認、本番DBへのSQL適用は、自分で行いました。
- AIの出力はそのまま使わず、Lint・型チェック・自動テストを通してからマージしています。

## 学習コンテンツと著作権

- 現在の収録数（N5〜N2）：語彙2,074語、文法323項目、漢字551字、JLPT練習問題1,315問。
- 語彙と文法のレッスンは、市販の教科書（みんなの日本語、新完全マスターなど）の目次の順に並べています。例文・解説・問題はこのプロジェクトで作成したもので、教科書の本文や問題は転載していません。N2はJLPTでよく出るテーマ別に構成しています。
- JLPT形式の模擬試験は、試験の形式に合わせて作成した練習問題です。過去問ではありません。

## ローカルでの実行

Node.js 22 以上が必要です。

```bash
cd client
npm install
npm run dev   # http://localhost:5173/QuizApp_Japan/
```

- Supabaseを設定しなくても、お試しモードで学習機能を使えます。
- ログインと同期を使う場合は、`client/.env.example` をコピーして `client/.env` を作り、`VITE_SUPABASE_URL` と `VITE_SUPABASE_ANON_KEY` を設定します。
- 新しいSupabaseプロジェクトでは `supabase/schema.sql` のあとに `supabase/migrations_manual/` 内の追加マイグレーション（`add_community_counters.sql`、`add_srs_tables.sql`、`add_smart_reminder_columns.sql`、`add_client_errors.sql`、`add_tutor_nudges.sql`）を適用し、Edge Function（`send-study-reminders`、`delete-account`）をデプロイします。

## 今後の課題

- N2は第1弾の教材（語彙200語、文法42項目、漢字61字、練習問題95問、模試2回分）のみで、N1はまだ骨組みだけです。
- 聴解の音声はWeb Speech APIを使っているため、端末によって声が変わります。

## ライセンス

All rights reserved。ポートフォリオとしてコードを読むことと、手元で動かして評価することは自由です。詳しくは [LICENSE](LICENSE) を参照してください。
