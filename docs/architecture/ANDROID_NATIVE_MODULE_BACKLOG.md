# DroidPy Android 原生模組遷移工作清單

> 本清單是 Android APK 的實作順序與責任切分。目標是移除主 UI 的 React/TypeScript/HTML/CSS/CodeMirror/Three.js 依賴；只保留真正需要 Web 平台的獨立相容功能。每個模組必須先完成 Kotlin/Compose 替代與資料/行為驗收，才能刪除舊 UI。

## 目前基線（2026-11-29）

- PR #56：Draft / open / unmerged；不合併、不發布。
- 最新已驗證分支提交：`5c751d57aeeaee058044ec722fba83282ae2d9d0`。
- CI Run #1292（`46269441647`）：Python/前端檢查成功、Android ARM64 Kotlin JVM 單元測試成功、Debug APK `assembleDebug` 成功、APK v2 簽名驗證成功、Artifact 上傳成功；Release 工作 skipped。
- ARM64 Debug Artifact：`DroidPy-arm64-debug-1292-a1`（Artifact ID `15312924651`，約 42.6 MB）。
- 此 CI 涵蓋工作區快照讀取器測試、備份讀取器測試，以及 Activity 原生設定狀態保存程式碼的編譯；仍不等同 Android 裝置端 instrumentation 或真機互動驗證。
- Compose 目前仍只透過 `AndroidView` 承載主要 React WebView。Compose 尚未接管可見工作區；不能稱為主 UI 已原生化。
- Android APK 已使用獨立的 `dist-android`，不包含 PWA manifest、Service Worker、Workbox 等資產；這仍是 WebView 過渡 bundle，不是最終原生 UI。

## 現有功能責任盤點

| 功能 | 現有主要來源 | 必須遷移到 Android 的責任 | 保留邊界 / 驗收 |
|---|---|---|---|
| App 根狀態與導航 | `src/App.tsx`、`WorkspaceNavigation.tsx`、`TabletSplitLayout.tsx` | Kotlin StateFlow + Compose 導航/工作區渲染；移除 React 狀態鏡像 | 手機單工作區、平板橫屏雙區、直屏單區、Back、旋轉、IME、視窗縮放；保留可拖曳透明分隔線 |
| 設計系統 | `src/index.css`、`services/themes.ts`、`DroidPyTheme.kt` | Material 3 tokens、原生字體/色彩/尺寸/動效、系統欄與 Insets | 保留主題、透明度與 3D 寫實背景可讀性；不複製網頁 CSS |
| 設定 | `src/components/SettingsWorkspace.tsx`、`src/types/ide.ts`、`src/App.tsx` | Compose Preference-style 分組列表、子頁、原生設定 repository | 先盤點全部設定 key/預設值/依賴副作用；保留主題、語言、編輯器、背景、透明度、執行引擎、套件來源與 Termux 設定 |
| 檔案/歷史/備份 | `src/components/FileExplorer.tsx`、`src/services/scriptBackup.ts`、`src/services/storageManager.ts` | Kotlin repository、SAF、原子寫入、ZIP/JSON 匯入匯出 | 僅顯示正在編輯與歷史檔案；保留既有 localStorage 資料、活動檔案、歷史、備份和外部目錄連結 |
| 編輯器 | `src/components/CodeEditor.tsx`、`CodeEditorSurface.tsx`、`AndroidSymbolBar.tsx`、CodeMirror/Lezer | 原生編輯器核心與 Compose/Android View interop（若有必要，僅作短期底層，不保留 Web UI） | Python 語法高亮、縮排、括號、補全、診斷、游標/選取、撤銷重做、搜尋取代、格式化、符號列滑動、長文件和 IME；等價前不可刪 CodeMirror |
| 終端機 | `src/components/TerminalPanel.tsx`、`src/services/termuxBridge.ts`、`EmbeddedTermuxBridge.kt` | Compose 輸出/輸入呈現、ANSI span、PTY/HTTP bridge 狀態與輸入控制 | 連續 `input()`、stdin、REPL、命令歷史、停止/暫停/恢復、ANSI、繪圖、輸出選取/複製/捲動；不可改壞 Termux process |
| 套件與執行環境 | `src/components/ToolsAndPackages.tsx`、`src/services/termuxBridge.ts`、`src/services/pyodideRuntime.ts`、`EmbeddedTermuxBridge.kt` | 原生套件頁與 Kotlin repository/API | 保留 Termux 官方 APT 預編譯倉庫及 PyPI；檢查 Android ARM64、Python ABI、wheel；Pyodide/WASM 在替代通過前隔離保留 |
| 搜尋/取代 | CodeMirror search + `src/App.tsx` | 原生 Android 搜尋/取代面板與編輯器命令 API | 完整保留已驗收版面、按鈕位置、選項、置中、關閉/返回和結果導航 |
| 日誌 | `src/components/AppExecutionLogModal.tsx`、`src/services/appLogger.ts`、`EmbeddedTermuxBridge.kt` | 原生日誌 repository + Compose Dialog | 使用者已驗收的彈窗尺寸/布局不得擅改；「日誌」名稱；每次啟動清除舊工作階段顯示；保留執行/App/Native 分類、搜尋、錯誤篩選、複製/匯出 |
| 3D 動態背景 | `src/components/DynamicAtmosphere3D.tsx`、Three.js | 原生 GPU/3D 渲染模組（需先做效能原型） | 必須保留寫實 3D、日夜與四季變化、自然效果、透明度；靜態圖/漸層不可作替代 |
| 爬蟲瀏覽器 | `src/components/CrawlerBrowserPanel.tsx`、`MainActivity.buildCrawlerOverlay()` | 保留獨立原生 WebView 與 Kotlin 控制層 | 不改 Cookie/HttpOnly Cookie、headers、UA、storage、session、登入狀態、爬蟲入口與導航 |
| 更新/下載/系統功能 | `src/services/appUpdater.ts`、`MainActivity.NativeDownloadBridge` | Kotlin/Android SDK 原生流程 | Package ID、簽名憑證、更新相容性、HTTPS host allowlist、大小/完整性驗證與安裝權限不得退化 |
| 國際化 | `src/services/i18n.tsx` | Android string resources / locale-aware formatting | 保留繁中、簡中、英文、日文所有現有翻譯內容和動態格式參數 |

## 建議實作順序

