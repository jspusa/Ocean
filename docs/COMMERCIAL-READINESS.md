# 商用授權與素材來源紀錄

2026-12-11 依 `56aad422` 的發布內容更新素材清單，核對金目鱸與岩石的上游授權，以及海龜色圖的製作紀錄。遊戲首頁的「關於這片海」可查看作者與來源。2026-10-23 的專案授權與包裝稽核以 `cb65e02` 為基線，尚缺的發售證據列於文末。

現有 [LICENSE](../LICENSE) 是 MIT，明文允許使用、修改、發布、再授權及銷售副本。散布本作或其重要部分時，必須保留其中的版權及許可文字。[CREDITS](../CREDITS.md) 另明示原創程式、程序幾何、貼圖與音樂按該授權提供。這些是目前可用的商用許可依據；授權中的免保證條款仍適用。

## 已能在版本庫核對的來源

| 發布內容 | 可核對的建立方式與證據 | 授權／來源界線 |
| --- | --- | --- |
| 遊戲程式、介面、故事、存檔與即時著色器 | `src/`、`CREDITS.md`、`LICENSE` | 本庫以 MIT 提供，瀏覽器從遊戲的發布包載入程式 |
| 程序地形、珊瑚、動物與船 | `src/world.js`、`reef_detail.js`、`individuals.js`、`reef_fauna.js`、各生物模組與場景建置工具 | 自製幾何可追溯到庫內的產生器 |
| 金目鱸的模型、貼圖及其圖鑑渲染 | Microsoft 的 BarramundiFish，經 Khronos glTF Sample Assets 提供，固定上游提交、授權與轉換紀錄見[素材聲明](../assets/barramundi/LICENSE.md) | 與模型直接相關的檔案為 CC0-1.0，Khronos 的上游說明文件有獨立授權 |
| 沙、珊瑚、龜殼的程序貼圖與光紋 | `make_textures.py`、對應的 `assets/*_diff.jpg`、`*_nor_gl.jpg` 與 `caustics.jpg` | 來源為庫內的程序產生器 |
| 岩石色圖與法線圖 | Poly Haven 的 Rock Boulder Dry，攝影 Dimitrios Savva，處理 Rico Cilliers。對應檔案與雜湊見[素材聲明](../assets/rock-surface/LICENSE.md) | CC0-1.0 |
| 海龜色圖 | 供相容使用的 [v0.18.45 皮膚](parity/TURTLE-SKIN-v01845.md) 及目前的 [v0.18.50 全身色圖](parity/TURTLE-ATLAS-v01850-SOURCE.md) | 資料來源為本專案以 imagegen 製作的圖像，全身色圖保有提示詞、原圖及輸出雜湊 |
| 融合珊瑚資料 | `tools/sculpt_coral.py` → `assets/coral_forms.json` | 原始場函數、亂數種子及等值面產生方式可讀；未附外部掃描資料 |
| 圖鑑影像與後備圖 | `assets/guide_*.jpg`、`tests/parity/*guide*`／模型渲染工具、各物種模組的 SVG 後備圖 | `CREDITS.md` 記錄 JPEG 由本作模型的 WebGL 棚景製作；SVG 定義在本庫。這是來源紀錄，尚未逐張獨立重製或做影像權利鑑識 |
| 雙軌音樂 | `compose_music.py`、`music/score.json` → `shallows.mp3`／`blue_silence.mp3` | 可見樂句、合成器、效果與固定種子；作者紀錄聲明不含第三方錄音、soundfont 或任天堂旋律。未做獨立音樂相似性審查 |
| 呼吸、氣泡、鯨鳴感回聲等音效 | `src/audio.js` 的 Web Audio 合成 | 本庫即時合成；未發現隨包附帶的第三方生物錄音 |
| 字型 | `src/style.css` 等樣式使用系統字型 | 稽核時沒有 `.ttf`、`.otf`、`.woff` 或 `.woff2` 字型檔；不因 CSS 列出字型名稱取得另行散布該字型的權利 |
| 生物與原作功能參考連結 | `docs/parity/*REFERENCE.md`、物種條目的 `source`／`sources` | 參考網站的文字、照片、商標及其他內容仍有各自權利；連結與形態研究不等於可把網站照片下載後加入商品 |

