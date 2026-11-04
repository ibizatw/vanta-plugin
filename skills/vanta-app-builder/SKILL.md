---
name: vanta-app-builder
description: 建立或擴充 GoWarehouse Vanta App，依團隊慣例統一獨立 repository、Go 後端、PostgreSQL 18 或最新穩定版、Cloud Run 與 Cloud Tasks、設定 UI、本機 iframe 預覽及 GitHub CI/CD。適用於開發下一個 Vanta App 或補齊既有 App 的共通能力；不適用於一般 Go 專案或 Shopify App 本身。
---

# Vanta App 開發標準

將每個 Vanta App 做成能獨立開發、驗證、部署的產品。共用技術慣例與平台契約，各 App 保有自己的業務模型、版本與生命週期。

正式維護來源為 [`ibizatw/vanta-plugin`](https://github.com/ibizatw/vanta-plugin/tree/main/skills/vanta-app-builder)。更新本技能時，先修改該 repository 的 `skills/vanta-app-builder/`，再同步本機安裝副本；不要只修改本機 skill。

使用者當次指示優先於本標準。既有專案先遵循其已確認的架構；單一功能修改不自動觸發整個專案重建或套件升級。

## 1. 開始前：確認範圍與契約

先讀目標目錄的 `AGENTS.md`、README、架構文件、Git 狀態及 remote。判斷本次交付是架構文件、可執行骨架、本機功能、平台整合或部署，依範圍完成工作。

從對話與現有文件取得 App slug、用途、repo、觸發來源、外部服務與第一條要驗收的流程。缺少業務資訊時，先完成不依賴答案的共通部分；只有會影響正確性的契約才需要釐清。

平台依據為 [GoWarehouse App 技術規格](https://gowarehouse-app-technical-spec.kurtsgm.chatgpt.site/spec)。開工時核對目標平台的規格與實作，將使用版本／查核日期及未確認事項記錄於 `docs/contracts.md`。規格提案、已存在的 API、官方 SDK 與本機 mock 必須分清楚；無法讀取規格時，使用已確認文件並標出待核對範圍。

## 2. Repository 與目錄

- `vanta-apps/` 是本機集合目錄，本身不初始化 Git，也不建立跨 App 的 pnpm workspace、Go workspace 或 lockfile。
- 每個 App 直接放在集合目錄下，不再多一層 `apps/`。每個 App 是獨立 Git repo。
- 預設 repo 命名為 `vanta-apps-{slug}`，本機資料夾為 `{slug}`。已有使用者指定名稱或 remote 時直接採用。
- App 不得透過 `../另一個-app`、本機 Go replace 或跨 repo symlink 才能編譯。未來真的抽出共用 SDK 時，以有版本的獨立套件引用。
- 每個 App 擁有獨立 database、DB role、部署設定、secrets 與 CI/CD；是否共用受管理 PostgreSQL instance 是基礎設施決策，不代表共享業務資料表。

新 App 的建議形狀如下，只建立本次實際需要的模組：

```text
vanta-apps/
└── {slug}/                         # 此層為 Git repo
    ├── cmd/server/                 # APP_MODE=api|tasks
    ├── cmd/migrate/
    ├── internal/
    │   ├── config/
    │   ├── httpserver/
    │   ├── domain/                 # 此 App 的業務規則
    │   ├── db/                     # pgx + sqlc
    │   └── integrations/           # GW、供應商、queue 等 adapters
    ├── migrations/
    ├── api/openapi.json
    ├── web/src/                    # 正式設定 UI
    │   └── dev/                    # 只在開發載入的宿主與 mocks
    ├── scripts/dev.mjs
    ├── docs/
    ├── .github/workflows/ci.yml
    ├── .env.example
    ├── compose.yaml
    ├── Dockerfile
    ├── Makefile
    ├── go.mod / go.sum
    ├── package.json / pnpm-lock.yaml
    └── README.md
```

## 3. 技術基準與版本

| 項目 | 預設 |
| --- | --- |
| 後端 | Go；標準庫 `net/http`、`slog`、`context` |
| 資料庫 | PostgreSQL 18 或最新穩定版；`pgx` v5、`sqlc`、SQL migrations |
| 設定 UI | React、TypeScript、Vite；多頁面採 React Router |
| 前端工具 | pnpm，App repo 內統一 lockfile |
| HTTP 部署 | Cloud Run，request-based billing、min instances 0 |
| 非同步工作 | Cloud Tasks HTTP push；需要補漏／延後排程時加 Cloud Scheduler |
| CI/CD | 每個 repo 的 GitHub Actions |

新 App 使用開工當時 Go 最新穩定版，查核 [Go 官方下載](https://go.dev/dl/) 後寫入 `go.mod`，同步 CI 與 Docker toolchain。不要把光貿 App 的舊版本號當成永久最新，也不要用浮動 `latest` 取代版本固定。

PostgreSQL 選擇 18 或開工當時的最新穩定版，採新版前查核官方版本與部署供應商支援情況；選定後固定實際版本，開發、CI 與部署使用相同主版本，不使用浮動 `latest` tag。Node.js 選適用的受支援 LTS，前端與產生器選相容穩定版本。將實際版本固定於 package manifest、lockfile、工具設定與 CI，記錄查核日期。既有 repo 依 lockfile 重現建置；版本升級作明確變更。

不因建立新 App 就增加 Node.js 業務後端、Redis、常駐 worker 或 VM。若工作負載超出上述模型，記錄具體需求與取捨後再調整。

## 4. 後端與平台邊界

- Go server 綁定 `0.0.0.0:$PORT`，支援 SIGTERM graceful shutdown、request context 與明確 timeout。
- 有非同步工作時，同一 codebase／image 以 `APP_MODE=api|tasks` 部署兩個 Cloud Run services。API mode 不註冊 `/internal/*`；tasks mode 不提供使用者或公開 Webhook 路由。
- API service 的公開可達性不代表使用者 API 免驗證。Tasks service 必須經 IAM 保護，由 Cloud Tasks／Scheduler 的專用身分使用 OIDC 呼叫；固定 audience、最小 Run Invoker 權限，不能用 `X-CloudTasks-*` headers 代替驗證。
- `/healthz` 表示 process 存活；`/readyz` 反映已定義的必要依賴。尚未接線的業務端點明確回傳 501，不得回成功假裝接收 Webhook、執行工作或完成外部操作。
- REST request／response、授權條件與錯誤語意寫進 OpenAPI。依實際功能選用 401、403、409、422、429 等回應，避免所有錯誤都回 200。
- tenant、connection、資源可見性與使用者權限由受驗證平台身分推導。UI 傳入 merchant ID、iframe context 或 routing key 都不能單獨作為授權依據。
- 區分使用者操作的 online 權限與背景任務的 offline 憑證；卸載、撤權、過期與 refresh 競爭需有對應行為。未完成正式驗證時，正式環境應拒絕操作，不降級接受預覽身分。

### Public／Custom App 與安裝來源

Public App 不需預先綁定各貨主後台網址；Custom App 才有指定後台／組織／商家的流程。
App 自己的 application_url、auth_origins、webhook backend_origin 仍需設定；這些不是貨主白名單。
實作平台授權、嵌入或部署時，先讀 [Public／Custom App 與部署來源](references/public-apps.md)，
使 Bridge、CSP、online／offline、webhook 與背景任務採一致政策，同時保留 live authorization、issuer 隔離與動態目的地防護。

## 5. 收事件與背景工作（有此功能時）

預設流程為：驗證 Webhook → transaction 保存 inbox 與 outbox → 回覆已接收 → Cloud Tasks 執行有限步驟 → 保存結果與下一步工作。

- 按實際 GW 契約驗證原始 body、簽章、時間與事件識別；限制 body 大小。不要自行把 `order.created`、`order.placed` 或 `order.completed` 視為同一事件。
- Webhook 成功回應前必須持久化接收紀錄。事件重送靠 DB uniqueness 去重；相同事件 ID 但不同 payload 要識別為衝突。持久化失敗回可重試的錯誤。
- 事件去重與業務副作用去重是兩回事。以業務規則定義 operation key，判斷它在重送、跨事件、重新安裝與人工重試後是否仍代表同一操作；不要只用 task ID 防重。
- 使用 transaction outbox 處理 DB commit 與 CreateTask 之間的缺口。可在 HTTP 回應前做短時間快速派送，失敗交給 bounded dispatcher 補漏；不能依賴回應後的 goroutine 繼續工作。
- 到期時間保存於 PostgreSQL `due_at`，到期再派送，避免受 Cloud Tasks 排程期限綁住。Scheduler 掃描需限制 batch 與執行時間，支援重疊、重啟與漏派恢復；實作前查核當時的服務限制。
- claim 使用短 transaction、lease 與 CAS；外部 HTTP 呼叫期間不持 DB transaction。任務可重送、亂序或同時執行，不承諾 exactly-once delivery。
- Task payload 只放受控的工作 ID、schema version、generation 等識別資料。從 DB 取得可信工作內容，不接受任意 URL、tenant 或憑證指示。
- 外部副作用前固定 request snapshot、provider reference／idempotency key。timeout 或 crash 可能代表外部已成功，先 query／reconcile；沒有可靠查核或冪等保證時轉人工處理，不能盲目重送。
- 外部操作與 GW 回填分開保存狀態、分開重試。回填失敗不能重做已成功的外部副作用；較舊結果不得覆寫較新 revision。
- 設定變更對既有排程的影響須明確定義；預設保存建立時的規則快照，執行前再檢查最新授權與必要業務狀態。
- 定義可重試錯誤、terminal 狀態、最大重試／查核預算與人工恢復方式。只有結果或下一步已持久化才確認工作完成。

呼叫 Partners API 或調整背景執行／重試時，先讀 [Partners API 自我限流與重試](references/partners-retries.md)，採三層控制：

- **工作串行**：呼叫平台的背景工作預設依 installation 串行，其他安裝可並行；Cloud Tasks、補掃、CLI 與背景修復共用執行鎖，涵蓋完整 task，而非只鎖單次 HTTP。
- **API 控速**：所有 Partners 呼叫共用持久化速率、burst、在途請求與冷卻預算。任務派送率不等於 API 請求率，不用每個 task 的隨機 sleep 代替管制。
- **安全延期**：遵守 `Retry-After` 與業務期限，429 等待不扣業務重試預算；只有確定未執行或具可重播冪等契約的寫入可重送，未知結果先查核。

共用 Cloud Tasks queue 加 PostgreSQL outbox／安裝執行 lease 可實現上述工作串行，不必為每個安裝建立實體 queue，也不代表 FIFO。具體速率與 lease 時間依已查核的限額及工作時限配置；本次已驗證範例見參考文件。

## 6. 資料與外部服務

每筆商家資料、查詢與關聯都要保留 tenant scope；在可行處以 composite FK／unique constraints 防止跨商家關聯。Migration 為明確 release step，不隨 HTTP 啟動自動跑；已套用 migration 不改寫，驗證 checksum 並協調併發執行。執行 migration 的 DDL 身分與日常 runtime 權限分開。

設計持久化資料、修改既有 App 或準備安裝升級時，先讀 [升級與資料延續](references/upgrades.md)。`installation_epoch` 是授權失效世代，不能當成活動、設定或業務紀錄的資料分區。原地升級保留 installation ID；通過目前有效授權後，必須能沿用該安裝的既有業務資料。授權驗證仍須核對最新 epoch，舊 token 不得因資料承接而恢復有效。卸載重裝的資料政策另行定義，不能把升級當成重裝或全新設定空間。

時間以 UTC／`timestamptz` 儲存，UI 與排程明確定義時區及「一天」的意義。涉及金額時使用 decimal／整數最小單位，精度與捨入按業務契約處理。

外部服務採小型 adapter，將 HTTP／簽章協定與業務規則分開。先確認官方 endpoint、簽章、限流、timeout、錯誤分類、冪等及 sandbox 能力；未知契約列為待確認，不編造 API。提供可控制成功、拒絕、timeout 與未知結果的 fake adapter，驗證失敗恢復後才接真實服務。

正式 secrets 由後端 secret store 管理，預設使用 GCP Secret Manager 與 workload identity。DB 保存 secret reference／版本及必要 metadata；原始 API Key、GW offline token、Webhook secret 不進 Git、image、log、URL、task payload 或前端 bundle。

## 7. 設定 UI 是共通交付項目

有商家設定的 App，提供可操作的設定介面。頁面使用繁體中文，清楚呈現商家、權限、連線／啟用狀態、未儲存變更與儲存結果；支援桌面與窄版，欄位有 label，錯誤與成功訊息可被輔助工具讀取。

需要 API Key 的外部服務，設定卡片應包含：

- 供應商要求的帳號識別欄位與 API Key／secret 輸入，不把光貿的「統編」硬套到別的服務。
- 未設定、已設定、驗證失敗／憑證失效狀態；「已儲存」與「已驗證連線」分開，顯示真實驗證結果。
- 金鑰預設遮罩，允許使用者顯示／隱藏本次輸入；更新時不回傳或預填舊金鑰，遮罩字串不得送出當成新值。
- 設定／更新、取消、送出中與錯誤重試流程。取消或更新失敗不覆蓋仍有效的舊設定；成功／取消清空本次 secret 輸入。
- 唯讀使用者只能查看安全摘要；後端也檢查寫入權限，不能只停用按鈕。

只有供應商有已確認且不產生業務副作用的驗證能力，才能提供真實「測試連線」。沒有時呈現「已儲存、待驗證」，不要用真實開票、扣款或建單充當連線測試。

正式 secret 只經已授權 HTTPS request 傳到 App 後端，不存 localStorage／sessionStorage；讀取設定僅回傳安全 metadata。設定有多使用者競爭時使用 version／ETag 等樂觀鎖，衝突顯示可恢復提示。

## 8. `pnpm dev` 與整合前預覽

從 App repo 執行 `pnpm install --frozen-lockfile` 後，以 **`pnpm dev`** 啟動 Go API、Vite App 與本機預覽宿主。一次 Ctrl-C 能關閉全部子程序；若 Go 不支援熱更新，在 README 說明重新啟動方式。

本機服務優先固定使用以下 2 開頭的 ports：

| 服務 | 預設 port |
| --- | --- |
| App 前端／App Home | 25123 |
| 跨來源 iframe 預覽宿主 | 25124 |
| Go API | 25125 |
| 獨立 tasks 服務（有需要時） | 25126 |

port 占用時明確失敗，Vite 設定 `strictPort: true`；不得自動遞增、使用隨機 port 或終止其他專案程序。
各 App 可輪流使用同一組預設；若使用者要求同時開發多個 App，由使用者明確指定另一組 2xxxx ports，
以集中設定覆寫整組 ports／origins，同步啟動腳本、proxy、Bridge／API allowlist、App manifest／OAuth callback、測試與 README。
此規範僅適用本機 listener，不變更部署環境的 `$PORT` 或容器內部 port；HTTPS 仍需另行配置 TLS。

預覽要求：

- 設定 UI 同時提供 standalone 與跨來源 iframe 入口。Shopify App 的嵌入開發體驗可作參考；真正契約採 GW，不直接套 Shopify SDK 或宣稱已整合 GW。
- 透過 platform client／adapter 切換 dev mock 與正式平台，使用同一份 UI 元件；不另做無法接後端的展示頁。
- 宿主可切換商家 A／B、可寫／唯讀、正常／未設定／失效／載入失敗／儲存失敗／衝突與窄版。切換商家或權限時清除舊表單與 secret，遲到回應不得污染新 context。
- `postMessage` 使用本次綁定的精確 origin，檢查 source、nonce 與 payload schema；Public App 不要求逐一預填貨主來源。預覽 handshake 不等同正式身分驗證。
- 預覽能在沒有 DB、GCP 或真實 Key 時操作；明示「模擬、無外部副作用」。普通設定可按商家隔離保存在 localStorage；mock secret 不持久化，連線結果只保留安全 metadata。
- `pnpm build` 的 production 產物不得包含 dev host、mock adapter、測試商家或模擬授權 fallback。正式 Bridge 尚未實作時，清楚顯示不可用。
- iframe App 與 Remote DOM／UI Extension 是不同交付項目；只有需要平台擴充點時才依其契約實作與驗證。

本機 UI 可操作不代表 Go API、供應商或 GW 回填已接通。README 分開列出各層完成狀態。

## 9. 驗證與 CI/CD

### 發布封包與前端輸出

- `.gwapp` 預設保存至 App repo 的 `out/`，前端 build 輸出保留在 `dist/`；已約定其他封包目錄時沿用，但須與 build 會清理的目錄分開。
- 把封包輸出位置整合進 `package:local`／`package:production` 等正式打包指令。若固定版本 CLI 只能寫入 `dist/`，由 repo 內 wrapper 在成功後立即移至 `out/`，確認移動成功才回報交付路徑。
- 同步 README、Git 忽略與 Docker／部署來源排除設定，讓發布包不混入網站或服務映像。保留前端清除舊 assets 的行為。
- 驗證「打包 → 前端 build」後，封包仍存在且 checksum 不變；檢查封包 metadata、宣告及檔案 hash，交付時連結實際的 `out/*.gwapp`。這些檢查不得啟動本機服務。

### 建置與部署驗證

每個 repo 的 GitHub Actions 至少在 PR 與 push main 驗證本次具備的能力：Go build／vet／race tests、前端型別檢查與 production build、開發 mocks 不進產物、Docker build。使用 SQL 時，以專案選定的 PostgreSQL 版本測試 migrations 與租戶隔離；CI 必須實際提供測試 DB，不得靠 skip 假裝通過。

測試集中在行為與風險：跨商家讀寫／無權限、設定版本衝突、Webhook 重送／亂序、並行任務、commit 後派送失敗、外部成功但回應遺失、回填獨立重試。只測已實作範圍；骨架的 501 測試不能代表業務流程已驗收。UI 需實際操作首次設定、更新取消、失敗、唯讀、切商家與窄版，不只確認編譯。

有持久化資料的 App，升級驗收必須從前一個受支援版本的有資料狀態開始：套用新 migration、模擬同 installation 的 epoch 增加，確認新授權能讀寫原資料與歷史、舊授權被拒絕、既有副作用不重做。空 DB migration、同 epoch 部署或重新打包成功都不能代替此驗收；未驗證時在交付中明列，不宣稱已可安全升級。完整情境見 [升級驗收](references/upgrades.md#升級驗收)。

固定 GitHub Actions commit SHA、依賴 lockfile 與產生器版本；有 sqlc 產碼時提交並檢查重新產生後無差異。CI 使用最小 permissions、timeout 與 concurrency；不讓未受信任 PR 取得部署 secrets。

進入部署範圍時再建立 CD：使用 GitHub OIDC／GCP Workload Identity Federation，不保存長期 service account key。依目標 project、region、Artifact Registry、service accounts 與 database 規劃 migration、兩個 service 部署、smoke test 與 rollback。前端靜態檔由 Go serving 或獨立 hosting 的位置須明確，Docker build 通過不等於 UI 已部署。

Cloud Run max instances／concurrency、DB pool、queue 速率與 timeout 一起規劃；DB 連線預算包含新舊 revisions 與 migration。日誌記錄 request／event／operation ID 與錯誤分類並移除 secrets；背景流程觀測 queue age、outbox lag、重試耗盡、未知結果與回填延遲。縮到零仍可能有 Scheduler 喚醒、資料庫及固定出站 IP 的成本。

建立 App 或寫本文件本身不代表已授權部署至正式環境；沿用對話中已明確的部署範圍，不額外建立新的核准流程。

## 10. 完成時的交付

README 提供啟動指令、ports、環境變數、測試方式，以及「已完成／模擬／未串接」清單。`docs/architecture.md` 記錄技術決策；`docs/contracts.md` 與 OpenAPI 記錄外部契約和待確認事項；資料模型有需要時再補專門文件。

交付摘要指出可開啟的 UI、可呼叫的 API、實際通過的檢查與限制。已有 commit／push 授權時完成並確認 remote；沒有時保留可審查的變更。不要因技能被呼叫就建立新 GitHub repo、發布或修改其他 App。

可用以下方式啟動下一個任務：

> 使用 $vanta-app-builder 建立下一個 Vanta App。名稱與 repo 為我提供的值；依這次說明的業務需求實作第一條流程，先完成可獨立運作的後端與 `pnpm dev` 設定 UI，GW 尚未提供的整合使用明確標示的 adapter／mock。