### N0 — Native 狀態與資料契約（先做，未完成不得開始刪舊 UI）
- 將工作區、設定、檔案、執行引擎、終端機會話的資料契約定義為 Kotlin immutable models。
- 明確列出現有 localStorage keys：`droidpy_files_v1`、`droidpy_active_file_v1`、`droidpy_editor_history_v1`、`droidpy_settings_v2`、`droidpy_engine_v1`、`droidpy_termux_cfg_v1`、`droidpy_crawler_session_v1`、`droidpy_sandbox_pkgs_v1`。
- 提供只讀匯入、版本化 schema、校驗、原子提交和回復點；不可在首次啟動時直接覆寫舊資料。
- 讓 Compose 成為導航/視窗狀態的唯一 UI 消費者；完成前 React bridge 只作遷移期相容層。

### N1 — 一般設定頁（第一個完整可見功能垂直切片）
- 先只遷移一般偏好設定，不把套件中心、內部儲存、Termux 管理和更新流程混進第一個切片。
- 先建立 setting key 清單、型別、預設值、合法範圍、依賴副作用、重設行為及語言字串對照。
- 使用 Compose 原生分組清單、Switch、單選/選擇器和子頁；所有操作經單一 Kotlin SettingsRepository。
- 舊設定可讀、可匯入、可回復；新舊值逐項比對後才讓 Android 原生設定成為唯一寫入者。
- 驗收主題/語言/字體大小/Tab 寬度/自動換行/符號列/3D 背景模式/背景透明度，並確認切換不影響編輯內容、終端程序和爬蟲 session。
- 通過後只移除一般設定頁對應的 React UI；套件/儲存/Termux 管理仍保持舊入口直到各自遷移。

### N2 — 檔案清單與安全資料儲存
- 建立 Kotlin FileRepository，先讀取既有狀態並校驗，不更改既有路徑或使用者檔案。
- 遷移建立/改名/刪除/選取/歷史/SAF/匯入匯出/備份。
- 以 golden fixtures 驗證舊備份 JSON/ZIP 相容；匯入錯誤必須可回復。
- 通過後再移除 FileExplorer UI 和 JSZip 的 Android 專用用途。

### N3 — 終端機原生呈現與輸入
- 保留 EmbeddedTermuxBridge 作為執行/程序控制底層，先抽出 typed Kotlin API。
- Compose 只接管終端輸出/輸入呈現和互動，不重新實作或替換 Termux runtime。
- 驗收連續 input()、stdin、命令歷史、鍵盤、輸出自動捲動/保留閱讀位置、ANSI、繪圖、停止/暫停/恢復。
- 通過後再移除 TerminalPanel UI。

### N4 — 編輯器核心替換
- 先做原生編輯器技術原型和長文件/輸入法/效能測試；不能只用 BasicTextField 假裝完成 IDE 編輯器。
- 明確決定原生文本核心（Android EditText/自製 Compose editor/可審核的原生 library），禁止以 WebView 包裝 CodeMirror 冒充原生。
- 等價覆蓋 CodeMirror 的功能清單後，才移除 CodeMirror/Lezer 及其 React adapter。

### N5 — 動態背景與其餘 UI
- 先做原生 GPU/3D 效能與耗電原型，保留使用者已要求的寫實效果和時間/季節行為。
- 再遷移搜尋取代、腳本範例、說明、更新、日誌等頁面；日誌彈窗尺寸需保持已驗收值。

## 每個模組的完成閘門

1. Kotlin/Compose 實作和狀態/資料責任明確，沒有重複 UI state owner。
2. 自動測試涵蓋功能、狀態保存、失敗回復、語言、無障礙和手機/平板適配。
3. Android ARM64 Debug APK CI 通過；不執行 Release、不建立 GitHub Release。
4. 手機和平板實機測試：直/橫屏、IME、Back、長按、滑動、拖曳、pointer cancel、背景/前景。
5. Python/Termux、APT/PyPI、檔案備份、Crawler WebView session、APK 更新/簽名均通過回歸。
6. 只有上述項目全通過，才刪除該模組的 React/TypeScript/CSS 舊實作。
7. PR #56 始終保持 Draft；不得合併或發布。

## 明確不做

- 不再為 Android 新增 React/TSX/HTML/CSS UI。
- 不把 Flutter、Dart、Vue、Angular 或 PWA 換成另一套跨平台/網頁 UI 框架。
- 不把 Compose 當成包裝 WebView 的外殼來宣稱原生化。
- 不提前刪除 Python/Termux、APT/PyPI、Pyodide/WASM 相容層或獨立 Crawler WebView。
- 不更改 package ID、簽名金鑰、Termux prefix、使用者工作區和既有備份。


## N1 設定中心：Android 導航與資訊架構規範（使用者確認）

使用者明確要求：設定入口不得「俄羅斯娃娃化」，必須 Android 化。這是硬性設計要求，不是可選美化項目。

### 首頁資訊架構
- 設定首頁是一個單層、可掃讀的分類列表，不以多層卡片包住分類。
- 每個分類列有清楚標題、必要時一行摘要，以及適當的 leading icon / trailing 狀態或 chevron。
- 分類按實際任務分組，建議首層：外觀與背景、編輯器、工作區與操作、Python 與執行環境、套件與儲存、語言與一般、關於與更新。分類名稱最後依現有設定實際內容調整，避免空分類。
- 不在首頁重複呈現每一個細項開關；首頁摘要只呈現有用的目前狀態，例如「深色主題 · 動態背景開啟」。

### 導航深度與頁面規則
- 首頁 → 分類頁為預設最大深度；分類頁內直接呈現該類別所有常用設定。
- 不允許「設定 → 外觀 → 背景 → 動態背景 → 時段」這種為單一開關或簡單選項建立的連續頁面。
- 複雜管理工作（套件管理、內部儲存、Termux 環境、更新細節）才可進入專用管理頁；複雜管理頁內用分段/分組，不再無理由繼續疊子頁。
- 對單純選項使用原生 Switch、Radio/Single choice、Slider、Dropdown/Modal bottom sheet 等合適控件；不可每個設定都導向獨立頁。
- 單一值的選擇可用 Android 原生對話框/選擇器；不要為一個值建立巢狀頁。
- 所有頁面使用原生 top app bar，標題明確；子頁只提供一個一致的 Back 行為，系統 Back、手勢 Back、頂部返回一致。
- 不用 Dialog 疊 Dialog，不用 BottomSheet 疊 Dialog，不用卡片裡再塞卡片；避免不必要的模態層堆疊。
- 手機使用單欄列表；平板寬屏可使用左側分類導覽 + 右側內容的雙欄/列表詳情布局，但不能增加導航層級；平板直屏回到手機單欄模式。

