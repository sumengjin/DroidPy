package org.droidpy.app.ui.workspace

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import org.droidpy.app.ui.navigation.WorkspaceDestination

/** Native Android bottom navigation for phone and tablet-portrait workspaces. */
@Composable
fun NativePhoneNavigationBar(
    activeDestination: WorkspaceDestination,
    locale: String,
    onNavigate: (WorkspaceDestination) -> Unit,
    modifier: Modifier = Modifier,
) {
    val chinese = locale.startsWith("zh")
    val items = listOf(
        WorkspaceDestination.EDITOR to if (chinese) "編輯" else "Editor",
        WorkspaceDestination.TERMINAL to if (chinese) "終端" else "Terminal",
        WorkspaceDestination.FILES to if (chinese) "檔案" else "Files",
        WorkspaceDestination.BROWSER to if (chinese) "瀏覽器" else "Browser",
    )
    Row(
        modifier = modifier
            .fillMaxWidth()
            .background(MaterialTheme.colorScheme.surface.copy(alpha = 0.82f))
            .navigationBarsPadding()
            .height(39.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceEvenly,
    ) {
        items.forEach { (destination, label) ->
            Box(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxHeight()
                    .clickable { onNavigate(destination) },
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = label,
                    color = if (activeDestination == destination) MaterialTheme.colorScheme.primary
                        else MaterialTheme.colorScheme.onSurface,
                    style = MaterialTheme.typography.labelLarge,
                    textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                )
            }
        }
    }
}
