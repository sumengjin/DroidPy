import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (file) => fs.readFileSync(file, 'utf8');
const requiredFiles = [
  'android/settings.gradle.kts',
  'android/build.gradle.kts',
  'android/gradle.properties',
  'android/app/build.gradle.kts',
  'android/app/src/main/AndroidManifest.xml',
  'android/app/src/main/res/xml/file_paths.xml',
  'android/app/src/main/res/drawable/ic_launcher.xml',
  'android/app/src/main/java/org/droidpy/app/MainActivity.kt',
  'android/app/src/main/java/org/droidpy/app/ui/settings/NativeEditorSaveUiState.kt',
  'android/app/src/main/java/org/droidpy/app/ui/settings/NativeEditorSaveUiState.kt',
  'android/app/src/main/java/org/droidpy/app/data/files/NativeEditorSaveContract.kt',
  'android/app/src/main/java/org/droidpy/app/data/files/NativeWorkspaceRepository.kt',
  'android/app/src/main/java/org/droidpy/app/data/files/NativeWorkspaceSnapshotWriter.kt',
  'android/app/src/main/java/org/droidpy/app/data/files/NativeWorkspaceSnapshotReader.kt',
  'android/app/src/test/java/org/droidpy/app/data/files/NativeWorkspaceSnapshotReaderTest.kt',
  'android/app/src/test/java/org/droidpy/app/data/files/NativeWorkspaceSnapshotWriterTest.kt',
  'android/app/src/test/java/org/droidpy/app/data/files/NativeWorkspaceRepositoryTest.kt',
  'android/app/src/main/java/org/droidpy/app/data/files/NativeEditorSaveRecovery.kt',
  'android/app/src/main/java/org/droidpy/app/data/files/NativeEditorDraftStore.kt',
  'android/app/src/test/java/org/droidpy/app/data/files/NativeEditorSaveContractTest.kt',
  'android/app/src/test/java/org/droidpy/app/data/files/NativeEditorSaveRecoveryTest.kt',
  'android/app/src/test/java/org/droidpy/app/data/files/NativeEditorDraftStoreTest.kt',
  'android/app/src/main/java/org/droidpy/app/EmbeddedTermuxBridge.kt',
  'android/app/src/main/java/org/droidpy/app/ui/theme/DroidPyTheme.kt',
  'android/app/src/main/java/org/droidpy/app/ui/layout/AdaptiveWorkspaceLayout.kt',
  'android/app/src/main/java/org/droidpy/app/ui/interaction/GestureCoordinator.kt',
  'android/app/src/test/java/org/droidpy/app/ui/interaction/GestureCoordinatorTest.kt',
  'scripts/prepare-android.mjs',
  'src/services/pwaRegisterStub.ts',
  'scripts/check-android-web-assets.mjs',
];
for (const file of requiredFiles) {
  assert.ok(fs.existsSync(file), `Missing canonical Android source: ${file}`);
}

const appGradle = read('android/app/build.gradle.kts');
assert.ok(appGradle.includes('namespace = "org.droidpy.app"'));
assert.ok(appGradle.includes('applicationId = "org.droidpy.app"'));
assert.ok(appGradle.includes('abiFilters += listOf("arm64-v8a")'));
assert.ok(appGradle.includes('targetSdk = 28'));
assert.ok(appGradle.includes('versionCode = System.getenv("DROIDPY_VERSION_CODE")'));

const manifest = read('android/app/src/main/AndroidManifest.xml');
assert.ok(manifest.includes('android:name=".MainActivity"'));
assert.ok(manifest.includes('android:windowSoftInputMode="adjustResize"'));
assert.ok(manifest.includes('android:name="androidx.core.content.FileProvider"'));