### Android 視覺與互動
- 採用 Material 3 / Android Preference 的資訊層級：標題、摘要、分組標籤、分隔線、觸控列、標準控件。
- 點擊列的整個可操作區域，不要求精準點小圖示；確保觸控目標至少 48dp。
- 選項改變即時更新，必要時顯示簡短 Snackbar；破壞性重設才使用單一確認對話框。
- 設定頁不得套用舊 Web CSS 的圓角卡片牆、網格面板、懸浮工具列或網頁式抽屜導航。
- 不照搬 ChatGPT 或其他產品外觀；遵循 Android 原生設計慣例。
- 保留現有設定值、預設值、語言文字、依賴副作用與儲存 key；改變資訊架構不得破壞使用者設定。

### N1 驗收新增項目
1. 從設定首頁到任一常用設定最多一次分類進入；簡單選項不增加子頁。
2. 常用設定可直接在分類頁調整，沒有一項一頁的導航。
3. 系統 Back、手勢 Back、頂部 Back 行為一致，無多餘歷史堆疊。
4. 手機直橫屏、平板直橫屏均維持清楚層級；寬屏雙欄不變成多層導航。
5. 不出現卡片套卡片、Dialog 套 Dialog、連續多層 bottom sheet。
6. 全部列與控制項觸控目標符合 48dp，TalkBack 語義清楚。
7. 使用者現有設定資料與功能副作用回歸通過。


### N1 實作進度（2026-11-28）
- 新增原生 Compose 設定導航骨架：`android/app/src/main/java/org/droidpy/app/ui/settings/NativeSettingsScreen.kt`。
- 已建立扁平設定分類模型：外觀與背景、編輯器、工作區與操作、Python 與執行環境、套件管理、檔案與儲存、語言與一般、關於 DroidPy。
- 手機使用單欄分類清單，選擇分類後顯示分類內容；系統 Back/頂部返回回到分類首頁。
- 寬屏使用左側分類、右側內容，不增加導航深度。
- 這是 Compose 導航骨架，**尚未接入 MainActivity/設定資料，也尚未替換 React SettingsWorkspace**。下一步需先建立既有設定 key/default/effect 的對照表，實作 SettingsRepository 和第一批真正可用的原生偏好列，再接入原生入口。
- 不得將此骨架標記為設定中心已完成；實機和 CI 驗證仍待完成。


### N1 原生偏好列進度（2026-11-28）
- 新增 `ui/settings/NativeSettingsPreferences.kt`，以 Android Material 3 原生元件呈現已核實的既有偏好欄位。
- 已整理主題（14 種）、介面語言（繁中／簡中／英文／日文）、字體大小（11–22sp）、縮排（2／4）、自動換行、符號快捷列、3D 背景開關、背景效果（auto／petals／snow／rain／starlight）、工作區透明度（0–100%）。
- 預設值與 `src/App.tsx` 的 `DEFAULT_SETTINGS` 對齊：14sp、Tab 4、換行開啟、符號列開啟、dark、zh-TW、3D 背景開啟、auto、透明度 35。
- 本階段仍是可組合的原生偏好 UI 與明確資料模型；尚未接入現有 snapshot/localStorage 寫入與 React 狀態同步，禁止宣稱設定已可持久化或已正式取代舊設定中心。
- 下一階段：以既有 snapshot 為唯一過渡資料來源建立 Kotlin/JS 設定同步契約，完成讀取、寫回、狀態更新和重啟恢復測試後，再將原生設定頁接入主 Activity。


### N1 原生設定入口接線進度（2026-11-28）
- `MainActivity` 的 Compose 根容器現在可在 WebView 上方顯示原生 `NativeSettingsScreen`。
- Android 版的設定入口已改為呼叫 `DroidPyNative.openNativeSettings(settingsJson)`；瀏覽器版仍使用原本網頁設定中心。
- 原生設定控制項透過 `window.__droidpyApplyNativeSettings` 將已核實的偏好欄位回傳給既有 React 設定狀態；沿用原有 IDE snapshot 儲存與重啟恢復流程，沒有建立第二份互相競爭的設定資料庫。
- 手機頂部設定入口及另一個工作區設定入口均已改接原生設定頁。
- 原生頁面已支援分類根頁 Back 關閉、分類內 Back 返回分類清單；設定分類內容可垂直捲動。
- 尚未完成：Android Material 主題與四語系本地化、套件／Termux／檔案管理原生頁、設定變更的端到端自動化測試及真機驗證。舊 React 設定中心仍保留給瀏覽器版與過渡回退，不可提前刪除。


### N0 工作區資料契約第一階段（2026-11-28）
- 新增 `data/files/NativeWorkspaceDataContract.kt`：定義原生 Python 檔案、工作區快照、備份快照及 schema v1 資料模型。
- 加入非破壞性驗證：schema 版本、檔案 ID/名稱、重複 ID、活動檔案參照、歷史檔案參照、備份檔案數量及大小。
- 明確保留 `externalPath`，不把既有外部目錄連結遺失在原生模型中。
- 列出相容性 key：`droidpy_files_v1`、`droidpy_active_file_v1`、`droidpy_editor_history_v1`、`droidpy_script_backups_v1`；Android 私有快照仍是 `filesDir/droidpy_ide_state.json`。
- 新增 `NativeWorkspaceDataContractTest.kt`，覆蓋正常快照、重複 ID、無效活動/歷史參照、不支援 schema、備份數量不符及負數大小。
- **本階段只建立資料契約與驗證，不讀寫、不搬移、不刪除任何既有資料；WebView snapshot/localStorage 仍是現行資料來源。**
- 下一步：建立舊 snapshot / backup fixture，確認欄位、空值、舊版格式及 UTF-8 位元組數計算後，才做唯讀匯入 adapter；通過比對前不得讓原生 repository 寫入或成為唯一資料擁有者。


