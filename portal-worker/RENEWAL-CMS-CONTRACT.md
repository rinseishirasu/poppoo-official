# Phase 2-A — 公開CMS共通契約 v1

D02/A10（TOP構成）、D03/A09（バナー）、D08/A12（季節テーマ）の共通仕様。既存 data/settings.json の公開済み単一設定に任意の renewalCms オブジェクトを追加する。既存データは変更しない。未設定・不正設定・複数公開設定の場合は既存表示を維持する。管理画面の既存設定編集では renewalCms を保持し公開時に検証する。Phase 2-B〜Dで構成・バナー・季節テーマの編集UI・公開表示を実装済み。

- version: 1
- layout: order（全11区画を重複なく指定、hero先頭）、hidden（任意区画のみ）。hero/members/news/schedule/join は非表示不可。新layout明示有効時は新設定を優先し、それまでは既存の home.hide* を維持する。
- banners: 最大12件。id/title/alt/image/url/sortOrder/startAt/endAt/published。公開承認済みのみ、画像は既存 assets/images/home/ 配下の許可拡張子、リンクは公開ページの許可リストまたは認証情報なしHTTPS。表示順は sortOrder/id。
- themes: 最大12件。id/theme/startAt/endAt/published。spring/summer/autumn/winter の許可リスト。期間重複不可。期間外は default。D09の表示モードとは独立。
- 期間: UTC ISO 8601 秒精度、開始を含み終了を含まない。UIではJST入力をUTC秒精度へ変換する。
- 全設定の検証に成功した場合のみ解決結果を利用する。公開データは新規オブジェクトとして返す。表示前にDOM textContent等で安全に描画する。

## 公開リポジトリの制約
掲載許諾・公開承認済みかつ直ちに第三者がファイルを取得してもよい情報のみ保存する。掲載期間は表示制御であり機密性や解禁を保証しない。非公開下書き・解禁前情報・非公開画像はGitHubに保存しない。公開予約の機密性はA11のD1基盤で別途実装する。既存GitHub認証・公開確認・競合検出を維持し、権限の拡張は行わない。

## 検証
check-renewal-cms.mjs を統合CIに追加。デフォルト、公開状態、期間境界、必須導線、URL/画像、重複、元データ保全、既存CMS編集との互換を検証する。実表示・管理UIはcheck-renewal-browser.mjsで検証。開発fixture以外の公開データ・本番適用なし。
