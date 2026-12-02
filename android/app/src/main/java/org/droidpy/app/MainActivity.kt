package org.droidpy.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.ClipData
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.SystemClock
import android.provider.MediaStore
import android.provider.Settings
import android.util.Base64
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.inputmethod.EditorInfo
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.ConsoleMessage
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.Box
import androidx.compose.material3.Text
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.SideEffect
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.platform.ViewCompositionStrategy
import androidx.compose.ui.viewinterop.AndroidView
import org.droidpy.app.ui.navigation.WorkspaceNavigationState
import org.droidpy.app.ui.workspace.NativeWorkspaceToolbar
import org.droidpy.app.ui.workspace.NativePhoneNavigationBar
import org.droidpy.app.ui.terminal.NativeTerminalController
import org.droidpy.app.ui.terminal.NativeTermuxConsoleScreen
import org.droidpy.app.ui.navigation.WorkspaceNavigationSnapshot
import org.droidpy.app.ui.navigation.WorkspaceDestination
import org.droidpy.app.ui.navigation.WorkspaceProfile
import org.droidpy.app.ui.navigation.WorkspaceOverlay
import org.droidpy.app.ui.theme.DroidPyTheme
import org.droidpy.app.ui.theme.isDroidPyDarkPalette
import org.droidpy.app.ui.settings.NativeEditorPreferences
import org.droidpy.app.ui.settings.NativeSettingsScreen
import org.droidpy.app.ui.settings.NativeSettingsCategoryContent
import org.droidpy.app.ui.settings.NativePackageManagerScreen
import org.droidpy.app.ui.settings.NativeStorageManagerScreen
import org.droidpy.app.ui.settings.NativePythonEnvironmentScreen
import org.droidpy.app.ui.settings.NativeAboutScreen
import org.droidpy.app.ui.settings.NativeUpdaterScreen
import org.droidpy.app.ui.settings.NativeUpdaterDownloadState
import org.droidpy.app.ui.settings.NativeWorkspaceFilesScreen
import org.droidpy.app.ui.settings.NativeEditorSaveUiState
import org.droidpy.app.data.files.NativeEditorDraft
import org.droidpy.app.data.files.NativeEditorSaveDecision
import org.droidpy.app.data.files.NativeEditorDraftStore
import org.droidpy.app.data.files.NativeWorkspaceRepository
import org.droidpy.app.data.files.NativeWorkspaceSnapshotWriter
import org.droidpy.app.data.files.NativeWorkspaceSnapshotReader
import org.droidpy.app.data.files.NativeEditorSaveRecovery
import org.droidpy.app.data.files.NativeEditorSaveRecoveryResult
import org.droidpy.app.data.files.NativePythonFile
import org.droidpy.app.data.files.NativeScriptBackupRepository
import org.droidpy.app.data.files.LegacyWorkspaceStorageKeys
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsAnimationCompat
import androidx.core.view.WindowInsetsControllerCompat
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import javax.net.ssl.HttpsURLConnection
import java.util.zip.ZipInputStream
import kotlin.concurrent.thread

class MainActivity : AppCompatActivity() {
    companion object {
        @Volatile private var retainedBridge: EmbeddedTermuxBridge? = null
        @Volatile private var retainedNativeTerminalController: NativeTerminalController? = null
        @Volatile private var crashDiagnosticsInstalled = false

        private const val STATE_PROFILE = "workspace.profile"
        private const val STATE_PHONE_DESTINATION = "workspace.phone_destination"
        private const val STATE_TABLET_DESTINATION = "workspace.tablet_destination"
        private const val STATE_SPLIT_ENABLED = "workspace.split_enabled"
        private const val STATE_SPLIT_RATIO = "workspace.split_ratio"
        private const val STATE_OVERLAY = "workspace.overlay"
        private const val STATE_PHONE_HISTORY = "workspace.phone_history"
        private const val STATE_NATIVE_SETTINGS_OPEN = "native_settings.open"
        private const val STATE_NATIVE_SETTINGS_PREFERENCES = "native_settings.preferences"
    }

    private lateinit var webView: WebView
    private lateinit var rootContainer: FrameLayout
    private lateinit var crawlerOverlay: LinearLayout
    private lateinit var crawlerWebView: WebView
    private lateinit var crawlerUrlInput: EditText
    private lateinit var crawlerUaBtn: Button
    private var crawlerDesktopUa: Boolean = false
    private var localBridge: EmbeddedTermuxBridge? = null
    private var trustedAppOrigin: String? = null
    private var trustedLocalWebPath: String? = null
    private var lastBackPressedAt: Long = 0L
    private val workspaceNavigationState by lazy { WorkspaceNavigationState() }
    private val nativeWorkspaceNavigationReady = mutableStateOf(false)
    // Wait for both a visible WebView frame and React's actual workspace profile.
    private var nativeWorkspacePageCommitted = false
    private var nativeWorkspaceSyncReceived = false
    private val nativeSettingsOpen = mutableStateOf(false)
    private val nativeSettingsPreferences = mutableStateOf(NativeEditorPreferences())
    private val storagePermissionRefreshKey = mutableStateOf(0)
    private val nativeUpdaterDownloadState = mutableStateOf(NativeUpdaterDownloadState())
    private val nativeWorkspaceSnapshotJson = mutableStateOf<String?>(null)
    private val nativeWorkspaceSnapshotRevision = mutableStateOf(0L)
    private val nativeEditorPrototypeFile = mutableStateOf<NativePythonFile?>(null)
    private val nativeEditorExternalPath = mutableStateOf<String?>(null)
    private val nativeEditorReturnSection = mutableStateOf<String?>(null)
    private val nativeEditorRestoredDraft = mutableStateOf<NativeEditorDraft?>(null)
    private val nativeEditorCurrentDraft = mutableStateOf<NativeEditorDraft?>(null)
    private val nativeEditorDraftStore by lazy {
        NativeEditorDraftStore(File(filesDir, "native_editor_draft_v1.bin"))
    }
    private val nativeScriptBackupRepository by lazy {
        NativeScriptBackupRepository(File(filesDir, "droidpy_script_backups_v1.json"))
    }
    private val nativeEditorSaveStatus = mutableStateOf<NativeEditorSaveUiState?>(null)
    @Volatile private var pendingNativeEditorSaveRequestId: String? = null
    private var nativeEditorSaveRequestId = 0L
    private val nativeWorkspaceSelectionStatus = mutableStateOf<String?>(null)
    private var nativeWorkspaceSelectionRequestId = 0L
    private val nativeTerminalController: NativeTerminalController by lazy {
        synchronized(MainActivity::class.java) {
            retainedNativeTerminalController ?: NativeTerminalController(
                endpoint = "http://127.0.0.1:${bridgePort}",
                token = bridgeToken
            ).also { retainedNativeTerminalController = it }
        }
    }

    private fun showNativeWorkspaceRoute(route: String?) {
        nativeSettingsOpen.value = false
        val overlay = when (route) {
            "workspace" -> WorkspaceOverlay.WORKSPACE_FILES
            "files" -> WorkspaceOverlay.FILE_BROWSER
            "packages" -> WorkspaceOverlay.PACKAGE_MANAGER
            "python" -> WorkspaceOverlay.PYTHON_ENVIRONMENT
            "storage" -> WorkspaceOverlay.STORAGE_MANAGER
            "about" -> WorkspaceOverlay.ABOUT
            "updater" -> WorkspaceOverlay.UPDATER
            else -> WorkspaceOverlay.NONE
        }
        workspaceNavigationState.showOverlay(overlay)
    }

    /**
     * Native navigation commits its destination before notifying the legacy
     * workspace. Compose renders the selection immediately; React remains a
     * content adapter and its state echo is idempotent.
     */
    private fun navigateNativeWorkspaceDestination(destination: WorkspaceDestination) {
        val tabletLandscape =
            workspaceNavigationState.snapshot.profile == WorkspaceProfile.TABLET_LANDSCAPE
        if (tabletLandscape) {
            workspaceNavigationState.navigateTablet(destination)
        } else {
            workspaceNavigationState.navigatePhone(destination)
        }

        if (destination == WorkspaceDestination.FILES) {
            showNativeWorkspaceRoute("files")
            return
        }

        workspaceNavigationState.showOverlay(WorkspaceOverlay.NONE)
        // Phone and tablet-portrait terminal content is rendered by Compose.
        // Landscape keeps the existing split workspace until native pane integration.
        if (destination == WorkspaceDestination.TERMINAL && !tabletLandscape) return
        val action = when (destination) {
            WorkspaceDestination.EDITOR -> "editor"
            WorkspaceDestination.TERMINAL -> "terminal"
            WorkspaceDestination.BROWSER -> "browser"
            WorkspaceDestination.FILES -> return
        }
        if (::webView.isInitialized) {
            webView.post {
                webView.evaluateJavascript("window.dispatchEvent(new CustomEvent(\"droidpy-native-toolbar-action\", { detail: { action: \"$action\" } }));", null)
            }
        }
    }

    private fun openPythonFileInMainEditor(file: org.droidpy.app.data.files.NativePythonFile) {
        val externalPath = file.externalPath?.trim('/')
        if (externalPath.isNullOrBlank() || !file.name.endsWith(".py", ignoreCase = true) ||
            file.content.toByteArray(Charsets.UTF_8).size > 2 * 1024 * 1024) {
            Toast.makeText(this, "無法開啟此 Python 檔案", Toast.LENGTH_SHORT).show()
            return
        }
        val projectRoot = file.projectRoot?.trim('/')?.takeIf { root ->
            root.isNotBlank() &&
                root.split('/').none { it.isBlank() || it == "." || it == ".." }
        }
        val projectFiles = org.json.JSONArray()
        file.projectFiles.take(300).forEach { projectFile ->
            val relative = projectFile.relativePath
            val sourcePath = projectFile.externalPath.trim('/')
            if (relative.isBlank() || sourcePath.isBlank() ||
                relative.split('/').any { it.isBlank() || it == "." || it == ".." } ||
                sourcePath.split('/').any { it.isBlank() || it == "." || it == ".." }) return@forEach
            projectFiles.put(
                JSONObject()
                    .put("name", projectFile.name)
                    .put("content", projectFile.content)
                    .put("relativePath", relative)
                    .put("externalPath", sourcePath)
                    .put("updatedAt", projectFile.updatedAt)
            )
        }
        val detail = JSONObject()
            .put("name", file.name)
            .put("content", file.content)
            .put("externalPath", externalPath)
            .put("projectRoot", projectRoot ?: "")
            .put("projectFiles", projectFiles)
        val script = "window.dispatchEvent(new CustomEvent('droidpy-open-external-python', { detail: JSON.parse(${JSONObject.quote(detail.toString())}) }));"
        if (!::webView.isInitialized) {
            Toast.makeText(this, "主編輯區尚未準備好，請稍後再試", Toast.LENGTH_SHORT).show()
            return
        }
        webView.post {
            webView.evaluateJavascript(script) {
                runOnUiThread { showNativeWorkspaceRoute(null) }
            }
        }
    }

    private fun nativeWorkspaceRoute(overlay: WorkspaceOverlay): String? = when (overlay) {
        WorkspaceOverlay.WORKSPACE_FILES -> "workspace"
        WorkspaceOverlay.FILE_BROWSER -> "files"
        WorkspaceOverlay.PACKAGE_MANAGER -> "packages"
        WorkspaceOverlay.PYTHON_ENVIRONMENT -> "python"
        WorkspaceOverlay.STORAGE_MANAGER -> "storage"
        WorkspaceOverlay.ABOUT -> "about"
        WorkspaceOverlay.UPDATER -> "updater"
        else -> null
    }

    private fun persistNativeEditorDraft(draft: NativeEditorDraft) {
        stateIoExecutor.execute {
            if (!nativeEditorDraftStore.save(draft)) {
                appendActivityLog("NativeEditor", "Could not persist recovery journal")
            }
        }
    }

    private fun clearNativeEditorDraftJournal() {
        stateIoExecutor.execute {
            if (!nativeEditorDraftStore.delete()) {
                appendActivityLog("NativeEditor", "Could not remove recovery journal")
            }
        }
    }

    private fun restoreNativeEditorDraftFromDisk() {
        when (val stored = nativeEditorDraftStore.load()) {
            NativeEditorDraftStore.LoadResult.Missing -> Unit
            NativeEditorDraftStore.LoadResult.Invalid -> {
                appendActivityLog("NativeEditor", "Recovery journal is invalid; left untouched")
            }
            is NativeEditorDraftStore.LoadResult.Unavailable -> {
                appendActivityLog("NativeEditor", "Recovery journal unavailable: ${stored.cause.message}")
            }
            is NativeEditorDraftStore.LoadResult.Ready -> {
                val draft = stored.draft
                nativeEditorCurrentDraft.value = draft
                val repository = NativeWorkspaceRepository(
                    File(filesDir, LegacyWorkspaceStorageKeys.IDE_SNAPSHOT_FILE)
                )
                when (val outcome = NativeEditorSaveRecovery.evaluate(draft, repository.load())) {
                    is NativeEditorSaveRecoveryResult.Saved -> {
                        nativeEditorDraftStore.delete()
                        nativeEditorPrototypeFile.value = NativePythonFile(
                            draft.fileId, draft.fileName, draft.content, outcome.savedAtMillis
                        )
                        nativeEditorRestoredDraft.value = draft.markSaved(outcome.savedAtMillis)
                        nativeEditorCurrentDraft.value = draft.markSaved(outcome.savedAtMillis)
                        nativeEditorSaveStatus.value = NativeEditorSaveUiState(
                            "recovered-save", "saved", outcome.savedAtMillis
                        )
                        appendActivityLog("NativeEditor", "Recovered save committed before process death")
                    }
                    NativeEditorSaveRecoveryResult.NotApplied -> {
                        nativeEditorPrototypeFile.value = NativePythonFile(
                            draft.fileId, draft.fileName, draft.originalContent, draft.sourceUpdatedAt
                        )
                        nativeEditorRestoredDraft.value = draft
                        nativeEditorSaveStatus.value = NativeEditorSaveUiState("restored", "restored")
                        appendActivityLog("NativeEditor", "Restored unsaved editor draft after process recreation")
                    }
                    NativeEditorSaveRecoveryResult.Conflict -> {
                        nativeEditorPrototypeFile.value = NativePythonFile(
                            draft.fileId, draft.fileName, draft.originalContent, draft.sourceUpdatedAt
                        )
                        nativeEditorRestoredDraft.value = draft
                        nativeEditorSaveStatus.value = NativeEditorSaveUiState("restored-conflict", "conflict")
                        appendActivityLog("NativeEditor", "Restored draft with source conflict")
                    }
                    NativeEditorSaveRecoveryResult.Missing -> {
                        nativeEditorPrototypeFile.value = NativePythonFile(
                            draft.fileId, draft.fileName, draft.originalContent, draft.sourceUpdatedAt
                        )
                        nativeEditorRestoredDraft.value = draft
                        nativeEditorSaveStatus.value = NativeEditorSaveUiState("restored-missing", "missing")
                        appendActivityLog("NativeEditor", "Restored draft although source file is missing")
                    }
                    NativeEditorSaveRecoveryResult.Unknown -> {
                        nativeEditorPrototypeFile.value = NativePythonFile(
                            draft.fileId, draft.fileName, draft.originalContent, draft.sourceUpdatedAt
                        )
                        nativeEditorRestoredDraft.value = draft
                        nativeEditorSaveStatus.value = NativeEditorSaveUiState("restored", "restored")
                        appendActivityLog("NativeEditor", "Restored draft; workspace snapshot could not be verified")
                    }
                }
            }
        }
    }

