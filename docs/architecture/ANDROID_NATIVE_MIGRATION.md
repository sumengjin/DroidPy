# DroidPy Android 原生化與 TypeScript 退場計畫

> 狀態：架構遷移啟動文件（Draft）
> 基準提交：`9662b1f69362c1e78446a22cc106616a0536cf18`
> 工作分支：`architecture/native-kotlin-migration`
> 基礎分支：`redesign/mobile-first-workspace`
> 目標：Android APK 的主要產品介面與平台整合改為 Kotlin 原生架構；TypeScript 不再是 Android 應用程式的長期實作語言。

## 1. 架構決策

DroidPy 的 Android 產品採用 **Kotlin-first / Android-native-first**：

- Kotlin 是 Android 應用程式、介面、狀態管理、生命週期、儲存、視窗與系統整合的主要語言。
- Jetpack Compose 作為新原生介面的主要 UI 技術；建立 DroidPy 自有設計系統，不複製其他應用程式的整套外觀。
- AndroidX、Android SDK 與 Gradle 是平台整合和建置的正式基礎。
- Python 保留為使用者腳本語言與執行核心。內嵌 Termux/CPython、APT 預編譯套件和 PyPI 相容策略不可因 UI 遷移而退化。
- TypeScript/React 逐步退出 Android 主產品，不以「把 TSX 改名成 Kotlin」或一次性重寫作為遷移方法。
- JavaScript 若仍是特定執行時的必要依賴，必須被隔離在明確的相容層；它不能繼續承擔 Android 主介面、導航、佈局或系統整合。

本文件只批准遷移方向與工程邊界，不代表已完成 Kotlin/Compose 重寫，也不代表任何舊功能已可刪除。

## 2. 現況基線（已檢查的 PR head）

### 2.1 主要應用仍由 Web 技術驅動

- 主入口為 `src/main.tsx`，透過 React `createRoot` 掛載 `src/App.tsx`。
- 主工作區、導航、設定、檔案、終端機、編輯器與多數服務位於 React/TypeScript。
- 目前依賴包含 React 19、Vite、TypeScript、CodeMirror 6、Three.js、Motion、lucide-react、Pyodide 相關載入與 PWA 工具。
- 本次遞迴檔案樹統計：24 個 `.ts`、26 個 `.tsx`、9 個 `.mjs`。這是副檔名統計，不等於每個檔案都應機械式轉成 Kotlin。

### 2.2 Android 原生程式碼已存在，但被藏在 TypeScript 產生器中

- `src/services/androidApkBuilder.ts` 約 5,545 行、267 KB，內含 Android Gradle、Manifest、`MainActivity.kt`、`EmbeddedTermuxBridge.kt` 等大量字串模板。
- `MainActivity.kt` 使用 `AppCompatActivity`，目前以 WebView 承載主要 React 介面；爬蟲瀏覽器亦使用獨立 WebView。
- `EmbeddedTermuxBridge.kt` 已負責 APK 內嵌 Termux/Python 橋接的重要原生工作。
- `scripts/prepare-android.ts` 透過 `tsx` 執行產生器，從模板解壓出 Android Gradle 專案。
- CI 目前會刪除 `android/` 後重新產生專案，再嵌入 Vite `dist/`；因此目前追蹤到的 `android/` 目錄並不是完整、可獨立建置的原生 App 原始碼。

**核心結論：** 現有 Kotlin 原生能力是真實存在的；主要問題是產品 UI 仍被包在 WebView，且原生程式碼的單一事實來源反而是 TypeScript 字串模板。遷移首先要把 Kotlin/Gradle 專案還原成真正受版本控制的 Android 專案。

### 2.3 建置與驗證基線

- 最新提交 `9662b1f` 的 CI run `46165483941` 已完成。
- 「測試與網頁建置」成功。
- 「打包 Android APK (ARM64)」成功。
- 「建立 GitHub Release」在此 PR 情境中 skipped。
- 這些結果證明目前 Web + 產生式 Android Debug APK 流程可建置；不代表原生 Compose 架構已存在，也不代表手機/平板實機驗收完成。

