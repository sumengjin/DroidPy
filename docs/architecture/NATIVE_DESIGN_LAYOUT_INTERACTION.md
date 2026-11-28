# DroidPy 原生設計、佈局與交互系統規範

> 狀態：Compose 原生 UI 的工程規範（Phase 2 基線）
> 技術方向：Kotlin + Jetpack Compose + AndroidX
> 目的：讓設計、視窗佈局與手勢使用同一組規範及狀態來源。

## 1. 核心原則

- Android 原生優先；Compose 是新原生介面的主要 UI 技術。
- 三套系統共享 tokens、視窗分類與互動狀態，不可各自定義衝突值。
- Android 系統返回手勢、IME、WindowInsets、無障礙與觸控回饋優先於應用自訂手勢。
- 不採用全域 swipe-to-switch；切換目的地必須清楚且可預測。
- 任何 UI 遷移都不可改變 Python 執行、檔案、備份、套件、Crawler WebView Cookie/session 或簽名身分。
- 原生化過渡期間可用 AndroidView 承載舊 Web 功能，但不得讓 WebView 繼續擁有 Android 導航、系統視窗與整體佈局的最終控制權。

## 2. 設計系統

建議在 `org.droidpy.app.ui.theme` 建立唯一 token 來源：

| 類別 | 規範 |
|---|---|
| Color roles | background, surface, surfaceVariant, primary, secondary, accent, outline, error, success, onSurface |
| Typography | display/title/headline/body/label/caption；明確 line-height 與 weight |
| Spacing | 4dp 基準網格；4/8/12/16/20/24/32/40dp |
| Shape | 小、中、大、面板、sheet；避免每個元件自創圓角 |
| Touch | 最小 48dp；高頻主操作舒適值 52dp |
| Elevation | navigation, floating, modal, popup 層級固定 |
| Motion | short/standard/long；統一 easing；減少動態效果設定必須生效 |
| Focus | 鍵盤焦點、觸控焦點與無障礙語意一致 |

色彩採角色而不是把某個主題色寫死在元件內。主題切換只替換 token 值，元件結構不變。透明背景必須以可讀性、對比度及背景實際可見程度共同驗收，不得以橘色霧面層假裝透明。

## 3. 佈局系統

以可用視窗寬高與 WindowInsets 為唯一依據，不以裝置型號或鍵盤高度猜測手機/平板：

- Compact：可用寬度小於 600dp，單工作區。
- Medium：600dp 至 839dp，預設單工作區；允許依內容選擇次級佈局。
- Expanded：至少 840dp，橫向時可採雙工作區。
- 平板橫屏：編輯器與終端/輸出分欄，保留可拖曳分隔線與使用者比例。
- 平板直屏：單工作區，沿用手機式工作區導航。
- 手機：單工作區；不把雙窗格壓縮成兩個難以操作的小窗。
- IME：只改變可用高度與 Insets，不改變裝置分類，不重建工作區，不丟失焦點/選取/捲動/分割比例。
- 旋轉及多視窗：保留目前工作區、編輯狀態、終端狀態和分割比例。
- 分隔線：透明材質、足夠觸控熱區、明確拖曳指示；手勢取消後回到最後有效比例。

視窗分類可由 Compose BoxWithConstraints 或 WindowManager adaptive APIs 計算；所有工作區只讀取同一個 WindowLayoutState。

## 4. 交互系統

建立單一 GestureCoordinator / InteractionState：

1. Android system gesture 與系統返回優先。
2. Modal、Dialog、Popup、IME 等 overlay 取得輸入時，底層工作區不得消費同一手勢。
3. Divider drag 僅在分隔線觸控區域啟動。
4. 編輯器選取、游標、程式碼水平捲動優先於外層工作區手勢。
5. 符號列水平滑動不得阻止垂直頁面捲動。
6. 長按只由目標元件擁有；不可因長按變成重複點擊或啟動輸入法以外的動作。
7. pointer cancel、window focus loss、Activity stop、overlay takeover、configuration change 都必須釋放手勢所有權。
8. Android Back 按順序關閉最上層 overlay、收起鍵盤/選單、返回前一工作區，最後才退出應用；不得攔截系統邊緣返回手勢。
9. 互動結束後恢復一致狀態；禁止留下拖曳鎖、遮罩、焦點或 scroll lock。

每個 gesture handler 必須定義 owner、啟動條件、方向、取消條件、優先級、完成狀態與回復策略。

## 5. 已建立的原生基礎

- `android/app/src/main/java/org/droidpy/app/ui/theme/DroidPyTheme.kt`：Material 3 顏色角色、形狀、間距、觸控尺寸與動效 tokens。
- `android/app/src/main/java/org/droidpy/app/ui/layout/AdaptiveWorkspaceLayout.kt`：compact 單窗與 expanded landscape 雙窗、比例拖曳與取消回復。
- `android/app/src/main/java/org/droidpy/app/ui/interaction/GestureCoordinator.kt`：手勢 owner 優先級、搶占、釋放及全域取消。
- `android/app/src/test/java/org/droidpy/app/ui/interaction/GestureCoordinatorTest.kt`：覆蓋層搶占、低優先級拒絕與取消清理。

以上已通過 Kotlin 編譯與 JVM 單元測試；目前尚未接入 MainActivity，因此不能宣稱已取代現有 Web UI。

## 6. 測試矩陣

- 手機：compact portrait、橫屏、鍵盤開/關、手勢導航/三鍵導航。
- 平板：medium/expanded、橫屏雙窗、直屏單窗、分隔線拖曳、IME 開/關。
- 視窗：分屏、多視窗縮放、旋轉、Activity 重建、背景/前景。
- 輸入：點擊、長按、水平滑動、垂直滑動、拖曳、快速連續操作、pointer cancel。
- 狀態：目前檔案、游標/選取、捲動位置、終端輸出、分割比例、overlay、返回堆疊。
- 無障礙：TalkBack 語意、鍵盤焦點順序、觸控目標、字體放大與高對比。

自動化測試通過只是必要條件；仍需在真實 Android 手機與平板驗收。
