# Public／Custom App 與部署來源

適用於選擇分發類型、設定嵌入 App／平台授權，以及部署多後台 App。本文描述整合邊界與建議防護，不限定 App 的語言、框架或 hosting。實際欄位、來源政策與授權流程依目標平台提供的公開開發者契約核對。

## 分清三種網址

| 類型 | 用途 | 開發時要確認 |
| --- | --- | --- |
| App 自己的 UI／API／Webhook 位置 | 提供 App 服務，例如 manifest 的 `application_url`、`auth_origins`、`backend_origin` | 依使用中的 manifest schema 配置；可由不同服務承載 |
| Custom App 的指定安裝對象 | 限定可安裝的後台／組織／商家 | 依開發者入口的分發設定，不以一個 URL 代替安裝授權 |
| 安裝後的 issuer／Bridge host | 識別本次平台來源與授權上下文 | 從安裝流程取得並驗證；UI 提供的值只作候選來源 |

Public App 面向符合發布與安裝條件的對象，不要求開發者事先逐一填入貨主後台網址。App 自己的服務網址仍需設定；不要把未提供貨主 URL 當成 App 配置不完整。

確認平台是否支援不同後台與自有網域，再設計來源政策；不能假設單一網域萬用字元就涵蓋全部安裝來源。分發類型以平台公開的 metadata 為準，不從 Client ID 字串前綴推斷。

## Public 來源不是免驗證

- Bridge context、host 提示與尚未驗證的 JWT claims 都不能直接授權存取。依公開流程驗證 token、issuer、audience、安裝狀態、租戶、使用者權限及授權世代；簽章有效不一定代表授權仍有效。
- 使用 Hub／授權服務時，其可信 endpoint 來自受控配置或官方驗證流程，不由 UI 任意指定。App client secret 只送至該可信授權端點，不能送到候選 issuer。授權拒絕時不可改成直連候選 issuer 來繞過；授權成功也不代表任意後續 URL 都可信。
- online／offline 授權、refresh、資料 API、背景工作與 Webhook 使用一致的來源政策。資料、憑證、事件及工作依 issuer 加平台租戶／安裝識別隔離，不只靠 merchant ID。資料歸屬與授權 epoch 分開，見 [升級與資料延續](upgrades.md)。
- Bridge 每次 `postMessage` 使用本次綁定的精確 origin，核對 `source`、origin 及協定要求的 nonce／instance／request 關聯，並確認後端驗證的 issuer 與該 parent 相符。不得用 `*` 傳送授權或租戶資料。
- CSP 與框架／反向代理的 frame headers 須容許預期嵌入來源，且符合平台公開分發政策；嵌入政策不能代替授權。不要直接反射任意 request header 產生 CSP，也不要為修 iframe 就無條件放寬來源。
- 直接向動態 issuer 發請求時，防止 SSRF：限制公開 HTTPS 與契約允許的 port；檢查所有 DNS 位址並拒絕私網、loopback、metadata 等非公開目的地，連線綁定已檢查的目的地；防止 redirect、環境 proxy 與 DNS rebinding 繞過檢查。可用受控出站代理或安全 HTTP client 實現，保留 hostname 的 TLS 驗證。
- Webhook 按契約驗證簽章、timestamp 與原始 body，再接受其中的 issuer／installation 等身分。routing header 不代替驗簽，不因路由公開就接受未簽名事件。

固定來源清單適合明確受限部署及開發環境，但不是 Public 分發的通用必要欄位。公開與受限來源政策要明確，不能讓空清單意外代表允許全部。Local HTTP 或其他開發例外只在公開契約支援時啟用，與 production 隔離；不預設特定 localhost port 是平台特例。

## 打包、secrets 與 readiness

`.gwapp` 不代替部署 App 網站或後端。依使用中的公開 CLI 文件與 manifest schema 確認打包欄位；App manifest、發布版本與商店 Listing 可能分開管理，不假定修改 TOML 名稱或描述就會更新商店。

App 自有秘密與平台核發憑證分開管理。缺少正式憑證時明列未配置；placeholder 不得啟用正式操作。憑證不跨 App 複用，也不寫入 repo、image、前端或 `.gwapp`。依所選環境更新秘密版本與部署引用；只確認 secret 存在不能宣稱已通過真實授權驗證。

分開回報：服務／儲存是否可用、平台憑證是否已配置、真實安裝授權是否通過、業務自動化是否啟用。HTTP 200 不代表可對真實訂單操作。

## 契約依據與驗證

公開的 [管理應用程式](https://docs.gowarehouse.ai/zh/admin/apps) 說明安裝對象、使用者權限、卸載與升級行為。具體 manifest、Bridge、Hub 與 Webhook 協定仍需使用目標平台提供給開發者的版本化文件；未取得的欄位或行為列為待確認，不以內部服務的檔名、函式或部署版本作保證。

依支援範圍測試不同後台／自有網域、授權拒絕、跨 issuer 租戶隔離、Bridge origin 不符、未簽名 Webhook、私有及混合 DNS 答案、local／production 邊界。沿用使用者的服務啟動限制，可注入 transport／resolver 或使用不開 listener 的測試；真實安裝驗收與 mock 結果分開回報。
