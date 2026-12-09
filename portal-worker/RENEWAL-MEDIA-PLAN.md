# POPPŌ MEDIA MANAGEMENT UPDATE — 開発計画 v1
採用: Workers Free + 非公開Workers KV + D1メタデータ + 既存GitHub公開リポジトリ。R2/外部有料サービスなし。正式リリースまでmain・本番Worker・D1・KV変更なし。58項目の補助共通基盤であり分母は変更しない。
## 方針
- Free枠: KV 1GB/アカウント、1値25MiB、read 100k/day、write/delete/list各1k/day。超過は失敗。Workers Free CPU 10ms、128MBメモリ。5MiBでの画像検証、ハッシュ、公開処理は実測が必要。実測不合格時は画像圧縮、上限引下げ、処理分離を優先し、有料移行しない。
- PNG/JPEG/WebP。アイコン2MiB、ヘッダー/LOOKBOOK/作品/イベント/企画/バナー5MiB、バッジ1MiB。クライアント圧縮は補助、サーバー側で形式・実体・寸法・メタデータを検証する。アニメーション・SVG・過大画素・不正構造を拒否。現MM-Aはメタデータとハッシュ検証のみ。
- 30日保管、同時申請10枚/人、最大750MiB（他KV利用も考慮して実環境の上限を下げ得る）。33人×3枚×5MiB=495MiB。容量はD1で一意予約、競合下の原子的制約が必要。読み込み結果による容量計算・KVのlist依存を禁止。予約中/審査中/公開処理中/削除待ちを計上。期限・削除確認後に解放し、他namespaceの容量もリリース前確認。
- サーバー発行の一意UUIDキー、画像本体はKVに非公開。公開プレビューは認証済み本人/対象審査権限者のみ、no-store、D1状態再確認、CSRF、取得・送信量制限、MIME固定、nosniff。KVは結果整合性なので未取得時に承認しない。クライアントから任意キー・権限・SHAを信用しない。
- D1予約→画像実体検証・SHA算出→KV put→D1 submitted。失敗/孤立予約は照合・回復。取り下げ・却下・期限切れ・公開確定後の削除は冪等、再利用キー禁止。公開処理中の期限切れ対策、公開成功とDB更新の競合・障害復旧はMM-D。
- 既存のD1画像提出のpending/processingを破壊せず段階移行。既存公開画像はGitHubのまま。D1からの既存BLOB削除は公開/取り下げ等の最終状態と移行照合後。新しい画像本体をD1に保存しない。段階移行中に旧経路が残る点は明示する。
- 保存期間30日はユーザーへの表示期限とし、KV TTL切れ/削除の反映遅延を考慮。失敗した処理の画像が消滅しても公開データは勝手に更新しない。
## 工程
| 工程 | 内容 | 状態 |
|---|---|---|
| MM-A | 保存ポリシー・メタデータ/容量判定・KVアダプター・mock試験 | CI #153合格 |
| MM-B | D1予約/状態/容量の原子制約・権限・期限・監査、移行リハーサル | CI #154合格 |
| MM-C | 本人申請UI・画像実体検査・圧縮・認証付きプレビュー・審査UI | CI #157合格（mock/SQLite、端末実測未実施） |
| MM-D | 既存公開ジョブ連携、承認・再試行・照合・削除・期限管理 | D1 CI #158 / D2 CI #159合格 |
| MM-E | 全画像申請・保存経路のKV統合、段階移行、無料枠/性能/統合検証 | E1〜E8に拡張、E1 CI #160、E2a CI #161合格、E2b CI #162合格、E3a CI #163合格、E3b1 CI #164合格、E3b2 CI #165合格、E3c CI #166合格、E3d1 CI #167合格、E3d2 一時KV回収登録／CI待ち |
## 実環境前ゲート
KV namespace/binding、Freeプラン確認、他KV使用量、Worker binding/環境変数上限、実測、管理者権限、公開失敗・再試行・画像期限切れを検証。MM-Aは独立したモジュールであり、呼出し元の権限・D1予約・実体検証をまだ提供しない。実際の申請ルートには未接続。バケット作成/契約変更/本番操作は未実施。
資料: https://developers.cloudflare.com/kv/platform/pricing/ ; https://developers.cloudflare.com/kv/platform/limits/ ; https://developers.cloudflare.com/kv/concepts/how-kv-works/ ; https://developers.cloudflare.com/workers/platform/limits/

