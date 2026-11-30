import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [mainActivity, termuxBridge, manifest, appGradle, exportBuilder] = await Promise.all([
  readFile('android/app/src/main/java/org/droidpy/app/MainActivity.kt', 'utf8'),
  readFile('android/app/src/main/java/org/droidpy/app/EmbeddedTermuxBridge.kt', 'utf8'),
  readFile('android/app/src/main/AndroidManifest.xml', 'utf8'),
  readFile('android/app/build.gradle.kts', 'utf8'),
  readFile('src/services/androidApkBuilder.ts', 'utf8'),
]);
const source = [mainActivity, termuxBridge, manifest, appGradle, exportBuilder].join('\n');
const start = source.indexOf('fun downloadAndInstallApk(apkUrl: String, fileName: String)');
const end = source.indexOf('@JavascriptInterface\n        fun readPersistedState', start);
assert.ok(start >= 0 && end > start, 'native APK updater source must exist');
const updater = source.slice(start, end);

// First-update permission flow must persist the verified APK while Settings is open,
// then resume installation from onResume after the user grants the per-app permission.
assert.ok(source.includes('private fun installVerifiedApkOrRequestPermission(apkFile: File)'));
assert.ok(source.includes('Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES'));
assert.ok(source.includes('Uri.parse("package:$packageName")'));
assert.ok(source.includes('updatePrefs.edit().putString(pendingInstallKey, apkFile.absolutePath).apply()'));
assert.ok(source.includes('override fun onResume()'));
assert.ok(source.includes('packageManager.canRequestPackageInstalls()'));
assert.ok(source.includes('installVerifiedApkOrRequestPermission(File(pendingPath))'));
const onCreateStart = source.indexOf('override fun onCreate(savedInstanceState: Bundle?)');
const onCreateEnd = source.indexOf('override fun onResume()', onCreateStart);
assert.ok(onCreateStart >= 0 && onCreateEnd > onCreateStart);
const firstStoragePromptStart = source.indexOf('if (!firstStoragePermissionPromptHandled)', onCreateStart);
const firstStoragePromptEnd = source.indexOf('override fun onRenderProcessGone', firstStoragePromptStart);
const pageFinishedStart = source.lastIndexOf('override fun onPageFinished', firstStoragePromptStart);
assert.ok(firstStoragePromptStart >= 0 && pageFinishedStart >= onCreateStart && firstStoragePromptEnd > firstStoragePromptStart, 'first-launch storage prompt must be attached to the primary WebView load');
const firstStoragePrompt = source.slice(pageFinishedStart, firstStoragePromptEnd);
assert.ok(firstStoragePrompt.includes('override fun onPageFinished'));
assert.ok(firstStoragePrompt.includes('window.decorView.post'), 'storage permission must be requested after the first page is ready');
assert.ok(firstStoragePrompt.includes('initial_storage_permission_prompted'), 'first-launch storage prompt must be persisted once');
assert.ok(firstStoragePrompt.includes('requestExternalStoragePermissionIfNeeded()'));
// Use all-files Settings only for targetSdk 30+; legacy-target apps keep runtime READ/WRITE permissions.
assert.ok(source.includes('Build.VERSION.SDK_INT >= Build.VERSION_CODES.R &&'));
assert.ok(source.includes('applicationInfo.targetSdkVersion >= Build.VERSION_CODES.R'), 'all-files Settings must only be used when the app targets Android 11+');
assert.ok(source.includes('val requiresAllFilesAccess = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R &&'));
assert.ok(source.includes('appContext.applicationInfo.targetSdkVersion >= Build.VERSION_CODES.R'), 'Bridge storage checks must honor the app target SDK');
const nativeStorageCheckStart = source.indexOf('fun hasStoragePermission(): Boolean {');
const nativeStorageCheckEnd = source.indexOf('fun requestStoragePermission()', nativeStorageCheckStart);
assert.ok(nativeStorageCheckStart >= 0 && nativeStorageCheckEnd > nativeStorageCheckStart);
assert.ok(source.slice(nativeStorageCheckStart, nativeStorageCheckEnd).includes('val requiresAllFilesAccess'), 'NativeDownloadBridge must honor target SDK when checking storage access');
assert.ok(source.includes('val manageAll = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && appContext.applicationInfo.targetSdkVersion >= Build.VERSION_CODES.R && Environment.isExternalStorageManager()'));