## 3. 目標分層

### A. Android 原生應用層（Kotlin）

由 Kotlin/AndroidX 負責：

- Activity、應用生命週期、前後景、程序與設定變更。
- Android Back、系統手勢優先權、IME、WindowInsets、安全區及多視窗。
- 原生導航、工作區狀態、ViewModel/StateFlow 狀態流。
- 檔案存取授權、SAF/共享儲存、App 私有目錄及更新安裝流程。
- 原生終端機呈現、執行控制、日誌、設定、套件工作區與使用者提示。
- Android 原生服務與 Termux Bridge。

### B. 原生 UI 與共用系統（Kotlin + Jetpack Compose）

建立共用且唯一的規範：

1. 設計系統：色彩角色、字體層級、間距、圓角、觸控尺寸、透明材質、焦點、無障礙與動效。
2. 佈局系統：compact/expanded 視窗、手機/平板、直橫屏、可調整分割、IME 和 Insets。
3. 交互系統：點擊、長按、拖曳、水平/垂直滑動、返回、取消、手勢所有權和狀態恢復。

三套系統共用同一套 tokens、狀態模型與測試規範；不可各自建立互相衝突的規則。

產品既定佈局仍須保留：手機聚焦單工作區；平板橫屏可調整編輯器/次工作區比例；平板直屏採單工作區；平板分隔線保留透明外觀與真正可用的觸控拖曳。不得以固定比例或全域滑動切頁取代直接操作。

### C. Python 執行與橋接層

- Python 仍是使用者程式語言。
- 優先保留現有內嵌 Termux/CPython、PTY、互動式 stdin、程序暫停/恢復/停止、檔案同步及套件管理行為。
- `EmbeddedTermuxBridge.kt` 應成為獨立、可測試的 Kotlin 原始碼，而不是 TypeScript 模板。
- Termux 官方 APT 與 PyPI 兩種套件來源及 Android ARM64/Python ABI/wheel 相容性檢查必須保留。
- 不可清除或重建既有 `usr/`、`py_user/`、工作區、套件或備份來配合遷移。

### D. 必須隔離的相容模組

**Pyodide：** Pyodide 是 WebAssembly Python 執行環境，依賴 JavaScript/Web 平台能力。Kotlin UI 不能直接等同取代它。第一階段將它視為獨立相容執行模組，保留目前可用路徑；另行比較可行的承載方式與功能差異。未完成 Python 套件、檔案、輸出、硬體橋接、離線能力及效能驗證前，不得移除或默默停用。

**爬蟲瀏覽器：** 維持獨立 Android WebView 功能模組。CookieManager、HttpOnly Cookie 擷取、headers、User-Agent、登入狀態、storage、session persistence 及腳本整合均屬保護範圍。不得把它改成普通外部瀏覽器或在本次重構中改變行為。

**程式碼編輯器：** CodeMirror 6 是 Web 編輯器，不能只因 UI 改用 Compose 就宣稱已原生化。先做 Android 原生編輯器技術驗證，逐項比對 Python 語法高亮、診斷、搜尋/取代、游標與選取、縮排、撤銷/重做、符號列、長文件效能及無障礙。通過功能與效能驗證後才替換。

**3D 氛圍背景：** Three.js 是 WebGL 技術。先確認它是否仍依賴 WebView，評估原生渲染方案與效能/耗電；不得以靜態漸層或純色假裝完成原本的寫實 3D、時間及季節變化。

### E. Web/PWA

目前 repo 同時包含 PWA。Android 原生化不能在沒有評估的情況下直接刪除 PWA、離線能力或網頁版使用路徑。先釐清 Android APK 與 PWA 是否仍需共同維護；若保留 PWA，應作為獨立目標，不可反過來迫使 Android 主產品繼續依賴 React。

## 4. 分階段遷移順序

