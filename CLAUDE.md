# edm-template-maker — 電子報／EDM 版型產生器

給辦訓單位、小店、講師、協會：積木式組電子報 → 自動產出**相容主流信箱的 HTML**（table 排版、全部 inline style、Outlook 用 MSO 條件註解＋VML 按鈕），貼進 Mailchimp／Brevo／Gmail 就能寄。**工具本身不寄信、不存收件名單。**

2026-11-20 建立（使用者只說「製作電子報／EDM 版型產生器」，規格由 Claude 決定、計畫經使用者核准）。本機 port **8902**（`python -m http.server 8902`，`.claude/launch.json` 名稱 `edm-template-maker`）。**2026-11-20 已上線** <https://m255525.github.io/edm-template-maker/>（使用者自己 `gh repo create --push`，Claude 再開 Pages、補 `github-pages` 環境的 master 分支許可，第一次部署就成功）。線上版 `EDM_BASE=https://m255525.github.io/edm-template-maker/ python tools/e2e_edm.py` 2026-11-20 全過。已加進 AI 工具導航（`social` 類；辦訓補助情境「寄招生電子報給舊學員」、會員顧客情境「寄會員電子報」）、創作者小鎮發布塔（接力線 c26）、程式牆與 github-dashboard 的 `REPO_META`。上線改版要升 `service-worker.js` 的 `CACHE_NAME`。

## 登入序號閘門（2026-11-23，比照課程招生海報產生器）
- 序號表：試算表「辦訓相關」（`1oXn9S2SjupP0o9eJrV-4c0f8o_Cs_ejL9CGCIBGT-LE`）分頁 **「電子報 EDM 版型產生器」**（名稱中間有空白，打錯後端回 server_error「找不到分頁」），表頭「序號／開始日期／結束日期」，選填「人數限制」「目前登入人數」「已登入裝置」。
- **沒有自己的 Apps Script**：打訓練證書產生器那支綁定腳本（部署 `AKfycbw2qz…kADHeIl`），請求帶 `sheet:'電子報 EDM 版型產生器'`（`app.js` 的 `LICENSE_SHEET`；驗證、背景重驗、release 都帶）。後端沒改。
- 前端整段複製自招生海報：`#entryGate` 全螢幕擋住、開啟 fail-closed，登入後每 20 分鐘背景重驗（連線失敗／server_error 不上鎖）。localStorage `edmEntrySerial`／`edmEntryClientId`（刻意不用 `edm.` 前綴，⚙ 清除全部資料不會登出）；登出在 ⚙「🔑 登入序號」；上方 `#licTop` 顯示到期日（剩 14 天內 `.soon` 變紅）。閘門畫風改成航空信封（斜紋框＋郵戳）。
- 免費試用序號 `FREE_SERIAL = 'FLf9M6zAX8pe'`（和招生海報同一組字串；本工具分頁那一列 2026-11-23 看過：到 2027/5/17、人數上限 10）。停用改成 `''`，試算表那列一起處理。
- 首訪警語改在第一次解鎖後才跳；分享連結 `#e=` 的人也要登入（閘門下內容仍先套用）。測試掛鉤 `window.__edm.gateOpen`。
- ⚠ 純前端閘門，懂 DevTools 的人可移除遮罩，已知取捨。github-dashboard `LICENSED_REPOS`、AI 工具導航第 6 欄已標需序號。

## 檔案
- `data.js` — 純函式引擎（UMD，`window.EDM`／Node `require`）：積木定義 `BLOCKS`（12 種）、8 組起始版型 `TEMPLATES`、配色、寄信平台合併標籤 `PLATS`、`render(st,{preview})`、`plainText`、`check`（寄前健檢）＋`score`、`addUtm`、`calUrl`（Google 日曆）、`encodeShare/decodeShare`（`#e=`）、`fromCourse`／`parsePosterLink`（帶入課程）、`sanitizeAi`／`newNumbers`。**改了跑 `node tools/test_engine.mjs`**。
- `app.js` — 畫面（狀態 localStorage `edm.` 前綴：state、tpls、open、ai、fs、fold、warnSeen、marquee、mk）。預覽是 `sandbox="allow-same-origin"` 的 iframe，用 `document.write` 重畫（保留捲動），點 `[data-bi]` 打開左邊積木。
- `ai.js` — BYOK 7 家，`callLLM` 複製自 course-poster-maker/ai.js（含 `geminiModelFix`）。AI 只寫主旨 5 選 1＋預覽文字、改寫一塊內文；改寫出現原文沒有的數字用 `newNumbers` 紅字提醒。
- `course-link.js` — 課程專案共用資料層，**正本在 `課程平台/course-link/`，改了跑 `node sync.mjs --write`**（已加進 TARGETS）。這裡只讀 course，不讀學員、不寫回。
- `manual.html` 由 `tools/manual_body.html` 產生：`python tools/build_manual.py`（創作者區塊抓賞鳥地圖手冊）。
- `tools/make_icons.py` 產生航空信封圖示。