const activity = read('android/app/src/main/java/org/droidpy/app/MainActivity.kt');
const repository = read('android/app/src/main/java/org/droidpy/app/data/files/NativeWorkspaceRepository.kt');
const nativeWorkspaceSnapshotWriter = read('android/app/src/main/java/org/droidpy/app/data/files/NativeWorkspaceSnapshotWriter.kt');
const nativeWorkspaceSnapshotWriterTests = read('android/app/src/test/java/org/droidpy/app/data/files/NativeWorkspaceSnapshotWriterTest.kt');
const nativeWorkspaceSnapshotReader = read('android/app/src/main/java/org/droidpy/app/data/files/NativeWorkspaceSnapshotReader.kt');
const nativeWorkspaceSnapshotReaderTests = read('android/app/src/test/java/org/droidpy/app/data/files/NativeWorkspaceSnapshotReaderTest.kt');
const bridge = read('android/app/src/main/java/org/droidpy/app/EmbeddedTermuxBridge.kt');
const nativeToolbar = read('android/app/src/main/java/org/droidpy/app/ui/workspace/NativeWorkspaceToolbar.kt');
assert.ok(activity.startsWith('package org.droidpy.app'));
assert.ok(bridge.startsWith('package org.droidpy.app'));
assert.ok(activity.includes('CookieManager.getInstance().getCookie'));
assert.ok(activity.includes('crawlerWebView'));
assert.ok(activity.includes('ComposeView(this)'));
assert.ok(activity.includes('ViewCompositionStrategy.DisposeOnViewTreeLifecycleDestroyed'));
assert.ok(activity.includes('DroidPyTheme(themeId = nativeSettingsPreferences.value.theme) {'), 'Native Compose settings must receive the selected theme');
assert.ok(activity.includes('AndroidView('));
assert.ok(activity.includes('factory = { webView }'));
assert.ok(activity.includes('workspaceTransparency = nativeSettingsPreferences.value.workspaceTransparency'), 'Native toolbar must follow workspace transparency');
assert.ok(activity.includes('resources.configuration.orientation == android.content.res.Configuration.ORIENTATION_LANDSCAPE'), 'Tablet split action must be landscape-only');
assert.ok(nativeToolbar.includes('1f - workspaceTransparency.coerceIn(0, 100) / 100f'), 'Native toolbar must share the workspace transparency scale');
assert.ok(nativeToolbar.includes('tonalElevation = 0.dp') && nativeToolbar.includes('shadowElevation = 0.dp'), 'Native toolbar must not add a hard separator or shadow');
assert.ok(!activity.includes('rootContainer.addView(webView'), 'Primary WebView must be hosted by Compose, not attached beside it');
assert.ok(activity.includes('EmbeddedTermuxBridge'));
assert.ok(bridge.includes('127.0.0.1'));
assert.ok(bridge.includes('X-DroidPy-Token'));
assert.ok(!/\$\{safePkg\}|\$\{pkgPath\}/.test(activity + bridge));

