package org.droidpy.app.ui.settings

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

@Composable
fun NativeAboutScreen(
    versionName: String,
    locale: String,
    onClose: () -> Unit,
    modifier: Modifier = Modifier
) {
    val zh = locale.startsWith("zh")
    Surface(modifier.fillMaxSize(), color = MaterialTheme.colorScheme.surface) {
        Column(
            Modifier.fillMaxSize().padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text(if (zh) "關於 DroidPy" else "About DroidPy", style = MaterialTheme.typography.titleLarge)
                TextButton(onClick = onClose) { Text(if (zh) "返回" else "Back") }
            }
            Card {
                Column(Modifier.fillMaxWidth().padding(18.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("DroidPy", style = MaterialTheme.typography.headlineSmall)
                    Text((if (zh) "版本 " else "Version ") + versionName)
                    Text((if (zh) "應用程式識別碼：" else "Application ID: ") + "org.droidpy.app", style = MaterialTheme.typography.bodySmall)
                    Text(
                        if (zh) "原生 Android 介面與管理模組正在逐步取代舊版網頁介面；Python 執行核心與爬蟲瀏覽器維持獨立。"
                        else "Native Android UI and management modules are progressively replacing the legacy web interface. The Python runtime and crawler browser remain independent.",
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
            Text(if (zh) "更新管理" else "Update management", style = MaterialTheme.typography.titleMedium)
            Text(
                if (zh) "APK 更新需要沿用現有的簽章比對、下載完整性驗證與安裝權限流程。原生更新檢查入口尚未完成遷移；此處不會跳回舊版網頁管理器，也不會提供未驗證的 APK。"
                else "APK updates must retain the existing signing-certificate match, download-integrity checks, and install permission flow. The native update checker is not yet migrated; this screen will not redirect to the legacy web manager or offer an unverified APK.",
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Text(if (zh) "專案" else "Project", style = MaterialTheme.typography.titleMedium)
            Text("GitHub: sumengjin/DroidPy", style = MaterialTheme.typography.bodyMedium)
            Text(
                if (zh) "更新入口完成原生化前，請勿把此頁視為可用的版本更新器。" else "Until the native update flow is complete, this page is not an active updater.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.error
            )
        }
    }
}
