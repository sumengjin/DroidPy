# DroidPy Android 原生模組遷移工作清單

> 本清單是 Android APK 的實作順序與責任切分。目標是移除主 UI 的 React/TypeScript/HTML/CSS/CodeMirror/Three.js 依賴；只保留真正需要 Web 平台的獨立相容功能。每個模組必須先完成 Kotlin/Compose 替代與資料/行為驗收，才能刪除舊 UI。

## 目前基線（2026-11-28）

- PR #56：Draft / open / unmerged；不合併、不發布。
- 最新分支提交：`c071d0037167a04f47e101a5dccb125a02e707d0`。
- CI Run #1246（`46195218124`）：Python/前端檢查成功、Android 專用無 PWA 過渡資產建置成功、Kotlin JVM 單元測試成功、ARM64 Debug APK 編譯與簽名驗證成功；Release APK 與 GitHub Release skipped。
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
