# PORTAL REBORN 01 ｜ 導線調査と画面設計
基準 [LIVE UPDATE後のWorker](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js)。静的調査。実ユーザーの操作時間や権限別の表示結果は未計測。

## 入口の扱い

|区分|対象|移行先と残す情報|
|---|---|---|
|改修| / 、 /manager 、 /staff 、 /admin |本人の次回配信、担当者一覧、運営の担当業務、審査待ちを各ホームの先頭へ|
|統合| /member/activity |配信予定とコラボ申請は同じ /schedule へ遷移する。申請フォーム専用の着地点を追加し、イベント・活動記録は別に残す|
|統合| /member/contact 、 /member/profile |担当マネージャー連絡先と公開プロフィール要約をそれぞれ連絡、編集画面に移す|
|廃止候補| /member/more 、 /admin/hub/* 、 /staff/hub/contact 、 /staff/hub/more |権限別カタログを直接ナビに展開。管理者の組織・担当者管理は people と more の重複を解消|
|統合| /staff/hub/work 、 /staff/hub/people |割当状況と部署・役職をホームと組織画面に移す。リンク集として削除しない|
|維持| /member/requests 、 /manager/detail |申請状況と担当詳細を保持。member・slot と担当確認を維持|
|改修| /portals |通常導線から外して権限付き切替メニューに集約。既存URLは当面残す|
|維持| /account/integration 、 /account/mail |本人確認、統合モード変更、メール初期設定の強制遷移を維持|

## 操作比較
ホーム表示後のリンク選択数。初期設定で例示した経路を数えた値。入力・確定は別計測。

|対象|現行の経路|設計目標|
|---|---|---|
|定時設定|配信予定を登録 → 定時配信管理を開く（2）|ホーム → 定時設定（1）|
|プロフィール|プロフィール編集（1）|1を維持|
|配信開始| /schedule の liveControl を利用|ホームで開始確認を開く（1）。開始確定、URLの検証は維持|
|担当詳細| /manager → /manager/detail |1を維持。戻る時も選択・絞込を保持|
|プロフィール審査|審査 → /admin/reviews |ホームの件数から直接（1）|

## 工程と確認条件
1. UI01–25、UX01–35を下記台帳と照合。検索・通知・クイック設定・次回予定は既存機能を再利用。PCは左ナビ、スマホは下部ナビ。キーボードとダーク表示を確認。
2. 共通ヘッダーと切替を開発。AdminとMemberの切替は既存POSTを使用。ManagerとStaffは権限判定済みのリンク。前回表示の記憶だけで権限を移さない。
3. Member → Manager → Staff → Adminの順に移植。配信予定時間と本人の開始状態を区別。視聴リンクは本人開始かつ当該配信の有効URLありの場合だけ。機能停止時の非表示・代替先を確認。
4. 旧リンク、通知、戻る操作、未保存入力、権限変更、通信失敗を試験。代替先と参照元を確認してから旧画面を撤去。モバイルとPCの操作数を実測してから統合リリースを判定。

## GET経路の一次台帳
WorkerのGET条件に直接記載されたパスと、管理・運営ハブのキー展開分。メンテナンス許可リスト、POST、別APIへの委譲は除外。画像や出力も含み、画面数とは異なる。行リンクは調査時のコードを指す。

|経路|参照行|
|---|---|
| `/` | [7008](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7008) |
| `/account` | [6988](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6988) |
| `/account/card` | [7054](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7054) |
| `/account/discord` | [6983](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6983) |
| `/account/integration` | [7074](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7074) |
| `/account/mail` | [6921](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6921) |
| `/account/recovery` | [7009](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7009) |
| `/achievements` | [6960](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6960) |
| `/achievements/image` | [6959](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6959) |
| `/action-center` | [6955](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6955) |
| `/activate` | [7045](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7045) |
| `/activity` | [7022](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7022) |
| `/activity/export` | [7021](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7021) |
| `/activity/summary` | [7057](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7057) |
| `/admin` | [7090](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7090) |
| `/admin/account-delete` | [7046](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7046) |
| `/admin/account-links` | [7075](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7075) |
| `/admin/accounts` | [7090](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7090) |
| `/admin/achievements` | [6960](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6960) |
| `/admin/achievements/image` | [6959](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6959) |
| `/admin/action-center` | [6955](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6955) |
| `/admin/activity-report` | [6989](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6989) |
| `/admin/administrators` | [7088](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7088) |
| `/admin/approval-center` | [6955](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6955) |
| `/admin/audit` | [6994](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6994) |
| `/admin/calendar` | [7053](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7053) |
| `/admin/collab-board` | [7010](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7010) |
| `/admin/config-history` | [7081](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7081) |
| `/admin/diagnostics` | [7086](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7086) |
| `/admin/dossier` | [6989](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6989) |
| `/admin/events` | [6947](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6947) |
| `/admin/events/connect` | [6913](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6913) |
| `/admin/events/image` | [6947](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6947) |
| `/admin/events/master-image` | [6947](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6947) |
| `/admin/github-diagnostic` | [7026](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7026) |
| `/admin/hub/more` | [7089](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7089) |
| `/admin/hub/people` | [7089](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7089) |
| `/admin/hub/review` | [7089](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7089) |
| `/admin/hub/work` | [7089](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7089) |
| `/admin/inactive-governance` | [7079](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7079) |
| `/admin/incidents` | [7082](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7082) |
| `/admin/lifecycle` | [7078](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7078) |
| `/admin/lifecycle/detail` | [7077](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7077) |
| `/admin/mail` | [7084](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7084) |
| `/admin/management` | [7087](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7087) |
| `/admin/management/history` | [7070](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7070) |
| `/admin/media-center` | [6931](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6931) |
| `/admin/media-migration` | [6945](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6945) |
| `/admin/media-migration/cutover` | [6943](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6943) |
| `/admin/media-migration/recovery` | [6944](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6944) |
| `/admin/member-support/requests` | [6968](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6968) |
| `/admin/member-support/resources` | [6963](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6963) |
| `/admin/member-support/resources/image` | [6962](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6962) |
| `/admin/member-voice` | [6961](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6961) |
| `/admin/messages` | [6989](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6989) |
| `/admin/messages/updates` | [6989](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6989) |
| `/admin/notifications` | [6993](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6993) |
| `/admin/operations` | [7036](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7036) |
| `/admin/organization` | [7076](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7076) |
| `/admin/organization/hierarchy` | [6948](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6948) |
| `/admin/permissions` | [7071](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7071) |
| `/admin/projects` | [7061](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7061) |
| `/admin/projects/recovery` | [7060](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7060) |
| `/admin/recovery-center` | [7083](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7083) |
| `/admin/recurring` | [6949](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6949) |
| `/admin/retention` | [7080](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7080) |
| `/admin/review-image` | [7031](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7031) |
| `/admin/review-preview` | [7039](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7039) |
| `/admin/reviews` | [7031](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7031) |
| `/admin/search` | [6951](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6951) |
| `/admin/staff-notices` | [7062](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7062) |
| `/admin/surveys` | [7015](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7015) |
| `/admin/surveys/csv` | [7015](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7015) |
| `/admin/system-monitor` | [7085](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7085) |
| `/admin/tasks` | [6989](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6989) |
| `/applications` | [7022](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7022) |
| `/avatars` | [7041](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7041) |
| `/avatars/image` | [7041](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7041) |
| `/collab-board` | [7010](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7010) |
| `/communication-center` | [6978](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6978) |
| `/events` | [6947](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6947) |
| `/events/export` | [7020](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7020) |
| `/events/image` | [6947](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6947) |
| `/health` | [6914](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6914) |
| `/lifecycle` | [7078](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7078) |
| `/lifecycle/detail` | [7077](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7077) |
| `/management/archive` | [7047](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7047) |
| `/management/contact` | [7048](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7048) |
| `/management/followups` | [7049](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7049) |
| `/management/goals` | [7051](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7051) |
| `/management/handover` | [6950](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6950) |
| `/manager` | [7052](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7052) |
| `/manager/action-center` | [6955](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6955) |
| `/manager/calendar` | [7053](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7053) |
| `/manager/detail` | [7050](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7050) |
| `/manager/plan` | [7055](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7055) |
| `/manager/search` | [6951](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6951) |
| `/media-center` | [6931](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6931) |
| `/media/compress.js` | [6937](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6937) |
| `/member-support` | [6973](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6973) |
| `/member-support/goals` | [6973](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6973) |
| `/member-support/goals/export` | [7020](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7020) |
| `/member-support/plan` | [7055](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7055) |
| `/member-support/plan/export` | [7020](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7020) |
| `/member-support/reflections` | [7056](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7056) |
| `/member-support/requests` | [6968](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6968) |
| `/member-support/resources` | [6963](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6963) |
| `/member-support/resources/image` | [6962](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6962) |
| `/member-voice` | [6961](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6961) |
| `/member/activity` | [7003](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7003) |
| `/member/calendar` | [7053](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7053) |
| `/member/contact` | [7003](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7003) |
| `/member/more` | [7003](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7003) |
| `/member/profile` | [7003](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7003) |
| `/member/requests` | [7003](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7003) |
| `/messages` | [6989](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6989) |
| `/messages/updates` | [6989](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6989) |
| `/my-managers` | [7069](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7069) |
| `/notices` | [7022](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7022) |
| `/portals` | [6999](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6999) |
| `/profile` | [7040](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7040) |
| `/profile/preview` | [7039](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7039) |
| `/projects` | [7061](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7061) |
| `/schedule` | [7038](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7038) |
| `/schedule/recurring` | [7037](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7037) |
| `/search` | [6951](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6951) |
| `/setup` | [6995](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6995) |
| `/staff` | [7073](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7073) |
| `/staff/action-center` | [6955](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6955) |
| `/staff/approval-center` | [6955](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6955) |
| `/staff/calendar` | [7053](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7053) |
| `/staff/hub/contact` | [7072](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7072) |
| `/staff/hub/more` | [7072](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7072) |
| `/staff/hub/people` | [7072](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7072) |
| `/staff/hub/work` | [7072](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7072) |
| `/staff/meetings` | [7066](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7066) |
| `/staff/notices` | [7062](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7062) |
| `/staff/organization` | [7073](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7073) |
| `/staff/organization/hierarchy` | [6948](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6948) |
| `/staff/partners` | [7067](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7067) |
| `/staff/permissions` | [7071](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7071) |
| `/staff/requests` | [7065](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7065) |
| `/staff/resources` | [7064](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7064) |
| `/staff/search` | [6951](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L6951) |
| `/staff/support-desk` | [7063](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7063) |
| `/staff/updates` | [7058](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7058) |
| `/staff/work` | [7068](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7068) |
| `/surveys` | [7015](https://github.com/rinseishirasu/poppoo-official/blob/2e3f3782eb1fbff1d12832e6d80de24ec716a3e5/portal-worker/index.js#L7015) |