### N0 工作區資料契約第二階段：舊快照唯讀解析（2026-11-28）
- 新增 `LegacyWorkspaceSnapshotReader.kt`，只解析 Android 私有快照中的 `files`、`activeFileId`、`editorHistoryIds`。
- 逐欄位嚴格檢查型別，不把數字 ID 或非字串內容自動轉成字串；缺少舊版可選的 `updatedAt` 時使用 0 作為「未提供」標記。
- 保留 `externalPath`；不觸碰設定、Termux token、爬蟲 session、套件狀態等其它快照欄位。
- 空白快照/空檔案清單回報為沒有可匯入工作區；JSON 損壞、檔案欄位錯誤、活動檔案/歷史參照錯誤均回報明確失敗，不嘗試修補。
- 備份驗證增加 UTF-8 位元組數精確比對，與舊版 `Blob([content]).size` 的資料量計算保持一致。
- 原始 `droidpy_ide_state.json` 和 localStorage 仍未被此 adapter 寫入；目前沒有切換資料所有權。
- 已增加空白活動檔案參照、備份大小不符等單元測試。此階段後續提交已於 2026-11-29 的 PR CI #1289 通過 Kotlin 原生系統單元測試及 ARM64 Debug APK 建置；Android JSON 解析器仍需在實際 Android instrumentation/裝置環境驗證。
- 下一步：補齊備份 JSON 唯讀解析及舊版 fixture 測試，再評估 Compose 原生檔案頁的只讀展示。原生寫入與刪除仍暫緩。


### N0 備份資料唯讀解析第三階段（2026-11-28）
- 新增 `data/files/LegacyScriptBackupReader.kt`，分開處理兩種不同來源：localStorage 的 `droidpy_script_backups_v1` 備份陣列，以及使用者選取的 JSON 匯入檔。
- 依舊版 `scriptBackup.ts` 核實匯出 envelope：`format: "droidpy-script-backup-v1"`、`exportedAt`、`snapshot`；同時相容舊式根層 `files` / `label` 匯入格式。
- 匯入候選解析沿用舊版可確認的規則：優先 `snapshot.files`，否則根層 `files`；跳過不合格檔案列、檔名去除前後空白、缺少 ID/時間時產生暫時值、標籤回退為「Imported Backup」。這只建立記憶體中的候選資料，**不會建立或寫入備份**。
- 儲存備份解析保留 ID、建立時間、標籤、原因、檔案數、UTF-8 大小、檔案內容與外部路徑；資料不完整或校驗失敗時整批回報錯誤，不把損壞資料偽裝成空清單。
- 舊版原因值 `manual`、`pre-restore`、`import` 已對應 Kotlin enum；未知原因依舊版畫面顯示方式暫以 manual 呈現，但不會回寫或改動原始 JSON。
- **Android JSON parser instrumentation / 實機驗證仍未完成。** 此解析器目前仍是唯讀實作，不可接管正式備份清單、匯入、還原或刪除操作；後續提交已於 2026-11-29 的 PR CI #1289 通過 Kotlin 原生系統單元測試及 ARM64 Debug APK 建置。
- 下一步：建立真實舊版 JSON fixture（繁中內容、各種原因、空白/缺少欄位、根層舊格式、損壞項目），在 Android instrumentation 環境驗證解析器；再建立 Compose 原生檔案/備份唯讀展示原型。寫入、還原、刪除和資料所有權切換仍暫緩。




### N0/N2 驗證狀態更新（2026-11-29）
- PR #56 最新提交：`df79889ddc933415444bc385dc06aedfc1fda9ee`。
- GitHub Actions CI #1289（Run ID `46205856784`）整體成功；Python 語法/單元測試、WebView 過渡資產建置、Termux ARM64 Bootstrap、Kotlin `testDebugUnitTest`、ARM64 Debug APK `assembleDebug`、APK 簽名驗證及 Artifact 上傳均成功。
- ARM64 Debug APK Artifact：`DroidPy-arm64-debug-1289-a1`（約 42.6 MB）。Release APK 編譯與 GitHub Release 均跳過，沒有發布正式版。
- 本輪 CI 已驗證備份標籤 trim 相容性修正及新增 JVM 測試；但尚未完成 Android 實機/Instrumentation JSON parser 驗證，也沒有完成 UI 互動回歸。
- 下一步可開始 Compose 原生檔案／備份唯讀展示，資料來源仍採現有 snapshot 與備份資料，不接管寫入。原生新增、改名、刪除、匯入落盤、還原及資料所有權切換繼續暫緩。

#### 備份解析相容性補強（2026-11-28）
- 重新逐行對照 `scriptBackup.ts` 的 `isBackupSnapshot`：舊版只強制備份 ID、建立時間、標籤、files 陣列，以及每個檔案的 name/content；reason、fileCount、totalBytes、檔案 id/updatedAt 並非該 guard 的必填欄位。
- Kotlin 唯讀讀取器現在對缺少的檔案 ID/時間與備份統計欄位提供記憶體內預設值，不回寫舊資料；不合格的 name/content 仍會拒絕。
- 舊版匯入器不保留 `externalPath`，Kotlin 匯入候選已同步此行為，避免原生匯入與舊版行為不同。
- 修正空檔案備份的資料契約：空備份可作為合法備份，不會因不存在 active file 而被誤拒。
- 新增 `LegacyScriptBackupReaderTest.kt` fixtures，覆蓋缺少可選欄位、繁體中文、三種備份原因、排序、損壞根節點、匯出 envelope、舊式根層匯入、無效列略過與空白檔名拒絕。
- JVM 測試使用 `org.json` 測試依賴；這可驗證解析邏輯，但仍不等同於 Android 裝置端 instrumentation / 實機驗證。
- **2026-11-29 PR CI #1289 已完成且成功**：`testDebugUnitTest`、ARM64 `assembleDebug`、APK 簽名驗證與 Artifact 上傳均成功；Release APK 與 GitHub Release 依 PR 流程跳過。這是 JVM 單元測試及 CI 建置結果，仍不等同 Android 實機/Instrumentation 驗證。PR #56 維持 Draft。


