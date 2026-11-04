# 升級與資料延續

適用於設計 App 持久化資料、修改既有 App、準備 release 或處理升級後資料看似消失。
App 自己負責業務資料的相容性與遷移；CLI 打包、平台安裝升級與後端部署是不同步驟。

## 分開身分、授權與資料版本

| 識別／版本 | 用途與生命週期 |
| --- | --- |
| issuer、organization、安裝 owner／merchant、App identity | 資料歸屬與租戶隔離；由已驗證身分取得，不由 UI 任意指定 |
| installation ID | 一次安裝的識別；原地升級保留，卸載重裝產生新 ID |
| installation epoch | 授權失效世代；升級、scope 或其他撤權變動可推進，使舊授權失效 |
| App release／資料庫 schema version | 發布快照／資料結構版本；各自管理相容性與遷移 |
| 設定 revision／version | 業務設定版本、歷史快照與樂觀鎖；不能用 epoch 代替 |

目前平台原地升級會保留 installation ID，更新 release／scopes 並增加 epoch，撤銷舊 instances、grants 與 refresh families。商店發布或回退 Publication 不會自動升降既有安裝；管理者需在支援的平台明確確認升級。不要把卸載重裝當成一般更新程序；目標部署不支援升級時，先確認其更新與資料保留契約。

單純部署新後端程式不等於平台升級，通常不會推進 installation epoch。因此只驗證新程式讀得到資料，無法發現 epoch 改變後資料消失的問題。

## 業務資料與授權資料分開

- 活動、商家設定、業務紀錄及歷史應在同一安裝升級後延續。以穩定租戶／App／安裝識別作資料邊界，不能把目前 epoch 或 release version 放進這些資料的必要分區鍵或讀取條件。epoch 可保留為建立時的稽核欄位。
- 例如安裝層級設定可用 `(issuer, organization_id, merchant_id, installation_id)` 定位，再以業務 `version` 控制更新。組織安裝的 merchant 為空時，要明確處理 owner 與 NULL 的唯一性語意；多 App 共用儲存時也須隔離穩定 App identity。
- 每次讀寫仍驗證目前 installation 狀態、epoch、actor 與操作權限。資料保留不會授權已卸載、停用、撤權或跨租戶的 caller 存取；不能只刪除授權層的 epoch 檢查。
- online／offline grants、refresh family、短效 session 及授權快取仍受 epoch 約束。epoch 改變後依平台契約取得新授權；不能把舊 token 的 epoch 改成新值，或將失效憑證複製到新世代。無法重新授權時顯示需重新連線，不能回傳空活動冒充首次設定。
- 歷史快照、事件及稽核保留原始 epoch／revision，查閱權限由目前有效授權判定。對待執行工作明確定義取消、重新驗權與恢復政策；延遲的舊事件或 task 不能自動恢復撤銷的操作權限。
- 業務 operation key 依「是否同一次副作用」定義，不能因 epoch／release 改變就重新贈送、開票或扣款。已成功與結果不明的工作需保留去重／查核紀錄，未知結果先 reconcile。

卸載重裝是不同生命週期：資料保留期限、是否允許新 installation 承接、授權與恢復流程需另定契約。不能為了修升級，直接把所有 installation 合併，或只靠 merchant UUID 讀取其他安裝／issuer 的資料。

## 修正已依 epoch 分區的資料

1. 先盤點所有活動、設定、歷史、FK、唯一鍵、背景工作、去重與授權表，確認哪些欄位代表業務歸屬、哪些只是授權世代。保留備份與可重查的遷移前筆數／關聯檢查結果。
2. 以新增的 forward migration 或可重跑、可分批的 backfill 建立穩定資料邊界。保留業務 ID、設定 revision、歷史引用、去重鍵與原始稽核 epoch；已套用 migration 不改寫，不能清空 DB 或重新 seed 取代升級。
3. 同一安裝已有多個 epoch 的資料時，先定義衝突合併規則。新 epoch 的空設定不代表舊活動應被刪除；兩邊都有修改時，不可任選最高 epoch、最大 revision 或直接拼接活動。不同世代的 revision 可能各自從零開始，無法直接比較；保留來源與衝突，無法判定時交由明確的恢復流程。
4. 同步修正讀寫、PK／unique／FK、歷史選版與背景流程；只拿掉查詢的 epoch 條件可能得到多筆設定或破壞關聯。不要在每次讀取時盲目複製上一個 epoch 的資料，也不要假定上一個有效值永遠是 `epoch - 1`。
5. 規劃新舊程式並存時的寫入相容性及回滾界線，必要時採 expand／backfill／contract。回退 image 不會自動還原 DB；不可用破壞性 down migration 丟掉新版本已寫入的資料。授權資料不能隨業務 backfill 復活。

## 升級驗收

測試使用前一個受支援版本建立的 schema 與有代表性的資料，再執行本次 release migration／backfill，經正常授權入口讀寫。依 App 實際功能覆蓋：

- 同 issuer／租戶／installation，epoch 從 N 變 N+1（也測跳號）：取得新授權後活動、設定、ID、revision 與歷史仍可讀寫，舊授權被拒絕。對 API 回應與 UI 呈現驗證，不能只查 DB 中還有舊列。
- 純後端部署（epoch 不變）與平台安裝升級（epoch 改變）分開測；新 schema 的空 DB 測試不能代替舊版升級測試。
- scope 縮小、唯讀、停用及卸載時，保留的資料仍受目前權限限制；跨 issuer、organization、merchant／owner、installation 不會串資料。
- 已有多 epoch 空列／衝突資料、重跑及中斷恢復，符合遷移政策且保留歷史關聯；舊前端的 stale revision 不覆蓋新設定。
- 延遲 Webhook、舊 task payload／schema、已成功與結果不明的工作，重新驗權並維持業務去重；不支援的 payload 版本明確拒絕或進入恢復流程。
- 卸載重裝的新 installation 按已定保留／恢復政策處理，不能套用同 installation 升級的自動承接。

使用無 listener 的 auth transport／handler 測試與已存在的測試 DB；不得違反使用者的服務啟動限制。無法執行 DB 或真實平台驗收時，分開回報模擬通過與未驗證項目，不宣稱升級已安全。重新打包 `.gwapp` 不會修復既有 App 的資料分區。

## 契約依據

2026-10-21 核對 `gowarehouse-vanta` commit `1ec6e6243a75b2d9517e26bdf1288a4f6586f876` 的
[`Installations.upgrade!`／`revoke!`](https://github.com/ibizatw/gowarehouse-vanta/blob/1ec6e6243a75b2d9517e26bdf1288a4f6586f876/app/services/app_platform/installations.rb)
與 [`APP_PLATFORM.md`](https://github.com/ibizatw/gowarehouse-vanta/blob/1ec6e6243a75b2d9517e26bdf1288a4f6586f876/APP_PLATFORM.md)。這是原始碼依據，不代表所有部署都已支援；無 repository 存取權的開發者應使用目標平台提供的版本化契約與驗收環境。
