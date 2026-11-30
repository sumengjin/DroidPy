package org.droidpy.app.ui.workspace

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

/** Native Android workspace navigation and execution controls. */
@Composable
fun NativeWorkspaceToolbar(
    locale: String,
    onNavigate: (String) -> Unit,
    onRun: () -> Unit,
    onStop: () -> Unit,
    onToggleSplit: () -> Unit,
    showSplitAction: Boolean,
    workspaceTransparency: Int = 35,
    enable3dBg: Boolean = true,
    modifier: Modifier = Modifier
) {
    val isChinese = locale.startsWith("zh")
    val surfaceAlpha = if (enable3dBg) {
        1f - workspaceTransparency.coerceIn(0, 100) / 100f
    } else {
        1f
    }
    Surface(
        modifier = modifier.fillMaxWidth().statusBarsPadding(),
        color = MaterialTheme.colorScheme.surface.copy(alpha = surfaceAlpha),
        tonalElevation = 0.dp,
        shadowElevation = 0.dp
    ) {
        Row(
            modifier = Modifier.fillMaxWidth().height(48.dp)
                .horizontalScroll(rememberScrollState())
                .padding(horizontal = 6.dp),
            horizontalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            TextButton(onClick = { onNavigate("editor") }) { Text(if (isChinese) "編輯" else "Editor") }
            TextButton(onClick = { onNavigate("terminal") }) { Text(if (isChinese) "終端" else "Terminal") }
            TextButton(onClick = { onNavigate("files") }) { Text(if (isChinese) "檔案" else "Files") }
            TextButton(onClick = { onNavigate("browser") }) { Text(if (isChinese) "瀏覽器" else "Browser") }
            TextButton(onClick = { onNavigate("settings") }) { Text(if (isChinese) "設定" else "Settings") }
            if (showSplitAction) {
                TextButton(onClick = onToggleSplit) { Text(if (isChinese) "分屏" else "Split") }
            }
            Button(onClick = onRun, modifier = Modifier.padding(start = 2.dp, top = 4.dp, bottom = 4.dp)) {
                Text(if (isChinese) "執行" else "Run")
            }
            TextButton(onClick = onStop) { Text(if (isChinese) "停止" else "Stop") }
        }
    }
}
