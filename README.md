# APEX CARNAGE LIVE — Free Fire ID リクエスト管理ポータル（技術仕様・保護構成）

> 注意: ソースコードコメントおよび技術文書は日本語で記述されていますが、公開Web UIはすべて英語で提供されます。また、フロントエンド配信コード（難読化・ソースマップ無効化済み）はブラウザ仕様上完全に閲覧不能にはできないため、すべての重要検証・署名・データ制御はサーバー側およびFirestoreセキュリティルール側で強制されています。

---

## 主な機能とセキュリティ設計

1. **ブランド保護・改ざん検知システム (`shogun_crypto.ts` / `kuro_guard.ts`)**
   - `APEX CARNAGE LIVE` のブランド設定・公式URL・保持日数（18日間）・許可ルートを正規SHA-256シール (`1ae1f274...`) で保護。
   - 本番ビルド時に `dist/kuro_manifest.json` を自動生成し、HTML/JS/CSS成果物のSHA-256ハッシュを検証。
   - 改変が検知された場合、アプリは安全な **制御メンテナンス画面 (`kuro_maintenance.tsx`)** へ移行します。

2. **ローカル端末 Instagram スクリーンショット検証 (`kuro_ig_probe.ts`)**
   - 外部APIへ画像を送信せず、ユーザーの端末（ブラウザ）上でバイナリマジックバイト検査（PNG/JPEG/WEBP）、解像度・アスペクト比検査、Canvasピクセル分散解析、SHA-256証明ハッシュ生成を実行します。

3. **UID完結型 18日間ライブカウントダウン & 自動削除 (`kuro_timeline.tsx` / `kuro_tx.ts`)**
   - 一般ユーザー向けのGoogleログインは不要であり、Free Fire UID のみで申請登録およびリアルタイム追跡が可能です（管理ポータル `/admin` は完全廃止）。
   - 申請時から18日間のリアルタイムカウントダウン（日・時間・分・秒）を表示し、18日経過時にFirestoreおよびローカルキャッシュからデータを自動削除します。
   - `firestore.indexes.json` に `expiresAt` のTTLポリシー定義を同梱しています。

4. **CI/CD ビルドゲート & GitHub ブランチ保護 (`.github/workflows/kuro-integrity-guard.yml`)**
   - `scripts/kuro_integrity_gate.mjs` を `npm run build` および GitHub Actions に組み込み、ブランド設定や保護ファイルの不正改変がある場合は本番ビルド・デプロイを自動的に拒否します。

5. **正当オーナーによるベースライン復旧機構**
   - メンテナンス画面からのみ認可済みオーナーのGoogleアカウントで認証し、`POST /api/v1/kuro-pulse` により検証済みベースラインを安全に復旧できます（一般利用者はログイン不要）。
   - CLIからの復元コマンド:
     ```bash
     npm run restore:baseline
     ```

---

## 独自命名モジュール構成

- `api/_core/shogun_crypto.ts` — ブランドSHA-256検証・HMAC署名・マニフェスト照合
- `api/_core/shogun_gate.ts` — レート制限・厳格CORS・JSONサイズ制限
- `api/_core/shogun_rules.ts` — UID/BAN日付/IG証明/18日TTLのサーバー検証
- `api/_core/shogun_fb.ts` — Firebase Admin初期化・オーナー復旧トークン検証
- `api/v1/kuro-pulse.ts` — 整合性チェックおよびオーナー復旧API
- `api/v1/kuro-intake.ts` — UIDベース申請登録API
- `api/v1/kuro-trace.ts` — UIDステータス追跡・期限切れ自動パージAPI
- `src/core/kuro_*.ts` — フロントエンド中核ロジック（ブランド・Firebase・ローカルIG検証・整合性・トランザクション）
- `src/ui/kuro_*.tsx` / `src/views/kuro_*.tsx` — 公開UIコンポーネントおよびページ

---

## Firebase Console & Vercel デプロイ手順

1. **Firebase Console 設定**
   - Cloud Firestore を有効化し、`firestore.rules` と `firestore.indexes.json` をデプロイします。
   - Firestore の **TTL ポリシー** をコレクション `free_fire_requests`, `request_lookups`, `uid_locks` の `expiresAt` フィールドに対して有効化してください。
   - **Authentication → Sign-in method** で **Google** を有効化し、Vercelの公開ドメインを承認済みドメインに追加してください。

2. **GitHub ブランチ保護設定**
   - GitHub リポジトリ設定の **Settings → Branches → Branch protection rules (`main`)** で `Require status checks to pass before merging` を有効にし、`verify-and-build` を必須チェックに指定してください。

3. **Vercel デプロイ**
   - `.env.example` に記載された `VITE_FIREBASE_*`, `FIREBASE_*`, `INTEGRITY_SIGNING_SECRET`, `OWNER_EMAILS` を Vercel の Environment Variables に設定してデプロイしてください。
