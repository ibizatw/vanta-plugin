# Partners API 自我限流與重試

適用於呼叫 Partners API 的同步操作、背景任務、補掃與人工恢復。

## 安裝級工作串行

- 對同一 installation 呼叫平台的背景工作，預設一次執行一個完整 task；不同安裝可並行。工作互斥與每次 API 控速是兩層機制，不能互相取代。
- 可沿用共用 Cloud Tasks 實體 queue，以 PostgreSQL outbox 保存待處理工作，安裝執行 lease 控制領取。這提供互斥，不保證 FIFO 或 exactly-once；若業務要求順序，另行保存與檢查序號。
- 在 App 專屬 DB 中，以可信 `issuer + installation_id` 作執行鎖 key（前提是安裝 ID 在 issuer 內唯一）；若共用協調儲存，再包含 app ID。從已驗簽 inbox／受驗證身分取得 key，不信任 task payload 任意指定租戶。token refresh 或 epoch 升級不建立另一把鎖，live authorization 仍檢查目前 epoch。
- 在 refresh／live authorization 等平台呼叫前取得鎖，涵蓋業務執行、結果保存與有時限的失敗通知。Cloud Tasks、執行補掃、CLI、人工恢復後的 worker 與背景訂閱修復遵守同一入口；同步 UI 呼叫仍須共用 API limiter。
- 未取得鎖的工作保持待處理，不增加業務失敗次數或平台 429 計數；傳遞層仍依 Cloud Tasks 重試政策處理。不得持有 DB transaction／connection 睡等，也不能因此停止處理其他安裝。
- lease 長度覆蓋工作 timeout、結果保存及清理／通知的有界時間；所有步驟必須實際受期限約束。正常完成立即釋放，程序中斷可到期回收；用 lease ID 作 CAS，舊持有者不能釋放繼任者。亦須尊重仍有效的 job lease。lease 到期不代表先前外部寫入沒有發生。
- 已有安裝級串行與 API admission 後，不額外加入每個 task 起始的隨機 sleep 當成限流。重試退避的正向 jitter 仍保留。

## 請求預算與等待

- 先核對目標平台的限流範圍（token／installation／merchant／issuer）、秒／分鐘／日等不同窗口與 `Retry-After` 語意。記錄查核版本；不要把任務派送率當成 API 請求率，也不要把一個部署的額度寫成通用保證。
- 所有 Partners adapter 呼叫都應經過同一個流量管制入口。多 Cloud Run instances、API/tasks services、Scheduler 與人工恢復必須共用適用範圍的預算／冷卻狀態；不能只用單一 process 的 limiter 或 Cloud Tasks concurrency 宣稱完成限流。不同 App 共用平台資源時，確認平台提供的共同預算，避免各自用滿額度。
- 同時限制請求速率、burst 與併發。估算每個工作的 API 呼叫數與分頁放大量，為互動操作保留容量；減少重複讀取可以快取的能力資訊，但不得省略必要的即時授權與訂單檢查。
- HTTP client 保留 `429`／`503` 的狀態與 `Retry-After`，支援秒數及 HTTP-date；異常／缺失值使用明確、有限的 fallback。上游冷卻與重試等待交回持久化排程，不在 client 裡長時間 sleep 或自動重送有副作用的 POST。送出前可作短暫、可取消、有上限的 admission 等待，期間不持有 DB transaction／connection。
- 在共同儲存中原子分配請求時段與在途 lease，所有實例共用；冷卻期限只可延長，不因另一個較短的 `Retry-After`、重啟、token refresh 或 epoch 升級而縮短。儲存或協調失敗時不得繞過 limiter 直接送出。
- `429` 是限流等待，不直接消耗業務失敗的重試預算。將下次可執行時間持久化，至少等待 `Retry-After`，再加只會延長等待的 jitter；缺少 header 時採分鐘級 fallback。另記限流次數，所有執行入口都必須遵守等待時間。
- 一般暫時失敗使用分鐘級、逐次拉長的退避與明確業務重試上限；例如 2、5、10 分鐘加正向 jitter。具體數值依業務期限配置，不將短秒級連續重試作為背景寫入預設。
- Gate 工作以實際 `expires_at` 限制等待；成功讀取後保存絕對期限，重送、重啟、升級及人工恢復不得延長。尚未取得 Gate 期限時，採已確認事件／manifest 契約的保守且有限恢復窗口，明示它不證明 Gate 仍開啟。到期只收斂工作狀態，不再送加贈；成功／未知結果必須保留。
- 佇列傳遞重試與業務重試分開計算，Cloud Tasks 與 Scheduler 共用 DB 的狀態、lease、預算及 next-at。同步規劃 queue backoff、傳遞設定、`Retry-After` 回應與 Gate 期限，不能讓補掃繞過冷卻。