### Phase 0 — 架構基線與功能盤點（本階段）

- [x] 確認 PR head、CI 與 Android APK 建置狀態。
- [x] 確認 React/TypeScript 主入口及主要依賴。
- [x] 確認 Kotlin 原生程式碼目前藏在產生器模板。
- [x] 確認主 UI WebView、Crawler 獨立 WebView、Termux 原生 Bridge 的責任邊界。
- [ ] 將全部功能整理成可追蹤的 Kotlin 遷移矩陣。
- [ ] 為每個資料域建立遷移/回復策略與自動化驗收案例。

### Phase 1 — 建立真正的 Android 原生專案來源

- 把生成式 Gradle、Manifest、Kotlin 類別抽離至受版本控制的 `android/` 專案。
- 讓 Android Studio/Gradle 可直接建置原始碼，不必先執行 TypeScript 產生器。
- 將 CI 改成直接建置該原生專案；匯出獨立專案流程在等價性驗證前暫時保留。
- 對照抽離前後 APK 的 package ID、applicationId、min/target SDK、ABI、簽名、權限、Provider、Bridge routes、資源與版本。
- 不改既有簽名金鑰、不更換 package ID、不破壞使用者安裝升級路徑。

### Phase 2 — Kotlin/Compose 原生應用殼層

- [x] 加入 Jetpack Compose、Material 3、Activity Compose 與 Compose compiler 設定。
- [x] 建立 `DroidPyTheme.kt`：共用色彩角色、字體、形狀、間距、觸控與動效 tokens。
- [x] 建立 `AdaptiveWorkspaceLayout.kt`：手機/直屏單工作區、平板橫屏雙工作區與可拖曳分隔比例基礎。
- [x] 建立 `GestureCoordinator.kt`：統一手勢所有權與優先級，覆蓋層可搶占較低優先級手勢。
- [x] 新增 GestureCoordinator JVM 單元測試，並在 APK CI 中執行 `testDebugUnitTest`。
- [x] 將 Compose 根介面接入 `MainActivity`：`ComposeView` + `DroidPyTheme` + `AndroidView` 承載既有主 WebView；Crawler WebView 仍是獨立原生 overlay。
- [x] 建立純 Kotlin `WorkspaceNavigationState` 導航狀態 reducer：統一手機 Back 歷史、覆蓋層優先級、手機/平板方向切換與分割比例範圍；新增 JVM 單元測試。
- [x] 將 reducer 接入 MainActivity 的 `DroidPyNative.syncWorkspaceNavigation` 橋接；React 工作區狀態變化會同步手機/平板目的地、視窗方向、分割開關與覆蓋層至 Kotlin。旋轉同步不會額外污染 Back 歷史。
- [x] 將 Kotlin 導航 snapshot 接入 Activity `onSaveInstanceState` / `onCreate` 還原；保存 profile、兩種工作區目的地、split 開關/比例、overlay 與手機 Back 歷史，並由 reducer 正規化比例及歷史長度。
- [ ] Compose 接管實際導航渲染與 Back 決策；目前 React 仍是可見 UI 與 Back 行為來源，Kotlin 仍處於鏡像/驗證階段。
- [ ] 遷移 Insets、IME、Back、主題及工作區狀態；建立手機、平板橫屏、平板直屏與旋轉狀態驗收矩陣。
- 過渡期間保留舊 Web UI 作為可回退相容層，不允許兩套導航/狀態系統互相爭奪。

### Phase 3 — 原生工作區逐一替換

建議順序：

1. 原生導航、標題/工具列、對話框、設定與日誌。
2. 檔案工作區與持久化資料層。
3. 終端機顯示、stdin、執行控制及日誌串流。
4. 套件管理、Termux 整合與備份/還原。
5. 原生程式碼編輯器（先通過編輯器技術驗證）。
6. 3D 氛圍背景的原生渲染評估與遷移。

每一個工作區完成後，先以同一組功能驗收案例對照舊版，再移除該部分 React UI。