## MM-B 実装境界
0071_media_requests.sql、media-requests.mjs、media_requests_sqlite.py を追加。未解放行（終端状態含む）で容量を計上。削除成功確認後かTTL経過後に解放（120秒の保守的な猶予、KVの実反映を保証するものではない）。同時予約はSQLiteトリガー、更新はrevision CAS。本人のみ予約・提出・取下げ、初期審査は既存active adminに限定し、その他の運営権限はMM-Cで接続検討。履歴保持、ID再利用禁止。actor=NULLは信頼された内部処理専用。外部公開成功確認・削除実行・予約中書込の排他・孤立データ回復・実行中ジョブの期限対策はMM-C/Dで実装。初期アダプターはまだルートから呼ばない。既存のD1 BLOBと本番Healthは変更しない。実KV/D1確認はMM-E。

## MM-C 実装境界
新規 /media・/admin/media をテストモードかつPORTAL_MEDIA_INTAKE_ENABLED=true、MEDIA_KV bindingありの場合のみ公開。旧/avatar・審査URLとD1 BLOB経路は維持。ヘッダー1種類、1人1件の処理中申請を原子的INSERT条件で制限、5MiB、既存静止画構造検証の上限のみ引上げ、2048px/4194304画素の制約維持。PNG/JPEG/WebPの構造検査であって完全デコード/CRC/無害化ではない。端末内圧縮は任意で、WebPへ再描画、プレビューと確認。クライアント圧縮のブラウザ実機検証、Worker CPU/メモリ実測は未実施。本人/active adminによるプレビュー、CSRF、Origin、容量制限、保存後CAS、取得後状態再確認、no-store。MM-Dまでは承認・公開・差し戻し・KV削除なし。取り下げは終端状態のみ、容量は保持。失敗/孤立予約の回復はMM-D。機能フラグとKV bindingは実環境未設定。テストはSQLiteとmock KVのみ。実際のWorkers bundling/Cloudflare実環境での実測はMM-E。

## MM-D1 実装境界
0072_media_publication.sql、media-publication.mjs、media_publication.mjs試験追加。ヘッダー申請の承認時に原子的に公開ジョブを生成しprocessingへ。Gitの親/コミットSHAを記録してからpushingへ移行、非強制ref更新。通信結果不明時はpushingのまま、祖先証明が一致する場合のみpublished。公開前の失敗はCASで解放し再申請不要、pushing以降の自動再送/自動解除は禁止。終端画像の単件削除/TTL解放ヘルパーを追加、120秒猶予とwithdrawnのsubmitted履歴検証。容量は削除成功またはTTL後まで保持。実GitHubアダプター、承認/照合/却下UI、期限切れ・孤立予約の定期処理、権限/アカウント変更の最終確認、実環境での負荷とKV整合性試験はMM-D2/E。D1側では外部公開/削除の成功そのものは証明できないため、信頼されたWorker処理のみ呼出し可。テストはSQLiteとmock Git/KV、実本番書込なし。pushingの未反映が確認されても自動解除せず、管理者調査を要求する。既存のテスト専用受付フラグは変更しない。

## MM-D2 実装境界
既存GitHub台帳・コミット生成・非強制main更新・祖先照合を専用アダプターから利用。公開は既存productionReady/publicationReadyに加えPORTAL_MEDIA_INTAKE_ENABLEDとPORTAL_MEDIA_PUBLICATION_ENABLEDの両方、およびKV bindingが必要。設定は未変更、既定OFF。テストモードでは実GitHub公開不可。管理者の承認・却下・未送信解除・結果照合をPOST/CSRF/Origin/確認・権限・revisionで制御。公開台帳SHA不一致・非公開/退会メンバー・不明な結果では停止。定期処理は既存scheduled hookに接続し、各回最大1期限切れ、1孤立予約（15分）、1終端容量解放。孤立予約はTTLまで保持、processingは自動解除しない。定期実行の実環境設定・頻度・CPU/無料枠、画像圧縮・KV/D1・GitHubの実環境動作はMM-Eのリリース前ゲート。却下理由の記録・旧画像種別の移行は後続。CIは模擬GitHub/KV、SQLiteであり本番書込みなし。