### N0/N1 驗證狀態更新（2026-11-29，CI #1292）
- PR #56 最新已驗證提交：`5c751d57aeeaee058044ec722fba83282ae2d9d0`；PR 維持 Draft / open / unmerged。
- Workflow Run #1292（Run ID `46269441647`）三個工作結果：Python／網頁建置 success；Android ARM64 APK job success；GitHub Release job skipped。
- Android job 實際執行 `gradle testDebugUnitTest` 與 `gradle assembleDebug`，兩者均回報 BUILD SUCCESSFUL；APK v2 簽章驗證通過，Artifact 已上傳。
- 測試版套件 ID 保持 `org.droidpy.app.beta`，CI 驗證其使用受保護的穩定簽名憑證；此流程未建立正式 Release。
- `MainActivity` 已補上原生設定頁開啟狀態與偏好值的 Activity saved-state 保存／恢復，涵蓋旋轉或 Activity recreation；目前只有編譯驗證，尚無專項 lifecycle instrumentation 測試。
- 工作區與備份讀取器的 JVM fixtures 已納入 CI。Android 平台實際 `org.json` parser 的 instrumentation 驗證仍未完成。

### N0 下一步：原生檔案／備份唯讀展示的資料橋接（尚未實作）
- 現有資料所有權仍屬 WebView 中的 React 狀態與 localStorage；Android 私有 snapshot 是既有恢復鏡像，不得視為原生 UI 可任意讀寫的 repository。
- 不可用 `NativeDownloadBridge.readPersistedState()` 當作純讀取 API：當私有 snapshot 不存在且有儲存權限時，它會從外部備份複製資料回私有目錄，具有寫入副作用。
- 原生檔案頁的第一個資料入口應由目前 WebView 的即時記憶體狀態提供：`files`、`activeFileId`、`editorHistoryIds`；備份清單則由既有 `listScriptBackups()` 提供。由 JS 明確呼叫唯讀 bridge 傳送 JSON，Kotlin 僅解析、驗證及顯示。
- 傳輸模型必須明確標示為 read-only；不可在這一階段加入建立、改名、刪除、匯入落盤、還原、備份刪除或 snapshot 寫入 API。
- 若 localStorage 備份資料損壞，必須保留「讀取失敗」狀態，不得把錯誤降級成「沒有備份」；現有 `listScriptBackups()` 會將損壞資料降級為空陣列，因此需另外增加不寫入的 strict-read 結果 API，避免原生畫面誤報。
- 驗收順序：JS bridge payload fixture → Kotlin data contract validation → Compose 唯讀檔案／歷史／備份清單 → Android instrumentation → 真機旋轉、返回、長清單與大型內容測試。上述通過前，舊 FileExplorer 與 React 資料來源全部保留。


### N1 原生設定逐項有效性稽核（2026-11-29）
- 已逐項追蹤目前原生偏好模型與 React 現有設定狀態之間的資料流。以下十一項目前都有完整的 UI → Kotlin state → JS bridge → `handleUpdateSettings` → 原有設定持久化／功能消費路徑：
  - `fontSize`：傳入 CodeEditor，動態重設字體大小。
  - `tabSize`：傳入 CodeEditor 的 indentUnit，也同步影響符號列縮排。
  - `wordWrap`：透過 CodeMirror wrap compartment 即時切換。
  - `showSymbolBar`：控制編輯器符號列顯示。
  - `theme`：同步 Compose Material 3 主題、Web 編輯器色彩及語法高亮。
  - `locale`：同步原生設定字串、React I18nProvider 與文件語言。
  - `enable3dBg`：控制動態背景啟用及工作區背景樣式。
  - `atmosphere3dMode`：傳入 DynamicAtmosphere3D，支援 auto／petals／snow／rain／starlight。
  - `workspaceTransparency`：映射工作區表面 alpha，0 為不透明、100 為完全透明。
  - `autoUpdatePackages`：沿用既有偏好儲存；啟動自動更新流程在下次啟動時讀取此值。
  - `pipTrustedHostEmergency`：沿用既有 pip 命令組裝流程；僅在使用者明確開啟時加入 trusted-host 參數。此選項會降低主機憑證驗證保護，預設關閉。
- 找到一個實際觸控問題：SwitchPreference 只有右側 Switch 本體可切換，點擊標題或摘要不會觸發。已改為整列使用 Compose `toggleable(Role.Switch)`，Switch 本體只顯示狀態，避免重複點擊處理。
- 移除繁體中文字串表中重複的 `current` key。
- 擴充 `check-native-android-project.mjs`：檢查九個欄位的原生模型、橋接序列化、既有設定狀態與功能消費端；檢查 14 個可選主題皆有 Compose palette、四種語言均有對應設定；並保護 Switch 整列觸控行為。
- **尚未可列為完成的項目：**
  - Python、套件管理分類現在已有自動更新與 pip 緊急信任主機兩個真實開關，但 Python 執行環境／套件管理器本身仍只是資訊列，尚未接上原有管理操作；不能把它們視為已完成的管理頁。檔案與儲存、關於分類也仍是佔位說明。
  - 舊設定工作區中的「重設工作區」、App 更新入口與 APK 更新管理尚未遷入原生設定頁。
- `EditorSettings` 中的 `androidStoragePermission` 目前只在預設物件出現，實際權限由 Android bridge 即時查詢；`cleanTextMode` 在此分支只有型別宣告，沒有有效消費端，因此不能當成已可用的原生偏好。`enableSandboxAddon` 目前用來限制 Pyodide 瀏覽器沙盒，不應在 Android 原生設定中假裝成 Termux 開關。
  - 舊設定工作區的其他 Python／套件管理操作仍需逐項遷移，不能只因新增兩個偏好開關就宣稱整個管理頁完成。
  - 上述缺項必須先接上既有功能與安全邊界，再逐項驗收；不得以靜態文字或無效按鈕冒充功能。
- 本次 Switch 整列觸控修正與設定稽核腳本已提交，等待最新 PR CI；CI 靜態檢查通過仍不等於 Android 真機互動測試。語言切換已有使用者實際確認通過的紀錄。

### N2 原生工作區 Repository 第一階段（2026-11-29）
- 新增 `data/files/NativeWorkspaceRepository.kt`，將既有 Android 私有快照的唯讀讀取責任集中到 Kotlin repository。
- 提供明確結果：Missing、Ready、Invalid、Unavailable；損壞 JSON 不會被誤判成空工作區，也不會自動修復或覆寫來源。
- 提供 active file 與 editor history 的型別化查找；保留原始檔案順序與 `externalPath`。
- 新增單元測試：有效快照讀取且來源 bytes 不變、缺少檔案不會被建立、損壞 JSON 明確回報、活動檔案/歷史查找不重排資料。
- **本階段仍為唯讀資料層，尚未接管檔案新增/編輯/刪除或成為資料唯一擁有者；舊 WebView snapshot/localStorage 繼續保持唯一寫入來源。**
- 下一步：以真實 snapshot fixture 建立原生工作區檔案清單唯讀畫面，從既有檔案入口接入；完成資料一致性、手機/平板與返回流程測試後，再開始原生編輯/寫入交易。

