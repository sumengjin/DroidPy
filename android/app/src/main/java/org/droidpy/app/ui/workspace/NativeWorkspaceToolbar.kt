package org.droidpy.app.ui.workspace

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import org.droidpy.app.ui.navigation.WorkspaceDestination

/** Native Compose navigation and execution chrome for tablet landscape. */
@Composable
fun NativeWorkspaceToolbar(
    activeDestination: WorkspaceDestination,
    splitEnabled: Boolean,
    locale: String,
    onNavigate: (WorkspaceDestination) -> Unit,
    onToggleSplit: () -> Unit,
    onOpenSettings: () -> Unit,
    onRun: () -> Unit,
    onStop: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val chinese = locale.startsWith("zh")
    val labels = if (chinese) listOf("編輯", "檔案", "瀏覽器")
        else listOf("Editor", "Files", "Browser")
    val destinations = listOf(
        WorkspaceDestination.EDITOR,
        WorkspaceDestination.FILES,
        WorkspaceDestination.BROWSER,
    )
    Row(
        modifier = modifier.fillMaxWidth().statusBarsPadding().height(48.dp)
            .horizontalScroll(rememberScrollState())
            .padding(horizontal = 10.dp, vertical = 0.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        destinations.forEachIndexed { index, destination ->
            TextButton(
                modifier = Modifier.height(40.dp),
                onClick = { onNavigate(destination) },
            ) {
                Text(
                    text = labels[index],
                    color = if (activeDestination == destination) MaterialTheme.colorScheme.primary
                        else MaterialTheme.colorScheme.onSurface,
                    style = MaterialTheme.typography.labelLarge,
                )
            }
        }
        TextButton(modifier = Modifier.height(40.dp), onClick = onToggleSplit) {
            Text(if (chinese) if (splitEnabled) "單欄" else "雙欄" else if (splitEnabled) "Single" else "Split")
        }
        TextButton(modifier = Modifier.height(40.dp), onClick = onOpenSettings) {
            Text(if (chinese) "設定" else "Settings")
        }
        TextButton(modifier = Modifier.height(40.dp), onClick = onRun) {
            Text(if (chinese) "執行" else "Run")
        }
        TextButton(modifier = Modifier.height(40.dp), onClick = onStop) {
            Text(if (chinese) "停止" else "Stop")
        }
    }
}
