# Phase 3-A — プロフィール共通契約 v1
対象: M01/M02/M03/M04の共通基盤のみ。既存のprofileFormat=2/旧形式の正規化、iconImage優先、avatarImages/LOOKBOOK、VOICE_SLOTS、翻訳、既存プロフィール審査、公開承認を維持。
- nameEn: 任意、空欄または最大120文字のラテン文字・結合記号・数字・限定記号。既存name、翻訳nameとは独立。
- headerImage: 任意、空欄または assets/images/talents/<member-id>-header-<UUID>.(png|jpg|webp)。外部URL・パストラバーサル・別メンバーの画像パスは拒否。画像の実体検査・本人申請・審査・アップロード・差替えは3-B。
- hiddenSectionsに将来nameEn/headerの非表示キーを使用。未公開・退会済み・無効ID・名前未設定なら新公開項目を返さない。無効フィールドのみ空に戻す。既存公開表示にはまだ接続しない。
- サイトとWorkerの同一契約をCIで検証。既存ADMIN編集は追加項目・非表示キーを保持し、保存/公開時に検証する。本人申請の許可リストとV3 revisionは今回変更しないため、既存申請との互換性維持。3-BではnameEnを許可する際に旧V3のハッシュ互換・revision移行を検証。headerImageは画像申請経由に限定し、任意パスの本人申請は禁止。
- 既存公開GitHubに非公開素材・情報は登録しない。画像提出のD1保持、承認後のみGitHub公開を再利用する。新しいDBテーブル・マイグレーション・公開データ変更なし。既存avatar_requestsのslot制約等の変更は3-Bで調査・リハーサル。
- Phase 3-Aは共通契約登録のみ。個別機能の完了数には加算しない。実アカウント、実画像、実環境の変更なし。