// Native settings must be wired end-to-end, not merely render inert controls.
const nativePreferences = read('android/app/src/main/java/org/droidpy/app/ui/settings/NativeSettingsPreferences.kt');
const nativeStrings = read('android/app/src/main/java/org/droidpy/app/ui/settings/NativeSettingsStrings.kt');
const nativeTheme = read('android/app/src/main/java/org/droidpy/app/ui/theme/DroidPyTheme.kt');
const app = read('src/App.tsx');
const types = read('src/types/ide.ts');
const codeEditorSurface = read('src/components/CodeEditorSurface.tsx');
const dynamicAtmosphere = read('src/components/DynamicAtmosphere3D.tsx');
const settingsFields = [
  'fontSize', 'tabSize', 'wordWrap', 'showSymbolBar', 'theme', 'locale',
  'enable3dBg', 'atmosphere3dMode', 'workspaceTransparency', 'autoUpdatePackages', 'pipTrustedHostEmergency',
];
for (const field of settingsFields) {
  assert.ok(nativePreferences.includes(`val ${field}:`), `Native preference model is missing ${field}`);
  assert.ok(activity.includes(`.put("${field}"`), `Native settings bridge does not serialize ${field}`);
  assert.ok(app.includes(`${field}:`), `App settings defaults or state are missing ${field}`);
}
assert.ok(app.includes('handleUpdateSettings(patch)'), 'Native changes must use the existing settings owner');
assert.ok(app.includes('localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings))'), 'Native settings must persist through the existing settings store');
assert.ok(app.includes('fontSize={settings.fontSize}') && codeEditorSurface.includes('fontSize={fontSize}'));
assert.ok(app.includes('tabSize={settings.tabSize}') && codeEditorSurface.includes('tabSize={tabSize}'));
assert.ok(app.includes('wordWrap={settings.wordWrap}') && codeEditorSurface.includes('wordWrap={wordWrap}'));
assert.ok(app.includes('showSymbolBar={settings.showSymbolBar}') && codeEditorSurface.includes('{showSymbolBar &&'));
assert.ok(app.includes('mode={settings.atmosphere3dMode') && dynamicAtmosphere.includes('mode: Atmosphere3dMode'));
assert.ok(app.includes('enabled={is3dBgActive}') && app.includes('workspaceSurfaceAlpha'));
assert.ok(app.includes('themeId={settings.theme}') && app.includes('locale={settings.locale}'));
assert.ok(nativePreferences.includes('.toggleable(value = checked, role = Role.Switch'), 'Switch preference labels must toggle the whole Android row');
assert.ok(nativePreferences.includes('Switch(checked = checked, onCheckedChange = null)'), 'Switch indicator must not have a competing click handler');
assert.ok(nativePreferences.includes('autoUpdatePackages = it'), 'Startup package updates must be adjustable from native settings');
assert.ok(nativePreferences.includes('pipTrustedHostEmergency = it'), 'The existing pip trusted-host option must be adjustable from native settings');
assert.ok(activity.includes('optBoolean("autoUpdatePackages", false)'));
assert.ok(activity.includes('optBoolean("pipTrustedHostEmergency", false)'));
assert.ok(app.includes('setAutoUpdatePackagesPref(patch.autoUpdatePackages)'));
assert.ok(app.includes('settingsRef.current.pipTrustedHostEmergency'));

const nativeThemeIds = [...nativePreferences.matchAll(/NativeChoice\("([^"]+)", "theme_/g)].map((match) => match[1]);
const composeThemeIds = [...nativeTheme.matchAll(/^\s*"([^"]+)" to ThemePalette/gm)].map((match) => match[1]);
assert.deepEqual([...nativeThemeIds].sort(), [...composeThemeIds].sort(), 'Every selectable native theme must have a Compose palette');
for (const locale of ['zh-TW', 'zh-CN', 'en', 'ja']) {
  assert.ok(nativePreferences.includes(`NativeChoice("${locale}"`), `Native language option ${locale} is missing`);
  assert.ok(locale === 'zh-TW' ? nativeStrings.includes('else -> "zh-TW"') : nativeStrings.includes(`"${locale}" ->`), `Native language strings do not recognize ${locale}`);
}
assert.equal((nativeStrings.match(/"auto_update_packages" to/g) ?? []).length, 4, 'Auto-update setting must be localized in all native languages');
assert.equal((nativeStrings.match(/"pip_trusted_host" to/g) ?? []).length, 4, 'Trusted-host warning must be localized in all native languages');

const prepare = read('scripts/prepare-android.mjs');
assert.ok(!prepare.includes('androidApkBuilder'));
assert.ok(!prepare.includes('tsx'));
assert.ok(prepare.includes('settings.gradle.kts'));
assert.ok(prepare.includes('拒絕從 TypeScript 模板自動生成 APK 專案'));

const workflow = read('.github/workflows/droidpy.yml');
assert.ok(workflow.includes('node scripts/prepare-android.mjs'));
assert.ok(workflow.includes('DROIDPY_ANDROID_BUILD: "true"'));
assert.ok(workflow.includes('node scripts/check-android-web-assets.mjs dist-android'));
assert.ok(!workflow.includes('droidpy-web-dist'), 'Android APK must not reuse browser PWA build artifacts');