### Phase 4 — 執行時與瀏覽器相容層整理

- Termux Bridge 保留 Kotlin 原生實作，Python server/腳本保留 Python。
- Pyodide 維持隔離，直到原生承載方式或退場方案通過等價性驗證。
- Crawler Browser 繼續使用獨立 WebView，完整保留 Cookie/session 行為。
- 不得把「移除 TypeScript」解讀成移除必要的 JavaScript/WASM runtime；必須明確分離產品 UI 與執行時相依。

### Phase 5 — TypeScript/React 退場

- 移除已由 Kotlin 完整取代的 React 元件、hooks、UI services 與 TS 型別。
- 移除 Android 主產品不再需要的 Vite/React/TypeScript 建置依賴。
- 將仍有必要的 JS/WASM 執行模組隔離成最小、明確、可測試的相容資產；不再讓 TSX 成為 Android UI 來源。
- 若 PWA 繼續存在，獨立維護其建置/原始碼，不把它混入 Android 原生 App 的主建置鏈。
- 最終檢查 Android 主產品不再依賴 React、TSX 或 TypeScript runtime/build pipeline。

## 5. 遷移矩陣（初始版本）

| 現有模組 | 現況 | 目標 | 替換門檻 |
|---|---|---|---|
| 主 App/導航 | React + TSX | Kotlin + Compose | 狀態持久、Back、旋轉、IME |
| 設計/佈局/手勢 | TSX + CSS + Pointer Events | Compose tokens、Window adaptive layout、Kotlin gesture owner | 手機/平板與取消/衝突測試 |
| 編輯器 | CodeMirror 6 | Android 原生編輯器 | 功能、長文件效能、輸入法、選取 |
| 終端機 UI | React + Web stream | Kotlin 原生 UI + Bridge stream | PTY/stdin/停止/暫停/恢復 |
| Termux Bridge | Kotlin template + Python server | 獨立 Kotlin + Python source | API/security/process regression |
| Pyodide | JS/WASM runtime | 暫時隔離相容模組 | 完整替代方案通過等價性測試 |
| Crawler Browser | 獨立 Android WebView | 保留原生 WebView 模組 | Cookie/session/UA/header 全部不退化 |
| 檔案與備份 | TS services + localStorage/Bridge | Kotlin repository + 明確遷移 | 舊資料無損升級/回復 |
| 3D 背景 | Three.js | 原生渲染候選方案 | 寫實效果、時間/季節、效能/耗電 |
| APK 建置 | TS 模板產生 Gradle 專案 | 正式受控 Android Gradle 專案 | APK metadata、簽名、匯出流程等價 |
| PWA | Vite/PWA | 待決定獨立目標 | 不得未經確認直接刪除 |

## 6. 不可破壞的相容性與資料規則

- Package ID/applicationId 保持 `org.droidpy.app`，除非另有明確批准。
- 既有簽名金鑰與簽名身分不得自行變更；必須保留使用者既有 APK 直接升級的可能。
- Termux `usr/`、`py_user/`、APT/pip 套件、工作區、腳本、歷史檔案、備份及設定不得被重置。
- 舊 localStorage keys（例如 `droidpy_files_v1`、`droidpy_active_file_v1`、`droidpy_editor_history_v1`、`droidpy_settings_v2`、`droidpy_engine_v1`、`droidpy_termux_cfg_v1`、`droidpy_crawler_session_v1`、`droidpy_sandbox_pkgs_v1`）必須盤點並遷移；資料遷移採原子寫入、校驗、回復點，不可啟動時直接覆寫。
- Crawler session、Cookie、headers、User-Agent、storage 和 WebView 資料完全列為保護資料。
- 保留 Pyodide/Termux 雙引擎現況，除非另有明確決策與替代驗收。
- 不更改 Release automation 的權限邊界；不將簽名 Secret 複製到原始碼、文件、測試或產生的 ZIP。

## 7. 每階段完成門檻

每個遷移階段都必須同時提供：