### N2 原生工作區檔案清單（2026-11-29）
- 新增 `NativeWorkspaceFilesScreen.kt`，使用 Compose 原生 Android 介面呈現專案快照中的檔案清單、活動檔案與編輯歷史。
- 在設定的「工作區與操作」分類增加單一入口，沿用既有設定分類，不新增多層巢狀設定頁。
- 主畫面以最近保存的 `droidpy_ide_state.json` 為資料來源，讀取放在 IO dispatcher；提供手動重新整理與 Android 返回鍵。
- 繁中、簡中、英文、日文均補齊畫面文字。
- 明確標示唯讀預覽；不提供新增、改名、刪除或編輯操作，不把快照讀取誤當成即時同步。若沒有快照或資料損壞，顯示明確狀態且不建立空資料覆蓋原檔。
- 下一步：CI 驗證 Compose 編譯及 Kotlin 測試；再檢查快照保存時機、讀取資料與主編輯器的一致性。通過後才考慮原生選檔與寫入流程。

### N2 原生工作區檔案選取與唯讀預覽（2026-11-29）
- 原生檔案清單中的每一列現在可點選；選取只改變 Compose 畫面內的暫時選取狀態，不會更改 `activeFileId`、編輯歷史、snapshot 或 localStorage。
- 新增目前選取檔案的唯讀程式碼預覽，使用等寬字體並限制預覽行數，避免大型檔案把整個清單撐開。
- 保留「目前活動檔案」標記，並以獨立選取狀態呈現目前預覽項目，避免把瀏覽選取誤當成切換活動檔案。
- 繁中、簡中、英文、日文新增預覽標題。
- 下一步：檢查真實 snapshot 即時性與來源一致性，再設計明確的活動檔案切換 bridge；在 JS 即時狀態同步及寫入交易/回復機制完成前，不開放原生編輯與檔案變更。


### N2 原生工作區即時唯讀同步（2026-11-29）
- `NativeDownloadBridge.syncNativeWorkspaceSnapshot` 新增有大小上限（8 MiB）的唯讀資料入口；只更新 Activity 內存中的 Compose state，不寫入快照檔、不改變 WebView 狀態。
- React `flushNativeStateNow` 將同一份目前記憶體狀態 JSON 同步給原生畫面，同時保留既有 `writePersistedState` 延遲持久化路徑。
- `NativeWorkspaceRepository.loadJson` 對即時 JSON 使用既有嚴格 `LegacyWorkspaceSnapshotReader` 驗證；解析錯誤仍顯示 Invalid，不會回退成空清單。
- 原生工作區頁優先使用最新即時鏡像；在尚未收到 JS 同步前才讀取既有磁碟快照。此通道仍是唯讀，React 仍是唯一資料擁有者。
- 尚待 CI、Android WebView/Compose 生命週期及大檔案測試；目前沒有原生活動檔案切換或寫入 API。


### N3 原生活動檔案切換請求（2026-11-29）
- 原生檔案預覽提供「在編輯器中開啟」動作；Kotlin 透過 WebView CustomEvent 發出 fileId/requestId，不直接修改工作區資料。
- React 收到請求後，先用最新 filesRef 驗證檔案 ID；不存在即回報失敗，存在才更新 activeFileId 並切到編輯器分頁。
- React 將成功/失敗回覆送回 Kotlin；只有成功回覆且 ID 有效時才關閉原生管理頁，避免錯誤切換造成假成功。
- 此版本不新增檔案內容寫入、刪除或重命名 API；React 仍是唯一工作區資料擁有者。尚待 CI 與裝置端 WebView/Compose 交互驗證。


### N4 原生編輯器技術原型（2026-11-29）
- 新增獨立 Compose 原生文字編輯原型，從即時工作區 snapshot 取得檔案內容，使用 Android 原生多行文字輸入與等寬字體。
- 建立記憶體內 draft model：保留來源內容、檔案 ID/名稱/來源時間、目前草稿，提供 dirty、行數、字元數與來源一致性判斷。
- 原型支援編輯草稿、修改狀態提示及離開前確認放棄；沒有接入保存、檔案覆寫或 React 狀態修改，避免尚未驗證的寫入路徑損壞使用者資料。
- 原型入口與正式「在編輯器中開啟」分開，明確標示為試作，不取代既有 IDE 編輯器。
- 下一步先做輸入法/長文件/手機平板效能與游標行為驗證，再設計具版本比對、原子保存、失敗回滾的寫入交易；目前仍不可宣稱原生編輯器已可正式使用。


### N5 原生編輯器安全保存閘門（2026-11-29）
- 新增純 Kotlin NativeEditorSaveContract，只評估草稿是否有資格進入保存交易；此類別本身不寫入磁碟、不修改 React 工作區，也不改動來源檔案。
- 保存前必須以檔案 ID 找到唯一來源，並同時比對名稱、原始內容與來源 updatedAt；檔案不存在回報 Missing，重複 ID 或來源版本已變更回報 Conflict。
- 未修改草稿回報 Unchanged，不產生無意義寫入；有效草稿才建立 Ready 候選，保留檔案 ID、名稱與 externalPath，並確保新 updatedAt 嚴格遞增。
- 對空白/過長 ID、無效時間、超過 2 MiB UTF-8 內容及時間戳溢位採拒絕策略，不嘗試截斷或自動修補。
- 新增 NativeEditorSaveContractTest.kt，覆蓋正常候選、時間戳遞增、來源不存在、內容/名稱/版本衝突、重複 ID、未修改草稿、UTF-8 超限及無效請求。
- **目前只完成保存前的純邏輯閘門與 JVM 測試；尚未接上 WebView/React 寫入 bridge、localStorage、原子 snapshot 持久化或 Compose 保存按鈕。** 在端到端交易、失敗回滾及 CI/實機驗證完成前，原生編輯器仍保持不可保存。
- 下一步：設計 requestId/來源版本/草稿內容的雙向 bridge；React 必須再次對最新 filesRef 做同樣的來源比對，並作為唯一寫入者。持久化確認成功後才回報 Kotlin 成功；失敗或衝突時保留原草稿，絕不覆蓋新版本。