const vite = read('vite.config.ts');
assert.ok(vite.includes("process.env.DROIDPY_ANDROID_BUILD === 'true'"));
assert.ok(vite.includes('outDir: outputDir'));
assert.ok(vite.includes("'virtual:pwa-register'"));
assert.ok(vite.includes('dist-android'));
const pwaStub = read('src/services/pwaRegisterStub.ts');
assert.ok(pwaStub.includes('export function registerSW'));

assert.ok(!/^\\s*rm -rf android\\s*$/m.test(workflow), 'CI must not delete the canonical Android project');
assert.ok(workflow.includes('gradle assembleDebug --no-daemon'));


const nativeEditorDraft = read('android/app/src/main/java/org/droidpy/app/data/files/NativeEditorDraft.kt');
const nativeEditorSaveContract = read('android/app/src/main/java/org/droidpy/app/data/files/NativeEditorSaveContract.kt');
const nativeEditorSaveTests = read('android/app/src/test/java/org/droidpy/app/data/files/NativeEditorSaveContractTest.kt');
const nativeEditorSaveRecovery = read('android/app/src/main/java/org/droidpy/app/data/files/NativeEditorSaveRecovery.kt');
const nativeWorkspaceSaveTests = read('android/app/src/test/java/org/droidpy/app/data/files/NativeWorkspaceRepositoryTest.kt');
const nativeEditorSaveRecoveryTests = read('android/app/src/test/java/org/droidpy/app/data/files/NativeEditorSaveRecoveryTest.kt');
const nativeEditorDraftStore = read('android/app/src/main/java/org/droidpy/app/data/files/NativeEditorDraftStore.kt');
const nativeEditorDraftStoreTests = read('android/app/src/test/java/org/droidpy/app/data/files/NativeEditorDraftStoreTest.kt');
assert.ok(activity.includes('fun requestNativeEditorSave(draft: NativeEditorDraft)'), 'Native editor save must enter through the Activity bridge');
assert.ok(activity.includes('fun persistNativeWorkspaceSnapshot(json: String): Boolean'), 'Native snapshot persistence must report success synchronously');
assert.ok(activity.includes('fun mutateNativeWorkspaceFile(') && activity.includes('repository.createFile(name, content') && activity.includes('repository.renameFile(fileId, name') && activity.includes('repository.deleteFile(fileId'), 'Project file mutations must be committed by the native repository');
assert.ok(app.includes("applyNativeWorkspaceFileMutation('create'") && app.includes("applyNativeWorkspaceFileMutation('rename'") && app.includes("applyNativeWorkspaceFileMutation('delete'"), 'Android project-file CRUD must route through the native repository bridge');
assert.ok(app.includes('const nextFiles = filesRef.current.map((file) =>') && app.includes('filesRef.current = nextFiles;') && app.includes('setFiles(nextFiles);'), 'Editor changes must update the synchronous workspace mirror before React schedules its render');
assert.ok(activity.includes('fun writePersistedState(json: String): Boolean') && activity.includes('future.get(30, java.util.concurrent.TimeUnit.SECONDS)'), 'Native workspace autosave must acknowledge only after the serialized disk write completes');
assert.ok(app.includes("if (persisted === false)") && types.includes('writePersistedState?: (json: string) => boolean;'), 'The editor must surface a failed native autosave acknowledgement');
assert.ok(nativeWorkspaceSnapshotWriter.includes('StandardCopyOption.ATOMIC_MOVE') && nativeWorkspaceSnapshotWriter.includes('StandardCopyOption.REPLACE_EXISTING') && nativeWorkspaceSnapshotWriter.includes('output.fd.sync()'), 'Native snapshot writer must fsync and atomically replace the validated snapshot');
assert.ok(nativeWorkspaceSnapshotWriter.includes('LegacyWorkspaceSnapshotReader.read(rawJson)') && nativeWorkspaceSnapshotWriterTests.includes('invalidSnapshotNeverOverwritesPreviousGoodCopy'), 'Native snapshot writer must validate before replacing and cover invalid-state preservation');
assert.ok(nativeWorkspaceSnapshotReader.includes('LegacyWorkspaceSnapshotReader.read(raw)') && nativeWorkspaceSnapshotReader.includes('NativeWorkspaceSnapshotWriter.write(primaryFile, raw)'), 'Native startup loading must validate both copies and restore a verified backup atomically');
assert.ok(activity.includes('NativeWorkspaceSnapshotReader.read(primary, backup)') && activity.includes('result.recoveredFromBackup'), 'Android startup must load only a validated snapshot and report successful recovery');
assert.ok(nativeWorkspaceSnapshotReaderTests.includes('invalidPrivateSnapshotRecoversAndAtomicallyRestoresValidatedBackup') && nativeWorkspaceSnapshotReaderTests.includes('invalidCopiesAreNeverReturnedOrOverwritten') && nativeWorkspaceSnapshotReaderTests.includes('oversizedPrivateCopyFallsBackToValidBackup'), 'Snapshot recovery tests must cover corruption, safe fallback and size limits');
assert.ok(activity.includes('future.get(30, java.util.concurrent.TimeUnit.SECONDS)'), 'Native persistence must wait for the serialized disk write');
assert.ok(nativeEditorDraft.includes('fun markSaved(savedAtMillis: Long)'), 'A successful save must advance the draft baseline');
assert.ok(nativeEditorSaveContract.includes('draft.stillMatches(source)'), 'Native save contract must reject stale source revisions');
assert.ok(nativeEditorSaveContract.includes('DEFAULT_MAX_CONTENT_BYTES = 2 * 1024 * 1024'), 'Native save contract must enforce the 2 MiB bound');
assert.ok(nativeEditorSaveTests.includes('rejectsChangedContentTimestampOrNameAsConflict'), 'Native save conflict tests must cover stale source data');
assert.ok(nativeWorkspaceSaveTests.includes('nativeSavePersistsDraftAndPreservesUnrelatedLegacyFields') && nativeWorkspaceSaveTests.includes('staleDraftIsRejectedWithoutChangingSnapshot'), 'Native repository tests must cover durable writes, compatibility fields and stale-draft rejection');
assert.ok(nativeEditorSaveRecovery.includes('current.content == draft.content && current.updatedAt > draft.sourceUpdatedAt'), 'Recovery must require exact saved content and an advanced revision');
assert.ok(nativeEditorSaveRecovery.includes('current.content == draft.originalContent && current.updatedAt == draft.sourceUpdatedAt'), 'Recovery must distinguish an unapplied save from a committed save');
assert.ok(nativeEditorSaveRecoveryTests.includes('recognizesCommitWhenAcknowledgementWasLost') && nativeEditorSaveRecoveryTests.includes('reportsConflictWhenAnotherVersionWon'), 'Save recovery tests must cover lost acknowledgements and conflicts');
assert.ok(nativeEditorDraftStore.includes('StandardCopyOption.ATOMIC_MOVE') && nativeEditorDraftStore.includes('stream.fd.sync()'), 'Unsaved drafts must be journaled with a synced atomic replacement');
assert.ok(activity.includes('restoreNativeEditorDraftFromDisk()') && activity.includes('nativeEditorDraftStore.save(draft)'), 'Activity must restore and journal drafts across process recreation');
assert.ok(activity.includes('nativeEditorCurrentDraft.value = draft') && activity.includes('onPause()') && activity.includes('nativeEditorDraftStore.save(draft)'), 'Activity must checkpoint the latest in-memory editor draft when backgrounded');
assert.ok(nativeEditorDraftStoreTests.includes('persistsAndRestoresUnsavedDraft') && nativeEditorDraftStoreTests.includes('rejectsOversizedDraftWithoutWriting'), 'Draft journal tests must cover restore and size bounds');
assert.equal((nativeStrings.match(/"native_editor_saved" to/g) ?? []).length, 4, 'Native editor save status must be localized in all four languages');
assert.equal((nativeStrings.match(/"native_editor_conflict" to/g) ?? []).length, 4, 'Native editor conflict status must be localized in all four languages');
assert.equal((nativeStrings.match(/"native_editor_restored" to/g) ?? []).length, 4, 'Native editor draft recovery status must be localized in all four languages');

