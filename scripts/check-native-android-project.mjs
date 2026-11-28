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
const bridge = read('android/app/src/main/java/org/droidpy/app/EmbeddedTermuxBridge.kt');
assert.ok(activity.startsWith('package org.droidpy.app'));
assert.ok(bridge.startsWith('package org.droidpy.app'));
assert.ok(activity.includes('CookieManager.getInstance().getCookie'));
assert.ok(activity.includes('crawlerWebView'));
assert.ok(activity.includes('ComposeView(this)'));
assert.ok(activity.includes('ViewCompositionStrategy.DisposeOnViewTreeLifecycleDestroyed'));
assert.ok(activity.includes('DroidPyTheme(themeId = nativeSettingsPreferences.value.theme) {'), 'Native Compose settings must receive the selected theme');
assert.ok(activity.includes('AndroidView('));
assert.ok(activity.includes('factory = { webView }'));
assert.ok(!activity.includes('rootContainer.addView(webView'), 'Primary WebView must be hosted by Compose, not attached beside it');
assert.ok(activity.includes('EmbeddedTermuxBridge'));
assert.ok(bridge.includes('127.0.0.1'));
assert.ok(bridge.includes('X-DroidPy-Token'));
assert.ok(!/\$\{safePkg\}|\$\{pkgPath\}/.test(activity + bridge));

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
assert.ok(vite.includes("outDir: outputDir"));
assert.ok(vite.includes("'virtual:pwa-register'"));
assert.ok(vite.includes('dist-android'));
const pwaStub = read('src/services/pwaRegisterStub.ts');
assert.ok(pwaStub.includes('export function registerSW'));

assert.ok(!/^\\s*rm -rf android\\s*$/m.test(workflow), 'CI must not delete the canonical Android project');
assert.ok(workflow.includes('gradle assembleDebug --no-daemon'));

console.log('Canonical Kotlin Android project, protected native bridge and direct Gradle build checks passed.');
