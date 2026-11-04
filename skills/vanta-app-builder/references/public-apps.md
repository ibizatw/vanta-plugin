# Public／Custom App 與部署來源

適用於選擇分發類型、設定嵌入 App／平台授權，以及部署多後台 App。

## 分清三種網址

| 設定 | 用途 | Public App 是否要填 |
| --- | --- | --- |
| App `application_url`、`auth_origins`、webhook `backend_origin` | App 自己的 UI／API／Webhook 服務位置 | 要；依 manifest／Hub 契約配置 |
| Custom App 的 target host／組織／商家 | 指定可安裝對象，由 Portal 連結與平台分發政策控制 | 不要；僅 Custom App 有此指定對象流程 |
| 安裝後的 issuer／Bridge `gw_host` | 本次 GoWarehouse 後台的來源及 token 路由 | 從本次安裝取得並驗證，不是預先向開發者索取每個貨主網址 |

Public App 可供符合平台契約與發布條件的不同 GoWarehouse 後台安裝，包含自有網域。
不要把 Public App 設計成必填單一 merchant URL，也不要用 `https://*.gowarehouse.ai` 當作完整 Public 分發模型。
Custom App 不只是一個 URL；平台仍需核對已連結的組織／商家／安裝對象。
分發類型以 Portal metadata 為準，不能用 Client ID 的 `gw_public_` 前綴判斷類型或移除該前綴。

## Public 來源不是免驗證

- `gw_host`、iframe context 與解碼但尚未驗證的 JWT claims 都只是候選路由。先核對 canonical origin／token 結構，再由固定可信 Hub 交換 token；成功後仍核對 live installation、issuer、組織、商家、epoch 與操作權限。
- App client secret 只送到設定的 Hub，不送到 UI 提供的 host；Hub 以 audience-bound assertion 向後台驗證。Hub token proxy 成功不等同 deployment registry 背書，不得把任意候選 issuer 當成共享租戶身分。
- online／offline exchange、refresh、catalog、orders、背景任務與 webhook 應使用一致的來源政策。儲存設定、offline grants、事件與工作時，以 issuer 加平台租戶／安裝識別隔離，不只靠 merchant UUID。業務資料的穩定歸屬與授權 epoch 分開；核對 epoch 不代表每個 epoch 建立全新設定空間，詳見 [升級與資料延續](upgrades.md)。
- Bridge 可接受 Public HTTPS 後台作為候選 parent，但每次 `postMessage` 使用本次綁定的精確 origin；驗證 `source`、origin、nonce、instance、generation／request，並核對後端 session issuer 等於 parent。不得使用 `*` 當 message target。
- CSP 必須容許預期後台嵌入。跨任意公開 HTTPS 後台時可採 `frame-ancestors https:`；這只是嵌入政策，不能取代授權。若採動態 CSP，來源仍需受驗證，不能直接反射任意 request header。
- App 直接向動態 issuer 發請求時，須與目標 Hub 契約一致地限制公開 HTTPS／允許的 port，禁止 redirect 與環境 proxy 繞過；連線時查核 DNS 所有位址，拒絕私網、loopback、metadata 等非公開範圍，再連到已檢查 IP 並保留原 hostname 的 TLS 驗證，避免 DNS rebinding。
- Webhook 先依平台契約驗 App 層 signing secret、timestamp 與原始 body，才接受 signed issuer／installation／epoch。公開路由不接受未簽名身分，也不把 header routing hint 當授權。

固定來源清單仍適合明確受限部署及本機開發，但不要誤當 Public App 必要欄位。
以明確 runtime policy 區分公開來源與受限來源；空清單或未填 placeholder 不應意外開放所有來源。
Local 例外需單獨 opt-in：已查核契約只允許精確 `http://localhost:3000` issuer；App/API 與 Hub 仍需 HTTPS／live authorization，production 不繼承 HTTP 例外。

## 打包、secrets 與 readiness

`.gwapp` 是平台設定／擴充資產套件，不會代替部署 App 網站或後端。實際打包命令與欄位依已安裝 CLI 版本查核。
TOML 的 `name` 不應直接視為商店 Listing；CLI 0.3.1 的 App TOML 不提供 `description`，商家名稱與描述由 Portal Listing 管理，升級版本時重新查核。

使用者授權建立 placeholder 時，先配置可安全產生的 App 自有 secrets（例如資料庫密碼、加密 key）；平台核發的 client／webhook secret 缺少時才標示待填。
不要複用兄弟 App 的 credentials、把加密 key 換成 placeholder，或將 secret 寫入 repo／image／`.gwapp`。
使用者補齊 secret 後，核對 Secret Manager 版本並更新部署引用；只查 metadata 不能宣稱憑證已通過 live 驗證。
Public App 不應因未提供貨主 URL 而被列為「配置未完成」。

分開回報：基礎設施／DB readiness、平台憑證已配置、真實安裝授權已驗收、業務自動化已啟用。
HTTP 200 或 secret 存在都不等於可對真實訂單執行業務操作。

## 契約依據與驗證

2026-10-21 查核 `vanta-hub` commit `b7a0c588f7af7171440f1714300d3c26e81452e7`：
`internal/appstore/app_credentials.go`、`service.go` 的 `visible`、
`internal/httpapi/portal_credentials.go` 與 `portal_links.go`、
`docs/runbooks/developer-portal.md`。這是原始碼契約，不能當作目標部署已更新的證明。

落實此政策時，測試至少涵蓋不同後台／自有網域、Hub 拒絕時不連 issuer、跨 issuer 租戶隔離、Bridge origin 不符、未簽名 webhook、私有及混合 DNS 答案、local／production 邊界。
沿用使用者禁止啟動服務的限制，以注入 transport／resolver、handler recorder 與無 listener 的前端測試驗證。