1. 變更檔案與模組責任清單。
2. 舊功能到新功能的逐項對照。
3. 資料遷移、失敗回復與版本升級測試。
4. Kotlin/Gradle 靜態檢查、單元測試及 Android ARM64 APK CI。
5. 手機和平板實機測試；至少涵蓋直橫屏、IME、Android Back、長按/滑動/拖曳、取消及背景/前景。
6. Python 執行、套件安裝/import、PTY/stdin、檔案同步、備份/還原及瀏覽器 session regression。
7. 簽名憑證、Package ID、ABI、SDK、versionCode 和 APK digest 檢查。

CI 成功不等於實機通過。未測試項目必須標記 BLOCKED/NOT TESTED，不得用「已完成」帶過。

## 8. 第一個實作工作

Phase 1 的第一個工程交付不是重寫畫面，而是把目前藏在 `src/services/androidApkBuilder.ts` 的 Kotlin/Gradle/Manifest 原始模板抽離，建立可直接編譯的受版本控制 Android 專案。

抽離時先保存生成器輸出的基準快照，逐項比較 package、manifest、Kotlin source、Gradle dependencies、權限、assets、Bridge endpoints 和簽名設定。比對完成後才讓 CI 改為直接建置；舊生成器/匯出流程在相容性確認前不能刪除。

**目前狀態：** Phase 1 的受版本控制 Android Gradle/Kotlin 專案來源已建立，CI 直接以該專案執行 Gradle 建置；APK 仍嵌入由 Vite 產生的 WebView UI 資產。Phase 2 Compose 基礎已建立：Compose 根容器目前以 AndroidView 承載既有主 WebView，Crawler WebView 保持獨立原生 overlay；這是原生宿主接線，不代表 React UI 已被替換。純 Kotlin `WorkspaceNavigationState` reducer 已接入 `DroidPyNative.syncWorkspaceNavigation` 與 Android Back 橋接，並新增 `StateFlow<WorkspaceNavigationSnapshot>`，讓未來 Compose 可直接觀察同一份導航狀態，不必再建立第二份 UI 狀態；目前共有 12 項導航 JVM 測試。**重要限制：** Kotlin 目前仍是狀態鏡像與 Back 協調層，React 仍負責可見 UI；Compose 尚未接管導航渲染、設定或工作區。最新 CI run `46195218124`（#1246）已完成：Python/前端檢查成功、Android 專用無 PWA 過渡資產建置成功、Kotlin 原生系統單元測試成功、ARM64 Debug APK 編譯成功、APK 簽名驗證成功；Release APK 與 GitHub Release 均 skipped，沒有發布版本。手機/平板實機驗收及完整舊新 APK metadata 等價性比對仍未完成。

## 最新遷移原則補充（2026-11-28）

- Android APK 的最終產品 UI 不保留 React、TypeScript、HTML/CSS UI 或 PWA 作為主介面架構；能由 Android SDK / Kotlin / Compose 合理承擔的功能，均以原生實作取代。
- 目前 React/Vite 資產只是遷移期間的相容 UI，不能因為「不想保留網頁技術」而在原生替代尚未完成時直接刪除。
- Android Native 模式已透過 DroidPyNative.isNativeApp() 跳過 registerSW()；APK 不依賴 PWA Service Worker。PWA/Service Worker 只屬於獨立瀏覽器版過渡建置，主要保留 Pyodide runtime 快取。這不代表使用者要求 Android 保留 PWA。
- Crawler Browser 的 WebView 是必要的網頁瀏覽/爬蟲相容功能，與主產品 UI 分離，保留 Cookie/session/headers/User-Agent/storage 行為；不得拿它當作繼續保留 React 主 UI 的理由。
- Python、Termux、APT/PyPI、必要的 Python/JS/WASM 執行時與瀏覽器相容層，按實際責任保留；不得將「移除 TS/React UI」誤解成移除 Python 或爬蟲能力。
- 下一個工程切片採垂直遷移：先建立完整模組/依賴矩陣和資料遷移驗收，再選一個功能完成 Kotlin UI、狀態/儲存橋接、回歸測試後，才移除該功能對應的 React UI。