選用的雙人同游後端使用 Node.js 與 MIT 授權的 `ws` 套件。部署版本由 [server/package-lock.json](../server/package-lock.json) 固定。若發行含該套件的伺服器包或容器，應保留套件隨附的 `node_modules/ws/LICENSE`。

基本網站建置使用 Node.js／Python 標準函式庫。重製貼圖、音樂或珊瑚的選用工具會使用 NumPy、SciPy、Pillow、scikit-image、SoundFile 與 ffmpeg。這些套件或執行檔沒有隨網頁載入。若日後另售含工具或執行環境的套件，應依實際附帶版本保留其授權，不把本庫 MIT 當成第三方工具的授權。

## 散布包裝與發布證據

0.18 的建置已把既有 `LICENSE` 完整原文放入 `index.html`／`standalone.html` 註解，完整性清單也記錄 `LICENSE`。`commercial-packaging.cjs` 驗證兩種散布成品與授權檔雜湊，避免單檔被單獨轉交後遺失授權；沒有改寫版權人或另創授權。

[0.18 報告](TEST_REPORT-v018.md) 記錄新魚與包裝檢查，新增 SVG 的原創來源聲明見 [CREDITS](../CREDITS.md)；[0.18.1](TEST_REPORT-v0181.md) 及 [0.18.2](TEST_REPORT-v0182.md) 記錄後續 CPU／GPU 優化、完整內容畫面對照及包裝回歸。CPU 隔離量測、SwiftShader 相對 GPU 計時與觸控模擬各有明示界線，不能作為實體裝置 FPS、耗電或完整真人遊玩驗收。

新模型、文字或音樂應在 `CREDITS.md` 留下自己的來源與產生方式，並隨本庫保留原始碼；加入任何外部資產前，先記錄來源網址、作者、具體授權版本與必要標示。歷史發行 ZIP 保留原樣，不表示其中每一項檔案已完成獨立權利查驗。

## 對外發布與商品描述

- 本作對外名稱是「重返蔚藍／Return to the Blue」。Nintendo、Wii、Endless Ocean／FOREVER BLUE 是功能研究對象，不能用本庫 MIT 宣稱取得其名稱、商標、模型、音樂或原作故事的使用許可。
- 當前文件仍列有完整多人、內容覆蓋、實體裝置與真人全流程驗收缺口；商品頁只可描述已實作且驗證的功能，不把「持續追求 feature parity」寫成「已完整等效」。見 [功能追蹤](../FEATURE_PARITY.md) 與 [發布清單](../RELEASE_CHECKLIST.md)。
- 原稽核基線只讀取同站資源。0.18.21 增加可選的匿名同游連線：主動建房／申請才傳送暫時名稱、位置、方向、工具狀態及預設訊息；不傳照片、個人存檔或任務。端點由部署設定指定，公開版尚未設定，未設定時沒有連線；本機 loopback 使用同主機 8787。房間憑證僅存頁面記憶體。0.18.22 的自有 Node 服務可由營運者明確啟用 SQLite，保存短期房間名稱、資格摘要、設定與截止時間；不存明文憑證、姿態歷史、照片或個人航程。未啟用仍為記憶體模式，公網服務尚未提供。沒有帳號、支付、廣告或分析服務。正式提供公網服務前仍須核對服務方的資料處理、保留與營運政策。

GitHub Pages 的 [官方使用限制](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)（本次重新查閱）指出，它不供用作經營網店、主要促成商業交易或商用 SaaS 的免費代管。本作目前的免費靜態展示沒有收款流程；若要經營付費網頁服務或交易網站，仍須選擇符合用途的商店／代管與交付方式。MIT 的銷售許可不會變更代管平台的使用條款。

## 尚缺的外部證據

版本庫沒有個別貢獻者的權利歸屬／移轉文件、品牌核名結果、獨立美術／音樂權利審查或實體裝置發售驗收結果。這些項目未能從程式碼自行補造。對現有 MIT 授權可作事實陳述；目前不能據此聲稱「全部權利已獨立審核」或「已通過所有付費發售條件」。

這些證據缺口不改寫既有 MIT 許可；程式優化、合併與免費試玩版發布可持續進行。實際採用的商店、付費代管及營運條件，應依選定的交付方式另行確認。