## MM-E改定（ユーザー承認 2026-12-09）
全画像申請/保存を共通化し、新規D1画像本体保存経路を廃止する。E1棚卸し、E2プロフィール、E3イベント、E4バッジ・素材・CMS、E5管理画面統合、E6既存データ移行、E7旧経路停止、E8統合・実測。非公開継続画像は公開GitHubに保存せず永続KVを使用する設計（共有750MiB、永続150MiB暫定）。既存の30日TTLとは分離。実環境での作成・移行は未実施。詳細は RENEWAL-MEDIA-INVENTORY.md および media-route-inventory.json。

## MM-E2a プロフィール画像共通契約
0073追加。新規icon/LOOKBOOKはスロット・対象member_id・画像配置のSHA-256を予約時に固定。既存ヘッダーのnullメタデータと0072ジョブは維持。アクティブ同一枠の一意制約、旧avatar_requestsと新規予約間の相互競合防止。LOOKBOOKは既存3提出枠のみ、4枚目以降の既存公開画像も順序維持。入替対象の衣装名・説明文・追加メタデータは同枠の新画像へ引継ぎ（実画面で明示確認すること）。その他画像/非表示/プロフィールを維持。並び・画像変更後は旧申請を自動適用しない。未知/重複/外部パスの既存ギャラリーは自動変更せず運営確認。モジュールとSQLite/契約試験を追加。既存ルート/公開処理への接続はE2b、既存画像本体移行はE6、旧経路停止はE7。永続KVの共有容量はE3/E4で実装。本番未変更。

## MM-E2b 統合接続
既存/media・/admin/mediaを5プロフィール枠へ拡張。新規予約は0073の対象・配置SHAを必須とし、旧headerのnull metadataだけ従来互換。ownerプレビューは対象メンバー一致を再確認。アイコン2MiB、他5MiB、同時枠と旧D1申請競合を拒否。公開時は固定slot/対象/配置SHAを再検証し、LOOKBOOKの同枠説明/追加metadata維持。申請画面と審査画面に枠を表示、既存画像・旧申請へのリンク維持。PORTAL_MEDIA_INTAKE_ENABLED=true時は旧/avatar upload（差替え含む）を停止、旧申請の閲覧/取消/審査は残す。設定OFFでは旧動作のまま。本番フラグ/KV設定未変更。新規アイコン・LOOKBOOK経路のSQLite/mock試験追加。通知、総合審査カウント、運営代理提出等はE5、既存申請移行はE6、旧書込の完全廃止はE7、実機検証はE8。

## MM-E3a 非公開永続画像基盤
0074_private_media.sql・private-media.mjs・SQLite/mock試験追加。画像本体はmedia/private/v1/UUIDに期限なしで保存し、D1はメタデータ・状態・参照のみ。共有上限750MiB、永続150MiB、既存media_capacityの意味は維持しmedia_total_capacityで双方を計上。未解放/削除失敗/予約中も容量保持。参照中の退役禁止、退役後120秒猶予・管理者によるKV削除成功後にのみ解放。永続予約のPUT結果不明時は自動再送/解放しない（復旧はE3b以降）。参照付け替えは対象機能の権限/改訂番号を含むD1トランザクションで実施する必要があり、現段階でHTTPルートや対象業務データとの接続なし。公開用画像の審査期限30日と非公開継続画像の寿命を分離。E3b参加イベント保存/閲覧/公開、E3cイベントマスターと公開ジョブ、E3d統合検証。既存D1画像・本番環境・KV binding未変更。共有容量の実測/アカウント全体の無料枠確認はE8。