## Android APK 排除 PWA 資產（2026-11-28）

- Vite 增加獨立 Android build mode：DROIDPY_ANDROID_BUILD=true，輸出至 dist-android，不覆蓋瀏覽器版 dist。
- Android build mode 不載入 VitePWA plugin，並將 virtual:pwa-register 指向 no-op stub；瀏覽器版仍使用原本 PWA plugin 和 Pyodide 離線快取。
- Android build mode 會排除 PWA manifest、Service Worker、Workbox 與 PWA 專用圖示，避免這些資產被打包進 APK。
- CI 的 APK job 不再下載/複製瀏覽器版 PWA artifact，而是獨立建置 Android WebView 過渡資產，再由 prepare-android.mjs 同步到 assets/www。
- 新增 Android bundle 檢查，拒絕 manifest.webmanifest、sw.js、service-worker.js、workbox、PWA 圖示與 HTML manifest link/Service Worker 註冊。
- 這一步只清除 Android 不需要的 PWA 產物；React UI 仍是過渡主介面，尚未完成 Compose 原生替換。
- 驗證狀態：最新 PR CI run #1245 正在執行；在該 run 完成前，不宣稱 Android PWA 隔離已通過 CI。

## 啟動空白畫面診斷與保護（2026-11-28）

- 在 React 根入口加入 AppStartupBoundary；首次渲染的子樹若拋出例外，顯示可讀錯誤與重新載入入口，不再只留下背景畫布。
- Android 主 WebView 現在記錄 JavaScript console 訊息、主文件載入起訖、主框架資源錯誤與 HTTP 錯誤。
- 頁面載入完成後記錄 root 子節點、文字長度、首層節點尺寸與可見性，方便區分 React 未掛載、載入失敗及版面尺寸問題。
- 本次是啟動故障的可觀測性與錯誤恢復保護；尚未取得使用者裝置的實際日誌，不能先宣稱已定位最終根因。


## 啟動日誌可取得性（2026-11-28）

- Android 原生啟動日誌除了保留在 App 私有目錄 `filesDir/droidpy_native.log`，也同步寫入使用者可從檔案管理器查看的共用儲存空間：`Download/DroidPy/droidpy-startup.log`。
- Android 10 及以上透過 MediaStore 建立/追加日誌，不要求額外儲存權限；舊版 Android 使用 App 專屬 Documents 目錄作為相容回退。
- 每次新的 Activity 啟動會清空本次啟動日誌，避免混入舊工作階段；未改動 Termux prefix、使用者工作區、腳本或 Crawler WebView 資料。
- 未捕捉的原生致命例外也會同步寫入共用日誌，便於畫面空白或啟動失敗時直接從手機檔案管理器取回。
- 此項改動仍須通過 Android ARM64 CI 與實機檢查；若 MediaStore 寫入被系統拒絕，App 私有日誌仍會保留，且不應影響主介面啟動。


## 設定中心的 Android 原生資訊架構要求（使用者確認）
設定入口不得多層巢狀（使用者稱為「俄羅斯娃娃化」）。首頁採單層分類列表；常用設定直接在分類頁使用 Switch、單選、Slider 等原生控件完成；簡單選項不另開子頁。只有套件、內部儲存、Termux 環境等真正複雜的管理任務才進入專用管理頁。手機使用單欄；平板寬屏可用左側分類 + 右側內容，但不增加導航深度。所有頁面採原生 top app bar、統一 Back/手勢 Back、Material 3 / Android Preference 資訊層級；禁止卡片套卡片、Dialog 疊 Dialog、無必要 BottomSheet 疊層及網頁式卡片牆。觸控目標至少 48dp。此規範及驗收條件詳見 `ANDROID_NATIVE_MODULE_BACKLOG.md` 的 N1 設定中心章節。
