# セキュリティ仕様書 — APEX CARNAGE LIVE

## データ不変条件
1. すべての新規 `free_fire_requests` ドキュメントは、6〜15桁の数値UID・有効なBAN発生日・ローカル端末検証済み `igProofHash` / `igProofMeta`・18日間TTL (`expiresAt`) を満たす場合のみ作成できる。
2. すべての申請データには `createdAt == request.time` および18日後を示す `expiresAt` タイムスタンプが必須であり、18日経過後は自動削除対象となる。
3. 公開ユーザーによる全件一覧 (`list`)・他UID一覧スクレイピング・クライアントからの `update` は完全に禁止され、個別追跡は `request_lookups/{sha256(uid)}` の `get` のみ許可される。
4. メンテナンス画面からの復旧エンドポイント (`POST /api/v1/kuro-pulse`) のみが認可済みオーナーのGoogle IDトークンおよびメールアドレス (`OWNER_EMAILS`) 検証を要求する。
5. 管理ポータル (`/admin`) は完全に廃止されている。

## 悪意あるペイロード検証（すべて拒否必須）
1. 6〜15桁以外の数値や英字を含む `uid` による作成。
2. 同一 `uid` に対する18日以内の重複リクエスト送信（`uid_locks` による拒否）。
3. `status` を `"approved"` に偽装した初期作成。
4. `expiresAt` を18日超（例: 365日後）に設定した長期保持バイパス。
5. `igProofHash` を欠落・不正形式にしたInstagram未検証リクエスト作成。
6. 1MBを超える巨大ペイロードや不正フィールドの注入。
7. `free_fire_requests` や `uid_locks` に対する `get` / `list` スクレイピング。
8. 既存ドキュメントに対するクライアントからの `update` 改ざん。
9. `free_fire_requests` を伴わない孤立した `request_lookups` の作成。
10. 未期限切れ (`expiresAt > request.time`) レコードに対する早期削除。
11. 未認証または非オーナーアカウントによる `POST /api/v1/kuro-pulse` 復旧呼び出し。
12. 不正な文字（`../` 等）を含むドキュメントIDインジェクション。
