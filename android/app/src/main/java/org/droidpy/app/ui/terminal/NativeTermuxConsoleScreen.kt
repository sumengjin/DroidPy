package org.droidpy.app.ui.terminal

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import org.droidpy.app.ui.theme.workspaceSurfaceColor

@Composable
fun NativeTermuxConsoleScreen(
    controller: NativeTerminalController,
    locale: String,
    reserveBottomBar: Boolean,
    workspaceTransparency: Int,
    enable3dBg: Boolean,
    modifier: Modifier = Modifier
) {
    val state by controller.state.collectAsState()
    var input by remember { mutableStateOf("") }
    val scrollState = rememberScrollState()
    val chinese = locale.startsWith("zh")
    val terminalSurface = workspaceSurfaceColor(
        MaterialTheme.colorScheme.surface,
        workspaceTransparency,
        enable3dBg
    )
    val submit = {
        val value = input
        if (state.running) {
            // Preserve exact stdin text, including leading/trailing spaces and blank answers.
            controller.sendInput(value)
            input = ""
        } else if (value.isNotBlank()) {
            controller.runCommand(value.trim())
            input = ""
        }
    }

    LaunchedEffect(state.output.length) {
        scrollState.animateScrollTo(scrollState.maxValue)
    }

    val statusLabel = when {
        state.running && state.paused -> if (chinese) "已暫停" else "Paused"
        state.running -> if (chinese) "執行中" else "Running"
        state.error != null -> if (chinese) "連線異常" else "Connection issue"
        state.exitCode != null -> if (chinese) "已結束" else "Finished"
        else -> if (chinese) "已就緒" else "Ready"
    }
    val statusColor = when {
        state.running && state.paused -> MaterialTheme.colorScheme.tertiary
        state.running -> MaterialTheme.colorScheme.primary
        state.error != null -> MaterialTheme.colorScheme.error
        else -> MaterialTheme.colorScheme.onSurfaceVariant
    }

    Column(
        modifier = modifier
            .fillMaxSize()
            // The Compose host sits above the live WebView atmosphere; keep this layer glassy.
            .navigationBarsPadding()
            // ADJUST_RESIZE already resizes the root. imePadding here would apply the keyboard
            // inset a second time and make the terminal/input area unnecessarily tall.
            .padding(bottom = if (reserveBottomBar) 58.dp else 0.dp),
        verticalArrangement = Arrangement.spacedBy(0.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(54.dp)
                .background(terminalSurface)
                .padding(horizontal = 16.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(2.dp)
            ) {
                Text(
                    text = if (chinese) "終端機" else "Terminal",
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Box(
                        Modifier
                            .size(7.dp)
                            .clip(CircleShape)
                            .background(statusColor)
                    )
                    Text(
                        text = statusLabel,
                        style = MaterialTheme.typography.labelSmall,
                        color = statusColor
                    )
                    if (state.exitCode != null) {
                        Text(
                            text = "· ${state.exitCode}",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(2.dp)) {
                if (state.running) {
                    TextButton(
                        onClick = controller::togglePause,
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 0.dp),
                        modifier = Modifier.height(38.dp)
                    ) {
                        Text(
                            if (chinese) if (state.paused) "繼續" else "暫停" else if (state.paused) "Resume" else "Pause",
                            style = MaterialTheme.typography.labelLarge
                        )
                    }
                    TextButton(
                        onClick = controller::stop,
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 0.dp),
                        modifier = Modifier.height(38.dp)
                    ) {
                        Text(
                            if (chinese) "停止" else "Stop",
                            color = MaterialTheme.colorScheme.error,
                            style = MaterialTheme.typography.labelLarge
                        )
                    }
                }
                TextButton(
                    onClick = controller::clearOutput,
                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 0.dp),
                    modifier = Modifier.height(38.dp)
                ) {
                    Text(
                        if (chinese) "清除" else "Clear",
                        style = MaterialTheme.typography.labelLarge
                    )
                }
            }
        }

        // One continuous terminal sheet: output and the live prompt share the same surface.
        Column(
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth()
                .background(terminalSurface)
        ) {
            Column(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth()
                    .verticalScroll(scrollState)
                    .padding(horizontal = 14.dp, vertical = 12.dp)
            ) {
                SelectionContainer {
                    Text(
                        text = state.output.ifBlank {
                            if (chinese) "輸出會顯示在這裡" else "Output will appear here"
                        },
                        color = MaterialTheme.colorScheme.onSurface,
                        fontFamily = FontFamily.Monospace,
                        style = MaterialTheme.typography.bodySmall
                    )
                }
                state.error?.let { message ->
                    Text(
                        text = message,
                        modifier = Modifier.padding(top = 6.dp),
                        color = MaterialTheme.colorScheme.error,
                        style = MaterialTheme.typography.labelSmall
                    )
                }
            }

            // No separate input card, outlined field, or send button. This is the terminal prompt.
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 42.dp)
                    .padding(horizontal = 14.dp, vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text(
                    text = if (state.running) "" else "\\$",
                    color = MaterialTheme.colorScheme.primary,
                    fontFamily = FontFamily.Monospace,
                    style = MaterialTheme.typography.bodyMedium
                )
                BasicTextField(
                    value = input,
                    onValueChange = { input = it },
                    modifier = Modifier.weight(1f),
                    singleLine = true,
                    textStyle = MaterialTheme.typography.bodyMedium.copy(
                        color = MaterialTheme.colorScheme.onSurface,
                        fontFamily = FontFamily.Monospace
                    ),
                    cursorBrush = SolidColor(MaterialTheme.colorScheme.primary),
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
                    keyboardActions = KeyboardActions(onSend = { submit() }),
                    decorationBox = { innerTextField ->
                        Box {
                            if (input.isEmpty()) {
                                Text(
                                    text = if (state.running) {
                                        if (chinese) "輸入腳本要求的內容…" else "Enter requested input…"
                                    } else {
                                        if (chinese) "輸入指令…" else "Enter command…"
                                    },
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    style = MaterialTheme.typography.bodyMedium,
                                    fontFamily = FontFamily.Monospace
                                )
                            }
                            innerTextField()
                        }
                    }
                )
            }
        }
    }
}