## MM-E3b1 参加イベント画像参照契約
0075_event_image_bindings.sql、event-media.mjs、SQLite/mock試験追加。新規画像は公開申請用temporary（30日）または非公開private（期限なし）に保存、画像IDをイベントID・対象account・提出actorへ固定。代理登録はactive adminのみ、本人権限を緩和しない。イベントpayloadはimageRef/imageStorage/imageMimeのみ（新方式とimageDataの混在拒否）。DBトリガーで参照先/対象/MIME/新規添付者を検証、非公開イベントに期限付き画像を新規添付不可、private参照の付替えをイベント更新と原子化、公開処理中の差替え防止。既存Base64データは変更なし。readBoundEventImageは対象・リビジョン・ハッシュを検証するが認証済み業務ルートが前提。E3b2でsaveEvent/eventImage/eventPublishへの接続、公開→非公開時の保管切替、公開済み画像の継続利用・期限/失敗時の復旧、公開確定後の容量回収を実装する。未接続のため実際のイベント保存方式はまだ旧方式。未知PUT・未使用オブジェクトは自動解放せず保持。実環境の変更なし。

## MM-E3b2 参加イベント接続
saveEvent（本人・運営代理/CMS共通）、eventImage、eventPublishへKV参照を接続。既存512KiB上限を維持しE8まで引上げない。フラグONかつKV接続可なら新規画像をD1へ保存しない。ONで保存不可の場合は旧方式へフォールバックしない。旧Base64は編集時に引継ぎ、移行E6。temporary→private変更時は検証済み元画像を期限なしKVへコピーし、失敗時は保存停止。private→publicは既存非公開参照を保持し承認後の公開処理へ接続（永続領域の回収は後続）。0076により公開確定後のtemporary画像にコミット固定の公開証跡を記録、TTL後の再閲覧/再公開は証跡の固定パス・サイズ・SHA検証で復元。公開履歴のない画像はGitHub取得しない。公開処理中は既存イベントrevisionで固定。期限切れ未公開画像は再提出/明示削除を要求。早期容量解放・参照解除後の永続画像整理/不明PUT復旧はE3d/E6以降、現在はtemporaryの30日TTL/既存期限管理で容量回収し永続は保持。実環境未変更、CIはSQLite/mockで公開なし。

## MM-E3c イベントマスター／公開ジョブ
0077とmaster-media.mjsを追加。既存data列のBase64とは区別可能なkv:UUID参照のみを新規保存、旧制約とジョブの確定処理を維持。永続KVを利用し、管理者・対象・MIME・状態・512KiB制約、プレビュー取得後再確認、公開ジョブ中の参照固定、確定時のマスター参照引継ぎ、取消時のジョブ参照解除を実装。未確定ジョブは保持。旧データ移行、孤立/退役容量回収、実KV試験は後続。機能フラグOFF、本番変更なし。CI待ち。

## MM-E3d1 永続イベント画像回収
0078追加。現在の参加イベント・マスター・未確定ジョブの実参照を保護し、参照台帳の誤解除を拒否。運営の明示POSTで1回1件のみ処理。参照なしreadyを24時間後に退役、120秒後のKV削除成功で容量解放。未確定PUT/reserved、他種別、参照中は対象外。削除失敗時は容量保持。自動回収は未導入。一時KVの公開証跡付き早期回収はE3d2、未確定PUT復旧はE6以降。CI待ち、本番未変更。

## MM-E3d2 一時イベント画像回収
0079追加。管理者の単件操作で、24時間以上参照なしの提出済み画像、または公開コミット固定パスのサイズ/SHA一致を実取得で検証した画像を回収受付。DBの不変証跡と原子的終端遷移を使用（参照なしの内部状態はrejected、公開済みはpublished）。公開処理中・未確定予約・未公開参照中は保持。120秒後に既存終端回収で削除成功時のみ解放。公開証跡からの再閲覧を試験。公開証跡不整合・通信失敗は保持しTTL管理へ。実環境未変更、CI待ち。未知PUTの復旧と実環境性能確認は後続。