assert.ok(source.includes('applicationInfo.targetSdkVersion <= Build.VERSION_CODES.Q || (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && Environment.isExternalStorageManager())'), 'legacy-target apps and explicitly authorized all-files apps must retain shared-storage setup');
assert.ok(source.includes('if (Environment.isExternalStorageManager()) {'));
assert.ok(source.includes('Opening app-specific all-files access settings'));
assert.ok(source.includes('legacy-target apps on Android 11+ retain runtime READ/WRITE permissions.'));
assert.ok(source.includes('val stopSource = bodyJson.optString("source", "unknown").take(40)'), 'native stop diagnostics must record the UI source');
assert.ok(source.includes('val stopOperation = bodyJson.optString("operation", "unknown").take(40)'), 'native stop diagnostics must record the active operation');
assert.ok(source.includes('val stopSource = bodyJson.optString("source", "unknown").take(40)'), 'native stop diagnostics must record the UI source');
assert.ok(source.includes('val stopOperation = bodyJson.optString("operation", "unknown").take(40)'), 'native stop diagnostics must record the active operation');
assert.ok(source.includes('ActivityCompat.requestPermissions(this, permsToAsk.toTypedArray(), 1001)'));
// Redirects must remain HTTPS and on the official GitHub asset delivery hosts.
assert.ok(updater.includes('fun validateGithubAssetUrl(raw: String): URL'));
assert.ok(source.includes('import java.net.URL\nimport javax.net.ssl.HttpsURLConnection'));
assert.ok(updater.includes('uri.scheme != "https"'));
assert.ok(updater.includes('uri.rawUserInfo != null'));
assert.ok(updater.includes('host == "github.com"'));
assert.ok(updater.includes('host == "api.github.com"'));
assert.ok(updater.includes('host == "objects.githubusercontent.com"'));
assert.ok(updater.includes('host == "release-assets.githubusercontent.com"'));
assert.ok(updater.includes('instanceFollowRedirects = false'));
assert.ok(updater.includes('validateGithubAssetUrl(currentUrl)'));

// Bound downloads, write to a synced temporary file, and keep the prior APK
// until the downloaded candidate has passed package and signer verification.
assert.ok(updater.includes('val maxApkBytes = 300L * 1024L * 1024L'));
assert.ok(updater.includes('downloaded > maxApkBytes'));
assert.ok(updater.includes('downloaded != totalBytes'));
assert.ok(updater.includes('val tempFile = File(updatesDir, "$safeName.part")'));
assert.ok(updater.includes('output.fd.sync()'));
assert.ok(updater.includes('tempFile.renameTo(outFile)'));
assert.ok(updater.includes('val previousFile = File(updatesDir, "$safeName.previous")'));

// Verify the package ID and match the installed app's signer or valid
// single-signer certificate lineage; do not pin the obsolete hard-coded cert.
assert.ok(updater.includes('fun signerMatchesInstalledApp(apkPath: String): Boolean'));
assert.ok(updater.includes('getPackageArchiveInfo(apkPath, flags)'));
assert.ok(updater.includes('archiveInfo.packageName != packageName'));
assert.ok(updater.includes('PackageManager.GET_SIGNING_CERTIFICATES'));
assert.ok(updater.includes('PackageManager.GET_SIGNATURES'));
assert.ok(updater.includes('signingCertificateHistory'));
assert.ok(updater.includes('hasMultipleSigners()'));
assert.ok(updater.includes('compatibleHistory.containsAll(installedCurrent)'));
assert.ok(!updater.includes('29C549F02AB1781D42D94A6D80530EC8EF86670C82605F9255FDD95D5D545EBA'));
assert.ok(!updater.includes('expectedFingerprint'));

