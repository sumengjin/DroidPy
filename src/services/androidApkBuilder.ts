import JSZip from 'jszip';
import mainActivityTemplate from '../../android/app/src/main/java/org/droidpy/app/MainActivity.kt?raw';
import termuxBridgeTemplate from '../../android/app/src/main/java/org/droidpy/app/EmbeddedTermuxBridge.kt?raw';
import { PythonFile } from '../types/ide';
import {
  ANDROID_ADAPTIVE_ICON_XML,
  ANDROID_ICON_BACKGROUND_XML,
  ANDROID_ICON_FOREGROUND_XML,
  ANDROID_MIPMAP_PNG_BASE64,
} from './androidIconAssets';

const ANDROID_MAIN_ACTIVITY_TEMPLATE = mainActivityTemplate;
const ANDROID_TERMUX_BRIDGE_TEMPLATE = termuxBridgeTemplate;

export interface GitHubApkBundleOptions {
  appTitle: string;
  packageId: string;
  includeStoragePermission: boolean;
  files: PythonFile[];
}

export async function generateGitHubApkProjectZip(opts: GitHubApkBundleOptions): Promise<Blob> {
  const zip = new JSZip();
  const safeTitle = opts.appTitle.trim() || 'DroidPy';
  const safeKotlinTitle = safeTitle.replace(/["\\]/g, '');
  const safePkg = opts.packageId.trim() || 'org.droidpy.app';
  const pkgPath = safePkg.replace(/\./g, '/');

  const appSlug = safeTitle.replace(/\s+/g, '-') || 'DroidPy';

  // 1. GitHub Actions Workflow — builds standalone ARM64 APK with embedded Termux bootstrap
  zip.file(
    '.github/workflows/build-apk.yml',
    `name: Build DroidPy Android APK

on:
  push:
    branches: [ main, master ]
    tags: [ 'v*' ]
  workflow_dispatch:
    inputs:
      release_tag:
        description: 'Optional release tag, for example v1.2.3. Leave empty for a debug build.'
        required: false
        type: string

permissions:
  contents: read

jobs:
  build-apk:
    runs-on: ubuntu-latest
    permissions:
      contents: read
    outputs:
      is_release: \${{ steps.configure.outputs.is_release }}
      release_tag: \${{ steps.configure.outputs.release_tag }}
      artifact_name: \${{ steps.configure.outputs.artifact_name }}
    steps:
      - name: Checkout repository
        uses: actions/checkout@v5

      - name: Set up JDK 17
        uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: '17'

      - name: Setup Gradle 8.7
        uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: '8.7'

      - name: Setup Node.js
        uses: actions/setup-node@v5
        with:
          node-version: '20'

      - name: Bundle Offline Web UI if present
        env:
          VITE_GITHUB_REPO: \${{ github.repository }}
        run: |
          set -euo pipefail
          if [ -f package.json ]; then
            if [ -f package-lock.json ]; then
              npm ci || npm install --legacy-peer-deps --no-audit --no-fund
            else
              npm install --legacy-peer-deps --no-audit --no-fund
            fi
            npm run build
            rm -rf android/app/src/main/assets/www
            mkdir -p android/app/src/main/assets/www
            cp -r dist/* android/app/src/main/assets/www/
          fi

      - name: Download Termux ARM64 Bootstrap
        run: |
          set -euo pipefail
          mkdir -p android/app/src/main/assets
          curl -fL https://github.com/termux/termux-packages/releases/latest/download/bootstrap-aarch64.zip -o android/app/src/main/assets/bootstrap-aarch64.zip

      - name: Configure version and protected signing
        id: configure
        env:
          GH_TOKEN: \${{ secrets.GITHUB_TOKEN }}
          CUSTOM_KS_B64: \${{ secrets.DROIDPY_KEYSTORE_BASE64 }}
          CUSTOM_STORE_PASS: \${{ secrets.DROIDPY_STORE_PASSWORD }}
          CUSTOM_KEY_ALIAS: \${{ secrets.DROIDPY_KEY_ALIAS }}
          CUSTOM_KEY_PASS: \${{ secrets.DROIDPY_KEY_PASSWORD }}
          INPUT_RELEASE_TAG: \${{ inputs.release_tag }}
        run: |
          set -euo pipefail
          INPUT_TAG="\${INPUT_RELEASE_TAG:-}"
          if [ -n "$INPUT_TAG" ] && ! [[ "$INPUT_TAG" =~ ^v?[0-9]+[.][0-9]+[.][0-9]+([.-][0-9A-Za-z.-]+)?$ ]]; then
            echo '::error::release_tag must be a valid version such as v1.2.3'
            exit 1
          fi
          IS_RELEASE_REF=false
          if [ "$GITHUB_EVENT_NAME" = push ]; then
            case "$GITHUB_REF" in
              refs/heads/main|refs/heads/master|refs/tags/v*) IS_RELEASE_REF=true ;;
            esac
          elif [ "$GITHUB_EVENT_NAME" = workflow_dispatch ] && [ -n "$INPUT_TAG" ]; then
            IS_RELEASE_REF=true
          fi
          VER=$(sed -nE 's/^## \\[([0-9]+\\.[0-9]+\\.[0-9]+)\\].*/\\1/p' CHANGELOG.md 2>/dev/null | head -n1 || true)
          if [ -z "$VER" ]; then VER="1.2.34"; fi
          if [ -n "$INPUT_TAG" ]; then
            REL_TAG="v\${INPUT_TAG#v}"
            VNAME="\${REL_TAG#v}"
          elif [[ "$GITHUB_REF" == refs/tags/* ]]; then
            REL_TAG="$GITHUB_REF_NAME"
            VNAME="\${REL_TAG#v}"
          elif [ "$IS_RELEASE_REF" = true ]; then
            IFS='.' read -r MAJ MIN PAT <<< "$VER"
            MAJ=\${MAJ:-1}; MIN=\${MIN:-2}; PAT=\${PAT:-0}
            for _ in $(seq 1 50); do
              CAND_TAG="v\${MAJ}.\${MIN}.\${PAT}"
              REL_EXISTS=0
              if gh release view "$CAND_TAG" >/dev/null 2>&1; then REL_EXISTS=1; fi
              TAG_SHA=$(git ls-remote --tags origin "refs/tags/\${CAND_TAG}^{}" 2>/dev/null | awk '{print $1}' | head -n1 || true)
              if [ -z "$TAG_SHA" ]; then TAG_SHA=$(git ls-remote --tags origin "refs/tags/\${CAND_TAG}" 2>/dev/null | awk '{print $1}' | head -n1 || true); fi
              if [ "$REL_EXISTS" -eq 0 ] && [ -z "$TAG_SHA" ]; then break; fi
              if [ -n "$TAG_SHA" ] && [ "$TAG_SHA" = "$GITHUB_SHA" ]; then break; fi
              PAT=$((PAT + 1))
            done
            VNAME="\${MAJ}.\${MIN}.\${PAT}"
            REL_TAG="v$VNAME"
          else
            REL_TAG="debug-$GITHUB_RUN_NUMBER"
            VNAME="\${VER}-Beta"
          fi
          SEMVER_PART=$(printf '%s' "$VNAME" | grep -oE '^[0-9]+[.][0-9]+[.][0-9]+' || echo '1.2.34')
          IFS='.' read -r CMAJ CMIN CPAT <<< "$SEMVER_PART"
          VCODE=$(( \${CMAJ:-1} * 1000000 + \${CMIN:-0} * 1000 + \${CPAT:-0} ))
          echo "DROIDPY_VERSION_CODE=$VCODE" >> "$GITHUB_ENV"
          echo "DROIDPY_VERSION_NAME=$VNAME" >> "$GITHUB_ENV"
          echo "DROIDPY_RESOLVED_TAG=$REL_TAG" >> "$GITHUB_ENV"
          echo "DROIDPY_RELEASE_BUILD=$IS_RELEASE_REF" >> "$GITHUB_ENV"
          if [ "$IS_RELEASE_REF" = true ]; then
            if [ -z "$CUSTOM_KS_B64" ]; then
              echo '::error::The new DROIDPY_KEYSTORE_BASE64 secret is required for Release builds.'
              exit 1
            fi
            CUSTOM_STORE_PASS="\${CUSTOM_STORE_PASS:-android}"
            CUSTOM_KEY_ALIAS="\${CUSTOM_KEY_ALIAS:-androiddebugkey}"
            CUSTOM_KEY_PASS="\${CUSTOM_KEY_PASS:-android}"
            printf '%s' "$CUSTOM_KS_B64" | base64 --decode > android/app/droidpy-release.keystore
            keytool -list -keystore android/app/droidpy-release.keystore -storepass "$CUSTOM_STORE_PASS" -alias "$CUSTOM_KEY_ALIAS" >/dev/null
            echo 'DROIDPY_KEYSTORE_FILE=droidpy-release.keystore' >> "$GITHUB_ENV"
            printf 'DROIDPY_STORE_PASSWORD=%s\n' "$CUSTOM_STORE_PASS" >> "$GITHUB_ENV"
            printf 'DROIDPY_KEY_ALIAS=%s\n' "$CUSTOM_KEY_ALIAS" >> "$GITHUB_ENV"
            printf 'DROIDPY_KEY_PASSWORD=%s\n' "$CUSTOM_KEY_PASS" >> "$GITHUB_ENV"
            ACTUAL_KEYSTORE_SHA256=$(keytool -exportcert -keystore android/app/droidpy-release.keystore -storepass "$CUSTOM_STORE_PASS" -alias "$CUSTOM_KEY_ALIAS" | sha256sum | awk '{print toupper($1)}')
            echo "DROIDPY_EXPECTED_CERT_SHA256=$ACTUAL_KEYSTORE_SHA256" >> "$GITHUB_ENV"
            echo "Verified protected Release signing certificate: $ACTUAL_KEYSTORE_SHA256"
          else
            echo 'PR/debug builds use the temporary Android debug signer and do not require Release secrets.'
          fi
          echo "is_release=$IS_RELEASE_REF" >> "$GITHUB_OUTPUT"
          echo "release_tag=$REL_TAG" >> "$GITHUB_OUTPUT"
          echo "artifact_name=${appSlug}-arm64-apk-$GITHUB_RUN_NUMBER-a\${GITHUB_RUN_ATTEMPT:-1}" >> "$GITHUB_OUTPUT"

      - name: Build Debug APK (Arm64)
        working-directory: android
        run: gradle assembleDebug --no-daemon

      - name: Build Release APK (Arm64)
        if: steps.configure.outputs.is_release == 'true'
        working-directory: android
        run: gradle assembleRelease --no-daemon

      - name: Verify APK signature
        run: |
          set -euo pipefail
          APK_DIR=android/app/build/outputs/apk/debug
          if [ "$DROIDPY_RELEASE_BUILD" = true ]; then APK_DIR=android/app/build/outputs/apk/release; fi
          APK_PATH=$(find "$APK_DIR" -maxdepth 1 -type f -name '*.apk' -print | sort | head -n1)
          if [ -z "$APK_PATH" ]; then echo '::error::No APK found.'; exit 1; fi
          APKSIGNER=$(find "\${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}/build-tools" -type f -name apksigner -perm -u+x 2>/dev/null | sort -V | tail -n1)
          if [ -z "$APKSIGNER" ]; then echo '::error::Android apksigner not found.'; exit 1; fi
          SIGNER_OUTPUT=$("$APKSIGNER" verify --verbose --print-certs "$APK_PATH" 2>&1)
          printf '%s\n' "$SIGNER_OUTPUT"
          ACTUAL_SHA256=$(printf '%s\n' "$SIGNER_OUTPUT" | sed -nE 's/.*certificate SHA-256 digest: *([0-9A-Fa-f:]+).*/\\1/ip' | head -n1 | tr -d ':' | tr '[:lower:]' '[:upper:]')
          if ! [[ "$ACTUAL_SHA256" =~ ^[0-9A-F]{64}$ ]]; then echo '::error::Invalid APK signer fingerprint.'; exit 1; fi
          if [ "$DROIDPY_RELEASE_BUILD" = true ]; then
            EXPECTED_SHA256="\${DROIDPY_EXPECTED_CERT_SHA256:-}"
            if ! [[ "$EXPECTED_SHA256" =~ ^[0-9A-F]{64}$ ]] || [ "$ACTUAL_SHA256" != "$EXPECTED_SHA256" ]; then
              echo '::error::Release APK signer does not match the protected keystore.'
              exit 1
            fi
            echo "Verified protected Release APK signer: $ACTUAL_SHA256"
          else
            echo "Verified PR/debug APK signature structure: $ACTUAL_SHA256"
          fi

      - name: Prepare APK Artifact
        run: |
          set -euo pipefail
          mkdir -p release-apk
          if [ "$DROIDPY_RELEASE_BUILD" = true ]; then
            cp android/app/build/outputs/apk/release/*.apk "release-apk/${appSlug}-arm64-\${DROIDPY_RESOLVED_TAG}.apk"
          else
            cp android/app/build/outputs/apk/debug/*.apk "release-apk/${appSlug}-arm64-\${VNAME}.apk"
          fi

      - name: Upload APK Artifact
        uses: actions/upload-artifact@v4
        with:
          name: \${{ steps.configure.outputs.artifact_name }}
          retention-days: 90
          overwrite: true
          path: release-apk/*.apk

  publish-release:
    if: needs.build-apk.outputs.is_release == 'true'
    needs: build-apk
    runs-on: ubuntu-latest
    permissions:
      contents: write
    steps:
      - name: Checkout repository
        uses: actions/checkout@v5

      - name: Download verified APK artifact
        uses: actions/download-artifact@v4
        with:
          name: \${{ needs.build-apk.outputs.artifact_name }}
          path: release-apk

      - name: Publish GitHub Release
        env:
          GH_TOKEN: \${{ secrets.GITHUB_TOKEN }}
          RELEASE_TAG: \${{ needs.build-apk.outputs.release_tag }}
        run: |
          set -euo pipefail
          APK_FILE=$(find release-apk -maxdepth 1 -type f -name '*.apk' -print | head -n1)
          if [ -z "$APK_FILE" ]; then echo '::error::Verified Release APK artifact is missing.'; exit 1; fi
          RELEASE_NOTES_FILE=$(mktemp)
          CHANGELOG_SECTION=$(awk '
            /^## \[[0-9]+\.[0-9]+\.[0-9]+\]/ {
              if (found) exit
              found = 1
            }
            /^## \[/ && found && $0 !~ /^## \[[0-9]+\.[0-9]+\.[0-9]+\]/ { exit }
            found { print }
          ' CHANGELOG.md)
          if [ -n "$CHANGELOG_SECTION" ]; then
            printf '%s\n' "$CHANGELOG_SECTION" > "$RELEASE_NOTES_FILE"
          else
            printf '%s\n' "# DroidPy $RELEASE_TAG" "此版本尚未提供專屬更新日誌。" > "$RELEASE_NOTES_FILE"
          fi
          if gh release view "$RELEASE_TAG" >/dev/null 2>&1; then
            gh release upload "$RELEASE_TAG" "$APK_FILE" --clobber
            gh release edit "$RELEASE_TAG" --notes-file "$RELEASE_NOTES_FILE"
          else
            gh release create "$RELEASE_TAG" "$APK_FILE" --title "${appSlug} $RELEASE_TAG" --notes-file "$RELEASE_NOTES_FILE" --target "$GITHUB_SHA"
          fi
          rm -f "$RELEASE_NOTES_FILE"`
  );

  // 2. Gradle root files
  zip.file(
    'android/settings.gradle.kts',
    `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "${safeTitle}"
include(":app")
`
  );

  zip.file(
    'android/build.gradle.kts',
    `plugins {
    id("com.android.application") version "8.5.2" apply false
    id("org.jetbrains.kotlin.android") version "1.9.24" apply false
}
`
  );

  zip.file(
    'android/gradle.properties',
    `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
kotlin.code.style=official
`
  );

  zip.file(
    'android/app/build.gradle.kts',
    `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "${safePkg}"
    compileSdk = 34

    defaultConfig {
        applicationId = "${safePkg}"
        minSdk = 24
        // Keep API 28 until embedded Termux pkg/python/clang compatibility is validated against newer target SDK behavior.
        targetSdk = 28
        versionCode = System.getenv("DROIDPY_VERSION_CODE")?.toIntOrNull() ?: 1002034
        versionName = System.getenv("DROIDPY_VERSION_NAME")?.takeIf { it.isNotBlank() } ?: "1.2.34"

        ndk {
            abiFilters += listOf("arm64-v8a")
        }
    }

    signingConfigs {
        create("droidpy") {
            val customPath = System.getenv("DROIDPY_KEYSTORE_FILE")?.takeIf { it.isNotBlank() }
            val ksFile = if (customPath != null) file(customPath) else file("droidpy-debug.p12")
            if (ksFile.exists()) {
                storeFile = ksFile
                storePassword = System.getenv("DROIDPY_STORE_PASSWORD")?.takeIf { it.isNotBlank() } ?: "android"
                keyAlias = System.getenv("DROIDPY_KEY_ALIAS")?.takeIf { it.isNotBlank() } ?: "androiddebugkey"
                keyPassword = System.getenv("DROIDPY_KEY_PASSWORD")?.takeIf { it.isNotBlank() } ?: "android"
            }
        }
    }

    buildTypes {
        getByName("debug") {
            // Keep prerelease APKs installable beside the stable application.
            applicationIdSuffix = ".beta"
            val cfg = signingConfigs.findByName("droidpy")
            if (cfg?.storeFile?.exists() == true) {
                signingConfig = cfg
            }
        }
        getByName("release") {
            isMinifyEnabled = false
            val cfg = signingConfigs.findByName("droidpy")
            if (cfg?.storeFile?.exists() == true) {
                signingConfig = cfg
            }
        }
    }

    // GitHub sideload builds retain targetSdk 28 for the embedded Termux runtime.
    // Suppress only the Play Store target-age lint; this does not imply Play Store compliance.
    lint {
        disable += "ExpiredTargetSdkVersion"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    androidResources {
        noCompress += listOf("zip")
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.webkit:webkit:1.11.0")
}
`
  );

  // 3. AndroidManifest.xml with full network (crawler) & unconditional open storage permissions
  const storagePerms = `    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" />
    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" />
    <uses-permission android:name="android.permission.MANAGE_EXTERNAL_STORAGE" />
    <uses-permission android:name="android.permission.READ_MEDIA_IMAGES" />
    <uses-permission android:name="android.permission.READ_MEDIA_VIDEO" />
    <uses-permission android:name="android.permission.READ_MEDIA_AUDIO" />`;

  zip.file(
    'android/app/src/main/AndroidManifest.xml',
    `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.VIBRATE" />
    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />
${storagePerms}

    <application
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:label="${safeTitle}"
        android:usesCleartextTraffic="true"
        android:requestLegacyExternalStorage="true"
        android:preserveLegacyExternalStorage="true"
        android:theme="@style/Theme.AppCompat.DayNight.NoActionBar">
        <provider
            android:name="androidx.core.content.FileProvider"
            android:authorities="\${applicationId}.fileprovider"
            android:exported="false"
            android:grantUriPermissions="true">
            <meta-data
                android:name="android.support.FILE_PROVIDER_PATHS"
                android:resource="@xml/file_paths" />
        </provider>
        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:windowSoftInputMode="adjustResize"
            android:configChanges="orientation|screenSize|keyboardHidden">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`
  );

  zip.file(
    'android/app/src/main/res/xml/file_paths.xml',
    `<?xml version="1.0" encoding="utf-8"?>
<paths>
    <files-path name="updates" path="updates/" />
</paths>
`
  );

  // 4. MainActivity.kt (hosts DroidPy WebView + starts embedded Termux Bootstrap server)
  const runtimeOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://localhost';
  const exportedMainActivity = ANDROID_MAIN_ACTIVITY_TEMPLATE
    .replace(/^package org\\.droidpy\\.app/m, `package ${safePkg}`)
    .replace('再按一次返回鍵退出 DroidPy', `再按一次返回鍵退出 ${safeKotlinTitle}`)
    .replace('val remoteUrl = "https://localhost"', `val remoteUrl = "${runtimeOrigin}"`);
  zip.file(`android/app/src/main/java/${pkgPath}/MainActivity.kt`, exportedMainActivity);



  // 5. EmbeddedTermuxBridge.kt — runs inside the APK on 127.0.0.1:8765 using the embedded usr/bin/sh & python
  const exportedTermuxBridge = ANDROID_TERMUX_BRIDGE_TEMPLATE
    .replace(/^package org\\.droidpy\\.app/m, `package ${safePkg}`);
  zip.file(`android/app/src/main/java/${pkgPath}/EmbeddedTermuxBridge.kt`, exportedTermuxBridge);

  // 6. Launcher icon resources & deterministic APK signing keystore
  // Never include a private signing key in exported Android projects.
  zip.file('android/app/src/main/res/drawable/ic_launcher_background.xml', ANDROID_ICON_BACKGROUND_XML);
  zip.file('android/app/src/main/res/drawable/ic_launcher_foreground.xml', ANDROID_ICON_FOREGROUND_XML);
  zip.file('android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml', ANDROID_ADAPTIVE_ICON_XML);
  zip.file('android/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml', ANDROID_ADAPTIVE_ICON_XML);
  for (const [density, b64] of Object.entries(ANDROID_MIPMAP_PNG_BASE64)) {
    zip.file(`android/app/src/main/res/mipmap-${density}/ic_launcher.png`, b64, { base64: true });
    zip.file(`android/app/src/main/res/mipmap-${density}/ic_launcher_round.png`, b64, { base64: true });
  }

  // 7. Seed user's current Python workspace files into android/app/src/main/assets/workspace/
  for (const file of opts.files) {
    zip.file(`android/app/src/main/assets/workspace/${file.name}`, file.content);
  }

  // 8. README.md (rendered automatically by GitHub) + README_GITHUB_APK.md
  const githubApkReadme = `# ${safeTitle} 獨立 Android APK（GitHub 自動打包專案）

本專案已預先配置好 **GitHub Actions 自動編譯流程**、**內嵌 Termux Bootstrap 環境**、**受保護的 APK Release 簽名流程** 與 **原生爬蟲瀏覽器（Cookie 擷取）**：
打包成 APK 安裝至手機後，**無須另外安裝 Termux App**，也不受瀏覽器 CORS 限制，可直接執行 Python 網路爬蟲（\`requests\`、\`beautifulsoup4\`、\`lxml\`、\`yt-dlp\`）、\`ffmpeg\` 與 \`clang\` 原生套件。

## 發布與自動打包步驟

1. 在 GitHub 建立一個新的公開或私人倉庫（Repository）。
2. 將本壓縮檔解壓縮後的所有檔案（包含 \`.github/\` 與 \`android/\`）上傳／Push 到該倉庫的 \`main\` 分支。
   - 若倉庫同時包含前端原始碼（\`package.json\`），Workflow 會自動執行 \`npm ci && npm run build\` 並複製進 \`android/app/src/main/assets/www/\` 打包為完全離線 APK。
3. 在 GitHub Repository → Settings → Secrets and variables → Actions，為正式發布設定新的簽名 Secrets：\`DROIDPY_KEYSTORE_BASE64\`、\`DROIDPY_STORE_PASSWORD\`、\`DROIDPY_KEY_ALIAS\`、\`DROIDPY_KEY_PASSWORD\`。請使用自己新建立的 keystore；不要把 keystore、Base64 或密碼提交到 Git。妥善離線備份 keystore 與密碼，遺失後將無法再以同一憑證發布更新。
4. PR／Debug 建置使用臨時 Debug 簽名，不需要 Release Secrets；合併至 main/master 後，push workflow 會自動使用新的受保護 keystore 建置 Release APK、比對 APK 與 keystore 的 SHA-256 憑證指紋，成功後才發布 GitHub Release。缺少 Secrets、解碼失敗或簽名不一致時會停止，不會發布。
5. **簽名金鑰已更換**：舊版已安裝 App 的簽名與新金鑰不同，不能直接覆蓋更新。請先使用 App 內備份功能匯出工作區／狀態資料，再解除安裝舊版並安裝新 Release；重新安裝後再匯入備份。

## 首次開啟 App 初始化說明

1. APK 首次啟動時會自動將內嵌 Termux Bootstrap 解壓至 App 私有目錄並啟動 \`127.0.0.1:8765\` 橋接服務。
2. 開啟 DroidPy 後進入 **「Termux 橋接」**，點擊 **「一鍵初始化 Python + 爬蟲環境」**，系統將自動安裝：
   \`(pkg update -y || true) && pkg install -y python python-pip python-lxml libxml2 libxslt clang && pip install --no-cache-dir requests beautifulsoup4 httpx\`
3. 如需抓取需登入的網站資料，開啟 **「爬蟲瀏覽器」** → 點擊 **「APK 原生瀏覽器登入抓 Cookie」** 完成登入並點右上角 **「擷取 Cookie」**，即可直接讀取包含 \`HttpOnly\` 的認證 Cookie 並寫入工作區 \`cookies.json\`。
`;

  const changelogContent = `# Changelog / 更新日誌

## [1.2.34] - 2026-11-24
- **深度修復 \`pip\` \`truststore\` \`Errno 13\`、選項獨立視窗設計、手機文字防溢出與寫實 3D 四季天光**：
  - 於 \`sitecustomize.py\` 植入記憶體備援 certifi CA 憑證與攔截 \`truststore\` / \`load_verify_locations\`，配合 \`pip.conf\` 與目錄權限規範徹底根除 Android Python 3.14 \`PermissionError: [Errno 13]\`。
  - 工具箱抽屜改採「選項目錄 → 獨立操作視窗（頂部附返回按鈕）」，全面精簡「Python／內建 Python」文案並修復 360px 手機版文字按鈕溢出問題。
  - 升級 Three.js 寫實 3D 背景支援春櫻／夏雨／秋楓／冬雪與真實晨昏星月天光漸變。

## [1.2.34] - 2026-11-23
- **修復「已安裝套件為空」、安裝失敗暫存清理、亂碼淨化、\`/shell\` 404 與長時使用卡頓**：
  - \`EmbeddedTermuxBridge.kt\` 擴大掃描 \`site-packages\`／\`dist-packages\` 並補上 \`importlib.metadata\` 回退驗證、移除 \`EXTERNALLY-MANAGED\`、導出 \`PIP_USER=0\`／\`PIP_NO_CACHE_DIR=1\` 與 \`PYTHONUTF8=1\`。
  - 開機與每次 \`pip\`／\`pkg\` 結束自動清理 \`tmp/pip-*\`、\`.cache/pip\`、\`tmp_pkg_stage\` 與 \`.deb\` 暫存，新增 \`GET /storage/app-usage\`、\`POST /storage/cleanup\` 與 \`POST /shell\`。
  - 強化 ANSI 與控制字元淨化、隱藏「純淨文字」按鈕，並最佳化手機介面不溢出與長時運行流暢度。

## [1.2.13] - 2026-11-23
- **原生 Python 直譯器預設、沙盒轉為附加功能、ANSI 純淨文字與跨環境路徑／重裝還原修復**：
  - 預設執行引擎改為原生 **Python 直譯器**（Termux／內嵌 ARM64），**Pyodide WASM 沙盒**轉為設定內可開啟的附加功能，終端與面板按鈕同步精簡並補強 \`subprocess\`（Errno 138）、無 \`wasm32\` wheel 套件（如 \`parsel\`）與互動輸入 \`KeyboardInterrupt\` 友善防呆。
  - 新增序列緩衝與強效 ANSI 控制碼淨化器（根除 \`[0m\`、\`[38;5;...m\`、\`;88mO\`、\`91mn\` 殘留），原生 Android \`droidpy_native.log\` 與匯出日誌全面濾除跳脫序列，終端機工具列與編輯器設定加入「純淨文字模式」。
  - 腳本執行與 \`droid.device_info()\` 環境偵測預設為手機（Android）環境。
  - 修正 \`/health\` \`pipPkgs\` 讀取 \`METADATA\`/\`PKG-INFO\` 精準計數、\`termuxFetch\` 404/錯誤詳情回報消除 \`Unhandled rejection: Not found\`；強化重裝／更新保留 \`usr/\` 與 \`/sdcard/DroidPy/.droidpy_backup/\` 套件清單備份與一鍵還原。
  - 所有「日誌」按鈕名稱統一精簡為「日誌」，裝置儲存文案改為「手機」。

## [1.2.12] - 2026-11-22
- **終端機實時時分秒計時（\`HH:MM:SS\`）、套件解除安裝、精準更新檢測與長按選字複製修復**：
  - 終端機與程式執行日誌耗時由毫秒全面改為 \`HH:MM:SS\`，執行期間每秒／每 250ms 即時跳動顯示經過時間。
  - 程式內更新視窗改為僅顯示當前安裝版本或目標新版本的更新日誌，精簡閱讀體驗。
  - Pyodide 沙盒與 Termux 原生引擎同步新增「解除安裝」功能（\`micropip.uninstall\`／\`pip uninstall -y\`／\`pkg uninstall -y\`＋重定位 \`dpkg/status\` 清理）並保護核心系統套件；新增「一鍵更新所有套件」統一按鈕。
  - 實作 PEP 440 版本比對與 \`cp312\`/\`emscripten\`/\`none-any.whl\` 過濾＋Termux \`pip list --outdated --format=json\` 實測檢查，徹底修正已安裝最新版套件仍誤報「可更新」的問題；並確保「啟動時自動更新套件」僅於開啟程式時執行一次。
  - 修復手機 Android WebView 非編輯區與終端機區長按無法選字複製的問題（\`isLongClickable\`、\`.terminal-selectable\`/\`.selectable-text\`、選取時暫停自動捲底、終端機「複製選取」快捷按鈕＋原生 \`ClipboardManager\` 三重複製回退）。

## [1.2.11] - 2026-11-22
- **新增更多趣味 Python 腳本範例、分類篩選與熱門／冷門 60+ 完整套件目錄**：
  - 範本庫新增數位雨、曼德布羅碎形、生命遊戲、迷宮尋路、21 點、猜數字、Wordle、Hacker News 爬蟲、CSV 視覺化、愛心曲線、番茄鐘、密碼生成器等共 18 支即跑範例與 7 大分類篩選。
  - 套件目錄擴充 60+ 熱門與冷門實用套件（7 大分類）並加入即時模糊聯想提示與 Termux APT 名稱指引，同時支援手動與啟動時自動更新已安裝套件。
  - 新增程式內 GitHub Release 版本檢查、更新日誌展示與原生 \`FileProvider\` APK 下載覆蓋安裝功能；並於 \`buildEnv()\` 導出 \`SHELL\`／\`CONFIG_SHELL\`／\`CMAKE_SH\` 徹底修復 \`make[1]: /data/data/com.termux/files/usr/bin/sh: Permission denied\` 錯誤。

## [1.2.10] - 2026-11-22
- **根治實機 \`PermissionError: [Errno 13] Permission denied\`（\`pip\` Truststore 與 C 擴充編譯 \`build_clib\`）**：
  - \`pip\` Wrapper 於執行時動態偵測可用 CA 憑證（含備援複製 \`certifi.where()\`）並強制設定 \`PIP_CERT\`／\`SSL_CERT_DIR\`，徹底避免一鍵初始化同一次執行鏈中 \`pip\` 呼叫 \`_create_truststore_ssl_context()\` 存取舊路徑觸發 \`Errno 13\`。
  - \`relocate_debs()\` 與 \`buildEnv()\` 自動重寫 \`_sysconfigdata*.py\`／\`Makefile\`／\`pkgconfig\` 內的舊 Termux 路徑、為 \`etc\`／\`lib\`／\`llvm\` 工具鏈設定正確權限，並於偵測到 \`clang\` 時導出 \`CC\`、\`CXX\`、\`AR\`、\`RANLIB\`、\`LDSHARED\`，解決編譯 C 擴充庫時的 \`Permission denied\`。
  - Termux 快捷套件新增預編譯 \`python-pillow\`、\`python-lxml\` 與純 Python \`flask\`。

## [1.2.9] - 2026-11-22
- **修復實機日誌回報之 \`pip install\` 退出碼 2 與 \`pkg update\` 退出碼 100 問題**：
  - 遞迴修復 \`usr/etc\`、\`usr/share\`、\`usr/lib\` 與 \`usr/bin\` 符號連結，並改以 \`resolveCaBundleFile()\` 僅於憑證檔實際存在時才設定 \`PIP_CERT\`／\`SSL_CERT_FILE\`／\`REQUESTS_CA_BUNDLE\`（避免無 \`etc/tls/cert.pem\` 時 \`pip\` 因找不到憑證路徑而直接以 \`exit=2\` 崩潰），同時補齊 \`PIP_CACHE_DIR\` 與 \`ensurepip\` 回退檢查。
  - 為 \`sources.list*\` 補上 \`[trusted=yes]\` 與重定位路徑修正，並於 \`APT_OPTS\` 補齊 \`AllowDowngradeToInsecureRepositories\` 與 \`apt-key\`／\`gpgv\` 路徑，解決 \`pkg update\` 退出碼 \`100\`。
  - 加強 \`droidpy_native.log\` 與前端 \`appLogger\`：非 0 結束碼之指令自動記錄錯誤輸出尾段；\`chart_demo.py\` 缺少 \`matplotlib\` 時提供清楚引擎切換提示。

## [1.2.8] - 2026-11-21
- **徹底修復 Termux Python / 套件重開機恢復預設與 \`apt.conf.d\` Permission denied**：
  - \`MainActivity.kt\` 改以 \`.droidpy_bootstrap_ok\` 標記與多路徑檢查保護 \`filesDir/usr\`，並於啟動時自動修復 \`bin/sh\` 與符號連結，永不再因 symlink 異常而重設清空已安裝的 Python 與爬蟲套件。
  - \`EmbeddedTermuxBridge.kt\` 每次執行皆無條件寫入完整 \`etc/apt/apt.conf\`（含 \`Dir::Etc::parts\` 等核心路徑）並改寫殘留路徑與更新 \`dpkg/status\`，同時於 \`/health\` 回傳已保留的 pip / pkg 套件清單。
  - 沙盒模式（Pyodide）同步持久化已安裝套件清單並於重啟時自動恢復；執行 \`utils.py\` 等模組檔新增 \`__main__\` 輸出與明確執行完成提示。
- **適配手機與平板操作差異、將低頻功能移入負屏抽屜、保留歷史版本 APK 並加入「程式執行所有日誌」**：
  - 新增應用程式全生命週期日誌記錄器與 Android 原生 \`/logs\`（含 \`droidpy_native.log\` 與 \`logcat\`）檢視匯出面板。

## [1.2.7] - 2026-11-21
- 歷史版本曾使用固定簽名金鑰；目前正式發布改用使用者自行保管的 GitHub Actions keystore Secrets。直接更換憑證會使舊版 APK 無法原地覆蓋更新，需先備份 App 資料再重新安裝。

## [1.2.6] - 2026-11-21
- 修復「授權資料夾」、「授權本機資料夾」與「更新容量」三個按鈕點擊無響應問題：移除裝置目錄按鈕的 \`disabled\` 鎖死，在 APK 環境直接串接 Android 內部儲存權限設定與 \`StatFs\` 真實裝置容量並即時跳出更新提示；在一般瀏覽器／iframe 環境自動退回原生資料夾檔案選擇器 (\`webkitdirectory\`)。
- 修復獨立 APK 內嵌 Termux 初始化失敗（截圖中 \`apt.conf.d Permission denied\`、\`InRelease\` 金鑰失效、\`relocate_debs\` 解壓靜默中止與 Python 3.14 編譯 \`lxml\` 失敗問題）：改以 \`tar --overwrite\` 精準搬移 \`.deb\` 檔案並顯示即時解壓進度、補齊 \`Dir::Etc::parts\` / \`APT_CONFIG\` / 金鑰符號連結修正、改用預編譯 \`python-lxml\`，並確保完成後立即刷新 Python 偵測狀態。

## [1.2.5] - 2026-11-21
- 為 Android 獨立 APK 加上 DroidPy 專屬應用程式圖徽（Adaptive Vector Icon + 全解析度 \`mipmap-*\` PNG 回退），於系統桌面、多工視圖與安裝畫面顯示標誌性翡翠綠＋琥珀橘 Logo。
- 在 \`MainActivity.kt\` 加入「返回兩次退出 App」防誤觸保護：於主畫面首次按下返回鍵（或全面屏側滑返回）顯示 2 秒「再按一次返回鍵退出 DroidPy」提示，2 秒內再次返回即立即寫盤儲存並安全退出。

## [1.2.4] - 2026-11-21
- 新增 App 私有原生狀態檔 \`droidpy_ide_state.json\` 雙重持久化與 \`onPause()\` 即時刷寫，確保退出或滑掉重開完整保留所有檔案與設定。
- 新增 \`android:requestLegacyExternalStorage="true"\`、完整 \`/sdcard\` 權限偵測、\`/sdcard/*\` API 與「Android 手機內部儲存空間管理」介面，可實際瀏覽、建立資料夾與讀寫 \`/storage/emulated/0\`。
- 修正 Termux Python \`PYTHONHOME\` 與內建原生 \`droid.py\`（支援 \`import droid\` 與 \`/droid-action\`），並強化 \`POST /stop\` 程序樹終止與前端 \`AbortController\`，確保「停止執行」立即解除並恢復「執行程式」按鈕。

## [1.2.3] - 2026-11-21
- 修復獨立 APK \`EmbeddedTermuxBridge.kt\` HTTP \`Content-Length\` 位元組長度錯判導致含中文註解的腳本永久卡死的問題（改用位元組流讀取並正確解碼 UTF-8）。
- 修復 APK 串流輸出在雙位元組/三位元組 UTF-8 邊界截斷產生亂碼的問題（改用 \`InputStreamReader\` 字元串流解碼）。
- 修復 \`MainActivity.kt\` 外部 \`https://\` 連結誤在 IDE WebView 內開啟及下載檔名未跳脫之異常，並補強 Bootstrap 完整解壓檢查與 \`pkg\` 金鑰信任選項。
`;

  zip.file('README.md', githubApkReadme);
  zip.file('README_GITHUB_APK.md', githubApkReadme);
  zip.file('CHANGELOG.md', changelogContent);

  return zip.generateAsync({ type: 'blob' });
}