    private fun requestNativeEditorSave(draft: NativeEditorDraft) {
        val maxDraftBytes = 2 * 1024 * 1024
        if (draft.fileId.isBlank() || draft.fileId.length > 256 || draft.fileName.isBlank() ||
            draft.sourceUpdatedAt < 0L || draft.content.toByteArray(Charsets.UTF_8).size > maxDraftBytes ||
            draft.originalContent.toByteArray(Charsets.UTF_8).size > maxDraftBytes) {
            pendingNativeEditorSaveRequestId = null
            nativeEditorSaveStatus.value = NativeEditorSaveUiState("", "invalid")
            return
        }

        nativeEditorSaveRequestId += 1L
        val requestId = nativeEditorSaveRequestId.toString()
        pendingNativeEditorSaveRequestId = requestId
        nativeEditorSaveStatus.value = NativeEditorSaveUiState(requestId, "pending")

        val externalPath = nativeEditorExternalPath.value
        if (externalPath != null) {
            requestNativeExternalEditorSave(draft, externalPath, requestId)
            return
        }

        // Kotlin now commits the native editor draft directly. The WebView is
        // no longer the save authority for the native editor surface.
        stateIoExecutor.execute {
            if (!nativeEditorDraftStore.save(draft)) {
                runOnUiThread {
                    if (pendingNativeEditorSaveRequestId != requestId) return@runOnUiThread
                    nativeEditorSaveStatus.value = NativeEditorSaveUiState(requestId, "failed")
                    pendingNativeEditorSaveRequestId = null
                    appendActivityLog("NativeEditor", "Save stopped because the recovery journal could not be persisted")
                }
                return@execute
            }

            val repository = NativeWorkspaceRepository(
                File(filesDir, LegacyWorkspaceStorageKeys.IDE_SNAPSHOT_FILE)
            )
            val result = repository.saveDraft(draft, System.currentTimeMillis())
            runOnUiThread {
                if (pendingNativeEditorSaveRequestId != requestId) return@runOnUiThread
                when (result) {
                    is NativeWorkspaceRepository.SaveDraftResult.Saved -> {
                        val savedDraft = draft.markSaved(result.updatedFile.updatedAt)
                        nativeWorkspaceSnapshotJson.value = result.rawJson
                        nativeWorkspaceSnapshotRevision.value += 1L
                        nativeEditorPrototypeFile.value = result.updatedFile
                        nativeEditorRestoredDraft.value = savedDraft
                        nativeEditorCurrentDraft.value = savedDraft
                        nativeEditorSaveStatus.value = NativeEditorSaveUiState(
                            requestId, "saved", result.updatedFile.updatedAt
                        )
                        pendingNativeEditorSaveRequestId = null
                        clearNativeEditorDraftJournal()
                        appendActivityLog("NativeEditor", "Draft committed by the Kotlin workspace repository")
                    }
                    is NativeWorkspaceRepository.SaveDraftResult.Unchanged -> {
                        val source = result.snapshot.files.firstOrNull { it.id == draft.fileId }
                        val savedAt = source?.updatedAt ?: draft.sourceUpdatedAt
                        val savedDraft = draft.markSaved(savedAt)
                        nativeWorkspaceSnapshotJson.value = result.rawJson
                        nativeWorkspaceSnapshotRevision.value += 1L
                        if (source != null) nativeEditorPrototypeFile.value = source
                        nativeEditorRestoredDraft.value = savedDraft
                        nativeEditorCurrentDraft.value = savedDraft
                        nativeEditorSaveStatus.value = NativeEditorSaveUiState(requestId, "saved", savedAt)
                        pendingNativeEditorSaveRequestId = null
                        clearNativeEditorDraftJournal()
                    }
                    is NativeWorkspaceRepository.SaveDraftResult.Rejected -> {
                        val status = when (result.decision) {
                            NativeEditorSaveDecision.Missing -> "missing"
                            NativeEditorSaveDecision.Conflict -> "conflict"
                            NativeEditorSaveDecision.InvalidDraft -> "invalid"
                            NativeEditorSaveDecision.Unchanged -> "saved"
                            is NativeEditorSaveDecision.Ready -> "failed"
                        }
                        nativeEditorSaveStatus.value = NativeEditorSaveUiState(requestId, status)
                        pendingNativeEditorSaveRequestId = null
                        appendActivityLog("NativeEditor", "Native save rejected: $status")
                    }
                    is NativeWorkspaceRepository.SaveDraftResult.InvalidSnapshot -> {
                        nativeEditorSaveStatus.value = NativeEditorSaveUiState(requestId, "failed")
                        pendingNativeEditorSaveRequestId = null
                        appendActivityLog("NativeEditor", "Native save refused an invalid workspace snapshot")
                    }
                    is NativeWorkspaceRepository.SaveDraftResult.Unavailable -> {
                        nativeEditorSaveStatus.value = NativeEditorSaveUiState(requestId, "failed")
                        pendingNativeEditorSaveRequestId = null
                        appendActivityLog("NativeEditor", "Native save failed: ${result.cause.message}")
                    }
                }
            }
        }
    }

    private fun requestNativeExternalEditorSave(draft: NativeEditorDraft, path: String, requestId: String) {
        val normalizedPath = path.trim().trim('/')
        val segments = normalizedPath.split('/')
        if (segments.size < 2 || segments.first() != "DroidPy" || segments.any { it.isBlank() || it == "." || it == ".." || it.contains(92.toChar()) }) {
            nativeEditorSaveStatus.value = NativeEditorSaveUiState(requestId, "failed")
            pendingNativeEditorSaveRequestId = null
            return
        }
        stateIoExecutor.execute {
            try {
                val connection = (URL("http://127.0.0.1:${bridgePort}/sdcard/write").openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    connectTimeout = 10000
                    readTimeout = 30000
                    setRequestProperty("X-DroidPy-Token", bridgeToken)
                    setRequestProperty("Content-Type", "application/json; charset=utf-8")
                    doOutput = true
                }
                val payload = JSONObject().put("path", normalizedPath).put("content", draft.content)
                val responseCode = try {
                    connection.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
                    connection.responseCode
                } finally { connection.disconnect() }
                if (responseCode !in 200..299) error("Storage write failed (HTTP $responseCode)")
                runOnUiThread {
                    if (pendingNativeEditorSaveRequestId != requestId) return@runOnUiThread
                    val savedAt = System.currentTimeMillis()
                    val savedDraft = draft.markSaved(savedAt)
                    nativeEditorPrototypeFile.value = nativeEditorPrototypeFile.value?.copy(content = draft.content, updatedAt = savedAt)
                    nativeEditorCurrentDraft.value = savedDraft
                    nativeEditorRestoredDraft.value = savedDraft
                    nativeEditorSaveStatus.value = NativeEditorSaveUiState(requestId, "saved", savedAt)
                    pendingNativeEditorSaveRequestId = null
                    appendActivityLog("NativeEditor", "External Python file saved through the shared-storage bridge")
                }
            } catch (error: Exception) {
                runOnUiThread {
                    if (pendingNativeEditorSaveRequestId != requestId) return@runOnUiThread
                    nativeEditorSaveStatus.value = NativeEditorSaveUiState(requestId, "failed")
                    pendingNativeEditorSaveRequestId = null
                    appendActivityLog("NativeEditor", "External Python file save failed: ${error.message}")
                }
            }
        }
    }

    private fun requestNativeWorkspaceFileSelection(fileId: String) {
        if (fileId.isBlank() || fileId.length > 256) {
            nativeWorkspaceSelectionStatus.value = "failed"
            return
        }
        nativeWorkspaceSelectionRequestId += 1L
        val requestId = nativeWorkspaceSelectionRequestId.toString()
        nativeWorkspaceSelectionStatus.value = "pending"
        val script = """
            window.dispatchEvent(new CustomEvent('droidpy-native-select-file', {
              detail: { fileId: ${JSONObject.quote(fileId)}, requestId: ${JSONObject.quote(requestId)} }
            }));
        """.trimIndent()
        if (!::webView.isInitialized) {
            nativeWorkspaceSelectionStatus.value = "failed"
            return
        }
        webView.post { webView.evaluateJavascript(script, null) }
    }

    @Suppress("DEPRECATION")
    private fun getAppVersionName(): String = try {
        packageManager.getPackageInfo(packageName, 0).versionName ?: "1.2.34"
    } catch (_: Exception) {
        "1.2.34"
    }

    private fun restoreWorkspaceNavigationState(savedState: Bundle?) {
        if (savedState == null) return

        fun <T : Enum<T>> enumOrDefault(type: Class<T>, key: String, fallback: T): T {
            val value = savedState.getString(key) ?: return fallback
            return try { java.lang.Enum.valueOf(type, value) } catch (_: Exception) { fallback }
        }

        val defaults = WorkspaceNavigationSnapshot()
        val history = savedState.getStringArrayList(STATE_PHONE_HISTORY)
            ?.mapNotNull { value ->
                try { WorkspaceDestination.valueOf(value) } catch (_: Exception) { null }
            }
            .orEmpty()
        workspaceNavigationState.restore(
            WorkspaceNavigationSnapshot(
                profile = enumOrDefault(WorkspaceProfile::class.java, STATE_PROFILE, defaults.profile),
                phoneDestination = enumOrDefault(WorkspaceDestination::class.java, STATE_PHONE_DESTINATION, defaults.phoneDestination),
                tabletDestination = enumOrDefault(WorkspaceDestination::class.java, STATE_TABLET_DESTINATION, defaults.tabletDestination),
                splitEnabled = savedState.getBoolean(STATE_SPLIT_ENABLED, defaults.splitEnabled),
                splitRatio = savedState.getFloat(STATE_SPLIT_RATIO, defaults.splitRatio),
                overlay = enumOrDefault(WorkspaceOverlay::class.java, STATE_OVERLAY, defaults.overlay),
                phoneHistory = history
            )
        )
        nativeSettingsOpen.value = savedState.getBoolean(STATE_NATIVE_SETTINGS_OPEN, false)
        val savedPreferences = savedState.getString(STATE_NATIVE_SETTINGS_PREFERENCES)
        if (!savedPreferences.isNullOrBlank()) {
            try {
                val incoming = JSONObject(savedPreferences)
                nativeSettingsPreferences.value = NativeEditorPreferences(
                    fontSize = incoming.optInt("fontSize", 14).coerceIn(11, 22),
                    tabSize = incoming.optInt("tabSize", 4).let { if (it == 2) 2 else 4 },
                    wordWrap = incoming.optBoolean("wordWrap", true),
                    showSymbolBar = incoming.optBoolean("showSymbolBar", true),
                    theme = incoming.optString("theme", "dark"),
                    locale = incoming.optString("locale", "zh-TW"),
                    enable3dBg = incoming.optBoolean("enable3dBg", true),
                    atmosphere3dMode = incoming.optString("atmosphere3dMode", "auto"),
                    workspaceTransparency = incoming.optInt("workspaceTransparency", 35).coerceIn(0, 100),
                    autoUpdatePackages = incoming.optBoolean("autoUpdatePackages", false),
                    pipTrustedHostEmergency = incoming.optBoolean("pipTrustedHostEmergency", false)
                )
            } catch (_: Exception) {
                nativeSettingsPreferences.value = NativeEditorPreferences()
            }
        }
        appendActivityLog("Navigation", "Restored native workspace and settings state after Activity recreation")
    }

    private fun saveWorkspaceNavigationState(outState: Bundle) {
        val state = workspaceNavigationState.snapshot
        outState.putString(STATE_PROFILE, state.profile.name)
        outState.putString(STATE_PHONE_DESTINATION, state.phoneDestination.name)
        outState.putString(STATE_TABLET_DESTINATION, state.tabletDestination.name)
        outState.putBoolean(STATE_SPLIT_ENABLED, state.splitEnabled)
        outState.putFloat(STATE_SPLIT_RATIO, state.splitRatio)
        outState.putString(STATE_OVERLAY, state.overlay.name)
        outState.putStringArrayList(STATE_PHONE_HISTORY, ArrayList(state.phoneHistory.map { it.name }))
        outState.putBoolean(STATE_NATIVE_SETTINGS_OPEN, nativeSettingsOpen.value)
        val preferences = nativeSettingsPreferences.value
        outState.putString(
            STATE_NATIVE_SETTINGS_PREFERENCES,
            JSONObject()
                .put("fontSize", preferences.fontSize)
                .put("tabSize", preferences.tabSize)
                .put("wordWrap", preferences.wordWrap)
                .put("showSymbolBar", preferences.showSymbolBar)
                .put("theme", preferences.theme)
                .put("locale", preferences.locale)
                .put("enable3dBg", preferences.enable3dBg)
                .put("atmosphere3dMode", preferences.atmosphere3dMode)
                .put("workspaceTransparency", preferences.workspaceTransparency)
                .put("autoUpdatePackages", preferences.autoUpdatePackages)
                .put("pipTrustedHostEmergency", preferences.pipTrustedHostEmergency)
                .toString()
        )
    }

    private var exitToast: Toast? = null
    private val stateIoExecutor = java.util.concurrent.Executors.newSingleThreadExecutor()
    private val updatePrefs by lazy { getSharedPreferences("droidpy_update_flow", Context.MODE_PRIVATE) }
    private val pendingInstallKey = "pending_verified_apk_path"
    private val bridgeToken: String by lazy { loadOrCreateBridgeToken() }
    // Stable and Beta installations must not contend for the same localhost port.
    private val bridgePort: Int get() = if (packageName.endsWith(".beta")) 8766 else 8765

    // A user-visible copy is kept in shared internal storage (Downloads/DroidPy).
    // The private filesDir copy remains the authoritative app-local diagnostic log.
    @Volatile private var sharedDiagnosticLogUri: Uri? = null

    @Synchronized
    private fun getSharedDiagnosticLogUri(): Uri? {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return null
        sharedDiagnosticLogUri?.let { return it }
        return try {
            val resolver = contentResolver
            // Stable and Beta share external storage, so they must not create the
            // same MediaStore entry. Keep the stable path unchanged for existing users.
            val appLogFolder = if (packageName.endsWith(".beta")) "DroidPy/Beta/" else "DroidPy/"
            val relativePath = Environment.DIRECTORY_DOWNLOADS + "/" + appLogFolder
            val projection = arrayOf(MediaStore.MediaColumns._ID)
            val selection = "${MediaStore.MediaColumns.DISPLAY_NAME}=? AND ${MediaStore.MediaColumns.RELATIVE_PATH}=?"
            val args = arrayOf("droidpy-startup.log", relativePath)
            val existing = resolver.query(MediaStore.Downloads.EXTERNAL_CONTENT_URI, projection, selection, args, null)
                ?.use { cursor ->
                    if (cursor.moveToFirst()) {
                        android.content.ContentUris.withAppendedId(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cursor.getLong(0))
                    } else null
                }
            val uri = existing ?: resolver.insert(
                MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                ContentValues().apply {
                    put(MediaStore.MediaColumns.DISPLAY_NAME, "droidpy-startup.log")
                    put(MediaStore.MediaColumns.MIME_TYPE, "text/plain")
                    put(MediaStore.MediaColumns.RELATIVE_PATH, relativePath)
                    put(MediaStore.MediaColumns.IS_PENDING, 0)
                }
            )
            sharedDiagnosticLogUri = uri
            uri
        } catch (error: Exception) {
            val detail = "Unable to prepare shared diagnostic log: ${error.javaClass.simpleName}: ${error.message}"
            android.util.Log.e("DroidPy", detail, error)
            try {
                File(filesDir, "droidpy_native.log").appendText("[${System.currentTimeMillis()}] [Storage] $detail\n", Charsets.UTF_8)
            } catch (_: Exception) { }
            null
        }
    }