// PR builds may use a temporary Debug signer; merged main/master Release builds
// require the new protected keystore and compare the APK signer to that keystore.
const workflow = await readFile('.github/workflows/droidpy.yml', 'utf8');
assert.ok(workflow.includes('CUSTOM_KS_B64: ${{ secrets.DROIDPY_KEYSTORE_BASE64 }}'));
assert.ok(workflow.includes('if [ "$IS_RELEASE_REF" = "true" ]; then'));
assert.ok(workflow.includes('正式發布缺少必要的 GitHub Actions Secret'));
assert.ok(workflow.includes('DROIDPY_KEYSTORE_BASE64 無法解碼'));
assert.ok(workflow.includes('CUSTOM_KS_B64_CLEAN=$(printf'));
assert.ok(workflow.includes('EXPECTED_RELEASE_CERT_SHA256="353F581792A659420EAF1E8EC278E7F5F78C8B13F767EA0A9E3DDEA682AEB818"'));
assert.ok(workflow.includes('PKCS12 金鑰庫載入失敗'));
assert.ok(workflow.includes('實際指紋：$KEYSTORE_SHA256'));
assert.ok(workflow.includes('找不到指定金鑰別名'));
assert.ok(workflow.includes('DROIDPY_EXPECTED_CERT_SHA256=$KEYSTORE_SHA256'));
assert.ok(workflow.includes('Release APK 與本次受保護的新 keystore 憑證不一致'));
assert.ok(workflow.includes("if: (github.event_name == 'push'"));
const releaseHeadingParser = "VER=$(sed -nE 's/^## \\[([0-9]+\\.[0-9]+\\.[0-9]+)\\].*/\\1/p' CHANGELOG.md 2>/dev/null | head -n1 || true)";
assert.ok(workflow.includes(releaseHeadingParser));
assert.ok(workflow.includes('CHANGELOG_SECTION=$(awk'), 'Release notes must be extracted from a single numbered version section');
assert.ok(workflow.includes('此版本尚未提供專屬更新日誌。'), 'Release notes must not fall back to the entire changelog');
assert.ok(!workflow.includes('cat CHANGELOG.md'), 'Release workflow must not publish the full changelog');
const modalSource = await readFile('src/components/AppUpdateModal.tsx', 'utf8');
assert.ok(!modalSource.includes('BUILTIN_LOCAL_RELEASES[0]'), 'Installed-version notes must never fall back to a different version');
assert.ok(modalSource.includes("releases.find((r) => normalizeVersionStr(r.version) === currentNorm)"));
assert.ok(modalSource.includes("{currentRelease?.body || t('upd_no_notes')}"), 'Missing exact-version notes must show an explicit empty state');
assert.ok(source.includes('CHANGELOG_SECTION=$(awk'), 'Exported Android projects must publish only the newest numbered release section');
assert.ok(source.includes(String.raw`printf '%s\n' "# DroidPy $RELEASE_TAG" "此版本尚未提供專屬更新日誌。" > "$RELEASE_NOTES_FILE"`), 'Generated Release notes must use a valid empty-state message');
assert.ok(workflow.includes('actions/checkout@v5'));
assert.ok(workflow.includes('actions/setup-node@v5'));
assert.ok(workflow.includes('actions/setup-python@v6'));
assert.ok(!workflow.includes('actions/checkout@v4'));
assert.ok(source.includes('applicationIdSuffix = ".beta"'), 'Debug APK must use a separate application ID');
assert.ok(source.includes('android:authorities="${applicationId}.fileprovider"'), 'FileProvider authority must follow the variant application ID');
assert.ok(workflow.includes('VNAME="${REL_TAG#v}-Beta"'), 'unpublished APK versionName must use the next release version and end in -Beta');
assert.ok(workflow.includes('DroidPy-arm64-${DROIDPY_VERSION_NAME}.apk'), 'unpublished APK filename must include its Beta version');
assert.ok(workflow.includes('*.beta) echo "已確認測試版使用獨立套件 ID'), 'CI must verify Beta APK package ID isolation');
assert.ok(!workflow.includes('actions/setup-node@v4'));
assert.ok(!workflow.includes('actions/setup-python@v5'));

assert.ok(!workflow.includes('29C549F02AB1781D42D94A6D80530EC8EF86670C82605F9255FDD95D5D545EBA'));
assert.ok(!workflow.includes('所有 APK 都必須使用原始 keystore'));

