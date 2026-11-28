# DroidPy Android 網頁技術退場矩陣

> 目標：Android APK 不再以網頁 UI 技術作為主架構。此文件區分真正必要的相容執行時與可由 Android 原生功能取代的 UI 技術，避免無差別刪除造成既有功能或資料遺失。

## 判斷規則

1. Android 主 UI、導航、設定、檔案、終端機呈現、日誌、對話框、布局、手勢與系統整合，最終由 Kotlin/AndroidX/Jetpack Compose 負責。
2. 不因為某功能目前寫在 React/TypeScript 就認定它必須繼續使用網頁技術；先把功能與資料責任遷移，再移除舊實作。
3. 只有真正依賴 Web 平台的功能才保留 WebView/JavaScript/WASM，而且必須隔離在明確的相容模組，不得反向成為 Android 主 UI 的依賴。
4. 每項替換必須保留既有資料、快捷操作、手勢、鍵盤行為、無障礙、手機/平板適配和失敗回復。

## 模組與技術處置

| 模組/技術 | Android 最終處置 | 現階段處置與替換門檻 |
|---|---|---|
| React / React DOM | 淘汰 | 目前承載主 UI；待 Compose 完整接管所有可見功能後移除，不可提前刪除。 |
| TypeScript / TSX UI | 淘汰 | 不再新增 Android UI 功能；遷移完對應模組後逐項刪除。 |
| HTML / CSS / Tailwind | 淘汰主 UI 用途 | 不再作為 Android 視覺/布局/互動規範；Crawler 網頁內容本身不受此項影響。 |
| Vite / React UI bundle | 從 Android APK 建置鏈淘汰 | 原生 UI 接管前仍是暫時主介面資產；完全替換後 APK 不再打包 React UI。 |
| Jetpack Compose / Kotlin | 保留並擴大 | Android 主 UI、狀態、導航、視窗、IME、儲存與系統整合的正式技術。 |
| Android SDK / AndroidX | 保留 | 原生生命週期、SAF、WindowInsets、Back、鍵盤、權限、檔案和服務。 |
| CodeMirror / Lezer | 目標淘汰 Android UI 依賴 | 目前編輯器仍依賴它；先完成原生編輯器功能/效能對照：Python 語法、搜尋取代、游標選取、撤銷重做、縮排、符號列、長文件和 IME。 |
| Three.js / WebGL | 目標淘汰 Android 背景依賴 | 寫實 3D 背景、時間/季節變化與效果必須由可驗證的原生渲染替代；不能以靜態圖、純色或漸層冒充。 |
| Motion / lucide-react | 淘汰 Android UI 依賴 | 改用 Compose 動畫與 Android 原生圖示資源；完成視覺/動效和觸控回歸後移除。 |
| JavaScript / Pyodide / WASM | 有條件隔離保留 | Pyodide 是獨立 Python 執行環境，不能當作 UI 技術；在替代執行方案通過套件、檔案、輸出、離線和效能等價測試前不可移除。 |
| Termux / CPython / APT / PyPI | 保留 | Python 執行核心和套件生態；保留 Termux 官方預編譯倉庫及 PyPI，檢查 ARM64、Python ABI、wheel 相容性。 |
| Termux Bridge | Kotlin 原生 + Python 服務 | 不依賴 React 才能工作；逐步把橋接 API、stdin/PTY、程序控制和資料同步變成可獨立測試的原生模組。 |
| Crawler Browser WebView | 必須保留且獨立 | 保留獨立 WebView；Cookie/HttpOnly Cookie、headers、UA、登入狀態、storage、session persistence 與爬蟲行為不得改變。 |
| PWA / Service Worker | 不進入 Android APK | Android Native 模式跳過 SW 註冊。瀏覽器版暫時保留獨立 PWA 快取，直到 Pyodide 離線快取有替代方案；這不是 Android 架構方向。 |
| Express / Node server | 按用途判斷 | 只有獨立開發/服務端用途才保留；不得成為 Android APK 執行主 UI 的必要服務。 |
| JSZip | 按匯出功能判斷 | 若原生 Kotlin ZIP/SAF 能完整取代 Android 專案匯出/備份用途，則改原生；先驗證匯出格式與舊檔相容。 |
| Google GenAI JS SDK | 按 AI 功能責任判斷 | 若 Android 端仍需 AI 功能，改用原生 HTTP/Kotlin SDK 或獨立服務層；不讓 React UI SDK 成為 Android UI 依賴。 |
| i18n 字典/格式化工具 | 保留內容、遷移實作 | 翻譯內容和四語言支援保留；字串資源與格式化逐步移至 Android 原生資源。 |