### N6 原生編輯器端到端安全保存（2026-11-29）
- 原生 Compose 編輯器新增保存動作、保存中/成功/衝突/檔案不存在/限制拒絕/失敗狀態；只有草稿有修改且沒有進行中的請求時才可點擊保存。
- Kotlin 以 requestId 將檔案 ID、名稱、來源 updatedAt、原始內容及草稿內容送入 WebView CustomEvent；所有字串由 JSONObject 安全序列化。原生收到回覆時只接受目前 pending requestId，避免舊回覆污染新操作。
- React 是唯一工作區邏輯擁有者：以最新 filesRef 驗證唯一檔案 ID，重新比對檔名、時間戳及原始內容；對缺失/重複 ID、版本衝突、非安全整數時間戳及超過 2 MiB UTF-8 的內容拒絕保存。
- React 先建立完整最新工作區 snapshot，再呼叫 Kotlin 同步持久化接口。Kotlin 將寫入排入與既有 snapshot 相同的單執行緒 I/O 佇列，寫入暫存檔並 fsync，最後以 OS rename 原子替換 app-private snapshot；只有回傳成功後 React 才更新 filesRef/React state 並回覆 saved。
- 保存成功會推進檔案 updatedAt、更新本地 files 快取及原生即時 snapshot；Compose 草稿以新時間戳和目前內容更新 baseline，dirty 狀態清除。衝突/失敗時不修改 React 檔案，原生草稿保留。
- 增加 markSaved 單元測試與原生保存流程靜態 CI 守門，四種原生語言均補齊保存狀態與錯誤訊息。
- 限制與待驗證：目前保存的是 DroidPy 工作區內的檔案內容；不會直接寫回 externalPath 指向的共享儲存檔案。端到端 Android WebView bridge、同步 I/O、原子替換與快速重複操作仍需真機驗證；在驗證前不宣稱外部檔案已同步保存。
- 下一步：補上頁面重載/程序中斷後的 pending request 恢復與保存結果/快照一致性檢查，再於真機測試中文輸入法、長文件、連續編輯、衝突注入及程序中斷；通過後才考慮移除「原型」標記及逐步替換舊編輯器。


### N7 原生編輯器保存結果核對（2026-11-29）
- 新增 `NativeEditorSaveRecovery` 純邏輯判斷器；只讀取既有 `NativeWorkspaceRepository` 結果，不會自行重試、覆寫或修補工作區。
- 保存回覆遺失或超時後，Activity 會以 requestId 綁定原始草稿，重新讀取 Android 私有 `droidpy_ide_state.json`，再核對檔案 ID、名稱、原始內容、草稿內容與 updatedAt。
- 只有檔案內容完全等於送出的草稿，且 updatedAt 嚴格晚於原始版本，才確認為已保存並推進原生草稿 baseline。
- 若快照仍是原始版本，標記保存未確認／失敗並保留 dirty 草稿；若檔案刪除或出現第三方內容／名稱變更，分別回報 missing 或 conflict。
- WebView 重新載入後 React 再次同步工作區時，也會觸發對磁碟快照的唯讀核對；避免只依賴可能尚未恢復完成的 localStorage 即時鏡像。
- 新增 JVM 測試覆蓋保存回覆遺失、未提交、衝突、改名、刪除及損壞／缺失快照；靜態 CI 守門同步要求 recovery source 與測試存在。
- 限制：目前 requestId 與草稿仍保存在 Activity 記憶體中；若 Android 作業系統直接終止整個程序，尚未能自動還原未保存草稿。這次完成的是 WebView reload／保存回覆遺失後的結果核對，不宣稱已完成程序死亡恢復。
- 外部 `externalPath` 仍未寫回；本保存流程只更新 DroidPy 私有工作區快照。下一步先檢查外部儲存 bridge 的實際路徑語義與權限，再設計安全寫回，不能把普通路徑和 SAF content URI 混為一談。


### N8 原生編輯器程序重建草稿恢復（2026-11-29）
- 新增 `NativeEditorDraftStore`，將未保存草稿保存在 Android 私有 `filesDir/native_editor_draft_v1.bin`，與 React 所有的工作區快照分離；它不是第二個工作區資料來源。
- 草稿以有版本標記的二進位格式保存，UTF-8 長度前綴、嚴格解碼、檔案大小與欄位大小上限；先寫暫存檔、flush/fsync，再以 `ATOMIC_MOVE` 替換。損壞或無法讀取的 journal 不會被當成空草稿或自動刪除。
- 編輯停止輸入 350ms 後寫入 journal；點擊保存時先在同一串行 I/O executor 中完成 journal 寫入，再派送 React 保存請求，確保工作區快照提交前已留下可恢復版本。
- Activity 啟動時讀取 journal，並對照工作區快照：已提交內容則恢復為乾淨草稿並清除 journal；尚未提交則恢復 dirty 草稿；來源衝突或原檔缺失時仍保留草稿並顯示相應狀態；快照無法驗證時不會丟棄草稿。
- 確認保存成功或使用者明確放棄變更後才清除 journal；四種語言加入恢復狀態文案。
- 新增 JVM 測試涵蓋保存／讀取、乾淨草稿清除、明確刪除、損壞檔案與超大草稿拒絕；CI 靜態檢查要求 journal、Activity 接線、Compose 變更同步和測試存在。
- 邊界：350ms 防抖期間若程序被強制終止，最後一小段尚未寫入 journal 的輸入仍可能遺失；保存按鈕會先強制寫 journal。此機制針對 Android 正常程序重建／系統回收，不保證使用者清除資料或儲存媒體故障後恢復。
- 外部 `externalPath` 寫回尚未實作；仍只保存 DroidPy 私有工作區快照，不會默默改寫共享儲存檔案。


