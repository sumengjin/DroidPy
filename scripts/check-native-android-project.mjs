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
assert.ok(nativeTermuxConsole.includes('.height(44.dp)') && nativeTermuxConsole.includes('.padding(horizontal = 8.dp)'), 'Native terminal header must match the editor content height and horizontal inset');
const executionControlStart = nativeTermuxConsole.indexOf('// Pause/Resume is a separate left-side icon; Run/Stop shares one far-right button.');
const executionControlEnd = nativeTermuxConsole.indexOf('// Row 2 shares the editor toolbar', executionControlStart);
const nativeExecutionControls = nativeTermuxConsole.slice(executionControlStart, executionControlEnd);
assert.ok(executionControlStart >= 0 && executionControlEnd > executionControlStart && !nativeExecutionControls.includes('.background(') && !nativeExecutionControls.includes('.clip('), 'Native phone Run/Stop and Pause controls must remain borderless and background-free like the editor controls');
const editorExecutionControls = read('src/components/WorkspaceExecutionControls.tsx');
assert.ok(editorExecutionControls.includes("border: 'none'") && editorExecutionControls.includes("backgroundColor: 'transparent'") && editorExecutionControls.includes('boxShadow: \'none\''), 'Editor execution controls must be fully transparent and frameless');
const workspaceHeader = read('src/components/WorkspaceHeader.tsx');
assert.ok(workspaceHeader.includes("'calc(44px + max(env(safe-area-inset-top, 0px), var(--droidpy-statusbar-inset, 0px)))'") && workspaceHeader.includes("paddingTop: 'max(env(safe-area-inset-top, 0px), var(--droidpy-statusbar-inset, 0px))'"), 'Phone editor header must explicitly reserve the Android status bar inset');
assert.ok(nativeTermuxConsole.includes('.height(44.dp)') && nativeTermuxConsole.includes('.height(40.dp)'), 'Native phone terminal header must match the editor 44dp content row while keeping 40dp controls');
assert.equal(nativeTermuxConsole.split('.background(terminalSurface)').length - 1, 1, 'The native terminal must paint the translucent workspace surface once so status bar, toolbar and transcript share one visual layer');
assert.ok(nativeTermuxConsole.includes('.size(40.dp)') && nativeTermuxConsole.includes('fontWeight = androidx.compose.ui.text.font.FontWeight.SemiBold'), 'Native Run/Stop controls must match the editor 40dp height, 16dp icon and semibold 12sp label treatment');
const utilityButtonSource = nativeTermuxConsole.slice(nativeTermuxConsole.indexOf('private fun TerminalUtilityButton'));
assert.ok(utilityButtonSource.includes('.size(40.dp)') && !utilityButtonSource.includes('.background(') && !utilityButtonSource.includes('.clip(') && nativeTermuxConsole.includes('Icons.Outlined.ContentCopy') && nativeTermuxConsole.includes('Icons.Outlined.Description') && nativeTermuxConsole.includes('Icons.Outlined.Delete'), 'Phone terminal utility buttons must be 40dp transparent icon-only controls with the original outlined Material icons');
assert.ok(nativeTermuxConsole.includes('// Match the phone editor header: status-bar inset + a 44dp content row.') && nativeTermuxConsole.includes("// Row 2 shares the editor toolbar's 40dp vertical alignment."), 'Terminal header and utility actions must align with the editor toolbar rows');
const utilityRowStart = nativeTermuxConsole.indexOf("// Row 2 shares the editor toolbar's 40dp vertical alignment.");
const utilityRow = nativeTermuxConsole.slice(utilityRowStart, nativeTermuxConsole.indexOf('// A single editable terminal surface', utilityRowStart));
assert.ok(utilityRow.includes('Spacer(Modifier.weight(1f))'), 'Terminal utility actions must remain right-aligned');
assert.ok(utilityRow.indexOf('Icons.Outlined.ContentCopy') < utilityRow.indexOf('Icons.Outlined.Description') && utilityRow.indexOf('Icons.Outlined.Description') < utilityRow.indexOf('Icons.Outlined.Delete'), 'Terminal utility actions must remain in Copy, Logs, Clear order');
assert.ok(nativeTermuxConsole.includes('// Pause/Resume is a separate left-side icon; Run/Stop shares one far-right button.') && nativeTermuxConsole.includes('onClick = controller::togglePause') && nativeTermuxConsole.includes('if (state.running) controller.stop() else onRun()') && nativeTermuxConsole.includes('imageVector = if (state.running) Icons.Filled.Stop else Icons.Filled.PlayArrow') && nativeTermuxConsole.includes('if (chinese) "停止" else "Stop"') && nativeTermuxConsole.includes('if (chinese) "執行" else "Run"'), 'Pause/Resume must remain a separate left icon while one far-right button toggles between Run and Stop');
assert.ok(nativeTermuxConsole.includes('imageVector = Icons.Outlined.ContentCopy') && nativeTermuxConsole.includes('imageVector = Icons.Outlined.Description') && nativeTermuxConsole.includes('imageVector = Icons.Outlined.Delete'), 'Terminal Copy, Logs, and Clear actions must use native Material icons on the second row');
assert.ok(nativeTermuxConsole.includes('val displayedPrefix = terminalFieldValue.text.removeSuffix(input)') && nativeTermuxConsole.includes('changed.text.startsWith(displayedPrefix)'), 'Terminal input must remain visible when asynchronous PTY output arrives during numeric or text entry');
assert.ok(nativeTermuxConsole.includes('workspaceSurfaceColor(') && nativeTermuxConsole.includes('MaterialTheme.colorScheme.background,') && nativeTermuxConsole.includes('workspaceTransparency: Int') && nativeTermuxConsole.includes('enable3dBg: Boolean'), 'Native terminal must use the same theme background color, transparency and 3D-background setting as the editor paper');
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