// App, generated APK and native fallback versions must advance together.
const versionSource = await readFile('src/version.ts', 'utf8');
assert.ok(versionSource.includes("APP_VERSION = '1.2.34'"));
assert.ok(versionSource.includes('APP_VERSION_CODE = 1002034'));
assert.ok(source.includes('versionCode = System.getenv("DROIDPY_VERSION_CODE")?.toIntOrNull() ?: 1002034'));
assert.ok(source.includes('versionName = System.getenv("DROIDPY_VERSION_NAME")?.takeIf { it.isNotBlank() } ?: "1.2.34"'));
assert.ok(source.includes('packageManager.getPackageInfo(packageName, 0).versionName ?: "1.2.34"'));
assert.ok(source.includes('                "1.2.34"\n            }'));
assert.ok(source.includes('VCODE=$(( \\${CMAJ:-1} * 1000000 + \\${CMIN:-0} * 1000 + \\${CPAT:-0} ))'));

const updaterSource = await readFile('src/services/appUpdater.ts', 'utf8');
assert.ok(updaterSource.includes('export function extractLatestReleaseNotes'), 'Existing full-history Release bodies must be reduced to one version section');
assert.ok(updaterSource.includes("lines.findIndex((line) => /^## \\[\\d+\\.\\d+\\.\\d+\\](?:\\s|$)/.test(line))"));
assert.ok(updaterSource.includes("body: extractLatestReleaseNotes(String(r.body || ''))"));
assert.ok(updaterSource.includes("tagName: 'v1.2.34'"));
assert.ok(updaterSource.includes("tagName: 'v1.2.33'"));
assert.ok(updaterSource.indexOf("tagName: 'v1.2.34'") < updaterSource.indexOf("tagName: 'v1.2.16'"));
const nativeUpdaterRepository = await readFile('android/app/src/main/java/org/droidpy/app/ui/settings/NativeUpdaterRepository.kt', 'utf8');
const nativeUpdaterScreen = await readFile('android/app/src/main/java/org/droidpy/app/ui/settings/NativeUpdaterScreen.kt', 'utf8');
const nativeAboutScreen = await readFile('android/app/src/main/java/org/droidpy/app/ui/settings/NativeAboutScreen.kt', 'utf8');
assert.ok(nativeUpdaterRepository.includes('https://api.github.com/repos/sumengjin/DroidPy/releases?per_page=30'));
assert.ok(nativeUpdaterRepository.includes('compareVersions'));
assert.ok(nativeUpdaterRepository.includes('filterNot { it.prerelease }'), 'Native updater must exclude prereleases');
assert.ok(nativeUpdaterRepository.includes('name.contains("arm64"'), 'Native updater must select ARM64 APK assets only');
assert.ok(nativeUpdaterRepository.includes('rawAsset.optString("digest")'), 'Native updater must read the release asset SHA-256 digest when available');
assert.ok(nativeUpdaterScreen.includes('NativeUpdaterRepository.checkForUpdates(currentVersion)'));
assert.ok(nativeUpdaterScreen.includes('onDownloadApk(asset.downloadUrl, asset.name, asset.sha256, asset.sizeBytes)'));
assert.ok(nativeUpdaterScreen.includes('downloadState.status'));
assert.ok(nativeAboutScreen.includes('onOpenUpdater'));
assert.ok(!nativeAboutScreen.includes('github.com'), 'About/updater UI must not display the repository address');
assert.ok(updater.includes('sha256Digest.update(buffer, 0, count)'));
assert.ok(updater.includes('actual != expected'), 'APK download must compare the downloaded SHA-256 when release metadata provides one');
assert.ok(updater.includes('expectedSizeBytes > 0L && downloaded != expectedSizeBytes'), 'APK download must match the release asset byte size when provided');
assert.ok(updater.includes('downloadAndInstallApkInternal(apkUrl, fileName, expectedSha256, expectedSizeBytes)'));
const packageManifest = JSON.parse(await readFile('package.json', 'utf8'));
assert.equal(packageManifest.name, 'droidpy');
assert.equal(packageManifest.version, '1.2.34');
const bunLock = await readFile('bun.lock', 'utf8');
assert.ok(bunLock.includes('"name": "droidpy"'));
assert.ok((await readFile('README.md', 'utf8')).includes('Android-First Python IDE, Pyodide 3.12'));
assert.ok(!(await readFile('README.md', 'utf8')).startsWith('# DroidPy — Android-First Python 3.12 IDE'));

assert.ok(!source.includes('?: 10216'));
assert.ok(!source.includes('?: "1.2.16"'));


console.log('Native APK updater HTTPS redirect, size, atomic download and installed-signer checks passed.');