const nativeTerminal = read('android/app/src/main/java/org/droidpy/app/ui/settings/NativeTerminalScreen.kt');
const nativeTerminalInput = read('android/app/src/main/java/org/droidpy/app/ui/settings/DroidPyTerminalView.kt');
const nativeTerminalBridge = read('android/app/src/main/java/org/droidpy/app/EmbeddedTermuxBridge.kt');
const nativeSettingsPreferences = read('android/app/src/main/java/org/droidpy/app/ui/settings/NativeSettingsPreferences.kt');
const terminalAppGradle = read('android/app/build.gradle.kts');
const androidSettings = read('android/settings.gradle.kts');
assert.ok(activity.includes('import org.droidpy.app.ui.settings.NativeTerminalScreen') && activity.includes('private fun NativeTerminalWorkspaceContent') && activity.includes('"terminal" -> NativeTerminalWorkspaceContent'), 'The native terminal must remain independently reachable after removing the duplicate native editor surface');
assert.ok(!activity.includes('NativeCodeEditorPrototypeScreen') && !activity.includes('native-editor-prototype') && !activity.includes('openNativeWorkspaceEditor') && !app.includes('openNativeWorkspaceEditor'), 'The duplicate native editor surface, route and toolbar entry must be removed');
assert.ok(activity.includes('"files" -> NativeStorageManagerScreen') && activity.includes('initialPath = "DroidPy"') && activity.includes('screenTitle = if (nativeSettingsPreferences.value.locale.startsWith("zh")) "檔案"'), 'The main Files entry must open the general shared-storage browser in DroidPy by default while retaining root navigation');
assert.ok(activity.includes('"workspace" -> NativeWorkspaceFilesScreen'), 'Project files must remain a separate workspace-only destination');
const nativeWorkspaceFiles = read('android/app/src/main/java/org/droidpy/app/ui/settings/NativeWorkspaceFilesScreen.kt');
assert.ok(nativeWorkspaceFiles.includes('it.createFile(nextName') && nativeWorkspaceFiles.includes('it.renameFile(targetId') && nativeWorkspaceFiles.includes('it.deleteFile(target.id'), 'Native project file UI must route create, rename and delete through the Kotlin repository');
assert.ok(nativeWorkspaceFiles.includes('onSnapshotChanged(outcome.rawJson)') && activity.includes("droidpy-native-workspace-mutated"), 'Native project mutations must publish the committed snapshot back to the workspace host');
assert.ok(app.includes("droidpy-native-workspace-mutated") && app.includes('setFiles(nextFiles)') && app.includes('setActiveFileId(nextActiveId)'), 'React workspace mirror must reconcile native project file mutations');
assert.ok(activity.includes('WorkspaceOverlay.FILE_BROWSER') && activity.includes('WorkspaceOverlay.FILE_BROWSER -> "files"'), 'General file browsing must have its own native navigation destination');
assert.ok(activity.includes('snapshot.overlay == WorkspaceOverlay.FILE_BROWSER') && activity.includes('window.__droidpyHandleBack'), 'System Back from the native general file browser must synchronize the React workspace mirror');
assert.ok(app.includes("nativeBack.profile === 'TABLET_LANDSCAPE'") && app.includes('setTabletPaneTab(nextPane)'), 'Native Back transitions must update the active tablet pane as well as the phone tab');
const tabletWorkspaceHook = read('src/hooks/useTabletWorkspace.ts');
assert.ok(tabletWorkspaceHook.includes('returnStateRef') && tabletWorkspaceHook.includes('activePane') && tabletWorkspaceHook.includes('restoreWorkspaceAfterNavigation'), 'Tablet workspace must retain the complete pre-file-navigation split and pane-focus state');
assert.ok(tabletWorkspaceHook.includes("if (destination === 'files')") && tabletWorkspaceHook.includes('activePane,') && app.includes('tabletWorkspace.restoreWorkspaceAfterNavigation()'), 'File selection must return to the exact saved editor/terminal workbench state');
const adaptiveWorkspace = read('android/app/src/main/java/org/droidpy/app/ui/layout/AdaptiveWorkspaceLayout.kt');
assert.ok(adaptiveWorkspace.includes('enum class DroidPyWorkspacePane { EDITOR, TERMINAL }'), 'Adaptive split workspace should contain only editor and terminal panes');
const nativeStorage = read('android/app/src/main/java/org/droidpy/app/ui/settings/NativeStorageManagerScreen.kt');
assert.ok(nativeStorage.includes('initialPath: String = "DroidPy"') && nativeStorage.includes('showStorageTools: Boolean = true') && nativeStorage.includes('currentPathIsInsideDroidPy'), 'General file browsing must support root navigation while preserving existing scoped mutation safeguards');
assert.ok(nativeStorage.includes('onOpenPythonFile: ((NativePythonFile) -> Unit)? = null') && nativeStorage.includes('entry.name.endsWith(".py", ignoreCase = true)') && nativeStorage.includes('onOpenPythonFile('), 'Python files selected in the general file browser must be routed to the main editor');
assert.ok(activity.includes('openPythonFileInMainEditor') && activity.includes("droidpy-open-external-python") && app.includes("droidpy-open-external-python") && app.includes('handleSaveWorkspaceFile(name, content, true, externalPath)') && app.includes("setTabletPaneTab('editor')"), 'Shared-storage Python files must load into the main editor pane on phones and tablets');
assert.ok(nativeStorage.includes('Text(if (zh) "上一層資料夾" else "Parent folder")'), 'The main file browser must allow navigating from DroidPy to shared-storage root');
assert.ok(nativeSettingsPreferences.includes('onOpenManager("terminal")'), 'Native terminal must have a reachable workspace settings entry');
assert.ok(nativeTerminal.includes('AndroidView') && nativeTerminal.includes('TerminalView') && nativeTerminal.includes('TerminalSession'), 'Native terminal must render the Termux PTY emulator through Android View interop');
assert.ok(nativeTerminal.includes('workspaceTransparency: Int') && nativeTerminal.includes('workspaceSurfaceColor(MaterialTheme.colorScheme.surface, workspaceTransparency, enable3dBg)'), 'Native terminal surface must honor the shared transparency slider and 3D background toggle through the design system');
assert.ok(nativeTerminal.includes('contentColor = MaterialTheme.colorScheme.onSurface'), 'Translucent native terminal surfaces must keep text contrast tied to the selected theme');
assert.ok(read('android/app/src/main/java/org/droidpy/app/ui/theme/DroidPyTheme.kt').includes('fun workspaceSurfaceColor('), 'Native workspace transparency must use one shared design-system color mapping');
assert.ok(nativeTerminal.includes('workspaceSurfaceColor(MaterialTheme.colorScheme.surface, workspaceTransparency, enable3dBg)'), 'Native terminal must use the shared workspace surface mapping');
assert.ok(nativeTerminal.includes('workspaceTransparency: Int') && activity.includes('workspaceTransparency = nativeSettingsPreferences.value.workspaceTransparency') && activity.includes('enable3dBg = nativeSettingsPreferences.value.enable3dBg'), 'Activity must pass current workspace appearance preferences into the native terminal pane');
assert.ok(nativeTerminal.includes('setTerminalViewClient') && nativeTerminal.includes('attachSession'), 'Native terminal must attach a real Termux terminal session to the native view');
assert.ok(nativeTerminal.includes('onScreenUpdated()') && nativeTerminal.includes('override fun onEmulatorSet()'), 'Native terminal must refresh emulator state and cursor through Termux callbacks');
assert.ok(nativeTerminal.includes('imm.restartInput(host)') && nativeTerminal.includes('imm.showSoftInput(host'), 'Native terminal must refresh the wrapper-owned IME input connection on tap');
assert.ok(nativeTerminal.includes('shouldEnforceCharBasedInput(): Boolean = true'), 'Native terminal must enable character-based IME compatibility for CJK keyboards');
assert.ok(nativeTerminal.includes('DroidPyTerminalInputHost') && nativeTerminalInput.includes('class DroidPyTerminalInputHost') && nativeTerminalInput.includes('override fun onCreateInputConnection'), 'Native terminal must use a separate focusable IME host around the final Termux view');
assert.ok(nativeTerminalInput.includes(': FrameLayout') && nativeTerminalInput.includes('val terminalView: TerminalView'), 'IME host must compose the final Termux view instead of inheriting it');
assert.ok(nativeTerminalInput.includes('override fun commitText') && nativeTerminalInput.includes('session.write(bytes, 0, bytes.size)'), 'Committed IME text must be written directly to the active PTY');
assert.ok(nativeTerminalInput.includes('deleteSurroundingText') && nativeTerminalInput.includes('KEYCODE_ENTER') && nativeTerminalInput.includes('KEYCODE_DEL'), 'Native terminal IME must route Enter and Delete to the PTY');
assert.ok(nativeTerminalInput.includes('DroidPyTerminalInput') && nativeTerminalInput.includes('PTY input accepted'), 'Native terminal input must expose non-sensitive diagnostic events');
assert.ok(nativeTerminal.includes('onCopyTextToClipboard') && nativeTerminal.includes('onPasteTextFromClipboard'), 'Native terminal must preserve terminal copy and paste');
assert.ok(nativeTerminal.includes('terminalControl(endpoint, token, "/stop")') && nativeTerminal.includes('if (paused) "/resume" else "/pause"'), 'Native terminal must use shared process lifecycle controls');
assert.ok(nativeTerminalBridge.includes('createNativeTerminalSession') && nativeTerminalBridge.includes('activeTerminalSession'), 'Embedded bridge must own and track native PTY sessions');
assert.ok(nativeTerminalBridge.includes('TerminalSessionClient by client') && nativeTerminalBridge.includes('releaseNativeTerminalSession'), 'Native PTY lifecycle callbacks must release the shared process reservation');
assert.ok(nativeTerminalBridge.includes('activeTerminalSession != null') && nativeTerminalBridge.includes('signalActiveProcess(9)'), 'Shell execution must not overlap PTY sessions and PTY stop must signal its process tree');
assert.ok(terminalAppGradle.includes('com.termux.termux-app:terminal-view:0.118.0') && androidSettings.includes('https://jitpack.io'), 'Android build must resolve the pinned native Termux terminal emulator library');
assert.equal((nativeStrings.match(/"open_native_terminal" to/g) ?? []).length, 4, 'Native terminal entry must be localized in all four languages');

console.log('Canonical Kotlin Android project, protected native bridge and direct Gradle build checks passed.');

assert.ok(repository.includes('fun saveDraft(draft: NativeEditorDraft, savedAtMillis: Long): SaveDraftResult'), 'Native workspace repository must own native editor draft commits');
assert.ok(repository.includes('temporary.renameTo(snapshotFile)') && repository.includes('output.fd.sync()'), 'Native workspace writes must use a synced temporary file and atomic replacement');
assert.ok(activity.includes('repository.saveDraft(draft, System.currentTimeMillis())'), 'Native editor saves must commit directly through the Kotlin repository');
assert.ok(!activity.includes('droidpy-native-editor-save'), 'Native editor saves must not round-trip through the React event bridge');
assert.ok(!app.includes('droidpy-native-editor-save'), 'Legacy React editor-save ownership must be retired');
