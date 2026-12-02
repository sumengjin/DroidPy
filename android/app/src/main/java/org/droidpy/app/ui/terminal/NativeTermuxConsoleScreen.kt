package org.droidpy.app.ui.terminal

import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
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
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp

@Composable
fun NativeTermuxConsoleScreen(
    controller: NativeTerminalController,
    locale: String,
    reserveBottomBar: Boolean,
    modifier: Modifier = Modifier
) {
    val state by controller.state.collectAsState()
    var input by remember { mutableStateOf("") }
    val scrollState = rememberScrollState()
    val chinese = locale.startsWith("zh")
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
            .background(MaterialTheme.colorScheme.background.copy(alpha = 0.97f))
            .navigationBarsPadding()
            .imePadding()
            .padding(bottom = if (reserveBottomBar) 58.dp else 0.dp),
        verticalArrangement = Arrangement.spacedBy(0.dp)
    ) {
        // Compact native app bar with title, live state and aligned actions.
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(58.dp)
                .background(MaterialTheme.colorScheme.surface.copy(alpha = 0.62f))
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

        Column(
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 10.dp)
                .background(MaterialTheme.colorScheme.surface.copy(alpha = 0.72f))
                .verticalScroll(scrollState)
                .padding(12.dp)
        ) {
            SelectionContainer {
                Text(
                    text = state.output.ifBlank { if (chinese) "輸出會顯示在這裡" else "Output will appear here" },
                    color = MaterialTheme.colorScheme.onSurface,
                    fontFamily = FontFamily.Monospace,
                    style = MaterialTheme.typography.bodySmall
                )
            }
        }

        state.error?.let { message ->
            Text(
                text = message,
                modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp),
                color = MaterialTheme.colorScheme.error,
                style = MaterialTheme.typography.labelSmall
            )
        }
        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            OutlinedTextField(
                value = input,
                onValueChange = { input = it },
                modifier = Modifier.weight(1f),
                singleLine = true,
                placeholder = {
                    Text(
                        if (state.running) {
                            if (chinese) "輸入腳本要求的內容" else "Enter script input"
                        } else {
                            if (chinese) "輸入 Termux 指令" else "Enter a Termux command"
                        }
                    )
                },
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
                keyboardActions = KeyboardActions(onSend = { submit() })
            )
            Button(onClick = { submit() }, enabled = input.isNotBlank()) {
                Text(if (state.running) if (chinese) "送出" else "Send" else if (chinese) "執行" else "Run")
            }
        }
    }
}