### N9 原生編輯器背景切換草稿檢查點（2026-11-29）
- Compose 每次文字變更後立即將最新 draft 發佈到 Activity 記憶體；磁碟 journal 仍採 350ms 防抖，避免每個輸入字元都觸發同步落盤。
- Activity 在 `onPause` 將最新記憶體 draft 排入同一串行 I/O executor，讓切換應用程式、螢幕鎖定或 Activity 進入背景時，不必等待尚未到期的防抖計時。
- 保存成功回覆會同步推進 Activity 內存 draft baseline；避免稍後 `onPause` 將已保存的舊 dirty 草稿重新寫回恢復 journal。
- 使用者明確放棄或關閉編輯器時清空 Activity 暫存引用並刪除 journal；未保存內容仍遵守既有確認流程。
- CI 靜態檢查新增對立即內存同步、背景 checkpoint、保存 baseline 推進的守門。
- 邊界：Android 強制停止、斷電或程序被直接殺死而沒有執行 `onPause` 時，仍依賴最近一次 350ms journal；正式保存按鈕仍會先同步寫入 journal。


### N10 原生 Termux 終端機第一階段（2026-11-29）
- 歷史階段：此處記錄第一版 HTTP 串流原生終端；目前已由 N11 的真正 PTY + Termux TerminalView 取代，以下內容只保留當時的實作背景，不代表現行原生終端能力。
- 新增 Compose 原生終端機畫面，從原生設定「工作區與操作」分類提供直接入口；不再要求使用者依賴 WebView 終端機 UI 才能操作 Termux。
- 指令執行沿用既有 EmbeddedTermuxBridge 的 /shell-stream，以 NDJSON 逐段顯示 stdout 並讀取完成事件/退出碼；沒有另建 Python 執行程序或改變現有 workspace staging。
- 執行中輸入沿用 /stdin；停止、暫停、繼續分別呼叫既有 /stop、/pause、/resume，與原生及舊 UI 共用同一個 active process 鎖及生命週期。
- 所有請求使用既有 loopback bridge token；終端輸出保留最近 90,000 字元，避免長時間輸出造成 UI 記憶體無限制增長。
- 新增 CI 靜態守門，要求原生入口、橋接路由、token 驗證、NDJSON 事件處理、程序控制端點與輸出上限存在。
- 限制：目前是原生單命令終端介面，不包含完整 VT/ANSI 終端模擬器、PTY、互動式全螢幕 TUI、方向鍵/控制字元、工作階段分頁或終端歷史；互動式 Python REPL 等需要更完整 PTY 支援的程式不能視為已完整支援。原有 WebView 終端機保持不動。
- 尚待 CI Kotlin 編譯、Android 裝置端連續輸出/互動輸入/停止與暫停恢復驗證；在真機驗證前不宣稱正式終端體驗已完成。


### N11 原生 PTY 終端核心（2026-11-29）— 原始碼核對修正（2026-12-02）
- 先前紀錄描述 Termux terminal-view / terminal-emulator 0.118.0、JNI TerminalSession 與完整原生 VT 畫面；重新核對目前受版本控制的 Android 專案後，**找不到相應依賴、TerminalView 或 TerminalSession 類別**，因此該紀錄不得視為已實作或已驗收。
- 目前可核實的互動輸入路徑是 EmbeddedTermuxBridge：/run-stream 會用 Python pty.spawn 為 DroidPy 專案腳本建立 PTY；/stdin 將文字加換行送入目前程序；/stop、/pause、/resume 控制同一個 active process。
- /shell-stream 是一般 shell 子程序的 NDJSON 輸出串流，不等於完整 VT/ANSI 終端模擬器；不能據此宣稱支援 vim/less、方向鍵控制序列、全螢幕 TUI 或原生 TerminalView。
- 真正的 Termux TerminalView/JNI 終端核心仍列為未完成工作；在加入實際依賴、原生 session 管理及 Android 11/13 真機驗證前，不得宣稱 N11 完成。


## 2026-12-02 — Compose 原生導航互動接管（第一個 UI 狀態切片）

- Compose 原生底部導覽列現在同時覆蓋手機與平板直屏；平板橫屏仍使用頂部原生工具列，不改變既有雙欄工作區。
- 原生導覽點擊會先提交 Kotlin WorkspaceNavigationState，Compose 即時更新目前選取項目，再以事件通知過渡期 React 工作區切換內容。React 回傳相同目的地時 reducer 保持冪等，不重複新增 Back 歷史。
- 平板橫屏導覽只更新 tablet pane，不污染手機 Back 歷史；手機和平板直屏導覽則保留手機單欄 Back 歷史。
- 一般檔案入口先更新原生目的地，再開啟原生檔案 overlay；返回仍由 Kotlin reducer 決定。
- 新增 JVM 測試覆蓋平板目的地隔離及重複選取冪等性。
- **範圍限制：** 這是原生導航狀態/導覽列接管，不代表編輯器、終端機或檔案內容已完成原生化；工作區內容仍由舊 UI 過渡層呈現。下一切片繼續遷移終端機原生呈現與 stdin bridge，並保持 Termux 執行程序不變。

## 2026-12-02 — Compose 原生終端機 UI 第一階段

- 新增 NativeTerminalProtocol.kt，將 /shell-stream 的 NDJSON stdout / done 事件轉成純 Kotlin 型別，並加入繁體中文輸出、結束碼、未知事件與損壞資料測試。
- 新增 NativeTerminalController.kt，使用既有 per-install bridge token 與 loopback endpoint，呼叫 /shell-stream、/stdin、/stop、/pause、/resume；不建立第二個 Python 執行程序管理器，也不更動 Termux usr/、py_user/、套件或工作區資料。
- 新增 NativeTermuxConsoleScreen.kt，以 Compose 原生文字輸入列、輸出區和執行控制呈現終端；輸入欄使用 Android IME，執行中的輸入送至既有 /stdin，閒置時輸入作為 Termux shell 指令。
- 手機與平板直屏的「終端」目的地改由 Compose 呈現；平板橫屏暫時保留舊工作區雙欄終端，避免破壞編輯器/終端分割比例與操作。
- 輸出保留最近 90,000 字元；此階段會剝除 ANSI escape sequences，屬於原生文字終端介面，不是完整 VT 模擬器，尚不支援全螢幕 TUI、原始方向鍵控制或多工作階段。
- Controller 在 App process 內保留，切換工作區目的地不會因 Compose 畫面卸載而取消串流；程序重啟後輸出畫面狀態不保證恢復。底層執行程序仍由既有 Bridge 管理。
- 待驗收：Kotlin/JVM 測試、ARM64 Debug APK CI；Android 11/13 實機測試指令執行、input() 數字/英文字輸入、停止/暫停/恢復、IME 遮擋與手機/平板方向切換。CI 通過不等於實機通過。