## UI 功能遷移順序與保護項目

| 功能 | 原生目標 | 不可遺失的行為/驗收 |
|---|---|---|
| 設計/布局/交互系統 | Compose tokens、Material 3、Window Adaptive、統一手勢仲裁 | 全 App 視覺一致；觸控尺寸、字體、間距、圓角、層級和動畫一致；不再混用網頁式手勢。 |
| 主導航/工作區 | Kotlin StateFlow + Compose Navigation/自有狀態機 | 手機單工作區；平板橫屏編輯器/終端機雙區；平板直屏單區；Back/旋轉/視窗尺寸/狀態保存。 |
| 平板分隔線 | Compose 原生可拖曳透明分隔線 | 保留凝膠透明視覺和實際手指拖動；保留分隔比例狀態；拖曳取消可回復；不可改成固定比例或全頁滑動切換。 |
| 設定 | 原生 Preference-style 分組清單與子頁 | 保留既有設定值、預設值、主題/語言/背景/透明度/編輯器/執行環境設定；資料遷移需校驗和回復。 |
| 檔案工作區 | Kotlin Repository + Compose | 只顯示正在編輯和歷史檔案；保留內容、檔名、活動檔案、歷史、匯入匯出和備份。 |
| 編輯器 | 原生 Android 編輯器候選 | 保留 Python 編輯、語法、搜尋/取代、符號列滑動、游標、撤銷/重做、鍵盤與執行快捷鍵。 |
| 終端機 | Compose 原生輸出/輸入視圖 + Kotlin PTY Bridge | 輸出不被鍵盤遮擋；連續 input() 的 y/n/數字輸入不需每次重新喚起鍵盤；保留停止/暫停/恢復及 ANSI 顯示。 |
| 套件中心 | 原生 Compose + Termux/PyPI API | 保留底部「套件」入口已恢復的導航行為；APT/PyPI 來源、相容性檢查、安裝/移除/升級與備份。 |
| 搜尋/取代 | 原生 Android 對話框/面板 | 保留已驗收布局：搜尋框、選項、取代欄、按鈕位置；搜尋面板不遮住整個主界面；點擊和返回可正常關閉。 |
| 日誌 | 原生 Android Dialog/Compose | 保留使用者已驗收的日誌彈窗尺寸/布局，不擅自重排；標籤為「日誌」；每次啟動不混入舊工作階段。 |
| Crawler Browser | 獨立 Android WebView | 不改其入口、Cookie/session、headers、UA、storage 和爬蟲整合。 |
| 3D 氛圍背景 | 原生 3D/圖形方案 | 保留寫實背景、時間和季節變化、動態效果與可讀性；不准以靜態替代。 |

## 資料與安全保護

- 不變更 package ID org.droidpy.app、既有簽名身分或升級路徑。
- 不清除 Termux prefix、usr/、py_user/、APT/pip 套件、工作區、腳本、歷史檔案、備份、設定或 Crawler session。
- 舊 localStorage keys 必須先盤點、匯出、校驗，再原子遷移；不能在啟動時直接覆寫。
- 不更改 Crawler WebView 的 Cookie/session/headers/User-Agent/storage 行為。
- 不把簽名 Secret 放入原始碼、測試、文件或匯出 ZIP。
- 不合併、不發布；所有架構遷移在 Draft PR 中驗證。

## 完成判定

只有當某個模組的 Compose/Kotlin 替代完成、功能與資料回歸通過、Android ARM64 CI 成功、手機/平板實機測試完成後，才可刪除該模組的 React/TS/CSS 實作。最終 Android APK 不應再需要 React、TypeScript、HTML/CSS UI、Vite UI bundle 或 PWA Service Worker；必要的 WebView/JS/WASM 僅能留在獨立相容模組。