    @Synchronized
    private fun writeSharedDiagnosticLog(line: String, reset: Boolean = false) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val uri = getSharedDiagnosticLogUri() ?: return
                val output = contentResolver.openOutputStream(uri, if (reset) "rwt" else "wa")
                    ?: throw IllegalStateException("ContentResolver returned no output stream for $uri")
                output.bufferedWriter(Charsets.UTF_8).use {
                    if (line.isNotEmpty()) it.append(line)
                    if (line.isNotEmpty() && !line.endsWith("\n")) it.newLine()
                }
            } else {
                val base = getExternalFilesDir(Environment.DIRECTORY_DOCUMENTS) ?: filesDir
                val appLogFolder = if (packageName.endsWith(".beta")) "DroidPy/Beta" else "DroidPy"
                val target = File(base, "$appLogFolder/droidpy-startup.log")
                target.parentFile?.mkdirs()
                if (reset) target.writeText("", Charsets.UTF_8)
                else if (line.isNotEmpty()) target.appendText(line + if (line.endsWith("\n")) "" else "\n", Charsets.UTF_8)
            }
        } catch (error: Exception) {
            val detail = "Unable to write shared diagnostic log: ${error.javaClass.simpleName}: ${error.message}"
            android.util.Log.e("DroidPy", detail, error)
            try {
                File(filesDir, "droidpy_native.log").appendText("[${System.currentTimeMillis()}] [Storage] $detail\n", Charsets.UTF_8)
            } catch (_: Exception) { }
        }
    }

    private fun appendActivityLog(tag: String, message: String) {
        try {
            val stamp = java.text.SimpleDateFormat("HH:mm:ss.SSS", java.util.Locale.US).format(java.util.Date())
            val line = "[$stamp] [$tag] $message"
            val target = File(filesDir, "droidpy_native.log")
            target.parentFile?.mkdirs()
            target.appendText(line + "\n", Charsets.UTF_8)
            writeSharedDiagnosticLog(line)
            android.util.Log.i("DroidPy", "[$tag] $message")
        } catch (_: Exception) {
        }
    }
    // Class-level helper: startup code invokes this throughout the initialization thread.
    // Keep it outside the thread lambda so every call is in scope before execution.
    private fun appendStartupLog(tag: String, msg: String) {
        appendActivityLog(tag, msg)
    }

    private fun installCrashDiagnostics() {
        synchronized(MainActivity::class.java) {
            if (crashDiagnosticsInstalled) return
            crashDiagnosticsInstalled = true
            val previous = Thread.getDefaultUncaughtExceptionHandler()
            Thread.setDefaultUncaughtExceptionHandler { thread, error ->
                try {
                    val stamp = java.text.SimpleDateFormat("yyyy-MM-dd HH:mm:ss.SSS", java.util.Locale.US).format(java.util.Date())
                    val target = File(filesDir, "droidpy_native.log")
                    target.parentFile?.mkdirs()
                    val stack = android.util.Log.getStackTraceString(error)
                    val fatalText = "[$stamp] [FATAL] Uncaught exception on ${thread.name}:\n$stack\n"
                    target.appendText("\n" + fatalText, Charsets.UTF_8)
                    writeSharedDiagnosticLog(fatalText)
                    android.util.Log.e("DroidPy", "[FATAL] Uncaught exception on ${thread.name}: $stack")
                } catch (_: Exception) {
                }
                if (previous != null) previous.uncaughtException(thread, error)
                else {
                    android.os.Process.killProcess(android.os.Process.myPid())
                    kotlin.system.exitProcess(10)
                }
            }
        }
    }

    private fun getOrStartRetainedBridge(usrDir: File, workspaceDir: File, bridgeAllowedOrigin: String): EmbeddedTermuxBridge {
        synchronized(MainActivity::class.java) {
            val existing = retainedBridge
            if (existing != null && existing.isRunning()) {
                appendActivityLog("Bridge", "Reusing process-retained EmbeddedTermuxBridge")
                return existing
            }
            val created = EmbeddedTermuxBridge(
                appContext = applicationContext,
                usrDir = usrDir,
                workspaceDir = workspaceDir,
                token = bridgeToken,
                allowedOrigin = bridgeAllowedOrigin,
                assetManager = assets,
                port = bridgePort
            )
            created.start()
            retainedBridge = created
            return created
        }
    }

    private fun loadOrCreateBridgeToken(): String {
        val tokenFile = File(filesDir, "droidpy_bridge_token")
        val existing = try {
            tokenFile.readText(Charsets.US_ASCII).trim()
        } catch (_: Exception) {
            ""
        }
        if (Regex("^[a-fA-F0-9]{64}$").matches(existing)) {
            return existing.lowercase()
        }

        val randomBytes = ByteArray(32)
        java.security.SecureRandom().nextBytes(randomBytes)
        val token = randomBytes.joinToString("") { byte -> "%02x".format(byte.toInt() and 0xff) }
        val tempFile = File(filesDir, "droidpy_bridge_token.tmp")
        try {
            tempFile.writeText(token, Charsets.US_ASCII)
            if (!tempFile.renameTo(tokenFile)) {
                tokenFile.writeText(token, Charsets.US_ASCII)
                tempFile.delete()
            }
        } catch (error: Exception) {
            tempFile.delete()
            throw IllegalStateException("Unable to persist the per-install DroidPy bridge token", error)
        }
        return token
    }

    private val mobileUaString =
        "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"
    private val desktopUaString =
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

    private fun normalizedOrigin(uri: Uri): String? {
        val scheme = uri.scheme?.lowercase() ?: return null
        val host = uri.host?.lowercase() ?: return null
        val port = if (uri.port >= 0) uri.port else when (scheme) {
            "http" -> 80
            "https" -> 443
            else -> return null
        }
        return "$scheme://$host:$port"
    }

    private fun isTrustedAppNavigation(uri: Uri): Boolean {
        if (uri.scheme.equals("file", ignoreCase = true)) {
            val expectedPath = trustedLocalWebPath ?: return false
            val actualPath = try {
                File(uri.path ?: return false).canonicalPath
            } catch (_: Exception) {
                return false
            }
            return actualPath == expectedPath
        }
        val expectedOrigin = trustedAppOrigin ?: return false
        return normalizedOrigin(uri) == expectedOrigin
    }

    inner class NativeDownloadBridge {
        @JavascriptInterface
        fun requestCreatePythonFile() {
            runOnUiThread {
                val input = EditText(this@MainActivity).apply {
                    hint = "main.py"
                    maxLines = 1
                    inputType = android.text.InputType.TYPE_CLASS_TEXT
                    imeOptions = EditorInfo.IME_ACTION_DONE
                    setSelectAllOnFocus(true)
                    gravity = Gravity.CENTER_VERTICAL
                    minHeight = (56 * resources.displayMetrics.density).toInt()
                    val horizontalPadding = (16 * resources.displayMetrics.density).toInt()
                    val verticalTopPadding = (10 * resources.displayMetrics.density).toInt()
                    val verticalBottomPadding = (22 * resources.displayMetrics.density).toInt()
                    setPadding(horizontalPadding, verticalTopPadding, horizontalPadding, verticalBottomPadding)
                }
                val chinese = nativeSettingsPreferences.value.locale.startsWith("zh")
                val dialog = android.app.AlertDialog.Builder(this@MainActivity)
                    .setTitle(if (chinese) "新增 Python 檔案" else "New Python file")
                    .setView(input)
                    .setNegativeButton(if (chinese) "取消" else "Cancel", null)
                    .setPositiveButton(if (chinese) "建立" else "Create", null)
                    .create()
                dialog.setOnShowListener {
                    dialog.getButton(android.app.AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                        val rawName = input.text?.toString()?.trim().orEmpty()
                        val safeBase = rawName.replace("/", "").replace("\\", "").trim()
                        if (safeBase.isBlank() || safeBase == "." || safeBase == ".." ||
                            safeBase.any { it.isISOControl() } || safeBase.length > 124) {
                            input.error = if (chinese) "請輸入有效的檔案名稱" else "Enter a valid file name"
                            return@setOnClickListener
                        }
                        val fileName = if (safeBase.endsWith(".py", ignoreCase = true)) safeBase else "$safeBase.py"
                        if (!::webView.isInitialized) {
                            Toast.makeText(this@MainActivity, if (chinese) "編輯器尚未準備好" else "Editor is not ready", Toast.LENGTH_SHORT).show()
                            return@setOnClickListener
                        }
                        val event = "window.dispatchEvent(new CustomEvent('droidpy-create-python-file', { detail: { name: ${JSONObject.quote(fileName)} } }));"
                        webView.post { webView.evaluateJavascript(event, null) }
                        dialog.dismiss()
                    }
                }
                dialog.show()
                input.requestFocus()
                input.post {
                    val imm = getSystemService(Context.INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager
                    imm.showSoftInput(input, android.view.inputmethod.InputMethodManager.SHOW_IMPLICIT)
                }
            }
        }

        @JavascriptInterface
        fun setSystemBarAppearance(isDark: Boolean) {
            runOnUiThread {
                WindowInsetsControllerCompat(window, window.decorView).apply {
                    isAppearanceLightStatusBars = !isDark
                    isAppearanceLightNavigationBars = !isDark
                }
            }
        }

        /**
         * Transitional mirror of the React workspace state. React remains the
         * visible UI owner until native Compose navigation is wired end-to-end.
         */
        @JavascriptInterface
        fun syncWorkspaceNavigation(
            profile: String,
            phoneDestination: String,
            tabletDestination: String,
            overlay: String,
            splitEnabled: Boolean
        ): String {
            fun <T : Enum<T>> enumOrDefault(type: Class<T>, value: String, fallback: T): T =
                try { java.lang.Enum.valueOf(type, value.uppercase()) } catch (_: Exception) { fallback }

            val nextProfile = enumOrDefault(
                WorkspaceProfile::class.java, profile, WorkspaceProfile.PHONE_SINGLE
            )
            val nextPhone = enumOrDefault(
                WorkspaceDestination::class.java, phoneDestination, WorkspaceDestination.EDITOR
            )
            val nextTablet = enumOrDefault(
                WorkspaceDestination::class.java, tabletDestination, WorkspaceDestination.EDITOR
            )
            val nextOverlay = enumOrDefault(
                WorkspaceOverlay::class.java, overlay, WorkspaceOverlay.NONE
            )
            val profileChanged = workspaceNavigationState.snapshot.profile != nextProfile
            workspaceNavigationState.setProfile(nextProfile)
            if (profileChanged) {
                // Rotation/profile adaptation restores the matching pane; it is
                // not a user navigation and must not pollute the Back history.
                workspaceNavigationState.synchronizePhone(nextPhone)
            } else {
                workspaceNavigationState.navigatePhone(nextPhone)
            }
            workspaceNavigationState.navigateTablet(nextTablet)
            workspaceNavigationState.setSplitEnabled(splitEnabled)
            val effectiveOverlay = when {
                nextOverlay != WorkspaceOverlay.NONE -> nextOverlay
                (nextProfile == WorkspaceProfile.TABLET_LANDSCAPE &&
                    nextTablet == WorkspaceDestination.FILES) ||
                    (nextProfile != WorkspaceProfile.TABLET_LANDSCAPE &&
                        nextPhone == WorkspaceDestination.FILES) -> WorkspaceOverlay.FILE_BROWSER
                else -> WorkspaceOverlay.NONE
            }
            workspaceNavigationState.showOverlay(effectiveOverlay)
            // Wait for both sides of the first usable frame: WebView must have
            // committed visible page content, and React must have supplied the real profile.
            runOnUiThread {
                nativeWorkspaceSyncReceived = true
                nativeWorkspaceNavigationReady.value = nativeWorkspacePageCommitted && nativeWorkspaceSyncReceived
            }

            val state = workspaceNavigationState.snapshot
            return JSONObject()
                .put("profile", state.profile.name)
                .put("phoneDestination", state.phoneDestination.name)
                .put("tabletDestination", state.tabletDestination.name)
                .put("overlay", state.overlay.name)
                .put("splitEnabled", state.splitEnabled)
                .put("splitRatio", state.splitRatio.toDouble())
                .put("phoneHistory", org.json.JSONArray(state.phoneHistory.map { it.name }))
                .toString()
        }

        @JavascriptInterface
        fun handleWorkspaceBack(): String {
            val disposition = workspaceNavigationState.handleBack()
            val state = workspaceNavigationState.snapshot
            return JSONObject()
                .put("disposition", disposition.name)
                .put("profile", state.profile.name)
                .put("phoneDestination", state.phoneDestination.name)
                .put("tabletDestination", state.tabletDestination.name)
                .put("overlay", state.overlay.name)
                .put("splitEnabled", state.splitEnabled)
                .put("splitRatio", state.splitRatio.toDouble())
                .put("phoneHistory", org.json.JSONArray(state.phoneHistory.map { it.name }))
                .toString()
        }

        @JavascriptInterface
        fun getWorkspaceNavigationState(): String {
            val state = workspaceNavigationState.snapshot
            return JSONObject()
                .put("profile", state.profile.name)
                .put("phoneDestination", state.phoneDestination.name)
                .put("tabletDestination", state.tabletDestination.name)
                .put("overlay", state.overlay.name)
                .put("splitEnabled", state.splitEnabled)
                .put("splitRatio", state.splitRatio.toDouble())
                .put("phoneHistory", org.json.JSONArray(state.phoneHistory.map { it.name }))
                .toString()
        }

        @JavascriptInterface
        fun openNativeSettings(settingsJson: String) {
            val incoming = try { JSONObject(settingsJson) } catch (_: Exception) { JSONObject() }
            val next = NativeEditorPreferences(
                fontSize = incoming.optInt("fontSize", 14).coerceIn(11, 22),
                tabSize = incoming.optInt("tabSize", 4).let { if (it == 2) 2 else 4 },
                wordWrap = incoming.optBoolean("wordWrap", true),
                showSymbolBar = incoming.optBoolean("showSymbolBar", true),
                theme = incoming.optString("theme", "dark"),
                locale = incoming.optString("locale", "zh-TW"),
                enable3dBg = incoming.optBoolean("enable3dBg", true),
                atmosphere3dMode = incoming.optString("atmosphere3dMode", "auto"),
                workspaceTransparency = incoming.optInt("workspaceTransparency", 35).coerceIn(0, 100),
                autoUpdatePackages = incoming.optBoolean("autoUpdatePackages", false),
                pipTrustedHostEmergency = incoming.optBoolean("pipTrustedHostEmergency", false)
            )
            runOnUiThread {
                nativeSettingsPreferences.value = next
                nativeSettingsOpen.value = true
                workspaceNavigationState.showOverlay(WorkspaceOverlay.SETTINGS)
            }
        }

        /**
         * Native backup storage is authoritative on Android. The first write
         * imports the existing localStorage JSON unchanged after strict validation.
         */
        @JavascriptInterface
        fun readScriptBackups(): String {
            val future = stateIoExecutor.submit<String> {
                try { nativeScriptBackupRepository.readRawStore() ?: "" }
                catch (_: Exception) { "__DROIDPY_NATIVE_BACKUP_STORE_ERROR__" }
            }
            return try { future.get(30, java.util.concurrent.TimeUnit.SECONDS) }
            catch (_: Exception) { "__DROIDPY_NATIVE_BACKUP_STORE_ERROR__" }
        }

        @JavascriptInterface
        fun writeScriptBackups(json: String): Boolean {
            if (json.isBlank() || json.length > 16 * 1024 * 1024) return false
            val future = stateIoExecutor.submit<Boolean> {
                nativeScriptBackupRepository.replaceFromLegacyJson(json)
            }
            return try { future.get(30, java.util.concurrent.TimeUnit.SECONDS) }
            catch (_: Exception) { false }
        }

        private val nativeBackupOperationError = "__DROIDPY_NATIVE_BACKUP_OPERATION_ERROR__"

        private fun awaitNativeBackupOperation(operation: () -> String): String {
            val future = stateIoExecutor.submit<String> {
                try { operation() } catch (_: Exception) { "$nativeBackupOperationError" }
            }
            return try { future.get(30, java.util.concurrent.TimeUnit.SECONDS) }
            catch (_: Exception) { "$nativeBackupOperationError" }
        }

        private fun encodeNativeBackupMutation(result: NativeScriptBackupRepository.MutationResult): String =
            when (result) {
                is NativeScriptBackupRepository.MutationResult.Updated -> nativeScriptBackupRepository.encodeBackups(result.backups)
                else -> "$nativeBackupOperationError"
            }

        /** Creates a backup from the current editor/workspace file payload using native validation and storage. */
        @JavascriptInterface
        fun createScriptBackup(filesJson: String, label: String, reason: String, createdAtMillis: Long): String {
            if (filesJson.isBlank() || filesJson.length > 16 * 1024 * 1024) return "$nativeBackupOperationError"
            return awaitNativeBackupOperation {
                val rows = org.json.JSONArray(filesJson)
                if (rows.length() == 0) return@awaitNativeBackupOperation "$nativeBackupOperationError"
                val files = ArrayList<NativePythonFile>(rows.length())
                for (index in 0 until rows.length()) {
                    val item = rows.optJSONObject(index) ?: return@awaitNativeBackupOperation "$nativeBackupOperationError"
                    val id = item.optString("id", "")
                    val name = item.optString("name", "")
                    if (id.isBlank() || name.isBlank() || !item.has("content") || item.isNull("content")) {
                        return@awaitNativeBackupOperation "$nativeBackupOperationError"
                    }
                    val content = item.opt("content") as? String ?: return@awaitNativeBackupOperation "$nativeBackupOperationError"
                    val updatedAt = item.opt("updatedAt") as? Number
                    files += NativePythonFile(id, name, content, updatedAt?.toLong() ?: createdAtMillis)
                }
                val backupReason = when (reason) {
                    "pre-restore" -> org.droidpy.app.data.files.NativeBackupReason.PRE_RESTORE
                    "import" -> org.droidpy.app.data.files.NativeBackupReason.IMPORT
                    else -> org.droidpy.app.data.files.NativeBackupReason.MANUAL
                }
                encodeNativeBackupMutation(nativeScriptBackupRepository.create(files, label, backupReason, createdAtMillis))
            }
        }

        /** Deletes exactly one selected snapshot; invalid/corrupt stores are never rewritten. */
        @JavascriptInterface
        fun deleteScriptBackup(id: String): String {
            if (id.isBlank() || id.length > 256) return "$nativeBackupOperationError"
            return awaitNativeBackupOperation {
                encodeNativeBackupMutation(nativeScriptBackupRepository.delete(id))
            }
        }

        /** Imports only the legacy-supported envelope/flat JSON formats after native parsing. */
        @JavascriptInterface
        fun importScriptBackup(rawJson: String, importedAtMillis: Long): String {
            if (rawJson.isBlank() || rawJson.length > 16 * 1024 * 1024) return "$nativeBackupOperationError"
            return awaitNativeBackupOperation {
                val candidate = when (val parsed = org.droidpy.app.data.files.LegacyScriptBackupReader.readImportCandidate(rawJson)) {
                    is org.droidpy.app.data.files.LegacyBackupImportReadResult.Valid -> parsed.candidate
                    org.droidpy.app.data.files.LegacyBackupImportReadResult.Invalid -> return@awaitNativeBackupOperation "$nativeBackupOperationError"
                }
                encodeNativeBackupMutation(nativeScriptBackupRepository.import(candidate, importedAtMillis))
            }
        }

        /** Exports the selected native snapshot using the established v1 JSON envelope. */
        @JavascriptInterface
        fun exportScriptBackup(id: String, exportedAtMillis: Long): String {
            if (id.isBlank() || id.length > 256) return "$nativeBackupOperationError"
            return awaitNativeBackupOperation {
                val backups = when (val loaded = nativeScriptBackupRepository.load()) {
                    is NativeScriptBackupRepository.LoadResult.Ready -> loaded.backups
                    else -> return@awaitNativeBackupOperation "$nativeBackupOperationError"
                }
                val backup = backups.firstOrNull { it.id == id }
                    ?: return@awaitNativeBackupOperation "$nativeBackupOperationError"
                org.droidpy.app.data.files.NativeScriptBackupExporter.encode(backup, exportedAtMillis)
            }
        }

        /**
         * Commits project-file mutations through the native workspace repository.
         * The caller supplies its latest in-memory snapshot so delayed WebView
         * persistence cannot cause a file operation to discard recent edits.
         */
        @JavascriptInterface
        fun mutateNativeWorkspaceFile(
            operation: String,
            fileId: String,
            name: String,
            content: String,
            sourceJson: String
        ): String {
            if (sourceJson.isBlank() || sourceJson.toByteArray(Charsets.UTF_8).size > NativeWorkspaceSnapshotWriter.MAX_SNAPSHOT_BYTES) {
                return JSONObject().put("ok", false).put("reason", "INVALID_SNAPSHOT").toString()
            }
            if (operation !in setOf("create", "rename", "delete") || fileId.length > 256 ||
                name.length > 128 || content.toByteArray(Charsets.UTF_8).size > 2 * 1024 * 1024) {
                return JSONObject().put("ok", false).put("reason", "INVALID_REQUEST").toString()
            }

            val future = stateIoExecutor.submit<String> {
                val repository = NativeWorkspaceRepository(
                    File(filesDir, LegacyWorkspaceStorageKeys.IDE_SNAPSHOT_FILE)
                )
                val outcome = when (operation) {
                    "create" -> repository.createFile(name, content, System.currentTimeMillis(), sourceJson)
                    "rename" -> repository.renameFile(fileId, name, System.currentTimeMillis(), sourceJson)
                    else -> repository.deleteFile(fileId, sourceJson)
                }
                when (outcome) {
                    is NativeWorkspaceRepository.MutationResult.Updated -> JSONObject()
                        .put("ok", true)
                        .put("snapshotJson", outcome.rawJson)
                        .toString()
                    is NativeWorkspaceRepository.MutationResult.Rejected -> JSONObject()
                        .put("ok", false)
                        .put("reason", outcome.reason.name)
                        .toString()
                    is NativeWorkspaceRepository.MutationResult.InvalidSnapshot -> JSONObject()
                        .put("ok", false)
                        .put("reason", "INVALID_SNAPSHOT")
                        .toString()
                    is NativeWorkspaceRepository.MutationResult.Unavailable -> JSONObject()
                        .put("ok", false)
                        .put("reason", "UNAVAILABLE")
                        .toString()
                }
            }

            return try {
                val response = future.get(30, java.util.concurrent.TimeUnit.SECONDS)
                val parsed = JSONObject(response)
                if (parsed.optBoolean("ok")) {
                    val committedJson = parsed.getString("snapshotJson")
                    runOnUiThread {
                        nativeWorkspaceSnapshotJson.value = committedJson
                        nativeWorkspaceSnapshotRevision.value += 1L
                    }
                }
                response
            } catch (_: Exception) {
                JSONObject().put("ok", false).put("reason", "UNAVAILABLE").toString()
            }
        }

        /**
         * Durably replaces the private workspace snapshot on the same serialized
         * I/O queue used by ordinary snapshot writes.
         */
        @JavascriptInterface
        fun persistNativeWorkspaceSnapshot(json: String): Boolean {
            if (json.isBlank() || json.length > NativeWorkspaceSnapshotWriter.MAX_SNAPSHOT_BYTES) return false
            val future = stateIoExecutor.submit<Boolean> {
                NativeWorkspaceSnapshotWriter.write(
                    File(filesDir, LegacyWorkspaceStorageKeys.IDE_SNAPSHOT_FILE),
                    json
                )
            }
            return try {
                future.get(30, java.util.concurrent.TimeUnit.SECONDS)
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun completeNativeWorkspaceFileSelection(requestId: String, success: Boolean, selectedFileId: String) {
            runOnUiThread {
                if (requestId != nativeWorkspaceSelectionRequestId.toString()) return@runOnUiThread
                nativeWorkspaceSelectionStatus.value = if (success) "success" else "failed"
                if (success && selectedFileId.isNotBlank()) {
                    showNativeWorkspaceRoute(null)
                    nativeSettingsOpen.value = false
                }
            }
        }

        /** Receives a bounded in-memory mirror; this method never writes storage. */
        @JavascriptInterface
        fun syncNativeWorkspaceSnapshot(json: String): Boolean {
            if (json.isBlank() || json.length > 8 * 1024 * 1024) return false
            runOnUiThread {
                nativeWorkspaceSnapshotJson.value = json
                nativeWorkspaceSnapshotRevision.value += 1L
                // React sends this mirror after committing the private snapshot.
                // If its acknowledgement was lost during a reload, compare the
                // exact file revision before deciding the native draft is saved.
            }
            return true
        }

        /**
         * Hands an editor run to the native Compose terminal on phone/portrait.
         * Tablet landscape deliberately stays on the existing split WebView runner.
         */
        @JavascriptInterface
        fun runNativeScript(entry: String, filesJson: String): Boolean {
            if (entry.isBlank() || entry.length > 1024 || filesJson.isBlank() ||
                filesJson.toByteArray(Charsets.UTF_8).size > 7 * 1024 * 1024) return false
            if (workspaceNavigationState.snapshot.profile == WorkspaceProfile.TABLET_LANDSCAPE) return false
            val rows = try { org.json.JSONArray(filesJson) } catch (_: Exception) { return false }
            if (rows.length() == 0 || rows.length() > 512) return false
            var totalBytes = 0L
            var entryFound = false
            for (index in 0 until rows.length()) {
                val item = rows.optJSONObject(index) ?: return false
                val name = item.optString("name", "")
                val content = item.opt("content") as? String ?: return false
                if (name.isBlank() || name.length > 1024 || name.startsWith("/") ||
                    name.replace("\\", "/").split("/").any { it.isBlank() || it == "." || it == ".." }) return false
                totalBytes += content.toByteArray(Charsets.UTF_8).size
                if (totalBytes > 7 * 1024 * 1024) return false
                if (name == entry) entryFound = true
            }
            if (!entryFound || !entry.endsWith(".py", ignoreCase = true)) return false
            val accepted = nativeTerminalController.runProject(entry, rows.toString())
            if (!accepted) return false
            appendActivityLog("NativeTerminal", "Editor script forwarded to native PTY: $entry")
            runOnUiThread {
                nativeSettingsOpen.value = false
                workspaceNavigationState.navigatePhone(WorkspaceDestination.TERMINAL)
                workspaceNavigationState.showOverlay(WorkspaceOverlay.NONE)
            }
            return true
        }

        @JavascriptInterface
        fun isNativeApp(): Boolean = true

        @JavascriptInterface
        fun getBridgeToken(): String = bridgeToken

        @JavascriptInterface
        fun getBridgeEndpoint(): String = "http://127.0.0.1:${bridgePort}"

        @JavascriptInterface
        fun getAppVersionName(): String {
            return try {
                @Suppress("DEPRECATION")
                packageManager.getPackageInfo(packageName, 0).versionName ?: "1.2.34"
            } catch (_: Exception) {
                "1.2.34"
            }
        }

        @JavascriptInterface
        fun copyToClipboard(text: String): Boolean {
            return try {
                val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                cm.setPrimaryClip(ClipData.newPlainText("DroidPy", text))
                true
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun downloadAndInstallApk(apkUrl: String, fileName: String) {
            downloadAndInstallApkInternal(apkUrl, fileName, null)
        }

        fun downloadAndInstallApkVerified(apkUrl: String, fileName: String, expectedSha256: String?, expectedSizeBytes: Long) {
            downloadAndInstallApkInternal(apkUrl, fileName, expectedSha256, expectedSizeBytes)
        }

        private fun downloadAndInstallApkInternal(apkUrl: String, fileName: String, expectedSha256: String?, expectedSizeBytes: Long = 0L) {
            val safeName = File(fileName).name.ifBlank { "DroidPy-update.apk" }.let {
                if (it.lowercase().endsWith(".apk")) it else "$it.apk"
            }
            val maxApkBytes = 300L * 1024L * 1024L
            var activeConnection: HttpURLConnection? = null
            var partialFile: File? = null

            fun emitProgress(status: String, progress: Int, downloaded: Long = 0L, total: Long = 0L, message: String = "") {
                val payload = JSONObject()
                    .put("status", status)
                    .put("progress", progress)
                    .put("downloadedBytes", downloaded)
                    .put("totalBytes", total)
                    .put("fileName", safeName)
                    .put("message", message)
                val js = "window.dispatchEvent(new CustomEvent('droidpy-apk-download', { detail: ${payload.toString()} }));"
                runOnUiThread {
                    nativeUpdaterDownloadState.value = NativeUpdaterDownloadState(
                        status = status,
                        progress = progress,
                        downloadedBytes = downloaded,
                        totalBytes = total,
                        fileName = safeName,
                        message = message
                    )
                    webView.evaluateJavascript(js, null)
                }
            }

            fun validateGithubAssetUrl(raw: String): URL {
                val url = URL(raw)
                val uri = url.toURI()
                val host = (uri.host ?: "").lowercase(java.util.Locale.US)
                val allowedHost = host == "github.com" ||
                    host == "api.github.com" ||
                    host == "objects.githubusercontent.com" ||
                    host == "release-assets.githubusercontent.com"
                if (uri.scheme != "https" || uri.rawUserInfo != null ||
                    (uri.port != -1 && uri.port != 443) || !allowedHost
                ) {
                    throw SecurityException("更新下載網址不是受信任的 GitHub HTTPS 資產網址")
                }
                return url
            }

            fun certificateFingerprint(signature: android.content.pm.Signature): String {
                return java.security.MessageDigest.getInstance("SHA-256")
                    .digest(signature.toByteArray())
                    .joinToString("") { byte ->
                        "%02X".format(java.util.Locale.US, byte.toInt() and 0xff)
                    }
            }

            @Suppress("DEPRECATION")
            fun signerMatchesInstalledApp(apkPath: String): Boolean {
                val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    PackageManager.GET_SIGNING_CERTIFICATES
                } else {
                    PackageManager.GET_SIGNATURES
                }
                val archiveInfo = packageManager.getPackageArchiveInfo(apkPath, flags) ?: return false
                if (archiveInfo.packageName != packageName) return false
                val installedInfo = packageManager.getPackageInfo(packageName, flags)

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    val installedSigning = installedInfo.signingInfo ?: return false
                    val archiveSigning = archiveInfo.signingInfo ?: return false
                    val installedCurrent = installedSigning.apkContentsSigners
                        ?.map(::certificateFingerprint)?.toSet().orEmpty()
                    val archiveCurrent = archiveSigning.apkContentsSigners
                        ?.map(::certificateFingerprint)?.toSet().orEmpty()
                    if (installedCurrent.isEmpty() || archiveCurrent.isEmpty()) return false

                    if (installedSigning.hasMultipleSigners() || archiveSigning.hasMultipleSigners()) {
                        return installedCurrent == archiveCurrent
                    }

                    val archiveHistory = archiveSigning.signingCertificateHistory
                        ?.map(::certificateFingerprint)?.toSet().orEmpty()
                    val compatibleHistory = if (archiveHistory.isNotEmpty()) archiveHistory else archiveCurrent
                    return compatibleHistory.containsAll(installedCurrent)
                }

                val installedSigners = installedInfo.signatures
                    ?.map(::certificateFingerprint)?.toSet().orEmpty()
                val archiveSigners = archiveInfo.signatures
                    ?.map(::certificateFingerprint)?.toSet().orEmpty()
                return installedSigners.isNotEmpty() && installedSigners == archiveSigners
            }

            thread {
                try {
                    emitProgress("downloading", 0, 0L, 0L)
                    val updatesDir = File(filesDir, "updates").apply { mkdirs() }
                    val outFile = File(updatesDir, safeName)
                    val tempFile = File(updatesDir, "$safeName.part")
                    partialFile = tempFile
                    if (tempFile.exists()) tempFile.delete()

                    var currentUrl = apkUrl
                    var redirects = 0
                    while (redirects < 6) {
                        val urlObj = validateGithubAssetUrl(currentUrl)
                        val connection = (urlObj.openConnection() as HttpsURLConnection).apply {
                            instanceFollowRedirects = false
                            connectTimeout = 20000
                            readTimeout = 30000
                            setRequestProperty("User-Agent", "DroidPy-Updater/1.0")
                            setRequestProperty("Accept", "application/vnd.android.package-archive")
                        }
                        activeConnection = connection
                        val code = connection.responseCode
                        if (code in 300..399) {
                            val location = connection.getHeaderField("Location")
                            connection.disconnect()
                            activeConnection = null
                            if (location.isNullOrBlank()) break
                            currentUrl = URL(urlObj, location).toString()
                            redirects++
                            continue
                        }
                        if (code !in 200..299) {
                            connection.disconnect()
                            activeConnection = null
                            tempFile.delete()
                            emitProgress("error", 0, message = "下載更新失敗 (HTTP $code)")
                            return@thread
                        }
                        break
                    }

                    val connection = activeConnection
                    if (connection == null || connection.responseCode !in 200..299) {
                        connection?.disconnect()
                        activeConnection = null
                        tempFile.delete()
                        emitProgress("error", 0, message = "下載更新失敗：重新導向次數過多或網址無效")
                        return@thread
                    }

                    val totalBytes = connection.contentLengthLong
                    if (totalBytes > maxApkBytes) {
                        connection.disconnect()
                        activeConnection = null
                        tempFile.delete()
                        emitProgress("error", 0, message = "更新 APK 超過 300 MiB 安全上限")
                        return@thread
                    }

                    var downloaded = 0L
                    var lastEmit = 0L
                    val sha256Digest = java.security.MessageDigest.getInstance("SHA-256")
                    connection.inputStream.use { input ->
                        java.io.FileOutputStream(tempFile).use { output ->
                            val buffer = ByteArray(16384)
                            while (true) {
                                val count = input.read(buffer)
                                if (count < 0) break
                                if (count == 0) continue
                                downloaded += count.toLong()
                                if (downloaded > maxApkBytes) {
                                    throw SecurityException("更新 APK 超過 300 MiB 安全上限")
                                }
                                if (totalBytes > 0L && downloaded > totalBytes) {
                                    throw SecurityException("更新 APK 長度與伺服器宣告不符")
                                }
                                sha256Digest.update(buffer, 0, count)
                                output.write(buffer, 0, count)
                                val now = SystemClock.elapsedRealtime()
                                if (now - lastEmit >= 180L) {
                                    lastEmit = now
                                    val percent = if (totalBytes > 0L) {
                                        ((downloaded * 100L) / totalBytes).toInt().coerceIn(0, 99)
                                    } else -1
                                    emitProgress("downloading", percent, downloaded, totalBytes)
                                }
                            }
                            output.flush()
                            output.fd.sync()
                        }
                    }
                    connection.disconnect()
                    activeConnection = null

                    if (downloaded <= 0L || (totalBytes > 0L && downloaded != totalBytes) || (expectedSizeBytes > 0L && downloaded != expectedSizeBytes)) {
                        tempFile.delete()
                        emitProgress("error", 0, downloaded, totalBytes, "更新 APK 長度與發布資產紀錄不符，已拒絕安裝")
                        return@thread
                    }

                    if (!expectedSha256.isNullOrBlank()) {
                        val expected = expectedSha256.trim().lowercase(java.util.Locale.US)
                        if (!Regex("^[a-f0-9]{64}$").matches(expected)) {
                            tempFile.delete()
                            emitProgress("error", 0, downloaded, totalBytes, "更新來源提供的 SHA-256 格式無效，已拒絕安裝")
                            return@thread
                        }
                        val actual = sha256Digest.digest().joinToString("") { byte ->
                            "%02x".format(java.util.Locale.US, byte.toInt() and 0xff)
                        }
                        if (actual != expected) {
                            tempFile.delete()
                            emitProgress("error", 0, downloaded, totalBytes, "更新 APK SHA-256 完整性驗證失敗，已拒絕安裝")
                            return@thread
                        }
                    }

                    if (!signerMatchesInstalledApp(tempFile.absolutePath)) {
                        tempFile.delete()
                        emitProgress(
                            "error",
                            0,
                            downloaded,
                            totalBytes,
                            "更新 APK 驗證失敗：應用程式識別或簽名與目前安裝版本不相容，已拒絕安裝"
                        )
                        return@thread
                    }

                    // Keep the previous verified download until the new APK has passed identity/signature checks.
                    val previousFile = File(updatesDir, "$safeName.previous")
                    if (previousFile.exists()) previousFile.delete()
                    val hadPrevious = outFile.exists()
                    if (hadPrevious && !outFile.renameTo(previousFile)) {
                        tempFile.delete()
                        throw IllegalStateException("無法安全保留上一份更新 APK")
                    }
                    if (!tempFile.renameTo(outFile)) {
                        if (hadPrevious) previousFile.renameTo(outFile)
                        tempFile.delete()
                        throw IllegalStateException("無法安全保存已驗證的更新 APK")
                    }
                    if (hadPrevious) previousFile.delete()
                    partialFile = null

                    emitProgress("installing", 100, downloaded, if (totalBytes > 0L) totalBytes else downloaded)

                    runOnUiThread {
                        installVerifiedApkOrRequestPermission(outFile)
                    }
                } catch (e: Exception) {
                    try { activeConnection?.disconnect() } catch (_: Exception) {}
                    try { partialFile?.delete() } catch (_: Exception) {}
                    emitProgress("error", 0, message = "更新下載錯誤: ${e.message}")
                }
            }
        }

        @JavascriptInterface
        fun readPersistedState(): String {
            val primary = File(filesDir, LegacyWorkspaceStorageKeys.IDE_SNAPSHOT_FILE)
            val backup = if (hasStoragePermission()) {
                File(Environment.getExternalStorageDirectory(), "DroidPy/.droidpy_backup/droidpy_ide_state.json")
            } else {
                null
            }
            return when (val result = NativeWorkspaceSnapshotReader.read(primary, backup)) {
                is NativeWorkspaceSnapshotReader.ReadResult.Ready -> {
                    if (result.recoveredFromBackup) {
                        appendActivityLog(
                            "Storage",
                            if (result.restoredPrivateCopy) {
                                "Recovered the private workspace snapshot from a validated shared backup"
                            } else {
                                "Loaded a validated shared backup; private snapshot restoration will be retried"
                            }
                        )
                    }
                    result.rawJson
                }
                NativeWorkspaceSnapshotReader.ReadResult.Missing -> ""
                is NativeWorkspaceSnapshotReader.ReadResult.Invalid -> {
                    appendActivityLog("Storage", "Workspace snapshots failed validation; no stored copy was overwritten")
                    ""
                }
                is NativeWorkspaceSnapshotReader.ReadResult.Unavailable -> {
                    appendActivityLog("Storage", "Workspace snapshot could not be read: ${result.cause.message}")
                    ""
                }
            }
        }

        @JavascriptInterface
        fun writePersistedState(json: String): Boolean {
            if (json.isBlank() || json.toByteArray(Charsets.UTF_8).size > NativeWorkspaceSnapshotWriter.MAX_SNAPSHOT_BYTES) {
                return false
            }
            return try {
                // Acknowledgement is returned only after the private native snapshot
                // has passed validation, fsync and atomic replacement. This lets the
                // editor distinguish a completed autosave from a merely queued write.
                val future = stateIoExecutor.submit<Boolean> {
                    val target = File(filesDir, "droidpy_ide_state.json")
                    if (!NativeWorkspaceSnapshotWriter.write(target, json)) {
                        appendActivityLog("Storage", "Private workspace snapshot write failed: ${target.absolutePath}")
                        return@submit false
                    }

                    if (hasStoragePermission()) {
                        try {
                            // The shared recovery copy must never contain the per-install bridge credential.
                            val backupJson = JSONObject(json).apply {
                                optJSONObject("termuxConfig")?.put("token", "")
                            }.toString()
                            val backupDir = File(Environment.getExternalStorageDirectory(), "DroidPy/.droidpy_backup").apply { mkdirs() }
                            val backup = File(backupDir, "droidpy_ide_state.json")
                            NativeWorkspaceSnapshotWriter.write(backup, backupJson)
                        } catch (_: Exception) {
                        }
                    }
                    true
                }
                future.get(30, java.util.concurrent.TimeUnit.SECONDS)
            } catch (error: Exception) {
                appendActivityLog("Storage", "Workspace snapshot save failed: ${error.javaClass.simpleName}: ${error.message}")
                false
            }
        }

        @JavascriptInterface
        fun getInternalStoragePath(): String = Environment.getExternalStorageDirectory().absolutePath

        @JavascriptInterface
        fun hasStoragePermission(): Boolean {
            val requiresAllFilesAccess = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R &&
                applicationInfo.targetSdkVersion >= Build.VERSION_CODES.R
            return if (requiresAllFilesAccess) {
                Environment.isExternalStorageManager()
            } else {
                ContextCompat.checkSelfPermission(
                    this@MainActivity,
                    Manifest.permission.WRITE_EXTERNAL_STORAGE
                ) == PackageManager.PERMISSION_GRANTED
            }
        }

        @JavascriptInterface
        fun requestStoragePermission() {
            runOnUiThread {
                requestExternalStoragePermissionIfNeeded(force = true)
            }
        }

        @JavascriptInterface
        fun openCrawlerBrowser(url: String, desktopUa: Boolean) {
            runOnUiThread {
                val candidate = url.trim().let {
                    if (it.startsWith("http://", ignoreCase = true) || it.startsWith("https://", ignoreCase = true)) it
                    else "https://$it"
                }
                val parsed = Uri.parse(candidate)
                val scheme = parsed.scheme?.lowercase()
                if ((scheme != "http" && scheme != "https") || parsed.host.isNullOrBlank() || !parsed.userInfo.isNullOrBlank()) {
                    Toast.makeText(this@MainActivity, "網址無效；僅允許 HTTP 或 HTTPS 網址", Toast.LENGTH_SHORT).show()
                    return@runOnUiThread
                }
                crawlerDesktopUa = desktopUa
                applyCrawlerUa()
                val safeUrl = parsed.toString()
                crawlerUrlInput.setText(safeUrl)
                crawlerOverlay.visibility = View.VISIBLE
                crawlerWebView.loadUrl(safeUrl)
            }
        }

        @JavascriptInterface
        fun closeCrawlerBrowser() {
            runOnUiThread {
                crawlerOverlay.visibility = View.GONE
            }
        }

        @JavascriptInterface
        fun saveBase64File(base64Data: String, fileName: String, mimeType: String) {
            val safeName = File(fileName).name.ifBlank { "droidpy-export.bin" }
            thread {
                try {
                    val clean = base64Data.substringAfter(",")
                    val bytes = Base64.decode(clean, Base64.DEFAULT)
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        val values = ContentValues().apply {
                            put(MediaStore.Downloads.DISPLAY_NAME, safeName)
                            put(MediaStore.Downloads.MIME_TYPE, mimeType)
                            put(MediaStore.Downloads.IS_PENDING, 1)
                        }
                        val resolver = contentResolver
                        val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                        if (uri != null) {
                            resolver.openOutputStream(uri)?.use { it.write(bytes) }
                            values.clear()
                            values.put(MediaStore.Downloads.IS_PENDING, 0)
                            resolver.update(uri, values, null, null)
                        }
                    } else {
                        @Suppress("DEPRECATION")
                        val dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
                        dir.mkdirs()
                        File(dir, safeName).writeBytes(bytes)
                    }
                    runOnUiThread {
                        Toast.makeText(this@MainActivity, "已儲存至下載資料夾: $safeName", Toast.LENGTH_LONG).show()
                    }
                } catch (e: Exception) {
                    runOnUiThread {
                        Toast.makeText(this@MainActivity, "儲存失敗: ${e.message}", Toast.LENGTH_LONG).show()
                    }
                }
            }
        }
    }

    private fun applyCrawlerUa() {
        crawlerWebView.settings.userAgentString = if (crawlerDesktopUa) desktopUaString else mobileUaString
        crawlerUaBtn.text = if (crawlerDesktopUa) "PC" else "Mobile"
    }

    private fun captureCrawlerCookiesAndReturn() {
        appendActivityLog("Crawler", "Cookie capture requested")
        try {
            val targetUrl = crawlerWebView.url ?: crawlerUrlInput.text.toString().trim()
            val parsed = Uri.parse(targetUrl)
            if ((!parsed.scheme.equals("http", true) && !parsed.scheme.equals("https", true)) ||
                parsed.host.isNullOrBlank()
            ) {
                Toast.makeText(this, "請先開啟並登入要擷取 Cookie 的網站", Toast.LENGTH_LONG).show()
                appendActivityLog("Crawler", "Cookie capture skipped: invalid or empty URL")
                return
            }

            CookieManager.getInstance().flush()
            val rawCookie = CookieManager.getInstance().getCookie(targetUrl) ?: ""
            val ua = crawlerWebView.settings.userAgentString ?: mobileUaString
            val cookieMap = JSONObject()
            var count = 0
            rawCookie.split(";").forEach { part ->
                val trimmed = part.trim()
                val eq = trimmed.indexOf('=')
                if (eq > 0) {
                    val key = trimmed.substring(0, eq).trim()
                    val value = trimmed.substring(eq + 1).trim()
                    if (key.isNotEmpty()) {
                        cookieMap.put(key, value)
                        count++
                    }
                }
            }

            if (count == 0) {
                Toast.makeText(this, "目前網站沒有可擷取的 Cookie；請確認已登入並停留在登入後頁面", Toast.LENGTH_LONG).show()
                appendActivityLog("Crawler", "Cookie capture found no cookies for host=" + (parsed.host ?: "unknown"))
                return
            }

            val payload = JSONObject()
                .put("url", targetUrl)
                .put("userAgent", ua)
                .put("cookieHeader", rawCookie)
                .put("cookies", cookieMap)
                .put("capturedAt", System.currentTimeMillis())

            val workspaceDir = File(filesDir, "droidpy_workspace").apply { mkdirs() }
            val sessionJson = JSONObject()
                .put("url", targetUrl)
                .put("headers", JSONObject().put("User-Agent", ua))
                .put("cookies", cookieMap)
                .put("cookie_header", rawCookie)
            File(workspaceDir, "cookies.json").writeText(sessionJson.toString(2), Charsets.UTF_8)

            // Deliver only to the trusted IDE WebView. The logged-in third-party
            // crawler WebView never receives the privileged DroidPyNative bridge.
            val js = "window.dispatchEvent(new CustomEvent('droidpy-native-cookies', { detail: ${payload.toString()} }));"
            webView.evaluateJavascript(js) { result ->
                appendActivityLog("Crawler", "Cookie capture event dispatched; cookies=$count result=$result")
            }
            crawlerOverlay.visibility = View.GONE
            appendActivityLog("Crawler", "Cookie capture completed; cookies=$count host=" + (parsed.host ?: "unknown"))
            Toast.makeText(this, "已擷取 $count 筆 Cookie 並同步至 DroidPy", Toast.LENGTH_LONG).show()
        } catch (error: Exception) {
            appendActivityLog("Crawler", "Cookie capture failed: " + (error.message ?: error.javaClass.simpleName))
            Toast.makeText(this, "Cookie 擷取失敗：" + (error.message ?: "未知錯誤"), Toast.LENGTH_LONG).show()
        }
    }

    private fun dp(value: Int): Int =
        TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value.toFloat(), resources.displayMetrics).toInt()

    @SuppressLint("SetJavaScriptEnabled")
    private fun buildCrawlerOverlay(): LinearLayout {
        val overlay = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#0F172A"))
            visibility = View.GONE
        }

        val toolbar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(Color.parseColor("#1E293B"))
            setPadding(dp(6), dp(6), dp(6), dp(6))
        }

        fun navBtn(label: String, bg: Int, onClick: () -> Unit): Button = Button(this).apply {
            text = label
            setTextColor(Color.WHITE)
            setBackgroundColor(bg)
            textSize = 12f
            setPadding(dp(8), dp(4), dp(8), dp(4))
            minWidth = dp(36)
            minimumWidth = dp(36)
            setOnClickListener { onClick() }
        }

        val closeBtn = navBtn("✕", Color.parseColor("#334155")) {
            crawlerOverlay.visibility = View.GONE
        }
        val backBtn = navBtn("←", Color.parseColor("#334155")) {
            if (crawlerWebView.canGoBack()) crawlerWebView.goBack()
        }
        val reloadBtn = navBtn("↻", Color.parseColor("#334155")) {
            crawlerWebView.reload()
        }

        crawlerUrlInput = EditText(this).apply {
            hint = "https://..."
            setHintTextColor(Color.parseColor("#94A3B8"))
            setTextColor(Color.WHITE)
            setBackgroundColor(Color.parseColor("#0F172A"))
            textSize = 12f
            setSingleLine(true)
            imeOptions = EditorInfo.IME_ACTION_GO
            setPadding(dp(8), dp(6), dp(8), dp(6))
            setOnEditorActionListener { _, actionId, _ ->
                if (actionId == EditorInfo.IME_ACTION_GO || actionId == EditorInfo.IME_ACTION_DONE) {
                    val raw = text.toString().trim()
                    val url = if (raw.startsWith("http://") || raw.startsWith("https://")) raw else "https://$raw"
                    crawlerWebView.loadUrl(url)
                    true
                } else {
                    false
                }
            }
        }

        crawlerUaBtn = navBtn("Mobile", Color.parseColor("#475569")) {
            crawlerDesktopUa = !crawlerDesktopUa
            applyCrawlerUa()
            crawlerWebView.reload()
        }

        val captureBtn = Button(this).apply {
            text = "擷取 Cookie"
            setTextColor(Color.WHITE)
            setBackgroundColor(Color.parseColor("#E11D48"))
            typeface = Typeface.DEFAULT_BOLD
            textSize = 12f
            setPadding(dp(10), dp(4), dp(10), dp(4))
            isClickable = true
            isFocusable = true
            setOnClickListener {
                appendActivityLog("Crawler", "Cookie capture button clicked")
                captureCrawlerCookiesAndReturn()
            }
        }

        val btnLp = LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, dp(36)).apply {
            marginEnd = dp(4)
        }
        val urlLp = LinearLayout.LayoutParams(0, dp(36), 1f).apply {
            marginEnd = dp(4)
        }

        toolbar.addView(closeBtn, btnLp)
        toolbar.addView(backBtn, btnLp)
        toolbar.addView(reloadBtn, btnLp)
        toolbar.addView(crawlerUrlInput, urlLp)
        toolbar.addView(crawlerUaBtn, btnLp)
        toolbar.addView(captureBtn, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, dp(36)))

        crawlerWebView = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.databaseEnabled = true
            settings.useWideViewPort = true
            settings.loadWithOverviewMode = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            settings.allowFileAccessFromFileURLs = false
            settings.allowUniversalAccessFromFileURLs = false
            settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            CookieManager.getInstance().setAcceptCookie(true)
            CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)
            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                    val uri = request?.url ?: return true
                    val scheme = uri.scheme?.lowercase()
                    return (scheme != "http" && scheme != "https") || uri.host.isNullOrBlank()
                }

                override fun onReceivedSslError(
                    view: WebView?,
                    handler: android.webkit.SslErrorHandler?,
                    error: android.net.http.SslError?
                ) {
                    handler?.cancel()
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    if (!url.isNullOrBlank()) {
                        crawlerUrlInput.setText(url)
                    }
                }
            }
        }

        overlay.addView(toolbar, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))
        overlay.addView(crawlerWebView, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f))
        return overlay
    }

    private fun installVerifiedApkOrRequestPermission(apkFile: File) {
        if (!apkFile.isFile || apkFile.length() <= 0L) {
            updatePrefs.edit().remove(pendingInstallKey).apply()
            Toast.makeText(this, "找不到已驗證的更新 APK，請重新下載", Toast.LENGTH_LONG).show()
            return
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !packageManager.canRequestPackageInstalls()) {
            updatePrefs.edit().putString(pendingInstallKey, apkFile.absolutePath).apply()
            val settingsIntent = Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:$packageName")
            )
            try {
                startActivity(settingsIntent)
            } catch (_: Exception) {
                try {
                    startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")))
                } catch (error: Exception) {
                    Toast.makeText(this, "無法開啟安裝未知應用程式設定：${error.message}", Toast.LENGTH_LONG).show()
                }
            }
            return
        }
        updatePrefs.edit().remove(pendingInstallKey).apply()
        try {
            val contentUri = FileProvider.getUriForFile(this, "${packageName}.fileprovider", apkFile)
            val installIntent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(contentUri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            startActivity(installIntent)
        } catch (error: Exception) {
            Toast.makeText(this, "啟動系統安裝器失敗：${error.message}", Toast.LENGTH_LONG).show()
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        installCrashDiagnostics()
        // A new Activity process session starts with an empty native diagnostic file.
        // This does not touch user workspace, Termux prefix, or package backups.
        try {
            File(filesDir, "droidpy_native.log").writeText("", Charsets.UTF_8)
        } catch (_: Exception) {
        }
        // Start a fresh visible log for each app launch; no stale previous-session entries.
        writeSharedDiagnosticLog("", reset = true)
        appendActivityLog("Startup", "MainActivity.onCreate entered")
        restoreWorkspaceNavigationState(savedInstanceState)
        restoreNativeEditorDraftFromDisk()

        appendActivityLog("Startup", "Enabling edge-to-edge system bars")
        WindowCompat.setDecorFitsSystemWindows(window, false)
        // Keep Android 11 WebView/Compose content in resize mode when the IME opens.
        window.setSoftInputMode(android.view.WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)
        window.statusBarColor = Color.TRANSPARENT
        window.navigationBarColor = Color.TRANSPARENT
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.isStatusBarContrastEnforced = false
            window.isNavigationBarContrastEnforced = false
        }
        WindowInsetsControllerCompat(window, window.decorView).apply {
            // The selected Compose palette applies the correct contrast below.
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }

        appendActivityLog("Startup", "Creating root container")
        rootContainer = FrameLayout(this)
        appendActivityLog("Startup", "Creating primary WebView")
        webView = WebView(this)
        appendActivityLog("Startup", "Building crawler overlay and secondary WebView")
        crawlerOverlay = buildCrawlerOverlay()

        appendActivityLog("Startup", "Attaching views and setting content view")
        // Keep the native phone dock out of the keyboard's area and resize the WebView host itself.
        val nativeImeVisible = mutableStateOf(false)
        val composeRoot = ComposeView(this).apply {
            setViewCompositionStrategy(ViewCompositionStrategy.DisposeOnViewTreeLifecycleDestroyed)
            setContent {
                val nativeWorkspaceNavigation by workspaceNavigationState.snapshots.collectAsState()
                DroidPyTheme(themeId = nativeSettingsPreferences.value.theme) {
                    SideEffect {
                        val useDarkIcons = !isDroidPyDarkPalette(nativeSettingsPreferences.value.theme)
                        WindowInsetsControllerCompat(window, window.decorView).apply {
                            isAppearanceLightStatusBars = useDarkIcons
                            isAppearanceLightNavigationBars = useDarkIcons
                        }
                    }
                    Box(Modifier.fillMaxSize()) {
                        val nativeTerminalVisible =
                            nativeWorkspaceNavigation.profile != WorkspaceProfile.TABLET_LANDSCAPE &&
                                nativeWorkspaceNavigation.phoneDestination == WorkspaceDestination.TERMINAL &&
                                nativeWorkspaceNavigation.overlay == WorkspaceOverlay.NONE &&
                                !nativeSettingsOpen.value

                        // Keep the WebView's live Three.js atmosphere mounted underneath the
                        // native terminal. Hide only its React workspace/paper layers while the
                        // native screen is active; the theme and 3D scene continue to update.
                        SideEffect {
                            if (nativeTerminalVisible) {
                                // Reassert edge-to-edge while the native terminal owns the screen.
                                // Some Android 11/13 window transitions restore decor fitting or
                                // a system-bar scrim after WebView/IME changes.
                                WindowCompat.setDecorFitsSystemWindows(window, false)
                                window.statusBarColor = Color.TRANSPARENT
                                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                                    window.isStatusBarContrastEnforced = false
                                }
                                window.decorView.systemUiVisibility =
                                    window.decorView.systemUiVisibility or
                                        View.SYSTEM_UI_FLAG_LAYOUT_STABLE or
                                        View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            }
                            val atmosphereModeScript = if (nativeTerminalVisible) {
                                """
                                (function() {
                                  document.documentElement.classList.add('droidpy-native-terminal-atmosphere-only');
                                  var style = document.getElementById('droidpy-native-terminal-atmosphere-style');
                                  if (!style) {
                                    style = document.createElement('style');
                                    style.id = 'droidpy-native-terminal-atmosphere-style';
                                    style.textContent =
                                      'html.droidpy-native-terminal-atmosphere-only,' +
                                      'html.droidpy-native-terminal-atmosphere-only body,' +
                                      'html.droidpy-native-terminal-atmosphere-only #root,' +
                                      'html.droidpy-native-terminal-atmosphere-only #root > div {' +
                                      'background:transparent!important;' +
                                      '}' +
                                      'html.droidpy-native-terminal-atmosphere-only #root > div > *:not(:first-child) {' +
                                      'display:none!important;' +
                                      '}';
                                    document.head.appendChild(style);
                                  }
                                })();
                                """.trimIndent()
                            } else {
                                "document.documentElement.classList.remove('droidpy-native-terminal-atmosphere-only');"
                            }
                            webView.evaluateJavascript(atmosphereModeScript, null)
                        }

                        AndroidView(
                            factory = {
                                webView.apply { setBackgroundColor(Color.TRANSPARENT) }
                            },
                            modifier = Modifier.fillMaxSize()
                        )

                        if (nativeTerminalVisible) {
                            NativeTermuxConsoleScreen(
                                controller = nativeTerminalController,
                                locale = nativeSettingsPreferences.value.locale,
                                reserveBottomBar = !nativeImeVisible.value,
                                imeVisible = nativeImeVisible.value,
                                workspaceTransparency = nativeSettingsPreferences.value.workspaceTransparency,
                                enable3dBg = nativeSettingsPreferences.value.enable3dBg,
                                onOpenLogs = {
                                    webView.post {
                                        webView.evaluateJavascript(
                                            "window.dispatchEvent(new CustomEvent('droidpy-native-toolbar-action', { detail: { action: 'logs' } }));",
                                            null
                                        )
                                    }
                                },
                                onRun = {
                                    webView.post {
                                        webView.evaluateJavascript(
                                            "window.dispatchEvent(new CustomEvent('droidpy-native-toolbar-action', { detail: { action: 'run' } }));",
                                            null
                                        )
                                    }
                                },
                                modifier = Modifier.fillMaxSize()
                            )
                        }
                        val nativeToolbarVisible =
                            nativeWorkspaceNavigation.profile == WorkspaceProfile.TABLET_LANDSCAPE &&
                                nativeWorkspaceNavigation.overlay == WorkspaceOverlay.NONE &&
                                !nativeSettingsOpen.value
                        if (nativeToolbarVisible) {
                            NativeWorkspaceToolbar(
                                activeDestination = nativeWorkspaceNavigation.tabletDestination,
                                splitEnabled = nativeWorkspaceNavigation.splitEnabled,
                                locale = nativeSettingsPreferences.value.locale,
                                onNavigate = { destination ->
                                    navigateNativeWorkspaceDestination(destination)
                                },
                                onToggleSplit = {
                                    webView.post {
                                        webView.evaluateJavascript(
                                            "window.dispatchEvent(new CustomEvent('droidpy-native-toolbar-action', { detail: { action: 'split' } }));",
                                            null
                                        )
                                    }
                                },
                                onOpenSettings = {
                                    nativeSettingsOpen.value = true
                                    workspaceNavigationState.showOverlay(WorkspaceOverlay.SETTINGS)
                                },
                                modifier = Modifier.align(Alignment.TopStart)
                            )
                        }
                        val nativePhoneNavigationVisible =
                            nativeWorkspaceNavigation.profile != WorkspaceProfile.TABLET_LANDSCAPE &&
                                nativeWorkspaceNavigation.overlay == WorkspaceOverlay.NONE &&
                                !nativeSettingsOpen.value &&
                                nativeWorkspaceNavigationReady.value && !nativeImeVisible.value
                        if (nativePhoneNavigationVisible) {
                            NativePhoneNavigationBar(
                                activeDestination = nativeWorkspaceNavigation.phoneDestination,
                                locale = nativeSettingsPreferences.value.locale,
                                onNavigate = { destination ->
                                    navigateNativeWorkspaceDestination(destination)
                                },
                                modifier = Modifier.align(Alignment.BottomCenter)
                            )
                        }
                        if (nativeSettingsOpen.value || nativeWorkspaceNavigation.overlay == WorkspaceOverlay.SETTINGS) {
                            NativeSettingsScreen(
                                onClose = {
                                    nativeSettingsOpen.value = false
                                    workspaceNavigationState.showOverlay(WorkspaceOverlay.NONE)
                                },
                                modifier = Modifier.fillMaxSize(),
                                locale = nativeSettingsPreferences.value.locale
                            ) { category ->
                                NativeSettingsCategoryContent(
                                    category = category,
                                    preferences = nativeSettingsPreferences.value,
                                    locale = nativeSettingsPreferences.value.locale,
                                    onOpenManager = { section ->
                                        showNativeWorkspaceRoute(when (section) {
                                            "termux", "python" -> "python"
                                            "files" -> "files"
                                            "android", "storage" -> "storage"
                                            "settings", "about" -> "about"
                                            "workspace" -> "workspace"
                                            "packages" -> "packages"
                                            else -> null
                                        })
                                    },
                                    onPreferencesChange = { next ->
                                        nativeSettingsPreferences.value = next
                                        val payload = JSONObject()
                                            .put("fontSize", next.fontSize)
                                            .put("tabSize", next.tabSize)
                                            .put("wordWrap", next.wordWrap)
                                            .put("showSymbolBar", next.showSymbolBar)
                                            .put("theme", next.theme)
                                            .put("locale", next.locale)
                                            .put("enable3dBg", next.enable3dBg)
                                            .put("atmosphere3dMode", next.atmosphere3dMode)
                                            .put("workspaceTransparency", next.workspaceTransparency)
                                            .put("autoUpdatePackages", next.autoUpdatePackages)
                                            .put("pipTrustedHostEmergency", next.pipTrustedHostEmergency)
                                            .toString()
                                        webView.evaluateJavascript(
                                            "window.__droidpyApplyNativeSettings?.(${JSONObject.quote(payload)})",
                                            null
                                        )
                                    },
                                    modifier = Modifier.fillMaxSize()
                                )
                            }
                        }
                        val nativeManagerRoute = nativeWorkspaceRoute(nativeWorkspaceNavigation.overlay)
                        SideEffect {
                            val nativeToolbarActive =
                                nativeWorkspaceNavigation.profile == WorkspaceProfile.TABLET_LANDSCAPE &&
                                    nativeWorkspaceNavigation.overlay == WorkspaceOverlay.NONE &&
                                    !nativeSettingsOpen.value
                            webView.evaluateJavascript(
                                """
                                (function() {
                                  const root = document.documentElement;
                                  let style = document.getElementById('droidpy-native-toolbar-style');
                                  if (!style) {
                                    style = document.createElement('style');
                                    style.id = 'droidpy-native-toolbar-style';
                                    style.textContent = 'html.droidpy-native-toolbar-active [data-legacy-workspace-chrome="true"]{display:none!important} html.droidpy-native-toolbar-active main[data-legacy-workspace-content="true"]{margin-top:calc(48px + var(--droidpy-statusbar-inset, 0px))!important} html.droidpy-native-toolbar-active [data-native-tablet-execution-controls="true"]{position:fixed!important;top:calc(var(--droidpy-statusbar-inset, 0px) + 4px)!important;right:12px!important;z-index:1000!important;height:40px!important;display:flex!important;align-items:center!important}';
                                    document.head.appendChild(style);
                                  }
                                  root.classList.toggle('droidpy-native-toolbar-active', $nativeToolbarActive);
                                })();
                                """.trimIndent(),
                                null
                            )
                        }
                        when (nativeManagerRoute) {
                            "workspace" -> NativeWorkspaceFilesScreen(
                                snapshotFile = File(filesDir, LegacyWorkspaceStorageKeys.IDE_SNAPSHOT_FILE),
                                liveSnapshotJson = nativeWorkspaceSnapshotJson.value,
                                liveSnapshotRevision = nativeWorkspaceSnapshotRevision.value,
                                selectionStatus = nativeWorkspaceSelectionStatus.value,
                                onSelectFile = ::requestNativeWorkspaceFileSelection,
                                onSnapshotChanged = { json ->
                                    nativeWorkspaceSnapshotJson.value = json
                                    nativeWorkspaceSnapshotRevision.value += 1L
                                    if (::webView.isInitialized) {
                                        val script = "window.dispatchEvent(new CustomEvent('droidpy-native-workspace-mutated', { detail: { snapshotJson: ${JSONObject.quote(json)} } }));"
                                        webView.post { webView.evaluateJavascript(script, null) }
                                    }
                                },
                                locale = nativeSettingsPreferences.value.locale,
                                onClose = { showNativeWorkspaceRoute(null) },
                                modifier = Modifier.fillMaxSize()
                            )
                            "files" -> NativeStorageManagerScreen(
                                endpoint = "http://127.0.0.1:${bridgePort}",
                                token = bridgeToken,
                                locale = nativeSettingsPreferences.value.locale,
                                onClose = {
                                    webView.evaluateJavascript(
                                        "(function(){ return window.__droidpyHandleBack ? Boolean(window.__droidpyHandleBack()) : false; })()",
                                        null
                                    )
                                },
                                onRequestPermission = { requestExternalStoragePermissionIfNeeded(force = true) },
                                refreshKey = storagePermissionRefreshKey.value,
                                initialPath = "DroidPy",
                                screenTitle = if (nativeSettingsPreferences.value.locale.startsWith("zh")) "檔案" else "Files",
                                showStorageTools = false,
                                onOpenPythonFile = ::openPythonFileInMainEditor,
                                modifier = Modifier.fillMaxSize()
                            )
                            "packages" -> NativePackageManagerScreen(
                                endpoint = "http://127.0.0.1:${bridgePort}",
                                token = bridgeToken,
                                locale = nativeSettingsPreferences.value.locale,
                                trustedHost = nativeSettingsPreferences.value.pipTrustedHostEmergency,
                                onClose = { showNativeWorkspaceRoute(null) },
                                modifier = Modifier.fillMaxSize()
                            )
                            "python" -> NativePythonEnvironmentScreen(
                                endpoint = "http://127.0.0.1:${bridgePort}",
                                token = bridgeToken,
                                locale = nativeSettingsPreferences.value.locale,
                                onClose = { showNativeWorkspaceRoute(null) },
                                modifier = Modifier.fillMaxSize()
                            )
                            "storage" -> NativeStorageManagerScreen(
                                endpoint = "http://127.0.0.1:${bridgePort}",
                                token = bridgeToken,
                                locale = nativeSettingsPreferences.value.locale,
                                onClose = { showNativeWorkspaceRoute(null) },
                                onRequestPermission = { requestExternalStoragePermissionIfNeeded(force = true) },
                                refreshKey = storagePermissionRefreshKey.value,
                                modifier = Modifier.fillMaxSize()
                            )
                            "about" -> NativeAboutScreen(
                                versionName = getAppVersionName(),
                                locale = nativeSettingsPreferences.value.locale,
                                onClose = { showNativeWorkspaceRoute(null) },
                                onOpenUpdater = { showNativeWorkspaceRoute("updater") },
                                modifier = Modifier.fillMaxSize()
                            )
                            "updater" -> NativeUpdaterScreen(
                                currentVersion = getAppVersionName(),
                                isBetaBuild = packageName.endsWith(".beta"),
                                downloadState = nativeUpdaterDownloadState.value,
                                onDownloadApk = { url, name, sha256, sizeBytes ->
                                    NativeDownloadBridge().downloadAndInstallApkVerified(url, name, sha256, sizeBytes)
                                },
                                onClose = { showNativeWorkspaceRoute("about") },
                                locale = nativeSettingsPreferences.value.locale,
                                modifier = Modifier.fillMaxSize()
                            )
                            else -> Unit
                        }
                    }
                }
            }
        }
        rootContainer.addView(
            composeRoot,
            FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT)
        )
        // The crawler remains a separate native WebView overlay above the Compose host.
        rootContainer.addView(
            crawlerOverlay,
            FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT)
        )
        setContentView(rootContainer)
        var lastDispatchedImeBottomDp = -1f
        fun dispatchWorkspaceInsets(insets: WindowInsetsCompat, phase: String = "progress") {
            val density = resources.displayMetrics.density.coerceAtLeast(1f)
            val statusInsets = insets.getInsets(WindowInsetsCompat.Type.statusBars())
            val navigationInsets = insets.getInsets(WindowInsetsCompat.Type.navigationBars())
            val imeBottomDp = insets.getInsets(WindowInsetsCompat.Type.ime()).bottom / density
            val imeBottomPx = insets.getInsets(WindowInsetsCompat.Type.ime()).bottom
            if (nativeImeVisible.value != (imeBottomPx > 0)) {
                nativeImeVisible.value = imeBottomPx > 0
            }
            // ADJUST_RESIZE already changes the root content bounds. Do not apply
            // the IME inset as Compose padding as well, or the workspace shifts twice.
            val statusTopDp = statusInsets.top / density
            val navigationBottomDp = navigationInsets.bottom / density
            crawlerOverlay.setPadding(
                crawlerOverlay.paddingLeft,
                statusInsets.top,
                crawlerOverlay.paddingRight,
                navigationInsets.bottom
            )
            // Keep the WebView's CSS viewport synchronized throughout the native
            // keyboard animation. Some Android 11 WebViews do not emit a reliable
            // visualViewport.resize event when the IME overlays the terminal.
            if (kotlin.math.abs(imeBottomDp - lastDispatchedImeBottomDp) >= 1f || phase == "settled") {
                lastDispatchedImeBottomDp = imeBottomDp
                webView.evaluateJavascript(
                    "document.documentElement.style.setProperty('--droidpy-statusbar-inset', '${statusTopDp}px');" +
                        "document.documentElement.style.setProperty('--droidpy-navigationbar-inset', '${navigationBottomDp}px');" +
                        "document.documentElement.style.setProperty('--droidpy-ime-inset', '${imeBottomDp}px');" +
                        "window.dispatchEvent(new CustomEvent('droidpy-native-ime-insets', { detail: { bottom: ${imeBottomDp}, phase: '${phase}', visible: ${imeBottomPx > 0} } }));",
                    null
                )
            }
        }
        ViewCompat.setOnApplyWindowInsetsListener(rootContainer) { _, insets ->
            dispatchWorkspaceInsets(insets)
            insets
        }
        ViewCompat.setWindowInsetsAnimationCallback(
            rootContainer,
            object : WindowInsetsAnimationCompat.Callback(
                WindowInsetsAnimationCompat.Callback.DISPATCH_MODE_CONTINUE_ON_SUBTREE
            ) {
                override fun onProgress(
                    insets: WindowInsetsCompat,
                    runningAnimations: MutableList<WindowInsetsAnimationCompat>
                ): WindowInsetsCompat {
                    dispatchWorkspaceInsets(insets)
                    return insets
                }

                override fun onEnd(animation: WindowInsetsAnimationCompat) {
                    // Only an IME animation may trigger the terminal settle. System-bar
                    // animations must not restart the workspace motion.
                    if (animation.typeMask and WindowInsetsCompat.Type.ime() == 0) return
                    ViewCompat.getRootWindowInsets(rootContainer)?.let {
                        dispatchWorkspaceInsets(it, "settled")
                    }
                }
            }
        )
        ViewCompat.requestApplyInsets(rootContainer)

        appendActivityLog("Startup", "Configuring primary WebView settings")
        val settings: WebSettings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.allowFileAccess = true
        // File URLs may load the exact bundled entry document, but must not gain
        // cross-file or universal access to private app data.
        settings.allowFileAccessFromFileURLs = false
        settings.allowUniversalAccessFromFileURLs = false
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW

        webView.isLongClickable = true
        webView.isHapticFeedbackEnabled = true
        webView.setOnLongClickListener { false }

        appendActivityLog("Startup", "Installing native JavaScript bridge and WebView clients")
        webView.addJavascriptInterface(NativeDownloadBridge(), "DroidPyNative")
        webView.webChromeClient = object : WebChromeClient() {
            override fun onConsoleMessage(message: ConsoleMessage): Boolean {
                appendActivityLog(
                    "JavaScript",
                    "${message.messageLevel()}: ${message.message()} (${message.sourceId()}:${message.lineNumber()})"
                )
                return true
            }
        }
        var firstStoragePermissionPromptHandled = false
        webView.webViewClient = object : WebViewClient() {
            override fun onPageStarted(view: WebView?, url: String?, favicon: android.graphics.Bitmap?) {
                super.onPageStarted(view, url, favicon)
                appendActivityLog("WebView", "Main document load started: ${url ?: "(unknown)"}")
                runOnUiThread {
                    nativeWorkspacePageCommitted = false
                    nativeWorkspaceSyncReceived = false
                    nativeWorkspaceNavigationReady.value = false
                }
            }

            override fun onPageCommitVisible(view: WebView?, url: String?) {
                super.onPageCommitVisible(view, url)
                runOnUiThread {
                    nativeWorkspacePageCommitted = true
                    nativeWorkspaceNavigationReady.value = nativeWorkspaceSyncReceived
                }
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                appendActivityLog("WebView", "Main document load finished: ${url ?: "(unknown)"}")
                // A page navigation replaces documentElement and clears classes
                // previously applied by Compose SideEffect. Re-apply the native
                // workspace marker after every completed WebView document load so
                // the legacy body-level TabletSplitLayout portal cannot reappear
                // as a duplicate divider over the Compose workspace.
                webView.evaluateJavascript(
                    """
                    (function() {
                      const root = document.getElementById('root');
                      const first = root && root.firstElementChild;
                      const rect = first ? first.getBoundingClientRect() : null;
                      const style = first ? getComputedStyle(first) : null;
                      return JSON.stringify({
                        readyState: document.readyState,
                        rootFound: !!root,
                        rootChildren: root ? root.childElementCount : -1,
                        rootTextLength: root ? (root.innerText || '').trim().length : -1,
                        firstTag: first ? first.tagName : null,
                        firstDisplay: style ? style.display : null,
                        firstVisibility: style ? style.visibility : null,
                        firstOpacity: style ? style.opacity : null,
                        firstWidth: rect ? Math.round(rect.width) : 0,
                        firstHeight: rect ? Math.round(rect.height) : 0,
                        viewportWidth: window.innerWidth,
                        viewportHeight: window.innerHeight
                      });
                    })();
                    """.trimIndent()
                ) { result ->
                    appendActivityLog("WebView", "DOM health after load: $result")
                }
                // The first DOM probe can run before React effects and lazy editor
                // components finish mounting. Take delayed structural snapshots too.
                listOf(900L, 2400L).forEach { delayMs ->
                    webView.postDelayed({
                        if (isFinishing || isDestroyed) return@postDelayed
                        val composeRoot = rootContainer.getChildAt(0)
                        val nativeSize = "webView=${webView.width}x${webView.height}, composeRoot=${composeRoot.width}x${composeRoot.height}"
                        webView.evaluateJavascript(
                            """
                            (function() {
                              const root = document.getElementById('root');
                              const visible = (el) => {
                                if (!el) return false;
                                const s = getComputedStyle(el), r = el.getBoundingClientRect();
                                return s.display !== 'none' && s.visibility !== 'hidden' &&
                                  Number(s.opacity) > 0 && r.width > 1 && r.height > 1;
                              };
                              const describe = (el) => {
                                if (!el) return null;
                                const s = getComputedStyle(el), r = el.getBoundingClientRect();
                                return {
                                  tag: el.tagName, id: el.id || null,
                                  className: typeof el.className === 'string' ? el.className.slice(0, 120) : '',
                                  display: s.display, visibility: s.visibility,
                                  opacity: s.opacity, zIndex: s.zIndex,
                                  width: Math.round(r.width), height: Math.round(r.height),
                                  top: Math.round(r.top), left: Math.round(r.left)
                                };
                              };
                              const selectors = {
                                shell: '#root > div', main: 'main', header: 'header', nav: 'nav',
                                buttons: 'button', editor: '.cm-editor', editorText: '.cm-content',
                                terminal: '.terminal-console-surface',
                                workspace: '[data-active-workspace]',
                                alert: '[role="alert"]'
                              };
                              const counts = {};
                              const first = {};
                              for (const [key, selector] of Object.entries(selectors)) {
                                const found = Array.from(document.querySelectorAll(selector));
                                counts[key] = found.length;
                                first[key] = describe(found.find(visible) || found[0]);
                              }
                              const styleOf = (el) => {
                                if (!el) return null;
                                const s = getComputedStyle(el);
                                return {
                                  color: s.color, backgroundColor: s.backgroundColor,
                                  backgroundImage: s.backgroundImage,
                                  fontSize: s.fontSize, lineHeight: s.lineHeight,
                                  position: s.position, overflow: s.overflow,
                                  height: s.height, minHeight: s.minHeight
                                };
                              };
                              const hit = (x, y) => describe(document.elementFromPoint(x, y));
                              const editorText = document.querySelector('.cm-content');
                              const terminalText = document.querySelector('.terminal-console-surface');
                              const shell = document.querySelector('#root > div');
                              return JSON.stringify({
                                readyState: document.readyState,
                                viewport: {
                                  innerWidth: window.innerWidth, innerHeight: window.innerHeight,
                                  clientWidth: document.documentElement.clientWidth,
                                  clientHeight: document.documentElement.clientHeight,
                                  visualWidth: window.visualViewport?.width ?? null,
                                  visualHeight: window.visualViewport?.height ?? null,
                                  visualScale: window.visualViewport?.scale ?? null,
                                  dpr: window.devicePixelRatio
                                },
                                rootFound: !!root,
                                rootChildren: root ? root.childElementCount : -1,
                                elementCount: document.querySelectorAll('*').length,
                                rootText: root ? (root.innerText || '').trim().slice(0, 420) : '',
                                counts, first,
                                html: describe(document.documentElement),
                                body: describe(document.body),
                                root: describe(root),
                                shell: describe(shell),
                                styles: {
                                  html: styleOf(document.documentElement),
                                  body: styleOf(document.body),
                                  root: styleOf(root),
                                  shell: styleOf(shell),
                                  main: styleOf(document.querySelector('main')),
                                  header: styleOf(document.querySelector('header')),
                                  editor: styleOf(document.querySelector('.cm-editor')),
                                  editorText: styleOf(editorText),
                                  terminal: styleOf(terminalText)
                                },
                                hitTests: {
                                  topLeft: hit(12, 12),
                                  headerCenter: hit(window.innerWidth / 2, 40),
                                  editorCenter: hit(window.innerWidth * 0.28, window.innerHeight * 0.55),
                                  terminalCenter: hit(window.innerWidth * 0.78, window.innerHeight * 0.55)
                                },
                                canvases: document.querySelectorAll('canvas').length
                              });
                            })();
                            """.trimIndent()
                        ) { result ->
                            appendActivityLog("WebView", "Delayed DOM probe +${delayMs}ms: $nativeSize; crawlerOverlayVisible=${crawlerOverlay.visibility == View.VISIBLE}; $result")
                        }
                    }, delayMs)
                }
                ViewCompat.requestApplyInsets(rootContainer)
                if (!firstStoragePermissionPromptHandled) {
                    firstStoragePermissionPromptHandled = true
                    val permissionPrefs = getSharedPreferences("droidpy_permissions", Context.MODE_PRIVATE)
                    if (!permissionPrefs.getBoolean("initial_storage_permission_prompted", false)) {
                        permissionPrefs.edit().putBoolean("initial_storage_permission_prompted", true).apply()
                        window.decorView.post {
                            appendActivityLog("StoragePermission", "Requesting shared-storage permission on first launch")
                            requestExternalStoragePermissionIfNeeded()
                        }
                    }
                }
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: android.webkit.WebResourceError?
            ) {
                super.onReceivedError(view, request, error)
                if (request?.isForMainFrame == true) {
                    appendActivityLog(
                        "WebView",
                        "Main-frame load error code=${error?.errorCode} description=${error?.description}"
                    )
                }
            }

            override fun onReceivedHttpError(
                view: WebView?,
                request: WebResourceRequest?,
                errorResponse: android.webkit.WebResourceResponse?
            ) {
                super.onReceivedHttpError(view, request, errorResponse)
                if (request?.isForMainFrame == true) {
                    appendActivityLog(
                        "WebView",
                        "Main-frame HTTP error status=${errorResponse?.statusCode} reason=${errorResponse?.reasonPhrase}"
                    )
                }
            }

            override fun onRenderProcessGone(
                view: WebView?,
                detail: android.webkit.RenderProcessGoneDetail?
            ): Boolean {
                appendActivityLog("WebView", "Renderer process gone didCrash=" + (detail?.didCrash() ?: false))
                return false
            }

            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                if (request != null && !request.isForMainFrame) {
                    // The privileged JavaScript interface must never be exposed to child frames.
                    return true
                }
                val uri = request?.url ?: return false
                if (isTrustedAppNavigation(uri)) {
                    return false
                }
                // Never render an untrusted page in the WebView that owns the
                // privileged DroidPyNative JavaScript interface.
                return try {
                    if (uri.scheme.equals("https", ignoreCase = true) ||
                        uri.scheme.equals("http", ignoreCase = true)
                    ) {
                        startActivity(Intent(Intent.ACTION_VIEW, uri))
                    }
                    true
                } catch (_: Exception) {
                    true
                }
            }
        }
        webView.setDownloadListener { url, _, contentDisposition, mimeType, _ ->
            val fileName = android.webkit.URLUtil.guessFileName(url, contentDisposition, mimeType)
            if (url.startsWith("blob:") || url.startsWith("data:")) {
                val qUrl = JSONObject.quote(url)
                val qName = JSONObject.quote(fileName)
                val js = """
                    (function() {
                      fetch($qUrl).then(r => r.blob()).then(blob => {
                        const reader = new FileReader();
                        reader.onloadend = function() {
                          window.DroidPyNative.saveBase64File(reader.result, $qName, blob.type || 'application/octet-stream');
                        };
                        reader.readAsDataURL(blob);
                      }).catch(() => {});
                    })();
                """.trimIndent()
                webView.evaluateJavascript(js, null)
            } else {
                try {
                    startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                } catch (_: Exception) {
                }
            }
        }

        appendActivityLog("Startup", "Registering back navigation callback")
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (crawlerOverlay.visibility == View.VISIBLE) {
                    // A Back press consumed inside the browser must never count toward app exit.
                    lastBackPressedAt = 0L
                    if (crawlerWebView.canGoBack()) {
                        crawlerWebView.goBack()
                    } else {
                        crawlerOverlay.visibility = View.GONE
                    }
                    return
                }
                if (workspaceNavigationState.snapshot.overlay == WorkspaceOverlay.FILE_BROWSER) {
                    // Keep the React workspace mirror in step with Kotlin when the
                    // system Back key closes the native general file browser.
                    webView.evaluateJavascript(
                        "(function(){ return window.__droidpyHandleBack ? Boolean(window.__droidpyHandleBack()) : false; })()"
                    ) { handled ->
                        if (handled != "true") {
                            workspaceNavigationState.handleBack()
                        }
                    }
                    lastBackPressedAt = 0L
                    return
                }
                if (workspaceNavigationState.snapshot.overlay != WorkspaceOverlay.NONE) {
                    workspaceNavigationState.handleBack()
                    nativeSettingsOpen.value = false
                    lastBackPressedAt = 0L
                    return
                }
                webView.evaluateJavascript(
                    "(function(){ return window.__droidpyHandleBack ? Boolean(window.__droidpyHandleBack()) : false; })()"
                ) { handled ->
                    if (handled == "true") {
                        // Returning within the app resets the double-Back-to-exit timer.
                        lastBackPressedAt = 0L
                        return@evaluateJavascript
                    }
                    if (webView.canGoBack()) {
                        lastBackPressedAt = 0L
                        webView.goBack()
                        return@evaluateJavascript
                    }
                    val now = SystemClock.elapsedRealtime()
                    if (now - lastBackPressedAt <= 2000L) {
                        exitToast?.cancel()
                        try {
                            CookieManager.getInstance().flush()
                        } catch (_: Exception) {
                        }
                        var finished = false
                        val finishNow = {
                            if (!finished) {
                                finished = true
                                finish()
                            }
                        }
                        android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(finishNow, 180L)
                        try {
                            webView.evaluateJavascript("window.dispatchEvent(new Event('droidpy-flush-state'));") {
                                finishNow()
                            }
                        } catch (_: Exception) {
                            finishNow()
                        }
                    } else {
                        lastBackPressedAt = now
                        exitToast?.cancel()
                        exitToast = Toast.makeText(
                            this@MainActivity,
                            "再按一次返回鍵退出 DroidPy",
                            Toast.LENGTH_SHORT
                        ).also { it.show() }
                    }
                }
            }
        })

        // Defer storage authorization until the user invokes a storage feature.
        // Launching Settings during onCreate interrupts first-run WebView/Bridge startup.

        val localWeb = File(filesDir, "www/index.html")
        val hasBundledWww = try {
            assets.list("www")?.contains("index.html") == true
        } catch (_: Exception) {
            false
        }
        val remoteUrl = "https://localhost"
        val bridgeAllowedOrigin = when {
            hasBundledWww -> normalizedOrigin(Uri.parse("http://127.0.0.1:${bridgePort}/")) ?: "http://127.0.0.1:${bridgePort}"
            localWeb.exists() -> "null"
            else -> normalizedOrigin(Uri.parse(remoteUrl)) ?: "null"
        }

        appendActivityLog("Startup", "Starting background environment initialization")
        thread(name = "DroidPy-Startup") {
            appendActivityLog("Startup", "Background initialization entered")
            val usrDir = File(filesDir, "usr")
            val workspaceDir = File(filesDir, "droidpy_workspace").apply { mkdirs() }
            val homeDir = workspaceDir.parentFile!!
            appendActivityLog("Startup", "Workspace directory prepared")
            seedDefaultWorkspaceFiles(workspaceDir)
            appendActivityLog("Startup", "Default workspace seeding completed")

            if (applicationInfo.targetSdkVersion <= Build.VERSION_CODES.Q || (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && Environment.isExternalStorageManager())) {
                try {
                    File(Environment.getExternalStorageDirectory(), "Download/tmp").mkdirs()
                    File(Environment.getExternalStorageDirectory(), "DroidPy/.droidpy_backup").mkdirs()
                } catch (_: Exception) {
                }
            }

            fun cleanupOrphanedFilesOnStartup() {
                try {
                    File(filesDir, "usr_tmp").takeIf { it.exists() }?.deleteRecursively()
                    File(usrDir, "tmp_pkg_stage").takeIf { it.exists() }?.deleteRecursively()
                    File(usrDir, "var/cache/apt/archives").listFiles()?.forEach { f ->
                        if (f.isFile && f.name.endsWith(".deb")) f.delete()
                        else if (f.isDirectory && f.name == "partial") f.listFiles()?.forEach { it.deleteRecursively() }
                    }
                    File(homeDir, "tmp").listFiles()?.forEach { f ->
                        if (f.name.startsWith("pip-") || f.name.startsWith("pip_build_") || f.name == "pip-cache") {
                            f.deleteRecursively()
                        }
                    }
                    File(homeDir, ".cache/pip").takeIf { it.exists() }?.deleteRecursively()
                    val updatesDir = File(filesDir, "updates")
                    if (updatesDir.isDirectory) {
                        val apks = updatesDir.listFiles()?.filter { it.isFile && it.name.endsWith(".apk") }
                            ?.sortedByDescending { it.lastModified() } ?: emptyList()
                        apks.drop(1).forEach { it.delete() }
                    }
                    val lf = File(filesDir, "droidpy_native.log")
                    if (lf.isFile && lf.length() > 220 * 1024L) {
                        val kept = lf.readLines(Charsets.UTF_8).takeLast(400)
                        lf.writeText(kept.joinToString("\n") + "\n", Charsets.UTF_8)
                    }
                } catch (_: Exception) {
                }
            }

            appendStartupLog("Startup", "Cleaning orphaned temporary files")
            cleanupOrphanedFilesOnStartup()
            appendStartupLog("Startup", "Temporary-file cleanup completed")

            val bootstrapMarker = File(usrDir, ".droidpy_bootstrap_ok")
            val hasExistingInstall = bootstrapMarker.exists() ||
                File(usrDir, "var/lib/dpkg/status").exists() ||
                File(usrDir, "bin/apt-get").exists() ||
                File(usrDir, "bin/python").exists() ||
                File(usrDir, "bin/python3").exists() ||
                File(usrDir, "bin/dash").exists() ||
                File(usrDir, "bin/bash").exists()
            // A damaged install can lose every sentinel while still containing user packages.
            // Treat unreadable/non-directory usr paths conservatively as existing data too.
            val hasExistingUsrData = usrDir.exists() && (
                !usrDir.isDirectory || usrDir.listFiles()?.isNotEmpty() != false
            )

            appendStartupLog("MainActivity", "onCreate startup: hasExistingInstall=$hasExistingInstall pid=${android.os.Process.myPid()} restoredState=${savedInstanceState != null}")

            if (!hasExistingInstall && !hasExistingUsrData) {
                try {
                    appendStartupLog("Bootstrap", "Extracting bootstrap-aarch64.zip into ${usrDir.absolutePath}")
                    extractTermuxBootstrap(usrDir)
                    appendStartupLog("Bootstrap", "Bootstrap extraction completed successfully")
                } catch (e: Exception) {
                    appendStartupLog("Bootstrap", "Bootstrap extraction FAILED: ${e.message}")
                    runOnUiThread {
                        Toast.makeText(this@MainActivity, "Bootstrap 解壓失敗: ${e.message}", Toast.LENGTH_LONG).show()
                    }
                }
            } else {
                try {
                    repairTermuxRuntime(usrDir)
                    if (hasExistingInstall && !bootstrapMarker.exists()) {
                        bootstrapMarker.writeText("1")
                    }
                    if (hasExistingInstall) {
                        appendStartupLog("Bootstrap", "Preserved existing usr/ environment and repaired runtime symlinks")
                    } else {
                        appendStartupLog("Bootstrap", "Detected partial usr/ data without core markers; preserved it and skipped destructive bootstrap re-extraction")
                        runOnUiThread {
                            Toast.makeText(this@MainActivity, "偵測到既有 Termux 資料但核心檔案不完整，已先保留套件資料，未自動重置。", Toast.LENGTH_LONG).show()
                        }
                    }
                } catch (e: Exception) {
                    appendStartupLog("Bootstrap", "repairTermuxRuntime warning: ${e.message}")
                }
            }

            appendStartupLog("Startup", "Bootstrap/runtime preparation completed")
            appendStartupLog("Bridge", "Starting embedded bridge")
            try {
                localBridge = getOrStartRetainedBridge(usrDir, workspaceDir, bridgeAllowedOrigin)
                appendStartupLog("Bridge", "Embedded bridge started successfully")
            } catch (error: Exception) {
                appendStartupLog("Bridge", "Embedded bridge startup FAILED: ${error.stackTraceToString()}")
                throw error
            }

            appendStartupLog("Startup", "Background initialization completed; dispatching WebView load")
            runOnUiThread {
                appendStartupLog("WebView", "Dispatching initial page load")
                if (hasBundledWww) {
                    trustedAppOrigin = normalizedOrigin(Uri.parse("http://127.0.0.1:${bridgePort}/"))
                    trustedLocalWebPath = null
                    webView.loadUrl("http://127.0.0.1:${bridgePort}/")
                } else if (localWeb.exists()) {
                    trustedAppOrigin = null
                    trustedLocalWebPath = localWeb.canonicalPath
                    webView.loadUrl("file://" + localWeb.absolutePath)
                } else {
                    trustedAppOrigin = normalizedOrigin(Uri.parse(remoteUrl))
                    trustedLocalWebPath = null
                    webView.loadUrl(remoteUrl)
                }
            }
        }
    }

    override fun onResume() {
        super.onResume()
        // Returning from Android permission settings must refresh the native storage screen.
        storagePermissionRefreshKey.value++
        val pendingPath = updatePrefs.getString(pendingInstallKey, null) ?: return
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || packageManager.canRequestPackageInstalls()) {
            updatePrefs.edit().remove(pendingInstallKey).apply()
            window.decorView.post {
                installVerifiedApkOrRequestPermission(File(pendingPath))
            }
        }
    }

    @Suppress("DEPRECATION")
    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == 1001) {
            val granted = grantResults.isNotEmpty() && grantResults.all { it == PackageManager.PERMISSION_GRANTED }
            appendActivityLog("StoragePermission", "Runtime storage permission result granted=$granted")
            storagePermissionRefreshKey.value++
        }
    }

    private fun requestExternalStoragePermissionIfNeeded(force: Boolean = false) {
        // Use the all-files settings flow only when this app actually targets Android 11+.
        // DroidPy currently targets API 28 for embedded Termux compatibility; on Android 11+
        // a legacy-target app must continue using the legacy runtime storage permissions.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R &&
            applicationInfo.targetSdkVersion >= Build.VERSION_CODES.R) {
            if (Environment.isExternalStorageManager()) {
                appendActivityLog("StoragePermission", "All-files access already granted")
                return
            }
            try {
                val intent = Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION).apply {
                    data = Uri.parse("package:$packageName")
                }
                appendActivityLog("StoragePermission", "Opening app-specific all-files access settings")
                startActivity(intent)
            } catch (error: Exception) {
                appendActivityLog("StoragePermission", "App-specific settings unavailable: " + error.message)
                try {
                    startActivity(Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION))
                } catch (fallbackError: Exception) {
                    appendActivityLog("StoragePermission", "Fallback settings unavailable: " + fallbackError.message)
                    Toast.makeText(this, "無法開啟所有檔案存取權設定：" + fallbackError.message, Toast.LENGTH_LONG).show()
                }
            }
            return
        }

        // Android 10 and legacy-target apps on Android 11+ retain runtime READ/WRITE permissions.
        val permsToAsk = listOf(
            Manifest.permission.READ_EXTERNAL_STORAGE,
            Manifest.permission.WRITE_EXTERNAL_STORAGE
        ).filter { perm ->
            ContextCompat.checkSelfPermission(this, perm) != PackageManager.PERMISSION_GRANTED
        }
        if (permsToAsk.isNotEmpty()) {
            ActivityCompat.requestPermissions(this, permsToAsk.toTypedArray(), 1001)
        } else {
            storagePermissionRefreshKey.value++
        }
    }

    private fun extractTermuxBootstrap(usrDir: File) {
        val tempDir = File(filesDir, "usr_tmp").apply {
            deleteRecursively()
            mkdirs()
        }
        val tempCanonical = tempDir.canonicalPath
        assets.open("bootstrap-aarch64.zip").use { input ->
            ZipInputStream(input).use { zis ->
                var entry = zis.nextEntry
                val symlinks = mutableListOf<Pair<String, String>>()
                while (entry != null) {
                    if (entry.name == "SYMLINKS.txt") {
                        val content = zis.bufferedReader().readText()
                        content.lines().filter { it.contains("←") }.forEach { line ->
                            val parts = line.split("←")
                            if (parts.size == 2) symlinks.add(parts[0] to parts[1])
                        }
                    } else {
                        val outFile = File(tempDir, entry.name)
                        if (!outFile.canonicalPath.startsWith(tempCanonical)) {
                            zis.closeEntry()
                            entry = zis.nextEntry
                            continue
                        }
                        if (entry.isDirectory) {
                            outFile.mkdirs()
                        } else {
                            outFile.parentFile?.mkdirs()
                            outFile.outputStream().use { zis.copyTo(it) }
                            if (entry.name.startsWith("bin/") || entry.name.startsWith("libexec/") || entry.name.startsWith("lib/")) {
                                outFile.setExecutable(true, false)
                            }
                        }
                    }
                    zis.closeEntry()
                    entry = zis.nextEntry
                }
                symlinks.forEach { (target, linkPath) ->
                    try {
                        val fixedTarget = when {
                            target.startsWith("/data/data/com.termux/files/usr/") ->
                                usrDir.absolutePath + target.removePrefix("/data/data/com.termux/files/usr")
                            target == "/data/data/com.termux/files/usr" ->
                                usrDir.absolutePath
                            else -> target
                        }
                        val link = File(tempDir, linkPath)
                        link.parentFile?.mkdirs()
                        android.system.Os.symlink(fixedTarget, link.absolutePath)
                    } catch (_: Exception) {
                    }
                }
            }
        }
        if (usrDir.exists()) {
            usrDir.deleteRecursively()
        }
        if (!tempDir.renameTo(usrDir)) {
            tempDir.copyRecursively(usrDir, overwrite = true)
            tempDir.deleteRecursively()
        }
        repairTermuxRuntime(usrDir)
        try {
            File(usrDir, ".droidpy_bootstrap_ok").writeText("1")
        } catch (_: Exception) {
        }
    }

    private fun repairTermuxRuntime(usrDir: File) {
        val binDir = File(usrDir, "bin").apply { mkdirs() }
        val shFile = File(binDir, "sh")
        if (!shFile.exists()) {
            val shTarget = listOf("dash", "bash", "mksh", "busybox")
                .map { File(binDir, it) }
                .firstOrNull { it.exists() }
            if (shTarget != null) {
                try {
                    if (shFile.exists() || java.nio.file.Files.isSymbolicLink(shFile.toPath())) {
                        shFile.delete()
                    }
                    android.system.Os.symlink(shTarget.name, shFile.absolutePath)
                } catch (_: Exception) {
                }
            }
        }
        val legacyPrefix = "/data/data/com.termux/files/usr"
        fun healSymlinksRecursive(dir: File, depth: Int) {
            if (depth > 5 || !dir.isDirectory) return
            dir.listFiles()?.forEach { f ->
                try {
                    val p = f.toPath()
                    if (java.nio.file.Files.isSymbolicLink(p)) {
                        val target = android.system.Os.readlink(f.absolutePath)
                        if (target.startsWith("$legacyPrefix/")) {
                            val fixed = usrDir.absolutePath + target.removePrefix(legacyPrefix)
                            f.delete()
                            android.system.Os.symlink(fixed, f.absolutePath)
                        } else if (target == legacyPrefix) {
                            f.delete()
                            android.system.Os.symlink(usrDir.absolutePath, f.absolutePath)
                        }
                    } else if (f.isDirectory) {
                        healSymlinksRecursive(f, depth + 1)
                    }
                } catch (_: Exception) {
                }
            }
        }
        listOf(
            binDir,
            File(usrDir, "etc"),
            File(usrDir, "lib"),
            File(usrDir, "libexec"),
            File(usrDir, "share")
        ).forEach { healSymlinksRecursive(it, 0) }
        val libDir = File(usrDir, "lib")
        val prefix = usrDir.absolutePath
        libDir.listFiles()?.filter { it.isDirectory && it.name.startsWith("python3.") }?.forEach { pyLib ->
            pyLib.listFiles()?.forEach { f ->
                try {
                    if (f.isFile && f.name.startsWith("_sysconfigdata") && f.name.endsWith(".py")) {
                        val txt = f.readText(Charsets.UTF_8)
                        if (txt.contains(legacyPrefix)) {
                            f.writeText(txt.replace(legacyPrefix, prefix), Charsets.UTF_8)
                        }
                    } else if (f.isDirectory && f.name.startsWith("config-")) {
                        val mk = File(f, "Makefile")
                        if (mk.isFile) {
                            val txt = mk.readText(Charsets.UTF_8)
                            if (txt.contains(legacyPrefix)) {
                                mk.writeText(txt.replace(legacyPrefix, prefix), Charsets.UTF_8)
                            }
                        }
                    }
                } catch (_: Exception) {
                }
            }
        }
        File(libDir, "pkgconfig").listFiles()?.forEach { pc ->
            if (pc.isFile && pc.name.endsWith(".pc")) {
                try {
                    val txt = pc.readText(Charsets.UTF_8)
                    if (txt.contains(legacyPrefix)) {
                        pc.writeText(txt.replace(legacyPrefix, prefix), Charsets.UTF_8)
                    }
                } catch (_: Exception) {
                }
            }
        }
        val pyCand = binDir.listFiles()?.firstOrNull {
            it.name.startsWith("python3.") && !it.name.endsWith("-config") && it.isFile
        }
        if (pyCand != null) {
            pyCand.setExecutable(true, false)
            val py3 = File(binDir, "python3")
            if (!py3.exists()) {
                try {
                    if (java.nio.file.Files.isSymbolicLink(py3.toPath())) py3.delete()
                    android.system.Os.symlink(pyCand.name, py3.absolutePath)
                } catch (_: Exception) {
                }
            }
            val py = File(binDir, "python")
            if (!py.exists()) {
                try {
                    if (java.nio.file.Files.isSymbolicLink(py.toPath())) py.delete()
                    android.system.Os.symlink("python3", py.absolutePath)
                } catch (_: Exception) {
                }
            }
        }
        // Normalize directory & cert bundle permissions inside usrDir to prevent Errno 13 Permission denied
        fun fixReadableTree(dir: File, depth: Int) {
            if (depth > 8 || !dir.isDirectory) return
            dir.setReadable(true, false)
            dir.setExecutable(true, false)
            dir.listFiles()?.forEach { child ->
                try {
                    if (java.nio.file.Files.isSymbolicLink(child.toPath())) return@forEach
                    if (child.isDirectory) {
                        fixReadableTree(child, depth + 1)
                    } else {
                        child.setReadable(true, false)
                    }
                } catch (_: Exception) {
                }
            }
        }
        listOf(
            File(usrDir, "etc"),
            File(usrDir, "tmp"),
            File(usrDir, "share/ca-certificates")
        ).forEach { fixReadableTree(it, 0) }
        libDir.listFiles()?.filter { it.isDirectory && it.name.startsWith("python3.") }?.forEach { pyLib ->
            pyLib.setReadable(true, false)
            pyLib.setExecutable(true, false)
            listOf(File(pyLib, "site-packages/certifi"), File(pyLib, "site-packages/pip/_vendor/certifi")).forEach { certDir ->
                fixReadableTree(certDir, 0)
            }
        }
    }

    private fun seedDefaultWorkspaceFiles(workspaceDir: File) {
        try {
            val bundled = assets.list("workspace") ?: return
            for (name in bundled) {
                val target = File(workspaceDir, name)
                if (!target.exists()) {
                    assets.open("workspace/$name").use { inp ->
                        target.outputStream().use { out -> inp.copyTo(out) }
                    }
                }
            }
        } catch (_: Exception) {
        }
    }

    override fun onPause() {
        // Flush the latest in-memory editor draft before Android backgrounds the Activity.
        // This closes the 350 ms debounce window without fsync on every keystroke.
        if (nativeEditorExternalPath.value == null) nativeEditorCurrentDraft.value?.let { draft ->
            stateIoExecutor.execute {
                if (!nativeEditorDraftStore.save(draft)) {
                    appendActivityLog("NativeEditor", "Could not checkpoint editor draft during onPause")
                }
            }
        }
        try {
            CookieManager.getInstance().flush()
            webView.evaluateJavascript("window.dispatchEvent(new Event('droidpy-flush-state'));", null)
        } catch (_: Exception) {
        }
        super.onPause()
    }

    @Suppress("DEPRECATION")
    override fun onTrimMemory(level: Int) {
        appendActivityLog("Memory", "onTrimMemory level=$level")
        super.onTrimMemory(level)
        if (level >= TRIM_MEMORY_MODERATE) {
            runOnUiThread {
                try {
                    webView.clearCache(false)
                } catch (_: Exception) {
                }
            }
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        saveWorkspaceNavigationState(outState)
        super.onSaveInstanceState(outState)
    }

    override fun onLowMemory() {
        appendActivityLog("Memory", "onLowMemory callback")
        super.onLowMemory()
    }

    override fun onDestroy() {
        appendActivityLog("MainActivity", "onDestroy finishing=$isFinishing changingConfig=$isChangingConfigurations")
        if (isFinishing && !isChangingConfigurations) {
            synchronized(MainActivity::class.java) {
                if (retainedBridge === localBridge) {
                    appendActivityLog("Bridge", "Stopping retained bridge because the Activity is finishing")
                    retainedBridge?.stop()
                    retainedBridge = null
                }
            }
        } else if (isChangingConfigurations) {
            appendActivityLog("Bridge", "Keeping embedded bridge alive across Activity configuration recreation")
        }
        try {
            stateIoExecutor.shutdown()
        } catch (_: Exception) {
        }
        super.onDestroy()
    }
}