## 副作用與結果查核

`429` 表示需要等待，不自動證明寫入沒有發生。只有目標 API 明確保證拒絕發生於副作用前，或提供可重播的冪等契約，才可在等待後重送相同操作。固定 operation key／request snapshot；不可換 key 把同一操作當新工作。

將本機 admission 未送出、已查核平台的執行前拒絕、結果未知分開分類；不能只看 HTTP 429 或沒有 receipt 就判定可重送。已知未執行的寫入須在有效 lease 下以 CAS 保存為可延期狀態，保留原 operation key、完整 wire 與業務決策。next-at 同時約束業務 run 與派送工作，重複事件不可繞過。若延期狀態保存失敗，沿用 sending／uncertain 查核，不自行重送。

timeout、5xx、crash 或沒有已確認拒絕契約的寫入仍先 query／reconcile。回執不符或不存在不能推定未執行；無法安全確認時轉人工查核。已完成的加贈／開票與 metadata 回填分開重試。不要把「有 receipt 可查」誤寫成「平台支援以同 key 重播寫入」。

## 已驗證範例：滿額滿件贈（2026-11-04）

[gift-with-purchase 實作版本](https://github.com/ibizatw/vanta-apps-gift-with-purchase/tree/4701656e353a994f31a1a5556ef757112e20511f) 使用以下配置。這些是該 App 的實作參數，不是所有平台部署的限額；新 App 先核對目標平台與工作負載再決定數值，不引入 sibling repo runtime dependency。

| 層級 | 實作 |
| --- | --- |
| 完整 task | `issuer + installation` 共用 DB 執行 lease，一次一個；lease 60 秒，worker 25 秒，另有有界結果保存／通知 |
| 每次 Partners API | `issuer + organization + merchant + installation` 共用；每 500ms 才能送一次（2 req/s）、零 burst、最多一個在途請求 |
| 請求生命週期 | HTTP timeout 10 秒、請求 lease 15 秒；admission 最多等待 2 秒，上游冷卻立即交回排程 |
| 429 冷卻 | 保存 `Retry-After`，缺失或無效時 fallback 2 分鐘；業務 next-at 加正向 jitter 並受 gate 到期約束 |
| 重送條件 | 僅本機未送出或符合已查核平台拒絕契約；保持同一 operation ID／wire，未知寫入只查回執 |

Cloud Tasks 共用實體 queue，補掃與訂閱修復共用安裝鎖；沒有每個 task 的 100–200ms 起始 sleep。Hub token exchange 與公開 capability 不屬於 Partners 請求預算，但仍位於背景 task 的安裝級執行鎖內。

## 驗證與交付

使用無 listener transport／handler 與已執行的測試 DB 驗證：連續多次 429 不扣業務預算、秒數及 HTTP-date、缺失 header fallback、提早投遞／補掃／重啟不繞過 next-at、Gate 到期停止、一般失敗仍會耗盡預算、未知寫入不重送、成功後只補回填，以及適用範圍內跨 instance 的限流。

串行驗證須涵蓋不同 job ID 的同安裝工作，直到第一筆 metadata／收尾完成前第二筆仍不能呼叫平台；並驗證不同安裝可並行、補掃／背景修復／epoch 升級不繞過鎖、等待不耗業務預算、崩潰回收與舊 lease 清理不釋放新持有者。migration 與 runtime grants 一併驗證；新版 rollout 與舊在途請求結束前，不宣稱全部入口已受新鎖保護。

UI 區分等待限流、業務重試耗盡、處理期限已過與結果待查核；不能將限流等待顯示為業務失敗。交付分開說明已實作的 retry、實際共享的流量預算與未完成的管制，不能以加長 retry 宣稱已解決第一波流量過載。

Cloud Tasks 參數以 [RetryConfig 官方文件](https://docs.cloud.google.com/tasks/docs/reference/rest/v2/RetryConfig) 為準：正值 `maxAttempts` 與 `maxRetryDuration` 的停止條件需一併核對，不能把傳遞參數誤當業務執行次數的硬上限。