## 信件 HTML 的規則（改 render 時不要破壞）
- 只能用 table 排版＋inline style；`<style>` 只放 reset 與 `@media (max-width:620px)` 的 `.col`／`.px`（測試會比對整段內容）。不可用 flex／grid、外部 CSS、script。
- 多欄用 fluid hybrid：`inline-block` 的 `div.col`＋MSO 條件註解 table；外層 `font-size:0`。
- 按鈕：VML `v:roundrect`（Outlook）＋`<!--[if !mso]><!-->` 的 `<a>`。
- 匯出版不可有 `data-bi`；`{名字}` 依平台換成 `*|FNAME|*`／`{{ contact.FIRSTNAME }}`，預覽換成「王小明」，自己寄就拿掉。
- 連結經 `ctx.href`：合併標籤原樣、`javascript:`／`data:`／`vbscript:` 換成 `#`、UTM 開啟才加（Google 日曆連結不加、已有 utm_source 不重複）。
- 沒放圖的主視覺用主色色塊；本機上傳圖（dataURL）只供預覽，健檢標「需處理」，分享連結與我的範本會去掉。

## 健檢
需處理（−15）：沒主旨、沒頁尾、其他平台沒填退訂、data 圖、圖片網址錯、連結空白／格式錯、超過 102KB。注意（−5）：主旨 >40 字寬、2 個以上驚嘆號、全大寫英文、沒預覽文字、垃圾字詞（`SPAM_ZH`／`SPAM_EN` 自訂清單）、缺 alt、http 圖、圖多字少、example.com、頁尾缺單位或聯絡方式。建議：沒開 UTM、頁尾沒寫收信原因、圖文沒放圖、沒有任何連結、自己寄要少量密件副本。

## 測試
- `node tools/test_engine.mjs`（161 項）
- `python tools/e2e_edm.py`（需先開 8902；線上設 `EDM_BASE`）：序號閘門用 `page.route` 假造授權回應（FLf9M6zAX8pe／GOOD 有效、OLD 過期、FULL 額滿、其他查無），不碰真的試算表——空白／查無／過期／額滿擋住、請求帶分頁、免費序號登入、到期日、登入後才跳警語、分享連結也要登入、清除資料不登出、登出送 release、375px 登入頁；套版型與復原、收件匣預覽、點預覽開積木、新增／刪除／復原／上移、手機 375px 多欄疊單欄、健檢點擊跳轉、複製 HTML＝下載 .html（Windows 剪貼簿換行會變 CRLF，比較前統一）、純文字、Gmail 複製、分享連結在新 context 還原、我的範本、課程專案與招生海報連結帶入、重新整理保留、390px 不橫向捲動、沒有 JS 錯誤。

## 標準配備
跑馬燈（共用 Apps Script、滑鼠移入暫停）、使用警語（頁面可見＋首訪跳出）、操作手冊、創作者資訊、PWA（`service-worker.js` 快取名 `edm-template-maker-v2`，只刪自己前綴；上線改版要升版號）、訪客計數器 `page_id=m255525.edmtemplatemaker`、⚙ 常用設定。有登入序號閘門（見上）。

## 畫風
航空信封：牛皮紙點紋底、紅白藍斜紋邊（`--air`）、郵票齒孔版型卡、郵戳標誌、明體標題。和招生海報（切割墊＋CMYK）刻意不同。

## AI 備援
**AI 備援共用檔 `ai-backup.js`**（2026-12-30 加，正本在 `小工具/tool-scaffold/template/`，改正本後跑 `node ai-backup-sync.mjs --write`，不要直接改這份）：攔截送往 6 家 AI 官方網址的請求——停用的舊模型名稱自動換新、額度用完／忙碌／下架時換同一家其他模型（Gemini 都有免費額度的全試，其他家只往更便宜的換）、失敗時丟出中文原因與處理方法；要在其他程式之前載入。
