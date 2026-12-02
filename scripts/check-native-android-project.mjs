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
  'android/app/src/main/java/org/droidpy/app/ui/settings/NativePackageCatalog.kt',
  'android/app/src/main/java/org/droidpy/app/ui/settings/NativePackageManagerScreen.kt',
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
assert.ok(activity.startsWith('package org.droidpy.app'));
assert.ok(bridge.startsWith('package org.droidpy.app'));
assert.ok(activity.includes('CookieManager.getInstance().getCookie'));
assert.ok(activity.includes('crawlerWebView'));
assert.ok(activity.includes('ComposeView(this)'));
assert.ok(activity.includes('ViewCompositionStrategy.DisposeOnViewTreeLifecycleDestroyed'));
assert.ok(activity.includes('DroidPyTheme(themeId = nativeSettingsPreferences.value.theme) {'), 'Native Compose settings must receive the selected theme');
assert.ok(activity.includes('AndroidView('));
const nativeTermuxConsole = read('android/app/src/main/java/org/droidpy/app/ui/terminal/NativeTermuxConsoleScreen.kt');
assert.ok(nativeTermuxConsole.includes('BasicTextField(') && !nativeTermuxConsole.includes('OutlinedTextField('), 'Native terminal input must be an inline prompt, not a separate tall outlined input panel');
assert.ok(nativeTermuxConsole.includes('terminalText = state.output + prompt + input'), 'Terminal output and editable prompt must be one continuous text document');
assert.ok(nativeTermuxConsole.includes('onOpenLogs: () -> Unit') && nativeTermuxConsole.includes('onRun: () -> Unit'), 'Native terminal toolbar must retain Logs and Run actions');
assert.ok(nativeTermuxConsole.includes('onClick = onOpenLogs') && nativeTermuxConsole.includes('if (state.running) controller.stop() else onRun()'), 'Logs and the shared Run/Stop toggle must be interactive');
assert.ok(activity.includes("action: 'logs'") && activity.includes("action: 'run'"), 'Native terminal toolbar must forward Logs and Run to the existing React actions');
assert.ok(read('src/App.tsx').includes("case 'logs':") && read('src/App.tsx').includes("setShowLogsModal(true)"), 'The native Logs action must open the existing execution log modal');
assert.ok(nativeTermuxConsole.includes('imeVisible: Boolean') && nativeTermuxConsole.includes('LaunchedEffect(terminalText.length, state.error, imeVisible)') && nativeTermuxConsole.includes('withFrameNanos') && nativeTermuxConsole.includes('scrollState.animateScrollTo(scrollState.maxValue)'), 'IME visibility changes must trigger terminal auto-scroll after the resized viewport is measured');
assert.ok(nativeTermuxConsole.includes('.imePadding()'), 'Native terminal must explicitly consume IME insets so the keyboard cannot cover its output on Android 11 edge-to-edge');
assert.ok(nativeTermuxConsole.includes('LocalClipboardManager.current') && nativeTermuxConsole.includes('clipboardManager.setText(AnnotatedString(selectedText))') && nativeTermuxConsole.includes('imageVector = Icons.Outlined.ContentCopy'), 'Native terminal must provide a native overlapping-squares copy icon for selected text or the complete output');
assert.ok(nativeTermuxConsole.includes('var terminalFieldValue by remember') && nativeTermuxConsole.includes('terminalFieldValue = changed'), 'Native terminal must preserve text selection and cursor state so long-press copy remains available');
assert.ok(nativeTermuxConsole.includes('.statusBarsPadding()'), 'Both native terminal toolbar rows must be inset below the Android status bar');
assert.ok(nativeTermuxConsole.includes('.height(36.dp)') && nativeTermuxConsole.includes('.height(40.dp)'), 'Native terminal must use two separate compact toolbar rows');
assert.ok(nativeTermuxConsole.includes('.size(36.dp)') && nativeTermuxConsole.includes('alpha = 0.045f') && nativeTermuxConsole.includes('Icons.Outlined.ContentCopy') && nativeTermuxConsole.includes('Icons.Outlined.Description') && nativeTermuxConsole.includes('Icons.Outlined.Delete'), 'Phone terminal utility buttons must mirror the tablet outlined icons with a subtle translucent surface');
assert.ok(nativeTermuxConsole.includes('// Row 1: terminal identity on the left; execution controls stay at the upper-right.') && nativeTermuxConsole.includes('// Row 2 shares the editor toolbar's 40dp vertical alignment.'), 'Terminal execution controls and utility actions must occupy separate rows');
const utilityRowStart = nativeTermuxConsole.indexOf('// Row 2: utility actions are grouped at the right in Copy, Logs, Clear order.');
const utilityRow = nativeTermuxConsole.slice(utilityRowStart, nativeTermuxConsole.indexOf('// A single editable terminal surface', utilityRowStart));
assert.ok(utilityRow.includes('Spacer(Modifier.weight(1f))'), 'Terminal utility actions must remain right-aligned');
assert.ok(utilityRow.indexOf('Icons.Outlined.ContentCopy') < utilityRow.indexOf('Icons.Outlined.Description') && utilityRow.indexOf('Icons.Outlined.Description') < utilityRow.indexOf('Icons.Outlined.Delete'), 'Terminal utility actions must remain in Copy, Logs, Clear order');
assert.ok(nativeTermuxConsole.includes('// Pause/Resume is a separate left-side icon; Run/Stop shares one far-right button.') && nativeTermuxConsole.includes('onClick = controller::togglePause') && nativeTermuxConsole.includes('if (state.running) controller.stop() else onRun()') && nativeTermuxConsole.includes('imageVector = if (state.running) Icons.Filled.Stop else Icons.Filled.PlayArrow') && nativeTermuxConsole.includes('if (chinese) "停止" else "Stop"') && nativeTermuxConsole.includes('if (chinese) "執行" else "Run"'), 'Pause/Resume must remain a separate left icon while one far-right button toggles between Run and Stop');
assert.ok(nativeTermuxConsole.includes('imageVector = Icons.Outlined.ContentCopy') && nativeTermuxConsole.includes('imageVector = Icons.Outlined.Description') && nativeTermuxConsole.includes('imageVector = Icons.Outlined.Delete'), 'Terminal Copy, Logs, and Clear actions must use native Material icons on the second row');
assert.ok(nativeTermuxConsole.includes('val displayedPrefix = terminalFieldValue.text.removeSuffix(input)') && nativeTermuxConsole.includes('changed.text.startsWith(displayedPrefix)'), 'Terminal input must remain visible when asynchronous PTY output arrives during numeric or text entry');
assert.ok(nativeTermuxConsole.includes('workspaceSurfaceColor(') && nativeTermuxConsole.includes('workspaceTransparency: Int') && nativeTermuxConsole.includes('enable3dBg: Boolean'), 'Native terminal surfaces must follow the shared theme transparency and 3D-background setting');
assert.ok(nativeTermuxConsole.includes('.imePadding()') && manifest.includes('android:windowSoftInputMode="adjustResize"'), 'Native terminal must consume IME insets while the Activity supports resize for Android 11 edge-to-edge');
assert.ok(activity.includes('droidpy-native-terminal-atmosphere-only') && activity.includes('setBackgroundColor(Color.TRANSPARENT)'), 'Native terminal must preserve the live WebView 3D atmosphere underneath its transparent Compose layer');
assert.ok(activity.includes('workspaceTransparency = nativeSettingsPreferences.value.workspaceTransparency') && activity.includes('enable3dBg = nativeSettingsPreferences.value.enable3dBg'), 'Native terminal must receive the current shared transparency and 3D settings');
assert.ok(activity.includes('factory = {') && activity.includes('webView.apply { setBackgroundColor(Color.TRANSPARENT) }'), 'The primary WebView must remain hosted by Compose and expose its 3D scene through a transparent native surface');
assert.ok(!activity.includes('rootContainer.addView(webView'), 'Primary WebView must be hosted by Compose, not attached beside it');
assert.ok(activity.includes('EmbeddedTermuxBridge'));
assert.ok(activity.includes('@Synchronized\n    private fun getSharedDiagnosticLogUri'), 'Shared MediaStore log creation must be serialized to avoid duplicate-name races');
assert.ok(activity.includes('@Synchronized\n    private fun writeSharedDiagnosticLog'), 'Shared diagnostic log appends must be serialized');
assert.ok(activity.includes('DroidPy/Beta/'), 'Stable and Beta installs must use separate shared diagnostic log paths');
assert.ok(bridge.includes('127.0.0.1'));
assert.ok(bridge.includes('X-DroidPy-Token'));
assert.ok(!/\$\{safePkg\}|\$\{pkgPath\}/.test(activity + bridge));
assert.ok(bridge.includes('File(droidLibDir, "droid.py").writeText(droidPy)'), 'Embedded Termux must seed the native droid compatibility module');
assert.ok(bridge.includes('"PYTHONPATH" to "$droidLib:${workspaceDir.absolutePath}"'), 'Native Python must include the droid compatibility directory in PYTHONPATH');
assert.ok(bridge.includes('export PYTHONPATH='), 'Project execution must preserve the native compatibility import path');
const nativePackageCatalog = read('android/app/src/main/java/org/droidpy/app/ui/settings/NativePackageCatalog.kt');
const nativePackageManager = read('android/app/src/main/java/org/droidpy/app/ui/settings/NativePackageManagerScreen.kt');
assert.ok(nativePackageCatalog.includes('val installable: Boolean = true'), 'Native package catalog must expose an explicit installability state');
assert.ok(nativePackageCatalog.includes('installable = false'), 'Packages without a verified Android build must be marked unavailable');
assert.ok(nativePackageCatalog.includes('"curl-cffi"') && nativePackageCatalog.includes('installable = false'), 'curl-cffi must remain unavailable until its Android Rust extension is verified');

assert.ok(nativePackageManager.includes('else if (!item.installable)'), 'Unavailable native packages must not expose the one-click install action');
assert.ok(nativePackageManager.includes('val unsupportedPackage = source == "pip" && normalizePackageName(packageName) in setOf("scikit-learn", "sklearn", "curl-cffi")'), 'Native manual package actions must reject packages without verified Android builds');
assert.ok(nativePackageManager.includes('enabled = !busy && validPackage && !unsupportedPackage'), 'Native manual install and upgrade must be disabled for unsupported packages');

assert.ok(nativePackageManager.includes('Not supported'), 'Unavailable package state must be visible to the user');


assert.ok(bridge.includes('File(droidLibDir, "droid.py").writeText(droidPy)'), 'Embedded Termux must seed the native droid compatibility module');
assert.ok(bridge.includes('"PYTHONPATH" to "$droidLib:${workspaceDir.absolutePath}"'), 'Native Python must include the droid compatibility directory in PYTHONPATH');
assert.ok(bridge.includes('export PYTHONPATH='), 'Project execution must preserve the native compatibility import path');


// Native settings must be wired end-to-end, not merely render inert controls.
const nativePreferences = read('android/app/src/main/java/org/droidpy/app/ui/settings/NativeSettingsPreferences.kt');
const nativeStrings = read('android/app/src/main/java/org/droidpy/app/ui/settings/NativeSettingsStrings.kt');
const nativeTheme = read('android/app/src/main/java/org/droidpy/app/ui/theme/DroidPyTheme.kt');
const app = read('src/App.tsx');
const types = read('src/types/ide.ts');
const terminalPanel = read('src/components/TerminalPanel.tsx');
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
assert.ok(app.includes('nativeBridge.mutateNativeWorkspaceFile('), 'The injected Android bridge method must be invoked with its receiver');
assert.ok(!app.includes('const mutate = window.DroidPyNative?.mutateNativeWorkspaceFile'), 'Do not detach @JavascriptInterface methods from their injected receiver');

assert.ok(app.includes('nativeBridge.mutateNativeWorkspaceFile('), 'The injected Android bridge method must be invoked with its receiver');
assert.ok(!app.includes('const mutate = window.DroidPyNative?.mutateNativeWorkspaceFile'), 'Do not detach @JavascriptInterface methods from their injected receiver');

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

const nativeSettingsPreferences = read('android/app/src/main/java/org/droidpy/app/ui/settings/NativeSettingsPreferences.kt');
const terminalScreenPath = 'android/app/src/main/java/org/droidpy/app/ui/settings/NativeTerminalScreen.kt';
const terminalInputPath = 'android/app/src/main/java/org/droidpy/app/ui/settings/DroidPyTerminalView.kt';
assert.ok(!fs.existsSync(terminalScreenPath) && !fs.existsSync(terminalInputPath), 'The unused native terminal screen and PTY input host must be deleted');
assert.ok(!activity.includes('NativeTerminalScreen') && !activity.includes('NativeTerminalWorkspaceContent') && !activity.includes('NATIVE_TERMINAL'), 'Native navigation must not expose the deleted native terminal');
assert.ok(!nativeSettingsPreferences.includes('onOpenManager("terminal")') && !nativeStrings.includes('open_native_terminal'), 'Native settings must not retain a hidden native terminal entry');
assert.ok(!bridge.includes('TerminalSession') && !bridge.includes('activeTerminalSession') && !bridge.includes('createNativeTerminalSession'), 'The embedded bridge must not retain the deleted native PTY implementation');
assert.ok(!read('android/app/build.gradle.kts').includes('terminal-view:'), 'The unused Termux TerminalView dependency must be removed');
assert.ok(app.includes("import { TerminalPanel } from './components/TerminalPanel'") && terminalPanel.includes('export const TerminalPanel') && terminalPanel.includes('onSendTermuxStdin'), 'The currently used React/Termux terminal panel and stdin path must remain available');
assert.ok(activity.includes('WorkspaceDestination.TERMINAL') && !read('android/app/src/main/java/org/droidpy/app/ui/workspace/NativeWorkspaceToolbar.kt').includes('WorkspaceDestination.TERMINAL'), 'Terminal remains a React workspace destination but is not exposed as a native terminal toolbar entry');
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
assert.ok(activity.includes('openPythonFileInMainEditor') && activity.includes("droidpy-open-external-python") &&
  nativeStorage.includes('readProjectWorkspaceFiles(endpoint, token, currentPath)') &&
  nativeStorage.includes('projectFiles = projectFiles') &&
  activity.includes('.put("projectFiles", projectFiles)') &&
  app.includes("droidpy-open-external-python") && app.includes('incoming.set(sourcePath') &&
  app.includes('relativePath,') && app.includes('setActiveFileId(active.id)') &&
  app.includes("setTabletPaneTab('editor')"),
  'Shared-storage Python files must load their bounded project tree into the main editor pane on phones and tablets');
assert.ok(nativeStorage.includes('Text(if (zh) "上一層資料夾" else "Parent folder")'), 'The main file browser must allow navigating from DroidPy to shared-storage root');

console.log('Canonical Kotlin Android project, protected native bridge and direct Gradle build checks passed.');

assert.ok(repository.includes('fun saveDraft(draft: NativeEditorDraft, savedAtMillis: Long): SaveDraftResult'), 'Native workspace repository must own native editor draft commits');
assert.ok(repository.includes('temporary.renameTo(snapshotFile)') && repository.includes('output.fd.sync()'), 'Native workspace writes must use a synced temporary file and atomic replacement');
assert.ok(activity.includes('repository.saveDraft(draft, System.currentTimeMillis())'), 'Native editor saves must commit directly through the Kotlin repository');
assert.ok(!activity.includes('droidpy-native-editor-save'), 'Native editor saves must not round-trip through the React event bridge');
assert.ok(!app.includes('droidpy-native-editor-save'), 'Legacy React editor-save ownership must be retired');
